// ══════════════════════════════════════════════════════════════════
// pty_manager.rs — терминальные сессии консолей
// ══════════════════════════════════════════════════════════════════
//
// Держит живые терминалы; вызывается вкладками терминала через IPC.
//
// spawn — открыть терминал консоли:
//  1. Ключ консоли. Файл с passphrase кладём в ssh-agent пользователя заранее —
//     иначе ssh спросит passphrase прямо в терминале. Ключ из хранилища
//     приложения достаём из базы (нет его — ошибка); ssh найдёт его в агенте
//     по публичной части, которую фронт передаёт через `-i`.
//  2. Запускаем шелл консоли или шелл ОС по умолчанию. Команда с аргументами
//     (`ssh user@host`) идёт через `sh -c`. С ключом из хранилища — под своим
//     ssh-agent: агент запускает команду и живёт, пока она жива (вкладку
//     закрыли или приложение упало — агент замечает это в течение ~10 с и
//     завершается сам). Перед ssh ключ загружается в этот агент; не
//     загрузился (неверная passphrase) — строка об этом в терминале, ssh всё
//     равно запускается. С `-A` на сервер уходит агент только с ключом этой
//     консоли.
//  3. Окружение: UTF-8-локаль и тип терминала, если консоль их не задала, —
//     приложение из Dock локаль не наследует, и кириллица ломается.
//     Переменные консоли — поверх.
//  4. Пароль сервера ssh получает не из терминала, а через askpass. Ключ из
//     хранилища — через одноразовый именованный канал (FIFO, права 600): ни на
//     диск, ни в окружение и аргументы процессов (их видно в `ps`) он не
//     попадает. Канал удаляется, как только ключ прочитан, обёртка не
//     запустилась или не открыла его за отведённое время. Passphrase не
//     задана — её спросят в терминале.
//  5. Вывод пересылается на фронт фоновым потоком; многобайтовый символ на
//     границе чтения не режется. Процесс завершился — он забирается (не
//     остаётся зомби), сессия удаляется, фронт получает событие о выходе.
//  Исход: а) id сессии; б) PTY не открылся или шелл не запустился —
//  ошибка, фронт печатает её в терминале красным.
//
// write / resize / kill — по id сессии; сессии нет — ошибка, фронт её глотает
// (вкладка уже закрывается). kill — как обрыв терминала: SIGHUP программе на
// переднем плане и шеллу консоли. Одного закрытия master мало: копию его
// дескриптора держит поток вывода, а программа, которая не читает ввод
// (`tail -f`, `htop`, `vim`), иначе жила бы после закрытия вкладки.
//
// Askpass: один скрипт без секрета в папке приложения (`askpass.sh`, права 700),
// пишется при старте. Он печатает переменную ASKPASS_SECRET_ENV, а секрет
// кладётся в окружение того процесса, которому нужен: пароль — ssh своей
// консоли, passphrase — ssh-add. На диск секреты не попадают, у каждой
// консоли — свой; после выхода ничего не остаётся. На повторный вопрос после
// неверной passphrase скрипт не отвечает: иначе ssh-add переспрашивает
// бесконечно, получая ту же строку. Там же при старте удаляются файлы с
// секретами, которые старые версии оставляли в /tmp, и каналы ключей, оставшиеся
// после падения (данных в них нет — содержимое канала живёт только в памяти ядра).

use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// Шаг 2: размер до первого resize с фронта
const INITIAL_SIZE: PtySize = PtySize { rows: 24, cols: 80, pixel_width: 0, pixel_height: 0 };

/// Шаг 5: размер одного чтения из PTY
const READ_CHUNK: usize = 4096;

static NEXT_ID: AtomicU32 = AtomicU32::new(1);

/// Шаг 5: куда уходят вывод и выход сессий из фонового потока — в приложении это
/// события фронту, в тестах — список
static EVENTS: OnceLock<EventSink> = OnceLock::new();

static SESSIONS: OnceLock<Sessions> = OnceLock::new();

/// Askpass-скрипт; None — не записался, ssh спросит секрет в терминале
static ASKPASS: OnceLock<Option<PathBuf>> = OnceLock::new();

/// Переменная, из которой askpass-скрипт берёт пароль или passphrase
const ASKPASS_SECRET_ENV: &str = "CONSOLESWORK_ASKPASS_SECRET";

const ASKPASS_SCRIPT: &str = "#!/bin/sh\ncase \"$1\" in \"Bad passphrase\"*) exit 1 ;; esac\nprintf '%s\\n' \"$CONSOLESWORK_ASKPASS_SECRET\"\n";

/// Шаги 2 и 4: переменные обёртки ssh-agent — канал с ключом из хранилища, его
/// passphrase, путь к askpass. Имена совпадают с теми, что читает VAULT_LOADER
const VAULT_FIFO_ENV: &str = "CONSOLESWORK_SSH_KEY_FIFO";
const VAULT_PASSPHRASE_ENV: &str = "CONSOLESWORK_SSH_KEY_PASSPHRASE";
const VAULT_ASKPASS_ENV: &str = "CONSOLESWORK_ASKPASS";

/// Шаг 2: начало скрипта под ssh-agent, команда консоли дописывается после `exec`.
/// Ключ — в `ssh-add -` через stdin. Passphrase задана — через askpass; нет —
/// ssh-add спросит её в терминале (`never`: askpass в окружении может быть
/// настроен на пароль сервера). Секреты убираются из окружения до запуска ssh.
const VAULT_LOADER: &str = r#"if [ -n "$CONSOLESWORK_SSH_KEY_PASSPHRASE" ]; then CONSOLESWORK_ASKPASS_SECRET="$CONSOLESWORK_SSH_KEY_PASSPHRASE" SSH_ASKPASS="$CONSOLESWORK_ASKPASS" SSH_ASKPASS_REQUIRE=force DISPLAY="${DISPLAY:-dummy}" ssh-add -q - < "$CONSOLESWORK_SSH_KEY_FIFO"; else SSH_ASKPASS_REQUIRE=never ssh-add -q - < "$CONSOLESWORK_SSH_KEY_FIFO"; fi || echo "consoles.work: the SSH key from the app vault was not loaded (wrong passphrase?)" >&2
unset CONSOLESWORK_SSH_KEY_FIFO CONSOLESWORK_SSH_KEY_PASSPHRASE CONSOLESWORK_ASKPASS
exec "#;

/// Шаг 4: папка каналов с ключами внутри папки приложения; чистится при старте
const VAULT_FIFO_DIR: &str = "run";

/// Шаг 4: сколько ждём, пока обёртка откроет канал (обычно — миллисекунды), и как часто проверяем
const VAULT_FIFO_WAIT: Duration = Duration::from_secs(30);
const VAULT_FIFO_POLL: Duration = Duration::from_millis(20);

/// Файлы с секретами, которые старые версии оставляли в /tmp
const LEGACY_SECRET_PREFIXES: [&str; 4] =
    [".consoleswork_pw_", ".consoleswork_askpass_", ".devconsole_pw_", ".devconsole_askpass_"];

/// Что запускать в терминале — собирает фронт по настройкам консоли
#[derive(Debug, Default, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SpawnRequest {
    /// Пусто — шелл ОС по умолчанию
    pub shell: String,
    pub cwd: String,
    pub env_vars: HashMap<String, String>,
    pub ssh_key_path: String,
    pub ssh_passphrase: String,
    pub ssh_password: String,
    /// Ключ из хранилища приложения; задан — `ssh_key_path` не используется
    pub ssh_key_id: String,
}

type Sessions = Arc<Mutex<HashMap<u32, PtySession>>>;

type EventSink = Box<dyn Fn(PtyEvent) + Send + Sync>;

/// Шаг 5: что сессия сообщает наружу
enum PtyEvent {
    Output(PtyOutput),
    Exit(u32),
}

struct PtySession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn MasterPty + Send>,
    /// Сигнал процессу консоли, пока его ждёт поток вывода
    killer: Box<dyn ChildKiller + Send + Sync>,
}

/// Payload события pty-output
#[derive(Clone, serde::Serialize)]
struct PtyOutput {
    pty_id: u32,
    data: String,
}

// ══════════════════════════════════════════════
// Публичный API
// ══════════════════════════════════════════════

/// Вызывается один раз при старте приложения (setup в main.rs / lib.rs)
pub fn init(app_handle: AppHandle) {
    start(Box::new(move |event| {
        // Окна уже нет (приложение закрывается) — показывать вывод некому
        let _ = match event {
            PtyEvent::Output(output) => app_handle.emit("pty-output", output),
            PtyEvent::Exit(id) => app_handle.emit("pty-exit", id),
        };
    }));

    remove_legacy_secrets(Path::new("/tmp"));

    println!("PTY manager initialized");
}

pub fn spawn(req: SpawnRequest) -> Result<u32, String> {
    // 1. Ключ консоли: из хранилища — ключ и канал для него; файл с passphrase — в ssh-agent заранее.
    let vault_key = (!req.ssh_key_id.is_empty()).then(|| VaultKey::prepare(&req.ssh_key_id)).transpose()?;

    if vault_key.is_none() && !req.ssh_passphrase.is_empty() {
        add_key_to_agent(&req.ssh_key_path, &req.ssh_passphrase);
    }

    // 2. PTY и команда консоли; с ключом из хранилища — под своим ssh-agent.
    let pair = native_pty_system().openpty(INITIAL_SIZE).map_err(|e| e.to_string())?;

    let shell = if req.shell.is_empty() { default_shell() } else { req.shell };

    let mut cmd = match &vault_key {
        Some(key) => vault_agent_command(&shell, &key.fifo, &req.ssh_passphrase),
        None => shell_command(&shell),
    };

    if !req.cwd.is_empty() {
        cmd.cwd(&req.cwd);
    }

    // 3. Окружение: недостающее из локали и TERM, затем переменные консоли.
    for (key, value) in env_defaults(&req.env_vars) {
        cmd.env(key, value);
    }

    for (key, value) in &req.env_vars {
        cmd.env(key, value);
    }

    // 4. Пароль сервера — через askpass, сам пароль — в окружении ssh этой консоли.
    // DISPLAY нужен ssh на Linux; macOS его игнорирует.
    let askpass = askpass_script().filter(|_| !req.ssh_password.is_empty());

    if let Some(askpass) = askpass {
        cmd.env("SSH_ASKPASS", askpass);
        cmd.env("SSH_ASKPASS_REQUIRE", "force");
        cmd.env(ASKPASS_SECRET_ENV, &req.ssh_password);

        if !req.env_vars.contains_key("DISPLAY") {
            cmd.env("DISPLAY", "dummy");
        }
    }

    // 5. Запуск; сессия регистрируется до потока вывода, чтобы мгновенно
    // завершившийся процесс не оставил её в карте навсегда.
    // Не запустилось — канал ключа удаляется вместе с vault_key
    let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;

    if let Some(key) = vault_key {
        key.feed();
    }

    let reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let killer = child.clone_killer();

    let id = NEXT_ID.fetch_add(1, Ordering::SeqCst);

    sessions()
        .lock()
        .map_err(|e| e.to_string())?
        .insert(id, PtySession { writer, master: pair.master, killer });

    std::thread::spawn(move || forward_output(id, reader, child));

    println!("PTY session {} started: shell={}", id, shell);

    Ok(id)
}

/// Ввод пользователя → PTY
pub fn write(pty_id: u32, data: &[u8]) -> Result<(), String> {
    let mut map = sessions().lock().map_err(|e| e.to_string())?;

    let Some(session) = map.get_mut(&pty_id) else {
        return Err(not_found(pty_id));
    };

    session.writer.write_all(data).map_err(|e| e.to_string())
}

pub fn resize(pty_id: u32, cols: u16, rows: u16) -> Result<(), String> {
    let map = sessions().lock().map_err(|e| e.to_string())?;

    let Some(session) = map.get(&pty_id) else {
        return Err(not_found(pty_id));
    };

    session
        .master
        .resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())
}

/// Закрыть сессию: обрыв терминала для её процессов, затем master освобождается
pub fn kill(pty_id: u32) -> Result<(), String> {
    let removed = sessions().lock().map_err(|e| e.to_string())?.remove(&pty_id);

    let Some(mut session) = removed else {
        return Err(not_found(pty_id));
    };

    hang_up(&mut session);

    println!("PTY session {} killed", pty_id);

    Ok(())
}

// ══════════════════════════════════════════════
// Детали
// ══════════════════════════════════════════════

/// При старте (и в тестах — со своим приёмником): сессии, askpass-скрипт, уборка каналов
fn start(events: EventSink) {
    if EVENTS.set(events).is_err() || SESSIONS.set(Arc::new(Mutex::new(HashMap::new()))).is_err() {
        panic!("PTY manager already initialized");
    }

    ASKPASS.get_or_init(|| write_askpass_script(&crate::db::app_dir().join("askpass.sh")));

    // Каналы ключей от прошлого запуска (приложение упало) — пустые, но не нужны
    let _ = std::fs::remove_dir_all(crate::db::app_dir().join(VAULT_FIFO_DIR));
}

/// Шаг 1: добавить ключ в ssh-agent; не вышло — ssh спросит passphrase сам
fn add_key_to_agent(key_path: &str, passphrase: &str) {
    let Some(askpass) = askpass_script() else { return };

    if key_path.is_empty() {
        return;
    }

    // Результат не важен: при неудаче ssh просто спросит passphrase в терминале
    let _ = std::process::Command::new("ssh-add")
        .arg(key_path)
        .env("SSH_ASKPASS", askpass)
        .env("SSH_ASKPASS_REQUIRE", "force")
        .env(ASKPASS_SECRET_ENV, passphrase)
        .env("DISPLAY", "dummy") // нужно для Linux; macOS игнорирует
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status();
}

/// Шаги 1 и 4: askpass-скрипт, если он записался при старте
fn askpass_script() -> Option<&'static Path> {
    ASKPASS.get()?.as_deref()
}

/// При старте: askpass-скрипт без секрета. Пересоздаётся каждый раз, сразу с
/// правами 700 — чужой или подменённый файл не используется. None — не вышло.
fn write_askpass_script(path: &Path) -> Option<PathBuf> {
    let _ = std::fs::remove_file(path);

    let mut file = create_owner_only(path).ok()?;

    file.write_all(ASKPASS_SCRIPT.as_bytes()).ok()?;

    Some(path.to_path_buf())
}

#[cfg(unix)]
fn create_owner_only(path: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;

    std::fs::OpenOptions::new().write(true).create_new(true).mode(0o700).open(path)
}

#[cfg(not(unix))]
fn create_owner_only(path: &Path) -> std::io::Result<std::fs::File> {
    std::fs::OpenOptions::new().write(true).create_new(true).open(path)
}

/// При старте: удалить askpass-файлы с паролями, оставшиеся от старых версий.
/// Чужие файлы в /tmp удалить нельзя (sticky bit) — ошибка не важна.
fn remove_legacy_secrets(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };

    for entry in entries.flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();

        if LEGACY_SECRET_PREFIXES.iter().any(|p| name.starts_with(p)) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Шаг 2: шелл ОС, если у консоли и проекта свой не задан
fn default_shell() -> String {
    match std::env::consts::OS {
        "windows" => "powershell.exe".to_string(),
        "macos"   => "/bin/zsh".to_string(),
        _         => std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string()),
    }
}

/// Шаг 2: команда с пробелами («ssh -i key user@host») — через sh -c, чтобы разобрались аргументы
fn shell_command(shell: &str) -> CommandBuilder {
    if !shell.contains(' ') {
        return CommandBuilder::new(shell);
    }

    let mut cmd = CommandBuilder::new("sh");

    cmd.args(["-c", shell]);

    cmd
}

/// Шаги 2 и 4: команда консоли под собственным ssh-agent — он завершится вместе
/// с ней. Ключ обёртка читает из канала; passphrase — через askpass, если он есть.
fn vault_agent_command(shell: &str, fifo: &Path, passphrase: &str) -> CommandBuilder {
    let mut cmd = CommandBuilder::new("ssh-agent");

    cmd.args(["sh", "-c", &format!("{VAULT_LOADER}{shell}")]);

    cmd.env(VAULT_FIFO_ENV, fifo);

    if let Some(askpass) = askpass_script().filter(|_| !passphrase.is_empty()) {
        cmd.env(VAULT_ASKPASS_ENV, askpass);
        cmd.env(VAULT_PASSPHRASE_ENV, passphrase);
    }

    cmd
}

/// Шаги 1, 4 и 5: ключ из хранилища и одноразовый канал, через который его
/// прочитает ssh-add в обёртке. Канал удаляется, когда значение уходит из
/// памяти: ключ записан, запуск не состоялся или обёртка не открыла канал.
struct VaultKey {
    key: String,
    fifo: PathBuf,
}

impl VaultKey {
    /// Шаг 1: ключ из базы и пустой канал для него. На Windows ssh-agent — служба,
    /// запускать его на сессию нельзя
    fn prepare(id: &str) -> Result<Self, String> {
        if !cfg!(unix) {
            return Err("vaultUnsupported".into());
        }

        let key = crate::ssh_vault::launch_key(id)?;

        let fifo = make_fifo(&crate::db::app_dir().join(VAULT_FIFO_DIR))?;

        Ok(Self { key, fifo })
    }

    /// Шаг 5: в фоне дождаться, пока обёртка откроет канал, записать ключ, удалить канал
    fn feed(self) {
        std::thread::spawn(move || {
            // Не дождались или запись оборвалась — ssh-add сообщит в терминале, что ключ не загружен
            let _ = write_to_fifo(&self.fifo, self.key.as_bytes(), VAULT_FIFO_WAIT);
        });
    }
}

impl Drop for VaultKey {
    fn drop(&mut self) {
        // Канала уже нет — не страшно; данных в нём нет в любом случае
        let _ = std::fs::remove_file(&self.fifo);
    }
}

/// Шаг 1: новый именованный канал с правами 600 в папке с правами 700
#[cfg(unix)]
fn make_fifo(dir: &Path) -> Result<PathBuf, String> {
    use std::os::unix::ffi::OsStrExt;

    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;

    crate::ssh_keys::set_mode(dir, 0o700)?;

    let path = dir.join(format!("{}.key", uuid::Uuid::new_v4()));

    let c_path = std::ffi::CString::new(path.as_os_str().as_bytes()).map_err(|e| e.to_string())?;

    // SAFETY: c_path — валидная C-строка, живёт до конца вызова
    if unsafe { libc::mkfifo(c_path.as_ptr(), 0o600) } != 0 {
        return Err(std::io::Error::last_os_error().to_string());
    }

    Ok(path)
}

#[cfg(not(unix))]
fn make_fifo(_dir: &Path) -> Result<PathBuf, String> {
    Err("vaultUnsupported".into())
}

/// Шаг 5: открыть канал на запись, когда его откроет читатель (до `wait`), и записать данные.
/// Открытие без блокировки — иначе поток навсегда зависнет, если читатель так и не придёт.
#[cfg(unix)]
fn write_to_fifo(path: &Path, data: &[u8], wait: Duration) -> std::io::Result<()> {
    use std::os::unix::fs::OpenOptionsExt;
    use std::os::unix::io::AsRawFd;

    let deadline = Instant::now() + wait;

    let mut file = loop {
        let opened = std::fs::OpenOptions::new().write(true).custom_flags(libc::O_NONBLOCK).open(path);

        match opened {
            // Читателя ещё нет
            Err(e) if e.raw_os_error() == Some(libc::ENXIO) && Instant::now() < deadline => std::thread::sleep(VAULT_FIFO_POLL),
            other => break other?,
        }
    };

    // Дальше — обычная блокирующая запись: большой ключ может не влезть в буфер канала разом
    // SAFETY: fd открыт и принадлежит file
    unsafe {
        let fd = file.as_raw_fd();

        libc::fcntl(fd, libc::F_SETFL, libc::fcntl(fd, libc::F_GETFL) & !libc::O_NONBLOCK);
    }

    file.write_all(data)
}

#[cfg(not(unix))]
fn write_to_fifo(_path: &Path, _data: &[u8], _wait: Duration) -> std::io::Result<()> {
    Ok(())
}

/// Шаг 3: LANG, LC_CTYPE и TERM, которых нет в переменных консоли.
/// LANG из системы берём, только если он сам UTF-8: при LANG=C/POSIX/en_US
/// утилиты (ls, git, mc) выводят '?' вместо не-ASCII.
fn env_defaults(env_vars: &HashMap<String, String>) -> Vec<(&'static str, String)> {
    let system_utf8_lang = std::env::var("LANG").ok().filter(|v| {
        let v = v.to_ascii_lowercase();

        v.contains("utf-8") || v.contains("utf8")
    });

    let defaults = [
        ("LANG", system_utf8_lang.unwrap_or_else(|| "en_US.UTF-8".to_string())),
        ("LC_CTYPE", std::env::var("LC_CTYPE").unwrap_or_else(|_| "UTF-8".to_string())),
        ("TERM", "xterm-256color".to_string()),
    ];

    defaults.into_iter().filter(|(key, _)| !env_vars.contains_key(*key)).collect()
}

/// Шаг 5: пересылать вывод на фронт, пока процесс жив; затем убрать сессию, сообщить о выходе и забрать процесс
fn forward_output(id: u32, mut reader: Box<dyn Read + Send>, mut child: Box<dyn portable_pty::Child + Send + Sync>) {
    let events = EVENTS.get().expect("PTY manager not initialized");

    let emit = |data: String| events(PtyEvent::Output(PtyOutput { pty_id: id, data }));

    let mut buf = [0u8; READ_CHUNK];

    // Незавершённый UTF-8-хвост, перенесённый с предыдущего чтения
    let mut pending: Vec<u8> = Vec::with_capacity(READ_CHUNK + 4);

    loop {
        let n = match reader.read(&mut buf) {
            Ok(0) | Err(_) => break, // PTY закрыт
            Ok(n) => n,
        };

        pending.extend_from_slice(&buf[..n]);

        let data = drain_utf8(&mut pending);

        if !data.is_empty() {
            emit(data);
        }
    }

    // Хвост, который так и не дождался продолжения, — отдаём как есть
    if !pending.is_empty() {
        emit(String::from_utf8_lossy(&pending).into_owned());
    }

    if let Ok(mut map) = sessions().lock() {
        map.remove(&id);
    }

    events(PtyEvent::Exit(id));

    // PTY закрыт — процесс завершился или получил SIGHUP; забираем его, иначе он
    // остаётся зомби до выхода из приложения, а ssh-agent сессии (ключ из
    // хранилища) завершается, только когда его родителя больше нет. Код выхода не нужен
    let _ = child.wait();
}

/// kill: SIGHUP группе процессов на переднем плане терминала и шеллу консоли —
/// то, что сделало бы ядро при обрыве терминала. Процесс уже завершился — не страшно
#[cfg(unix)]
fn hang_up(session: &mut PtySession) {
    if let Some(group) = session.master.process_group_leader().filter(|g| *g > 0) {
        // SAFETY: только отправка сигнала группе, без доступа к памяти
        unsafe { libc::kill(-group, libc::SIGHUP) };
    }

    let _ = session.killer.kill();
}

/// kill: на Windows процесс консоли завершается сразу
#[cfg(not(unix))]
fn hang_up(session: &mut PtySession) {
    let _ = session.killer.kill();
}

/// Шаг 5: достаёт из буфера всё, что уже является валидным UTF-8, оставляя
/// незавершённый хвост (макс. 3 байта) до следующего чтения.
///
/// Без этого многобайтовый символ, разрезанный границей чтения PTY,
/// превращался бы в `U+FFFD` (`�`) — те самые «вопросики» в выводе.
fn drain_utf8(pending: &mut Vec<u8>) -> String {
    let mut out = String::new();

    loop {
        let err = match std::str::from_utf8(pending) {
            Ok(s) => {
                out.push_str(s);
                pending.clear();
                return out;
            }
            Err(e) => e,
        };

        let valid = err.valid_up_to();

        // SAFETY: from_utf8 подтвердил валидность префикса [..valid]
        out.push_str(unsafe { std::str::from_utf8_unchecked(&pending[..valid]) });

        // Последовательность оборвана концом буфера — ждём продолжения
        let Some(bad_len) = err.error_len() else {
            pending.drain(..valid);
            return out;
        };

        // Действительно битые байты (не UTF-8 вообще) — заменяем и идём дальше
        out.push('\u{FFFD}');
        pending.drain(..valid + bad_len);
    }
}

fn not_found(pty_id: u32) -> String {
    format!("PTY session {} not found", pty_id)
}

fn sessions() -> &'static Sessions {
    SESSIONS.get().expect("PTY manager not initialized")
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drain_utf8_keeps_cut_char_for_next_read() {
        let bytes = "ая".as_bytes();
        let mut pending = bytes[..3].to_vec(); // «а» + первый байт «я»

        assert_eq!(drain_utf8(&mut pending), "а");
        assert_eq!(pending, bytes[2..3]);

        pending.extend_from_slice(&bytes[3..]);

        assert_eq!(drain_utf8(&mut pending), "я");
        assert!(pending.is_empty());
    }

    #[test]
    fn drain_utf8_replaces_broken_bytes() {
        let mut pending = vec![b'a', 0xFF, b'b'];

        assert_eq!(drain_utf8(&mut pending), "a\u{FFFD}b");
        assert!(pending.is_empty());
    }

    #[test]
    fn env_defaults_skip_console_overrides() {
        let mut env = HashMap::new();

        env.insert("TERM".to_string(), "vt100".to_string());

        let keys: Vec<&str> = env_defaults(&env).into_iter().map(|(k, _)| k).collect();

        assert_eq!(keys, ["LANG", "LC_CTYPE"]);
    }

    /// Пустая папка для теста в системном temp
    fn test_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("consoleswork_test_{}_{}", name, std::process::id()));

        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        dir
    }

    #[cfg(unix)]
    #[test]
    fn askpass_script_prints_secret_from_env_as_is() {
        use std::os::unix::fs::PermissionsExt;

        let dir = test_dir("askpass");
        let path = dir.join("askpass.sh");

        // Повторная запись поверх старого файла — тоже работает
        std::fs::write(&path, "old").unwrap();

        let script = write_askpass_script(&path).unwrap();

        let mode = std::fs::metadata(&script).unwrap().permissions().mode() & 0o777;

        assert_eq!(mode, 0o700);

        let secret = r#"p'a"s $HOME `id` \n"#;

        let out = std::process::Command::new(&script)
            .arg("user@host's password:")
            .env(ASKPASS_SECRET_ENV, secret)
            .output()
            .unwrap();

        assert_eq!(String::from_utf8(out.stdout).unwrap(), format!("{secret}\n"));

        // Повтор после неверной passphrase — отказ, а не та же строка снова
        let retry = std::process::Command::new(&script)
            .arg("Bad passphrase, try again for (stdin):")
            .env(ASKPASS_SECRET_ENV, secret)
            .output()
            .unwrap();

        assert!(!retry.status.success());
        assert!(retry.stdout.is_empty());

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Запустить VAULT_LOADER под ssh-agent, как это делает spawn, с `ssh-add -l` вместо ssh;
    /// ключ — через канал. None — ssh-agent в системе нет, проверять нечем.
    #[cfg(unix)]
    fn run_vault_loader(dir: &Path, key: &str, passphrase: &str, askpass: &Path) -> Option<std::process::Output> {
        let vault = VaultKey { key: key.to_string(), fifo: make_fifo(&dir.join("run")).unwrap() };

        let built = vault_agent_command("ssh-add -l", &vault.fifo, "");

        let argv = built.get_argv();

        // Глобальный askpass в тестах не записан — передаём свой
        let mut cmd = std::process::Command::new(&argv[0]);

        cmd.args(&argv[1..])
            .envs(built.iter_extra_env_as_str())
            .env(VAULT_ASKPASS_ENV, askpass)
            .env(VAULT_PASSPHRASE_ENV, passphrase)
            .env_remove("SSH_AUTH_SOCK")
            .stdin(std::process::Stdio::null());

        let fifo = vault.fifo.clone();

        let child = cmd.stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).spawn().ok()?;

        vault.feed();

        let out = child.wait_with_output().ok()?;

        // Ключ прочитан — канала больше нет
        std::thread::sleep(Duration::from_millis(100));

        assert!(!fifo.exists());

        Some(out)
    }

    #[cfg(unix)]
    #[test]
    fn vault_loader_adds_key_to_session_agent_and_gives_up_on_wrong_passphrase() {
        use ssh_key::{Algorithm, LineEnding, PrivateKey};

        let dir = test_dir("vault");
        let askpass = write_askpass_script(&dir.join("askpass.sh")).unwrap();

        let mut rng = rand::rngs::OsRng;

        let key = PrivateKey::random(&mut rng, Algorithm::Ed25519).unwrap();
        let encrypted = key.encrypt(&mut rng, "right pass").unwrap();
        let text = encrypted.to_openssh(LineEnding::LF).unwrap().to_string();

        // Верная passphrase — в агенте сессии ровно этот ключ
        let Some(ok) = run_vault_loader(&dir, &text, "right pass", &askpass) else { return };

        let listed = String::from_utf8_lossy(&ok.stdout).into_owned();

        assert!(listed.contains(&key.public_key().fingerprint(Default::default()).to_string()), "{listed}");

        // Неверная — сообщение и пустой агент, без бесконечного переспрашивания
        let bad = run_vault_loader(&dir, &text, "wrong", &askpass).unwrap();

        assert!(String::from_utf8_lossy(&bad.stderr).contains("was not loaded"));
        assert!(!String::from_utf8_lossy(&bad.stdout).contains("ED25519"));

        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Никто не открыл канал — запись сдаётся по таймауту, канал удаляется
    #[cfg(unix)]
    #[test]
    fn fifo_without_reader_times_out_and_is_removed() {
        let dir = test_dir("fifo");

        let vault = VaultKey { key: "k".into(), fifo: make_fifo(&dir).unwrap() };

        let err = write_to_fifo(&vault.fifo, b"k", Duration::from_millis(100)).unwrap_err();

        assert_eq!(err.raw_os_error(), Some(libc::ENXIO));

        let fifo = vault.fifo.clone();

        drop(vault);

        assert!(!fifo.exists());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_secrets_removed_others_kept() {
        let dir = test_dir("legacy");

        for name in [".consoleswork_pw_535", ".consoleswork_askpass_12", ".devconsole_pw_7", "other.txt"] {
            std::fs::write(dir.join(name), "x").unwrap();
        }

        remove_legacy_secrets(&dir);

        let left: Vec<String> = std::fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();

        assert_eq!(left, ["other.txt"]);

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn shell_with_args_goes_through_sh() {
        let argv = shell_command("ssh user@host").get_argv().clone();

        assert_eq!(argv, ["sh", "-c", "ssh user@host"]);
    }

    // ── P0: секреты при запуске, ключ хранилища (docs/TESTING.md, R-PTY-*) ──

    use std::sync::Once;

    /// События всех сессий тестов: (id сессии, вывод); выход — `None`
    static EVENT_LOG: Mutex<Vec<(u32, Option<String>)>> = Mutex::new(Vec::new());

    /// PTY-менеджер с приёмником-списком; папка данных — тестовая
    fn started() {
        static START: Once = Once::new();

        START.call_once(|| {
            crate::db::testing::data_dir();

            start(Box::new(|event| {
                let entry = match event {
                    PtyEvent::Output(o) => (o.pty_id, Some(o.data)),
                    PtyEvent::Exit(id) => (id, None),
                };

                EVENT_LOG.lock().unwrap_or_else(|e| e.into_inner()).push(entry);
            }));
        });
    }

    /// Весь вывод сессии и завершилась ли она — ждём выхода не дольше `wait`
    fn run_to_exit(id: u32, wait: Duration) -> (String, bool) {
        let deadline = Instant::now() + wait;

        loop {
            let (output, exited) = {
                let log = EVENT_LOG.lock().unwrap_or_else(|e| e.into_inner());

                let mine: Vec<&Option<String>> = log.iter().filter(|(i, _)| *i == id).map(|(_, e)| e).collect();

                (mine.iter().filter_map(|e| e.as_deref()).collect::<String>(), mine.iter().any(|e| e.is_none()))
            };

            if exited || Instant::now() > deadline {
                return (output, exited);
            }

            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn request(shell: &str) -> SpawnRequest {
        SpawnRequest { shell: shell.into(), ..Default::default() }
    }

    /// Основа остальных тестов: команда отработала, вывод пришёл, сессия убрана
    #[cfg(unix)]
    #[test]
    fn spawn_forwards_output_and_exit() {
        started();

        let id = spawn(request("printf 'привет\\n'")).unwrap();

        let (output, exited) = run_to_exit(id, Duration::from_secs(10));

        assert!(exited);
        assert!(output.contains("привет"), "{output:?}");
        assert!(write(id, b"x").is_err());
    }

    /// R-PTY-12: пароль сервера — через askpass и env только этого процесса
    #[cfg(unix)]
    #[test]
    fn password_goes_to_askpass_env() {
        started();

        let with = spawn(SpawnRequest { ssh_password: "pw-SECRET".into(), ..request("env") }).unwrap();

        let (env, _) = run_to_exit(with, Duration::from_secs(10));

        let askpass = askpass_script().expect("askpass записан при старте");

        assert!(env.contains("SSH_ASKPASS_REQUIRE=force"), "{env}");
        assert!(env.contains(&format!("SSH_ASKPASS={}", askpass.display())));
        assert!(env.contains("CONSOLESWORK_ASKPASS_SECRET=pw-SECRET"));
        assert!(env.contains("TERM=xterm-256color"));

        // DISPLAY консоли не перетирается
        let own_display = SpawnRequest {
            ssh_password: "pw".into(),
            env_vars: HashMap::from([("DISPLAY".to_string(), ":7".to_string())]),
            ..request("env")
        };

        let (env, _) = run_to_exit(spawn(own_display).unwrap(), Duration::from_secs(10));

        assert!(env.contains("DISPLAY=:7"));
        assert!(!env.contains("DISPLAY=dummy"));

        // Без пароля секрета в окружении нет
        let (env, _) = run_to_exit(spawn(request("env")).unwrap(), Duration::from_secs(10));

        assert!(!env.contains("CONSOLESWORK_ASKPASS_SECRET"));
    }

    /// R-PTY-13: пароль не виден в аргументах процессов (`ps`)
    #[cfg(unix)]
    #[test]
    fn password_is_not_in_process_arguments() {
        started();

        let secret = format!("ARGV-SECRET-{}", uuid::Uuid::new_v4());

        let id = spawn(SpawnRequest { ssh_password: secret.clone(), ..request("sleep 5") }).unwrap();

        std::thread::sleep(Duration::from_millis(300));

        let ps = std::process::Command::new("ps").args(["axww", "-o", "args="]).output().unwrap();

        kill(id).unwrap();

        let all_args = String::from_utf8_lossy(&ps.stdout);

        assert!(all_args.contains("sleep 5"), "ps не увидел процесс консоли");
        assert!(!all_args.contains(&secret));
    }

    /// R-PTY-13: ключ хранилища не попадает ни в аргументы, ни в окружение обёртки
    #[cfg(unix)]
    #[test]
    fn vault_key_is_not_in_arguments_or_environment() {
        let key = "-----BEGIN OPENSSH PRIVATE KEY-----\nVAULT-KEY-BODY\n-----END OPENSSH PRIVATE KEY-----\n";

        started();

        let cmd = vault_agent_command("ssh -i /k.pub host", Path::new("/run/x.key"), "PP-SECRET-42");

        let argv: Vec<String> = cmd.get_argv().iter().map(|a| a.to_string_lossy().into_owned()).collect();

        let env: Vec<String> = cmd.iter_extra_env_as_str().map(|(k, v)| format!("{k}={v}")).collect();

        assert!(!argv.join(" ").contains("VAULT-KEY-BODY") && !argv.join(" ").contains(key));
        assert!(env.iter().all(|e| !e.contains("VAULT-KEY-BODY")));
        assert!(env.contains(&format!("{VAULT_FIFO_ENV}=/run/x.key")));
        // passphrase — в окружении обёртки (оттуда её берёт askpass), не в аргументах
        assert!(!argv.join(" ").contains("PP-SECRET-42"));
        assert!(env.contains(&format!("{VAULT_PASSPHRASE_ENV}=PP-SECRET-42")));
    }

    /// R-PTY-19: ключа нет — ошибка до запуска, канал не создаётся
    #[cfg(unix)]
    #[test]
    fn unknown_vault_key_fails_before_launch() {
        let _db = crate::db::testing::fresh_db();

        started();

        let run_dir = crate::db::app_dir().join(VAULT_FIFO_DIR);

        let before = std::fs::read_dir(&run_dir).map(|d| d.count()).unwrap_or(0);

        let err = spawn(SpawnRequest { ssh_key_id: "no-such-key".into(), ..request("true") }).err();

        assert_eq!(err.as_deref(), Some("keyNotFound"));

        assert_eq!(std::fs::read_dir(&run_dir).map(|d| d.count()).unwrap_or(0), before);
    }

    /// Канал ключа — 600, его папка — 700
    #[cfg(unix)]
    #[test]
    fn vault_fifo_is_owner_only() {
        use std::os::unix::fs::{FileTypeExt, PermissionsExt};

        let dir = test_dir("fifo-mode").join("run");

        let fifo = make_fifo(&dir).unwrap();

        let meta = std::fs::metadata(&fifo).unwrap();

        assert!(meta.file_type().is_fifo());
        assert_eq!(meta.permissions().mode() & 0o777, 0o600);
        assert_eq!(std::fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o700);

        let _ = std::fs::remove_dir_all(dir.parent().unwrap());
    }

    // ── P1/P2: жизнь сессии, окружение, UTF-8 (docs/TESTING.md) ──

    /// Ждать, пока в выводе сессии появится `needle`; вернуть вывод
    fn wait_output(id: u32, needle: &str) -> String {
        let deadline = Instant::now() + Duration::from_secs(10);

        loop {
            let output: String = EVENT_LOG
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .iter()
                .filter(|(i, _)| *i == id)
                .filter_map(|(_, e)| e.clone())
                .collect();

            if output.contains(needle) || Instant::now() > deadline {
                return output;
            }

            std::thread::sleep(Duration::from_millis(20));
        }
    }

    /// R-PTY-11
    #[test]
    fn env_defaults_give_utf8_locale_and_terminal_type() {
        let defaults: HashMap<&str, String> = env_defaults(&HashMap::new()).into_iter().collect();

        let system = std::env::var("LANG").unwrap_or_default();

        let expected = if system.to_lowercase().contains("utf-8") || system.to_lowercase().contains("utf8") { system } else { "en_US.UTF-8".into() };

        assert_eq!(defaults["LANG"], expected);
        assert_eq!(defaults["TERM"], "xterm-256color");
        assert!(defaults.contains_key("LC_CTYPE"));
    }

    /// R-PTY-15: ввод доходит до программы, размер окна меняется
    #[cfg(unix)]
    #[test]
    fn write_and_resize_reach_the_program() {
        started();

        let id = spawn(request("sh")).unwrap();

        resize(id, 100, 40).unwrap();

        write(id, b"stty size; echo typed-$((40+2))\n").unwrap();

        let output = wait_output(id, "typed-42");

        assert!(output.contains("40 100"), "{output:?}");
        assert!(output.contains("typed-42"));

        write(id, b"exit\n").unwrap();

        assert!(run_to_exit(id, Duration::from_secs(10)).1);
    }

    /// R-PTY-16: закрытие вкладки завершает и забирает процесс, даже если он не читает
    /// ввод (`tail -f`, `htop`): EOF при закрытии writer ему ничего не говорит
    #[cfg(unix)]
    #[test]
    fn kill_ends_and_reaps_the_process() {
        started();

        // Программа вместо шелла; шелл, ждущий программу на переднем плане
        for command in ["sh -c 'echo pid=$$; exec sleep 30'", "sh -c 'echo pid=$$; sleep 30; echo after'"] {
            let id = spawn(request(command)).unwrap();

            let output = wait_output(id, "pid=");

            let pid: String = output.split("pid=").nth(1).unwrap().chars().take_while(char::is_ascii_digit).collect();

            kill(id).unwrap();

            assert!(run_to_exit(id, Duration::from_secs(5)).1, "{command}: нет события о выходе");

            // Забранный процесс исчезает из таблицы; зомби остался бы со статусом Z
            std::thread::sleep(Duration::from_millis(200));

            let ps = std::process::Command::new("ps").args(["-o", "stat=", "-p", &pid]).output().unwrap();

            assert_eq!(String::from_utf8_lossy(&ps.stdout).trim(), "", "{command}: процесс {pid} жив или не забран");

            assert!(kill(id).is_err());
            assert!(write(id, b"x").is_err());
            assert!(resize(id, 80, 24).is_err());
        }
    }

    /// R-PTY-17: папка и переменные консоли; её LANG важнее умолчания
    #[cfg(unix)]
    #[test]
    fn cwd_and_console_env_reach_the_process() {
        started();

        let dir = crate::db::testing::temp_dir("pty-cwd").canonicalize().unwrap();

        let req = SpawnRequest {
            cwd: dir.to_string_lossy().into_owned(),
            env_vars: HashMap::from([("FOO".to_string(), "bar baz".to_string()), ("LANG".to_string(), "C.UTF-8".to_string())]),
            ..request("sh -c 'pwd -P; echo \"foo=$FOO\"; echo \"lang=$LANG\"'")
        };

        let (output, _) = run_to_exit(spawn(req).unwrap(), Duration::from_secs(10));

        assert!(output.contains(&dir.to_string_lossy().into_owned()), "{output:?}");
        assert!(output.contains("foo=bar baz"));
        assert!(output.contains("lang=C.UTF-8"));
    }

    /// R-PTY-18
    #[cfg(unix)]
    #[test]
    fn instant_exit_leaves_no_session() {
        started();

        let id = spawn(request("true")).unwrap();

        assert!(run_to_exit(id, Duration::from_secs(10)).1);

        assert!(write(id, b"x").is_err());
    }

    /// R-PTY-20
    #[test]
    fn default_shell_per_os() {
        let shell = default_shell();

        match std::env::consts::OS {
            "macos" => assert_eq!(shell, "/bin/zsh"),
            "windows" => assert_eq!(shell, "powershell.exe"),
            _ => assert_eq!(shell, std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".into())),
        }
    }

    /// R-PTY-21: текст, порезанный на куски в любом месте, собирается без «вопросиков»
    #[test]
    fn utf8_survives_any_chunk_boundary() {
        let text = "привет 🚀 мир ✓ 中文 a";

        let bytes = text.as_bytes();

        for cut1 in 1..bytes.len() {
            for cut2 in cut1..bytes.len() {
                let mut pending = Vec::new();
                let mut out = String::new();

                for chunk in [&bytes[..cut1], &bytes[cut1..cut2], &bytes[cut2..]] {
                    pending.extend_from_slice(chunk);

                    out.push_str(&drain_utf8(&mut pending));
                }

                assert_eq!(out, text, "разрез {cut1}/{cut2}");
            }
        }
    }
}
