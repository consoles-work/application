// ══════════════════════════════════════════════════════════════════
// ssh_vault.rs — SSH-ключи в зашифрованной базе приложения
// ══════════════════════════════════════════════════════════════════
//
// Хранилище ключей: ключ импортируется из файла в зашифрованную базу, и
// консоль ссылается на него вместо пути к файлу. Вызывается формой консоли и
// окном «SSH-ключи», терминалом при запуске консоли и экспортом .dchub.
// Приватный ключ из бэкенда на фронт не уходит.
//
// import_file — ключ из файла в хранилище:
//  1. Читаем приватный ключ (выбрали .pub — берём его пару). Исходы: не ключ;
//     формат PuTTY — ssh-add его не понимает, нужна конвертация.
//  2. Публичная часть: по ней ssh выбирает из агента именно этот ключ. Берём
//     из заголовка OpenSSH (там она не шифруется; .pub той же пары — ради
//     комментария), иначе из .pub рядом, иначе через ssh-keygen (PEM без
//     passphrase). Не нашли — отказ с подсказкой.
//  3. Тот же ключ (отпечаток) уже в хранилище — возвращаем его, дубля нет.
//  4. Записываем; имя — имя файла. Исходный файл не трогаем.
//
// launch_key — для запуска консоли: текст ключа (терминал передаёт его в
// ssh-agent своей сессии, см. pty_manager) и файл публичного ключа для `-i`,
// который пишется перед каждым запуском. На диск попадает только публичная часть.
//
// rename — новое имя ключа (пустое — отказ).
// save_to_file — обратно в файл по кнопке: приватный с правами 600 и .pub рядом.
// delete — ключ удаляется, консоли с ним остаются без ключа.
//
// Экспорт/импорт .dchub: в файл — все ключи как есть. Из файла: дубль по
// отпечатку не записывается — консоли ссылаются на уже имеющийся ключ; id
// сохраняется, если свободен, — консоли, импортированные из того же файла
// позже, найдут свой ключ. Итог — карта «id в файле → id в базе».

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::ssh_keys::{self, SshKeyFile};

// Коды ошибок — фронт переводит их (sshVault.err.<код>), неизвестный показывает как есть
const ERR_UNREADABLE: &str = "keyUnreadable";
const ERR_NOT_PRIVATE: &str = "notPrivateKey";
const ERR_PUTTY: &str = "puttyKey";
const ERR_NO_PUBLIC: &str = "noPublicKey";
const ERR_NOT_FOUND: &str = "keyNotFound";
const ERR_EMPTY_NAME: &str = "emptyName";

/// Папка публичных ключей для `-i` (внутри папки приложения)
const PUB_DIR: &str = "ssh-keys";

// ── Типы ──

/// Запись хранилища. Поля snake_case — это и формат .dchub: не переименовывать
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SshKeyRecord {
    pub id: String,
    pub name: String,
    pub private_key: String,
    /// Строка публичного ключа OpenSSH: `<алгоритм> <base64> [комментарий]`
    pub public_key: String,
    pub created_at: String,
}

/// Ключ хранилища для фронта, без приватной части — зеркало `StoredSshKey` в src/types/index.ts
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredSshKey {
    pub id: String,
    pub name: String,
    pub created_at: String,
    /// Публичный ключ для `-i` в ssh-команде консоли; файл пишется при запуске консоли
    pub public_key_path: String,
    pub key_type: String,
    pub bits: u32,
    pub fingerprint: String,
    pub comment: String,
    pub public_key: String,
    /// Зашифрован ли ключ passphrase; None — формат не распознан
    pub encrypted: Option<bool>,
    pub private_format: String,
    pub randomart: String,
}

/// Итог импорта ключей из .dchub
#[derive(Debug, Default)]
pub struct ImportedKeys {
    /// id ключа в файле → id в базе (новый или уже имевшийся с тем же отпечатком)
    pub id_map: HashMap<String, String>,
    pub added: usize,
    pub existing: usize,
}

// ══════════════════════════════════════════════
// Сценарии
// ══════════════════════════════════════════════

pub fn list() -> Result<Vec<StoredSshKey>, String> {
    Ok(crate::db::load_ssh_keys()?.iter().map(describe).collect())
}

pub fn import_file(path: &str) -> Result<StoredSshKey, String> {
    // 1. Приватный ключ.
    let private = ssh_keys::private_of(&ssh_keys::expand_path(path));

    let text = ssh_keys::read_small(&private).ok_or(ERR_UNREADABLE)?;

    let (format, _) = ssh_keys::private_info(&text).ok_or(ERR_NOT_PRIVATE)?;

    if format == "unknown" {
        return Err(ERR_PUTTY.into());
    }

    // 2. Публичная часть.
    let public_key = public_part(&private, &text).ok_or(ERR_NO_PUBLIC)?;

    // 3. Уже в хранилище.
    let fingerprint = fingerprint_of(&public_key);

    let existing = crate::db::load_ssh_keys()?.into_iter().find(|r| fingerprint_of(&r.public_key) == fingerprint);

    if let Some(record) = existing {
        return Ok(describe(&record));
    }

    // 4. Запись.
    let record = SshKeyRecord {
        id: uuid::Uuid::new_v4().to_string(),
        name: private.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        private_key: text,
        public_key,
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    crate::db::insert_ssh_key(&record)?;

    println!("SSH key imported into the vault: {}", record.name);

    Ok(describe(&record))
}

/// Пустое имя — отказ: в списках ключ стал бы безымянным
pub fn rename(id: &str, name: &str) -> Result<(), String> {
    let name = name.trim();

    if name.is_empty() {
        return Err(ERR_EMPTY_NAME.into());
    }

    crate::db::rename_ssh_key(id, name)
}

pub fn delete(id: &str) -> Result<(), String> {
    crate::db::delete_ssh_key(id)?;

    // Публичный ключ не секрет: не удалился — не страшно, следующий запуск его не использует
    let _ = std::fs::remove_file(public_key_path(id));

    Ok(())
}

pub fn save_to_file(id: &str, path: &str) -> Result<(), String> {
    let record = crate::db::get_ssh_key(id)?.ok_or(ERR_NOT_FOUND)?;

    let private = PathBuf::from(path);

    write_private(&private, &with_newline(&record.private_key))?;

    std::fs::write(ssh_keys::with_suffix(&private, ".pub"), with_newline(&record.public_key)).map_err(|e| e.to_string())
}

/// Для запуска консоли: текст приватного ключа; файл публичного ключа для `-i` записан
pub fn launch_key(id: &str) -> Result<String, String> {
    let record = crate::db::get_ssh_key(id)?.ok_or(ERR_NOT_FOUND)?;

    let path = public_key_path(id);

    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }

    std::fs::write(&path, with_newline(&record.public_key)).map_err(|e| e.to_string())?;

    Ok(record.private_key)
}

/// Экспорт .dchub: все ключи как есть
pub fn records() -> Result<Vec<SshKeyRecord>, String> {
    crate::db::load_ssh_keys()
}

/// Импорт .dchub: записать новые ключи, дубли — ссылкой на имеющиеся
pub fn import_records(incoming: Vec<SshKeyRecord>) -> Result<ImportedKeys, String> {
    let (to_insert, result) = merge_records(&crate::db::load_ssh_keys()?, incoming);

    for record in &to_insert {
        crate::db::insert_ssh_key(record)?;
    }

    Ok(result)
}

// ══════════════════════════════════════════════
// Детали
// ══════════════════════════════════════════════

/// Шаг 2 import_file: строка публичного ключа или None
fn public_part(private: &Path, text: &str) -> Option<String> {
    let from_file = ssh_keys::read_small(&ssh_keys::with_suffix(private, ".pub")).and_then(|t| ssh_keys::parse_public(&t));

    let from_header = ssh_keys::openssh_header(text).map(|(_, blob)| blob);

    match (from_file, from_header) {
        (Some((line, blob, _)), Some(header)) if blob == header => Some(line),
        (_, Some(header)) => Some(line_from_blob(&header)),
        (Some((line, _, _)), None) => Some(line),
        (None, None) => keygen_public(private),
    }
}

/// Шаг 2 import_file: публичный ключ традиционного PEM через ssh-keygen. Пустая
/// passphrase в аргументах — чтобы с зашифрованным ключом ssh-keygen сразу
/// отказал, а не спрашивал passphrase в терминале, из которого запущено приложение.
fn keygen_public(private: &Path) -> Option<String> {
    let out = std::process::Command::new("ssh-keygen")
        .args(["-y", "-P", "", "-f"])
        .arg(private)
        .stdin(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .output()
        .ok()
        .filter(|o| o.status.success())?;

    let (line, _, _) = ssh_keys::parse_public(&String::from_utf8_lossy(&out.stdout))?;

    Some(line)
}

/// Строка `<алгоритм> <base64>` по блобу публичного ключа
fn line_from_blob(blob: &[u8]) -> String {
    let mut info = SshKeyFile::default();

    ssh_keys::fill_from_blob(&mut info, blob);

    info.public_key
}

/// Отпечаток SHA256 по строке публичного ключа; пусто — строка не разобралась
fn fingerprint_of(public_key: &str) -> String {
    let Some((_, blob, _)) = ssh_keys::parse_public(public_key) else { return String::new() };

    let mut info = SshKeyFile::default();

    ssh_keys::fill_from_blob(&mut info, &blob);

    info.fingerprint
}

/// Запись хранилища → сведения для фронта: тип, длина, отпечаток — по публичной
/// части, шифрование — по заголовку приватной
fn describe(r: &SshKeyRecord) -> StoredSshKey {
    let (format, encrypted) = ssh_keys::private_info(&r.private_key).unwrap_or(("unknown", None));

    let mut info = SshKeyFile::default();

    if let Some((line, blob, comment)) = ssh_keys::parse_public(&r.public_key) {
        info.comment = comment;
        info.public_key = line;

        ssh_keys::fill_from_blob(&mut info, &blob);
    }

    StoredSshKey {
        id: r.id.clone(),
        name: r.name.clone(),
        created_at: r.created_at.clone(),
        public_key_path: public_key_path(&r.id).to_string_lossy().into_owned(),
        key_type: info.key_type,
        bits: info.bits,
        fingerprint: info.fingerprint,
        comment: info.comment,
        public_key: info.public_key,
        encrypted,
        private_format: format.to_string(),
        randomart: info.randomart,
    }
}

/// Файл публичного ключа для `-i`. id — всегда UUID (импорт .dchub чужие id не пропускает),
/// поэтому за пределы папки путь не выходит
fn public_key_path(id: &str) -> PathBuf {
    crate::db::app_dir().join(PUB_DIR).join(format!("{id}.pub"))
}

/// Импорт .dchub: какие записи вставить и карта id. Запись без валидного
/// ключа пропускается; дубль по отпечатку (с базой или внутри файла) — ссылка
/// на первый; id занят или не UUID — новый.
fn merge_records(current: &[SshKeyRecord], incoming: Vec<SshKeyRecord>) -> (Vec<SshKeyRecord>, ImportedKeys) {
    let mut by_fingerprint: HashMap<String, String> =
        current.iter().map(|r| (fingerprint_of(&r.public_key), r.id.clone())).collect();
    let mut taken_ids: HashSet<String> = current.iter().map(|r| r.id.clone()).collect();
    let mut to_insert = Vec::new();
    let mut result = ImportedKeys::default();

    for mut record in incoming {
        let fingerprint = fingerprint_of(&record.public_key);

        if fingerprint.is_empty() || ssh_keys::private_info(&record.private_key).is_none() {
            continue;
        }

        let file_id = record.id.clone();

        if let Some(id) = by_fingerprint.get(&fingerprint) {
            result.id_map.insert(file_id, id.clone());

            result.existing += 1;

            continue;
        }

        if uuid::Uuid::parse_str(&record.id).is_err() || taken_ids.contains(&record.id) {
            record.id = uuid::Uuid::new_v4().to_string();
        }

        taken_ids.insert(record.id.clone());
        by_fingerprint.insert(fingerprint, record.id.clone());
        result.id_map.insert(file_id, record.id.clone());

        result.added += 1;

        to_insert.push(record);
    }

    (to_insert, result)
}

/// save_to_file: приватный ключ — сразу с правами 600; файл уже был (перезапись
/// подтвердил диалог сохранения) — права выставляем и ему
fn write_private(path: &Path, text: &str) -> Result<(), String> {
    use std::io::Write;

    let mut opts = std::fs::OpenOptions::new();

    opts.write(true).create(true).truncate(true);

    ssh_keys::with_create_mode(&mut opts, 0o600);

    let mut file = opts.open(path).map_err(|e| e.to_string())?;

    file.write_all(text.as_bytes()).map_err(|e| e.to_string())?;

    // На Windows прав нет — ошибка там ожидаема и не важна
    let _ = ssh_keys::set_mode(path, 0o600);

    Ok(())
}

/// Ключи и .pub заканчиваются переводом строки — без него ssh-add не читает часть форматов
fn with_newline(text: &str) -> String {
    if text.ends_with('\n') { text.to_string() } else { format!("{text}\n") }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::testing::{self, key_pair as new_key};

    fn record(id: &str, private_key: &str, public_key: &str) -> SshKeyRecord {
        SshKeyRecord {
            id: id.to_string(),
            name: "k".to_string(),
            private_key: private_key.to_string(),
            public_key: public_key.to_string(),
            created_at: String::new(),
        }
    }

    fn test_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("consoleswork_vault_{}_{}", name, std::process::id()));

        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        dir
    }

    #[test]
    fn public_part_from_encrypted_openssh_key_without_pub() {
        let (private, public) = new_key("me@host", "secret");

        let dir = test_dir("nopub");
        let path = dir.join("id_test");

        std::fs::write(&path, &private).unwrap();

        // Комментарий в зашифрованной части — без .pub только алгоритм и блоб
        let line = public_part(&path, &private).unwrap();

        assert_eq!(fingerprint_of(&line), fingerprint_of(&public));
        assert!(!line.contains("me@host"));

        // .pub той же пары — строка с комментарием
        std::fs::write(ssh_keys::with_suffix(&path, ".pub"), format!("{public}\n")).unwrap();

        assert!(public_part(&path, &private).unwrap().ends_with("me@host"));

        // .pub от другого ключа не подхватывается
        let (_, other) = new_key("other", "");

        std::fs::write(ssh_keys::with_suffix(&path, ".pub"), other).unwrap();

        assert_eq!(fingerprint_of(&public_part(&path, &private).unwrap()), fingerprint_of(&public));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn describe_reports_type_fingerprint_and_encryption() {
        let (private, public) = new_key("me@host", "secret");

        let stored = describe(&record("a", &private, &public));

        assert_eq!(stored.key_type, "ED25519");
        assert_eq!(stored.encrypted, Some(true));
        assert_eq!(stored.private_format, "openssh");
        assert_eq!(stored.comment, "me@host");
        assert!(stored.fingerprint.starts_with("SHA256:"));
        assert!(stored.public_key_path.ends_with("a.pub"));
    }

    #[test]
    fn merge_records_dedupes_by_fingerprint_and_keeps_free_uuid() {
        let (p1, k1) = new_key("one", "");
        let (p2, k2) = new_key("two", "");
        let (p3, k3) = new_key("three", "");

        let kept = "6f9619ff-8b86-d011-b42d-00cf4fc964ff";
        let taken = "11111111-2222-3333-4444-555555555555";

        let current = vec![record(taken, &p1, &k1)];

        let incoming = vec![
            record("x", &p1, &k1),       // тот же ключ, что в базе
            record(kept, &p2, &k2),      // свободный UUID — сохраняется
            record(taken, &p3, &k3),     // UUID занят другим ключом — новый
            record("y", &p2, &k2),       // повтор внутри файла
            record("z", "garbage", &k3), // не ключ — пропуск
            record("../evil", &p3, "x"), // битый публичный — пропуск
        ];

        let (to_insert, result) = merge_records(&current, incoming);

        let ids: Vec<&str> = to_insert.iter().map(|r| r.id.as_str()).collect();

        assert_eq!(ids.len(), 2);
        assert_eq!(ids[0], kept);
        assert_ne!(ids[1], taken);
        assert_eq!((result.added, result.existing), (2, 2));
        assert_eq!(result.id_map["x"], taken);
        assert_eq!(result.id_map["y"], kept);
        assert_eq!(result.id_map[taken], ids[1]);
        assert!(!result.id_map.contains_key("z"));
    }

    // ── P0: хранилище через базу (docs/TESTING.md, R-SV-04…09) ──

    fn path_str(p: &Path) -> &str {
        p.to_str().unwrap()
    }

    /// R-SV-04: что принимается и с какими кодами отказ
    #[test]
    fn import_file_accepts_keys_and_explains_refusals() {
        let _db = testing::fresh_db();

        let dir = testing::temp_dir("vault-import");

        let (private, public) = new_key("me@host", "secret");

        std::fs::write(dir.join("id_ok"), &private).unwrap();
        std::fs::write(dir.join("id_ok.pub"), format!("{public}\n")).unwrap();

        // Выбрали .pub — берётся его пара
        let stored = import_file(path_str(&dir.join("id_ok.pub"))).unwrap();

        assert_eq!((stored.name.as_str(), stored.comment.as_str(), stored.encrypted), ("id_ok", "me@host", Some(true)));

        std::fs::write(dir.join("putty.ppk"), "PuTTY-User-Key-File-3: ssh-ed25519\nEncryption: none\n").unwrap();
        std::fs::write(dir.join("notes.txt"), "not a key").unwrap();

        assert_eq!(import_file(path_str(&dir.join("putty.ppk"))).unwrap_err(), ERR_PUTTY);
        assert_eq!(import_file(path_str(&dir.join("notes.txt"))).unwrap_err(), ERR_NOT_PRIVATE);
        assert_eq!(import_file(path_str(&dir.join("missing"))).unwrap_err(), ERR_UNREADABLE);

        assert_eq!(crate::db::load_ssh_keys().unwrap().len(), 1);
    }

    /// R-SV-04: традиционный PEM — публичная часть через ssh-keygen; с passphrase и без .pub — отказ
    #[cfg(unix)]
    #[test]
    fn import_pem_uses_ssh_keygen() {
        let _db = testing::fresh_db();

        let dir = testing::temp_dir("vault-pem");

        let keygen = |name: &str, passphrase: &str| {
            std::process::Command::new("ssh-keygen")
                .args(["-q", "-t", "rsa", "-b", "2048", "-m", "PEM", "-N", passphrase, "-C", "pem", "-f"])
                .arg(dir.join(name))
                .status()
        };

        // ssh-keygen в системе нет — проверять нечем
        let Ok(status) = keygen("id_pem", "") else { return };

        assert!(status.success());
        assert!(keygen("id_pem_locked", "phrase").unwrap().success());

        for name in ["id_pem.pub", "id_pem_locked.pub"] {
            std::fs::remove_file(dir.join(name)).unwrap();
        }

        let stored = import_file(path_str(&dir.join("id_pem"))).unwrap();

        assert_eq!((stored.key_type.as_str(), stored.private_format.as_str()), ("RSA", "pem"));

        assert_eq!(import_file(path_str(&dir.join("id_pem_locked"))).unwrap_err(), ERR_NO_PUBLIC);
    }

    /// R-SV-05
    #[test]
    fn importing_same_key_twice_returns_existing() {
        let _db = testing::fresh_db();

        let dir = testing::temp_dir("vault-twice");

        let (private, _) = new_key("k", "");

        std::fs::write(dir.join("a"), &private).unwrap();
        std::fs::write(dir.join("b"), &private).unwrap();

        let first = import_file(path_str(&dir.join("a"))).unwrap();
        let second = import_file(path_str(&dir.join("b"))).unwrap();

        assert_eq!(first.id, second.id);
        assert_eq!(list().unwrap().len(), 1);
    }

    /// R-SV-06: на фронт приватная часть не уходит
    #[test]
    fn frontend_never_sees_private_key() {
        let (private, public) = new_key("k", "");

        let json = serde_json::to_string(&describe(&record("a", &private, &public))).unwrap();

        let body: String = private.lines().filter(|l| !l.starts_with("-----")).collect();

        assert!(!json.contains("PRIVATE KEY"));
        assert!(!json.contains(&body[..40]));
    }

    /// R-SV-07: сохранение в файл — права 600 даже поверх существующего файла
    #[cfg(unix)]
    #[test]
    fn save_to_file_writes_owner_only_key() {
        use std::os::unix::fs::PermissionsExt;

        let _db = testing::fresh_db();

        let dir = testing::temp_dir("vault-save");

        let (private, public) = new_key("k", "");

        crate::db::insert_ssh_key(&record("k1", private.trim_end(), &public)).unwrap();

        let target = dir.join("restored");

        std::fs::write(&target, "old").unwrap();

        ssh_keys::set_mode(&target, 0o644).unwrap();

        save_to_file("k1", path_str(&target)).unwrap();

        assert_eq!(std::fs::metadata(&target).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(std::fs::read_to_string(&target).unwrap(), format!("{}\n", private.trim_end()));
        assert_eq!(std::fs::read_to_string(dir.join("restored.pub")).unwrap(), format!("{public}\n"));

        assert_eq!(save_to_file("nope", path_str(&dir.join("x"))).unwrap_err(), ERR_NOT_FOUND);
    }

    /// R-SV-08: для запуска на диск пишется только публичная часть
    #[test]
    fn launch_key_puts_only_public_part_on_disk() {
        let _db = testing::fresh_db();

        let (private, public) = new_key("k", "");

        crate::db::insert_ssh_key(&record("k1", &private, &public)).unwrap();

        assert_eq!(launch_key("k1").unwrap(), private);

        let written = std::fs::read_to_string(public_key_path("k1")).unwrap();

        assert_eq!(written, format!("{public}\n"));

        let leaked = std::fs::read_dir(public_key_path("k1").parent().unwrap())
            .unwrap()
            .flatten()
            .any(|e| std::fs::read_to_string(e.path()).unwrap_or_default().contains("PRIVATE KEY"));

        assert!(!leaked);

        // Ссылка из чужого файла вроде «../../x» — просто «нет такого ключа», файл не пишется
        assert_eq!(launch_key("../../escape").unwrap_err(), ERR_NOT_FOUND);
    }

    /// R-SV-09
    #[test]
    fn rename_refuses_empty_name() {
        let _db = testing::fresh_db();

        let (private, public) = new_key("k", "");

        crate::db::insert_ssh_key(&record("k1", &private, &public)).unwrap();

        assert_eq!(rename("k1", "   ").unwrap_err(), ERR_EMPTY_NAME);

        rename("k1", "  prod  ").unwrap();

        assert_eq!(list().unwrap()[0].name, "prod");
    }
}
