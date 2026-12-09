// ══════════════════════════════════════════════════════════════════
// db.rs — SQLite база данных
// ══════════════════════════════════════════════════════════════════
//
// Всё, что приложение хранит: дерево (воркспейсы → проекты → консоли), wiki,
// AI-чаты, настройки, статистику, SSH-ключи хранилища. Файл зашифрован SQLCipher; вызывается
// командами из commands.rs, экспортом и движками.
//
// init — при старте приложения:
//  1. Открываем файл и сразу задаём ключ — SQLCipher требует, чтобы ключ был
//     первой командой.
//  2. Файл не расшифровался — это старая незашифрованная БД: откладываем её
//     рядом с суффиксом .plaintext_backup и создаём новую, пустую.
//  3. WAL и внешние ключи (без них не работает каскадное удаление).
//  4. Таблицы, затем миграции: к старым БД добавляются новые колонки консоли
//     («колонка уже есть» — не ошибка); затем разовые правки данных — каждая
//     применяется один раз, номер последней хранится в `PRAGMA user_version`.
//  5. Статистика старше окна хранения удаляется.
//
// Общие правила:
//  - удаление воркспейса/проекта/AI-чата каскадом удаляет всё вложенное;
//  - JSON-колонки (переменные окружения, теги, быстрые команды) с битым JSON
//    читаются как пустые, строка, которая не разобралась, в списке пропускается —
//    одна испорченная запись не должна прятать остальные;
//  - настройки `security.*` наружу не отдаются (хеш пароля — только security.rs);
//  - поиск по wiki: строка пользователя — набор слов (каждое ищется по началу),
//    а не язык запросов SQLite; индекс поиска ведёт сама база вслед за страницами;
//  - папку данных можно подменить переменной окружения — так тесты и E2E
//    работают со своей временной папкой и не трогают базу пользователя.
//
// Rust-новичкам:
// - `static` — глобальная переменная (живёт всё время работы программы)
// - `Mutex` — "замок", гарантирует что только один поток работает с БД
// - `Once` — выполнить код ровно один раз (для инициализации)
// - `unwrap()` — "я уверен что ошибки нет" (паникует если есть)
//   В продакшне лучше использовать `?` для проброса ошибок
// - `map_err(|e| e.to_string())` — конвертация ошибки в строку
//   (Tauri требует String для ошибок в командах)

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock};

use rusqlite::{params, Connection, Params, Row};

use crate::commands::{
    AiMessage, AiSession, ConsoleConfig, ConsoleFields, DbInfo, Project, ProjectFields, QuickCommand, UsageStat,
    WikiPage, Workspace,
};
use crate::ssh_vault::SshKeyRecord;

/// Ключ шифрования БД — встроен в бинарник при компиляции (build.rs).
/// Задать до сборки: export DB_ENCRYPTION_KEY="random-64-char-string"
const DB_KEY: &str = env!("DB_ENCRYPTION_KEY");

/// Шаг 5 init: сколько дней статистики держим — окно «месяц» = 30 дней, считая сегодня (+1 про запас)
const USAGE_KEEP_DAYS: i64 = 31;

/// Колонки консоли — в том же порядке, что читает `console_from_row`
const CONSOLE_COLUMNS: &str = "id, project_id, name, shell_override, cwd_override, startup_cmd, env_vars, sort_order, is_danger, danger_label, connection_type, ssh_host, ssh_port, ssh_user, ssh_key_path, ssh_extra_args, ssh_passphrase, ssh_password, note, hosting, quick_commands, icon, color, ssh_key_id";

/// Колонки ключа хранилища — в том же порядке, что читает `ssh_key_from_row`
const SSH_KEY_COLUMNS: &str = "id, name, private_key, public_key, created_at";

/// Колонки проекта — в том же порядке, что читает `project_from_row`
const PROJECT_COLUMNS: &str = "id, workspace_id, name, icon, color, path, default_shell, env_vars, sort_order, is_expanded, is_danger, danger_label";

/// Колонки wiki-страницы — в том же порядке, что читает `wiki_from_row`
const WIKI_COLUMNS: &str = "id, parent_type, parent_id, title, content, tags, pinned, created_at, updated_at";

/// Шаг 4 init
const SCHEMA: &str = "
    -- Workspaces (верхний уровень группировки)
    CREATE TABLE IF NOT EXISTS workspaces (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        icon        TEXT NOT NULL DEFAULT '📁',
        color       TEXT NOT NULL DEFAULT '#58a6ff',
        sort_order  INTEGER NOT NULL DEFAULT 0,
        is_expanded INTEGER NOT NULL DEFAULT 1
    );

    -- Projects (внутри workspace)
    CREATE TABLE IF NOT EXISTS projects (
        id            TEXT PRIMARY KEY,
        workspace_id  TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        name          TEXT NOT NULL,
        icon          TEXT NOT NULL DEFAULT '📁',
        color         TEXT NOT NULL DEFAULT '#58a6ff',
        path          TEXT NOT NULL DEFAULT '',
        default_shell TEXT NOT NULL DEFAULT 'bash',
        env_vars      TEXT NOT NULL DEFAULT '{}',
        sort_order    INTEGER NOT NULL DEFAULT 0,
        is_expanded   INTEGER NOT NULL DEFAULT 1,
        is_danger     INTEGER NOT NULL DEFAULT 0,
        danger_label  TEXT NOT NULL DEFAULT 'PRODUCTION'
    );

    -- Consoles (внутри project)
    CREATE TABLE IF NOT EXISTS consoles (
        id              TEXT PRIMARY KEY,
        project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name            TEXT NOT NULL,
        shell_override  TEXT,
        cwd_override    TEXT,
        startup_cmd     TEXT,
        env_vars        TEXT,
        sort_order      INTEGER NOT NULL DEFAULT 0,
        is_danger       INTEGER NOT NULL DEFAULT 0,
        danger_label    TEXT NOT NULL DEFAULT 'PRODUCTION',
        connection_type TEXT NOT NULL DEFAULT 'local',
        ssh_host        TEXT NOT NULL DEFAULT '',
        ssh_port        INTEGER NOT NULL DEFAULT 22,
        ssh_user        TEXT NOT NULL DEFAULT '',
        ssh_passphrase  TEXT NOT NULL DEFAULT '',
        ssh_password    TEXT NOT NULL DEFAULT '',
        ssh_key_path    TEXT NOT NULL DEFAULT '',
        ssh_extra_args  TEXT NOT NULL DEFAULT '',
        note            TEXT NOT NULL DEFAULT '',
        hosting         TEXT NOT NULL DEFAULT '',
        quick_commands  TEXT NOT NULL DEFAULT '[]',
        icon            TEXT NOT NULL DEFAULT '',
        color           TEXT NOT NULL DEFAULT '',
        ssh_key_id      TEXT NOT NULL DEFAULT ''
    );

    -- SSH-ключи, импортированные в приложение (ssh_vault.rs). Консоль ссылается
    -- на ключ через consoles.ssh_key_id; без внешнего ключа — удаление ключа
    -- само отвязывает консоли.
    CREATE TABLE IF NOT EXISTS ssh_keys (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        private_key TEXT NOT NULL,
        public_key  TEXT NOT NULL,
        created_at  TEXT NOT NULL
    );

    -- Wiki pages (привязаны к любому узлу)
    CREATE TABLE IF NOT EXISTS wiki_pages (
        id          TEXT PRIMARY KEY,
        parent_type TEXT NOT NULL,
        parent_id   TEXT NOT NULL,
        title       TEXT NOT NULL,
        content     TEXT NOT NULL DEFAULT '',
        tags        TEXT NOT NULL DEFAULT '[]',
        pinned      INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
    );

    -- Полнотекстовый поиск по wiki
    CREATE VIRTUAL TABLE IF NOT EXISTS wiki_fts USING fts5(
        title, content, tags,
        content='wiki_pages',
        content_rowid='rowid'
    );

    -- Индекс с внешним содержимым сам за таблицей не следит: без этих триггеров слова
    -- удалённой страницы оставались в индексе и находили новую страницу с тем же rowid
    CREATE TRIGGER IF NOT EXISTS wiki_fts_insert AFTER INSERT ON wiki_pages BEGIN
        INSERT INTO wiki_fts(rowid, title, content, tags) VALUES (new.rowid, new.title, new.content, new.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS wiki_fts_delete AFTER DELETE ON wiki_pages BEGIN
        INSERT INTO wiki_fts(wiki_fts, rowid, title, content, tags) VALUES ('delete', old.rowid, old.title, old.content, old.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS wiki_fts_update AFTER UPDATE ON wiki_pages BEGIN
        INSERT INTO wiki_fts(wiki_fts, rowid, title, content, tags) VALUES ('delete', old.rowid, old.title, old.content, old.tags);
        INSERT INTO wiki_fts(rowid, title, content, tags) VALUES (new.rowid, new.title, new.content, new.tags);
    END;

    -- Индексы
    CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_consoles_project ON consoles(project_id);
    CREATE INDEX IF NOT EXISTS idx_wiki_parent ON wiki_pages(parent_type, parent_id);

    -- Настройки приложения
    CREATE TABLE IF NOT EXISTS settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );

    -- AI чат-сессии
    CREATE TABLE IF NOT EXISTS ai_sessions (
        id         TEXT PRIMARY KEY,
        title      TEXT NOT NULL DEFAULT 'Новый чат',
        provider   TEXT NOT NULL DEFAULT 'openai',
        model      TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );

    -- AI сообщения (привязаны к сессии)
    CREATE TABLE IF NOT EXISTS ai_messages (
        id         TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES ai_sessions(id) ON DELETE CASCADE,
        role       TEXT NOT NULL,
        content    TEXT NOT NULL,
        created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_messages_session ON ai_messages(session_id);

    -- Статистика использования: агрегаты по (день, час, консоль, метрика).
    -- console_id = '' — метрики уровня приложения. project_id — проект консоли
    -- на момент записи (время остаётся за проектом, даже если консоль перенесли).
    -- Без внешних ключей: удалённые консоли/проекты не стирают историю.
    CREATE TABLE IF NOT EXISTS usage_stats (
        day        TEXT NOT NULL,
        hour       INTEGER NOT NULL,
        console_id TEXT NOT NULL DEFAULT '',
        project_id TEXT NOT NULL DEFAULT '',
        metric     TEXT NOT NULL,
        value      INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, hour, console_id, metric)
    );
";

/// Шаг 4 init: колонки, появившиеся после первых версий. Ошибка «duplicate column name» — колонка уже есть.
const MIGRATIONS: &[&str] = &[
    "ALTER TABLE consoles ADD COLUMN note TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE consoles ADD COLUMN hosting TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE consoles ADD COLUMN quick_commands TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE consoles ADD COLUMN icon TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE consoles ADD COLUMN color TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE consoles ADD COLUMN ssh_key_id TEXT NOT NULL DEFAULT ''",
];

/// Шаг 4 init: разовые правки данных, по порядку. Номер последней применённой — `PRAGMA user_version`;
/// новые — только в конец списка.
const DATA_MIGRATIONS: &[&str] = &[
    // 1. До этапа 34 фронт не видел флаг раскрытия (`is_expanded` вместо `isExpanded`), дерево всегда
    //    показывалось свёрнутым, а каждое раскрытие писало 1 — в старых БД раскрыто почти всё.
    //    Один раз сворачиваем, дальше состояние запоминается как есть.
    "UPDATE workspaces SET is_expanded = 0; UPDATE projects SET is_expanded = 0;",
    // 2. До триггеров индекса поиска wiki в нём копились записи удалённых и перезаписанных
    //    страниц — перестраиваем его по таблице один раз, дальше его ведут триггеры.
    "INSERT INTO wiki_fts(wiki_fts) VALUES('rebuild');",
];

/// Папка данных вместо стандартной, если переменная задана (тесты, E2E)
const DATA_DIR_ENV: &str = "CONSOLES_DATA_DIR";

static DB: OnceLock<Mutex<Connection>> = OnceLock::new();

// ══════════════════════════════════════════════
// Инициализация
// ══════════════════════════════════════════════

pub fn init() -> Result<(), Box<dyn std::error::Error>> {
    let path = db_path();

    println!("📂 Database path: {:?}", path);

    // 1–2. Открыть с ключом; старую незашифрованную БД — в сторону.
    let conn = open_or_replace(&path)?;

    // 3–5. Журнал, внешние ключи, схема, миграции, старая статистика.
    prepare(&conn)?;

    DB.set(Mutex::new(conn)).map_err(|_| "Database already initialized")?;

    println!("✅ Database initialized (encrypted)");

    Ok(())
}

/// Шаги 1–2 init: зашифрованная база по пути; чужой или незашифрованный файл
/// откладывается рядом с суффиксом .plaintext_backup, вместо него — новая база
fn open_or_replace(path: &Path) -> Result<Connection, Box<dyn std::error::Error>> {
    if let Some(conn) = open_encrypted(path)? {
        return Ok(conn);
    }

    let backup_path = path.with_extension("db.plaintext_backup");

    std::fs::rename(path, &backup_path)?;

    println!("⚠️  Old plain-text DB moved to: {:?}, creating new encrypted database", backup_path);

    Ok(open_encrypted(path)?.ok_or("new encrypted database is not readable")?)
}

/// Шаги 3–5 init: открытая база готова к работе — и новая, и любой старой версии
fn prepare(conn: &Connection) -> rusqlite::Result<()> {
    // 3. Режим журнала и внешние ключи.
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;

    // 4. Схема и миграции.
    conn.execute_batch(SCHEMA)?;

    for migration in MIGRATIONS {
        // «duplicate column name» — колонка уже есть, это не ошибка
        conn.execute(migration, []).ok();
    }

    apply_data_migrations(conn)?;

    // 5. Старая статистика.
    prune_usage_stats(conn);

    Ok(())
}

/// Шаг 4 init: ещё не применённые правки данных — каждая в своей транзакции вместе с номером версии
fn apply_data_migrations(conn: &Connection) -> rusqlite::Result<()> {
    let done: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;

    for (version, sql) in (1..).zip(DATA_MIGRATIONS).skip(done.max(0) as usize) {
        conn.execute_batch(&format!("BEGIN; {sql} PRAGMA user_version = {version}; COMMIT;"))?;
    }

    Ok(())
}

pub fn get_db_info_data() -> DbInfo {
    let path = db_path();

    let meta = std::fs::metadata(&path).ok();

    let created_at = meta
        .as_ref()
        .and_then(|m| m.created().ok())
        .map(|t| chrono::DateTime::<chrono::Local>::from(t).format("%Y-%m-%d %H:%M").to_string())
        .unwrap_or_else(|| "—".to_string());

    DbInfo {
        path: path.to_string_lossy().to_string(),
        dir_path: path.parent().map(|p| p.to_string_lossy().to_string()).unwrap_or_default(),
        size_bytes: meta.map(|m| m.len()).unwrap_or(0),
        created_at,
    }
}

// ══════════════════════════════════════════════
// Дерево: воркспейсы, проекты, консоли
// ══════════════════════════════════════════════

pub fn load_all_workspaces() -> Result<Vec<Workspace>, String> {
    let db = conn()?;

    let mut workspaces = query_all(
        &db,
        "SELECT id, name, icon, color, sort_order, is_expanded FROM workspaces ORDER BY sort_order, rowid",
        [],
        |row| {
            Ok(Workspace {
                id: row.get(0)?,
                name: row.get(1)?,
                icon: row.get(2)?,
                color: row.get(3)?,
                sort_order: row.get(4)?,
                is_expanded: row.get::<_, i32>(5)? != 0,
                projects: Vec::new(),
            })
        },
    )?;

    for ws in &mut workspaces {
        ws.projects = query_all(
            &db,
            &format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE workspace_id = ?1 ORDER BY sort_order, rowid"),
            params![ws.id],
            project_from_row,
        )?;

        for proj in &mut ws.projects {
            proj.consoles = load_consoles(&db, &proj.id)?;
        }
    }

    Ok(workspaces)
}

pub fn save_workspace(ws: &Workspace) -> Result<(), String> {
    execute(
        "INSERT OR REPLACE INTO workspaces (id, name, icon, color, sort_order, is_expanded) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![ws.id, ws.name, ws.icon, ws.color, ws.sort_order, ws.is_expanded as i32],
    )
}

pub fn update_workspace_fields(id: &str, name: &str, icon: &str, color: &str) -> Result<(), String> {
    execute(
        "UPDATE workspaces SET name = ?2, icon = ?3, color = ?4 WHERE id = ?1",
        params![id, name, icon, color],
    )
}

/// Вместе с проектами и консолями (каскад)
pub fn delete_workspace_cascade(id: &str) -> Result<(), String> {
    execute("DELETE FROM workspaces WHERE id = ?1", params![id])
}

/// Имена всех воркспейсов — импорт по ним решает, нужен ли суффикс
pub fn get_workspace_names() -> Result<HashSet<String>, String> {
    let names = query_all(&*conn()?, "SELECT name FROM workspaces", [], |row| row.get(0))?;

    Ok(names.into_iter().collect())
}

/// Вместе с проектами и консолями (каскад)
pub fn delete_all_workspaces() -> Result<(), String> {
    execute("DELETE FROM workspaces", [])
}

pub fn save_project(proj: &Project) -> Result<(), String> {
    write_project(&*conn()?, proj)
}

pub fn update_project_fields(id: &str, fields: &ProjectFields) -> Result<(), String> {
    execute(
        "UPDATE projects SET name = ?2, icon = ?3, color = ?4, path = ?5, default_shell = ?6 WHERE id = ?1",
        params![id, fields.name, fields.icon, fields.color, fields.path, fields.default_shell],
    )
}

/// Вместе с консолями (каскад)
pub fn delete_project_cascade(id: &str) -> Result<(), String> {
    execute("DELETE FROM projects WHERE id = ?1", params![id])
}

/// Копия проекта «<имя> (copy)» со всеми консолями — новые id
pub fn clone_project_by_id(id: &str) -> Result<Project, String> {
    let db = conn()?;

    let original = db
        .query_row(&format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE id = ?1"), params![id], project_from_row)
        .map_err(|e| e.to_string())?;

    let new_id = uuid::Uuid::new_v4().to_string();

    let consoles: Vec<ConsoleConfig> = load_consoles(&db, id)?
        .into_iter()
        .map(|con| ConsoleConfig { id: uuid::Uuid::new_v4().to_string(), project_id: new_id.clone(), ..con })
        .collect();

    let copy = Project {
        id: new_id,
        name: format!("{} (copy)", original.name),
        sort_order: next_sort_order_in(&db, TreeLevel::Project, &original.workspace_id)?,
        consoles,
        ..original
    };

    write_project(&db, &copy)?;

    for con in &copy.consoles {
        write_console(&db, con)?;
    }

    Ok(copy)
}

pub fn save_console(con: &ConsoleConfig) -> Result<(), String> {
    write_console(&*conn()?, con)
}

pub fn update_console_name(id: &str, name: &str) -> Result<(), String> {
    execute("UPDATE consoles SET name = ?2 WHERE id = ?1", params![id, name])
}

/// Поля из диалога настроек консоли
pub fn update_console_config_fields(id: &str, f: &ConsoleFields) -> Result<(), String> {
    execute(
        "UPDATE consoles SET name = ?2, startup_cmd = ?3, connection_type = ?4, ssh_host = ?5, ssh_port = ?6, ssh_user = ?7, ssh_key_path = ?8, ssh_extra_args = ?9, ssh_passphrase = ?10, ssh_password = ?11, note = ?12, hosting = ?13, icon = ?14, color = ?15, ssh_key_id = ?16 WHERE id = ?1",
        params![id, f.name, f.startup_cmd, f.connection_type, f.ssh_host, f.ssh_port, f.ssh_user, f.ssh_key_path, f.ssh_extra_args, f.ssh_passphrase, f.ssh_password, f.note, f.hosting, f.icon, f.color, f.ssh_key_id],
    )
}

pub fn delete_console_by_id(id: &str) -> Result<(), String> {
    execute("DELETE FROM consoles WHERE id = ?1", params![id])
}

/// Копия консоли «<имя> (copy)» в том же проекте
pub fn clone_console_by_id(id: &str) -> Result<ConsoleConfig, String> {
    let db = conn()?;

    let original = db
        .query_row(&format!("SELECT {CONSOLE_COLUMNS} FROM consoles WHERE id = ?1"), params![id], console_from_row)
        .map_err(|e| e.to_string())?;

    let copy = ConsoleConfig {
        id: uuid::Uuid::new_v4().to_string(),
        name: format!("{} (copy)", original.name),
        sort_order: next_sort_order_in(&db, TreeLevel::Console, &original.project_id)?,
        ..original
    };

    write_console(&db, &copy)?;

    Ok(copy)
}

pub fn set_console_quick_commands(id: &str, commands: &[QuickCommand]) -> Result<(), String> {
    let json = serde_json::to_string(commands).map_err(|e| e.to_string())?;

    execute("UPDATE consoles SET quick_commands = ?2 WHERE id = ?1", params![id, json])
}

/// +1 запуск быстрой команды. Read-modify-write под общим замком БД — без гонок между вкладками.
/// Символы считает фронт (`savedChars` в src/lib/quickCommandParams.ts): у команды с полями
/// набранное в полях не считается сэкономленным, поэтому по тексту шаблона здесь не посчитать.
pub fn record_quick_command_run(console_id: &str, command_id: &str, saved_chars: u64) -> Result<QuickCommand, String> {
    let db = conn()?;

    let json: String = db
        .query_row("SELECT quick_commands FROM consoles WHERE id = ?1", params![console_id], |row| row.get(0))
        .map_err(|e| e.to_string())?;

    let mut commands: Vec<QuickCommand> = serde_json::from_str(&json).map_err(|e| e.to_string())?;

    let cmd = commands
        .iter_mut()
        .find(|c| c.id == command_id)
        .ok_or_else(|| format!("quick command {command_id} not found"))?;

    cmd.run_count += 1;
    cmd.saved_chars += saved_chars;

    let updated = cmd.clone();

    let json = serde_json::to_string(&commands).map_err(|e| e.to_string())?;

    db.execute("UPDATE consoles SET quick_commands = ?2 WHERE id = ?1", params![console_id, json])
        .map_err(|e| e.to_string())?;

    Ok(updated)
}

/// Свёрнут/раскрыт; у консоли этого признака нет — молча ничего
pub fn set_node_expanded(id: &str, node_type: &str, is_expanded: bool) -> Result<(), String> {
    let table = match node_type {
        "workspace" => "workspaces",
        "project" => "projects",
        _ => return Ok(()),
    };

    execute(&format!("UPDATE {table} SET is_expanded = ?2 WHERE id = ?1"), params![id, is_expanded as i32])
}

/// Уровень дерева: своя таблица и колонка родителя (у воркспейса родителя нет)
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TreeLevel {
    Workspace,
    Project,
    Console,
}

impl TreeLevel {
    fn table(self) -> &'static str {
        match self {
            TreeLevel::Workspace => "workspaces",
            TreeLevel::Project => "projects",
            TreeLevel::Console => "consoles",
        }
    }

    fn parent_column(self) -> Option<&'static str> {
        match self {
            TreeLevel::Workspace => None,
            TreeLevel::Project => Some("workspace_id"),
            TreeLevel::Console => Some("project_id"),
        }
    }
}

/// Новый порядок узлов одного родителя после перетаскивания: позиция в списке
/// становится `sort_order`, родитель — `parent_id` (так узел и переезжает
/// в другой воркспейс/проект). Одной транзакцией — дерево не остаётся
/// наполовину переставленным.
pub fn reorder_nodes(level: TreeLevel, parent_id: Option<&str>, ordered_ids: &[String]) -> Result<(), String> {
    let mut db = conn()?;

    let tx = db.transaction().map_err(|e| e.to_string())?;

    write_order(&tx, level, parent_id, ordered_ids)?;

    tx.commit().map_err(|e| e.to_string())
}

fn write_order(db: &Connection, level: TreeLevel, parent_id: Option<&str>, ordered_ids: &[String]) -> Result<(), String> {
    let table = level.table();

    // У воркспейса родителя нет — пишем только порядок
    let (sql, parent) = match (level.parent_column(), parent_id) {
        (None, _) => (format!("UPDATE {table} SET sort_order = ?2 WHERE id = ?1"), None),
        (Some(column), Some(parent)) => (format!("UPDATE {table} SET sort_order = ?2, {column} = ?3 WHERE id = ?1"), Some(parent)),
        (Some(_), None) => return Err(format!("{level:?}: parent id is required")),
    };

    let mut stmt = db.prepare(&sql).map_err(|e| e.to_string())?;

    for (position, id) in ordered_ids.iter().enumerate() {
        let changed = match parent {
            Some(parent) => stmt.execute(params![id, position as i32, parent]),
            None => stmt.execute(params![id, position as i32]),
        }
        .map_err(|e| e.to_string())?;

        // Узел успели удалить — транзакция откатится, фронт перечитает дерево
        if changed == 0 {
            return Err(format!("{level:?} {id} not found"));
        }
    }

    Ok(())
}

/// `sort_order` для узла, который встаёт в конец родителя (создание, копия, импорт).
/// У воркспейса `parent_id` не используется.
pub fn next_sort_order(level: TreeLevel, parent_id: &str) -> Result<i32, String> {
    next_sort_order_in(&*conn()?, level, parent_id)
}

fn next_sort_order_in(db: &Connection, level: TreeLevel, parent_id: &str) -> Result<i32, String> {
    let table = level.table();

    let next = match level.parent_column() {
        Some(column) => db.query_row(
            &format!("SELECT COALESCE(MAX(sort_order) + 1, 0) FROM {table} WHERE {column} = ?1"),
            params![parent_id],
            |row| row.get(0),
        ),
        None => db.query_row(&format!("SELECT COALESCE(MAX(sort_order) + 1, 0) FROM {table}"), [], |row| row.get(0)),
    };

    next.map_err(|e| e.to_string())
}

/// Пометка «опасно» — есть у проекта и консоли
pub fn update_node_danger(id: &str, node_type: &str, is_danger: bool, danger_label: &str) -> Result<(), String> {
    let table = match node_type {
        "project" => "projects",
        "console" => "consoles",
        _ => return Err("Unknown node type".to_string()),
    };

    execute(
        &format!("UPDATE {table} SET is_danger = ?2, danger_label = ?3 WHERE id = ?1"),
        params![id, is_danger as i32, danger_label],
    )
}

// ══════════════════════════════════════════════
// Wiki
// ══════════════════════════════════════════════

/// Страницы узла: закреплённые сверху, затем свежие
pub fn load_wiki_pages(parent_type: &str, parent_id: &str) -> Result<Vec<WikiPage>, String> {
    query_all(
        &*conn()?,
        &format!("SELECT {WIKI_COLUMNS} FROM wiki_pages WHERE parent_type = ?1 AND parent_id = ?2 ORDER BY pinned DESC, updated_at DESC"),
        params![parent_type, parent_id],
        wiki_from_row,
    )
}

/// Все страницы — для экспорта
pub fn load_all_wiki_pages() -> Result<Vec<WikiPage>, String> {
    query_all(&*conn()?, &format!("SELECT {WIKI_COLUMNS} FROM wiki_pages ORDER BY created_at"), [], wiki_from_row)
}

/// До 50 лучших совпадений полнотекстового поиска. Строка пользователя — набор
/// слов, а не синтаксис FTS5: кавычка, `-` или `NEAR` в поиске не дают ошибку
pub fn search_wiki_fts(query: &str) -> Result<Vec<WikiPage>, String> {
    let Some(query) = fts_query(query) else {
        return Ok(Vec::new());
    };

    let columns = WIKI_COLUMNS.split(", ").map(|c| format!("wp.{c}")).collect::<Vec<_>>().join(", ");

    query_all(
        &*conn()?,
        &format!("SELECT {columns} FROM wiki_pages wp JOIN wiki_fts ON wp.rowid = wiki_fts.rowid WHERE wiki_fts MATCH ?1 ORDER BY rank LIMIT 50"),
        params![query],
        wiki_from_row,
    )
}

/// Создать или обновить страницу; индекс поиска обновляют триггеры. Обновление — на
/// месте (не REPLACE): при REPLACE триггер удаления не срабатывает и индекс расходится
pub fn upsert_wiki_page(page: &WikiPage) -> Result<(), String> {
    let tags_json = serde_json::to_string(&page.tags).unwrap_or_default();

    execute(
        &format!(
            "INSERT INTO wiki_pages ({WIKI_COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET parent_type = excluded.parent_type, parent_id = excluded.parent_id,
                 title = excluded.title, content = excluded.content, tags = excluded.tags, pinned = excluded.pinned,
                 created_at = excluded.created_at, updated_at = excluded.updated_at"
        ),
        params![page.id, page.parent_type, page.parent_id, page.title, page.content, tags_json, page.pinned as i32, page.created_at, page.updated_at],
    )
}

pub fn delete_wiki_page_by_id(id: &str) -> Result<(), String> {
    execute("DELETE FROM wiki_pages WHERE id = ?1", params![id])
}

pub fn delete_all_wiki_pages() -> Result<(), String> {
    execute("DELETE FROM wiki_pages", [])
}

// ══════════════════════════════════════════════
// SSH-ключи в хранилище приложения
// ══════════════════════════════════════════════

pub fn load_ssh_keys() -> Result<Vec<SshKeyRecord>, String> {
    let db = conn()?;

    query_all(&db, &format!("SELECT {SSH_KEY_COLUMNS} FROM ssh_keys ORDER BY created_at, name"), [], ssh_key_from_row)
}

/// None — ключа с таким id нет
pub fn get_ssh_key(id: &str) -> Result<Option<SshKeyRecord>, String> {
    let db = conn()?;

    let found = db.query_row(&format!("SELECT {SSH_KEY_COLUMNS} FROM ssh_keys WHERE id = ?1"), params![id], ssh_key_from_row);

    match found {
        Ok(record) => Ok(Some(record)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub fn insert_ssh_key(r: &SshKeyRecord) -> Result<(), String> {
    execute(
        &format!("INSERT INTO ssh_keys ({SSH_KEY_COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5)"),
        params![r.id, r.name, r.private_key, r.public_key, r.created_at],
    )
}

pub fn rename_ssh_key(id: &str, name: &str) -> Result<(), String> {
    execute("UPDATE ssh_keys SET name = ?2 WHERE id = ?1", params![id, name])
}

/// Удалить ключ и отвязать консоли — одной транзакцией
pub fn delete_ssh_key(id: &str) -> Result<(), String> {
    let mut db = conn()?;

    let tx = db.transaction().map_err(|e| e.to_string())?;

    tx.execute("UPDATE consoles SET ssh_key_id = '' WHERE ssh_key_id = ?1", params![id]).map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM ssh_keys WHERE id = ?1", params![id]).map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())
}

// ══════════════════════════════════════════════
// Настройки
// ══════════════════════════════════════════════

/// Все настройки, кроме служебных `security.*` (хеш пароля не уходит
/// ни на фронт, ни в экспорт)
pub fn get_all_settings() -> Result<HashMap<String, String>, String> {
    let pairs = query_all(
        &*conn()?,
        "SELECT key, value FROM settings WHERE key NOT LIKE 'security.%'",
        [],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
    )?;

    Ok(pairs.into_iter().collect())
}

/// Нет настройки или БД недоступна — `default`
pub fn get_setting_str(key: &str, default: &str) -> String {
    setting(key).unwrap_or_else(|| default.to_string())
}

/// "true" / "1" — да; нет настройки или БД недоступна — `default`
pub fn get_setting_bool(key: &str, default: bool) -> bool {
    setting(key).map_or(default, |v| v == "true" || v == "1")
}

pub fn set_setting_value(key: &str, value: &str) -> Result<(), String> {
    execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)", params![key, value])
}

// ══════════════════════════════════════════════
// AI-чаты
// ══════════════════════════════════════════════

pub fn create_ai_session(id: &str, title: &str, provider: &str, model: &str) -> Result<AiSession, String> {
    let now = now_local("%Y-%m-%dT%H:%M:%S");

    execute(
        "INSERT INTO ai_sessions (id, title, provider, model, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
        params![id, title, provider, model, now],
    )?;

    Ok(AiSession {
        id: id.to_string(),
        title: title.to_string(),
        provider: provider.to_string(),
        model: model.to_string(),
        created_at: now.clone(),
        updated_at: now,
    })
}

/// Свежие сверху
pub fn load_ai_sessions() -> Result<Vec<AiSession>, String> {
    query_all(
        &*conn()?,
        "SELECT id, title, provider, model, created_at, updated_at FROM ai_sessions ORDER BY updated_at DESC",
        [],
        |row| {
            Ok(AiSession {
                id: row.get(0)?,
                title: row.get(1)?,
                provider: row.get(2)?,
                model: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        },
    )
}

pub fn rename_ai_session(id: &str, title: &str) -> Result<(), String> {
    execute(
        "UPDATE ai_sessions SET title = ?1, updated_at = ?2 WHERE id = ?3",
        params![title, now_local("%Y-%m-%dT%H:%M:%S"), id],
    )
}

/// Вместе с сообщениями (каскад)
pub fn delete_ai_session(id: &str) -> Result<(), String> {
    execute("DELETE FROM ai_sessions WHERE id = ?1", params![id])
}

/// Вместе с сообщениями (каскад)
pub fn delete_all_ai_sessions() -> Result<(), String> {
    execute("DELETE FROM ai_sessions", [])
}

/// В порядке написания
pub fn load_ai_messages(session_id: &str) -> Result<Vec<AiMessage>, String> {
    query_all(
        &*conn()?,
        "SELECT id, session_id, role, content, created_at FROM ai_messages WHERE session_id = ?1 ORDER BY created_at ASC",
        params![session_id],
        |row| {
            Ok(AiMessage {
                id: row.get(0)?,
                session_id: row.get(1)?,
                role: row.get(2)?,
                content: row.get(3)?,
                created_at: row.get(4)?,
            })
        },
    )
}

/// Сообщение + сессия поднимается наверх списка (updated_at)
pub fn save_ai_message(id: &str, session_id: &str, role: &str, content: &str) -> Result<AiMessage, String> {
    let db = conn()?;

    // Миллисекунды: сообщения одной секунды должны сортироваться в порядке записи
    let now = now_local("%Y-%m-%dT%H:%M:%S%.3f");

    db.execute(
        "INSERT INTO ai_messages (id, session_id, role, content, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, session_id, role, content, now],
    )
    .map_err(|e| e.to_string())?;

    db.execute("UPDATE ai_sessions SET updated_at = ?1 WHERE id = ?2", params![now, session_id])
        .map_err(|e| e.to_string())?;

    Ok(AiMessage {
        id: id.to_string(),
        session_id: session_id.to_string(),
        role: role.to_string(),
        content: content.to_string(),
        created_at: now,
    })
}

/// Финальный текст после стриминга
pub fn update_ai_message_content(id: &str, content: &str) -> Result<(), String> {
    execute("UPDATE ai_messages SET content = ?1 WHERE id = ?2", params![content, id])
}

pub fn clear_ai_session_messages(session_id: &str) -> Result<(), String> {
    execute("DELETE FROM ai_messages WHERE session_id = ?1", params![session_id])
}

// ══════════════════════════════════════════════
// Статистика использования
// ══════════════════════════════════════════════

/// Пакетная запись приращений: value += value для каждой строки, одной транзакцией
pub fn record_usage_stats(entries: &[UsageStat]) -> Result<(), String> {
    let mut db = conn()?;

    let tx = db.transaction().map_err(|e| e.to_string())?;

    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO usage_stats (day, hour, console_id, project_id, metric, value)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT(day, hour, console_id, metric) DO UPDATE SET value = value + excluded.value",
            )
            .map_err(|e| e.to_string())?;

        for e in entries.iter().filter(|e| is_valid_usage(e)) {
            stmt.execute(params![e.day, e.hour, e.console_id, e.project_id, e.metric, e.value])
                .map_err(|e| e.to_string())?;
        }
    }

    tx.commit().map_err(|e| e.to_string())
}

/// Все строки начиная с дня `since_day` (YYYY-MM-DD) — агрегирует фронт
pub fn get_usage_stats(since_day: &str) -> Result<Vec<UsageStat>, String> {
    let db = conn()?;

    prune_usage_stats(&db);

    query_all(
        &db,
        "SELECT day, hour, console_id, project_id, metric, value FROM usage_stats WHERE day >= ?1",
        params![since_day],
        |row| {
            Ok(UsageStat {
                day: row.get(0)?,
                hour: row.get(1)?,
                console_id: row.get(2)?,
                project_id: row.get(3)?,
                metric: row.get(4)?,
                value: row.get(5)?,
            })
        },
    )
}

pub fn clear_usage_stats() -> Result<(), String> {
    execute("DELETE FROM usage_stats", [])
}

// ══════════════════════════════════════════════
// Детали
// ══════════════════════════════════════════════

/// Шаги 1–2 init: Some — файл открыт и расшифрован (или создан); None — это не наш зашифрованный файл
fn open_encrypted(path: &Path) -> Result<Option<Connection>, rusqlite::Error> {
    let conn = Connection::open(path)?;

    // SQLCipher: ключ ОБЯЗАН быть первым PRAGMA до любых других операций
    conn.execute_batch(&format!("PRAGMA key='{}';", DB_KEY))?;

    // На незашифрованном (или чужом) файле первый же запрос падает
    let readable = conn.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)).is_ok();

    Ok(readable.then_some(conn))
}

/// Шаг 5 init. Не вышло — статистика просто полежит дольше.
fn prune_usage_stats(db: &Connection) {
    db.execute(
        "DELETE FROM usage_stats WHERE day < date('now', 'localtime', ?1)",
        params![format!("-{USAGE_KEEP_DAYS} days")],
    )
    .ok();
}

/// Мусор с фронта не пишем: день строго YYYY-MM-DD, час 0..23, приращение > 0
fn is_valid_usage(e: &UsageStat) -> bool {
    e.day.len() == 10 && (0..24).contains(&e.hour) && e.value > 0 && !e.metric.is_empty()
}

/// Поиск wiki: каждое слово — строкой в кавычках с поиском по началу слова, все
/// слова обязательны. None — искать нечего
fn fts_query(raw: &str) -> Option<String> {
    let words: Vec<String> = raw
        .split_whitespace()
        .map(|word| word.replace('"', ""))
        .filter(|word| !word.is_empty())
        .map(|word| format!("\"{word}\"*"))
        .collect();

    (!words.is_empty()).then(|| words.join(" "))
}

fn load_consoles(db: &Connection, project_id: &str) -> Result<Vec<ConsoleConfig>, String> {
    query_all(
        db,
        &format!("SELECT {CONSOLE_COLUMNS} FROM consoles WHERE project_id = ?1 ORDER BY sort_order, rowid"),
        params![project_id],
        console_from_row,
    )
}

/// INSERT OR REPLACE проекта (без консолей)
fn write_project(db: &Connection, proj: &Project) -> Result<(), String> {
    let env_json = serde_json::to_string(&proj.env_vars).unwrap_or_default();

    db.execute(
        &format!("INSERT OR REPLACE INTO projects ({PROJECT_COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)"),
        params![proj.id, proj.workspace_id, proj.name, proj.icon, proj.color, proj.path, proj.default_shell, env_json, proj.sort_order, proj.is_expanded as i32, proj.is_danger as i32, proj.danger_label],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// INSERT OR REPLACE консоли со всеми полями
fn write_console(db: &Connection, con: &ConsoleConfig) -> Result<(), String> {
    let env_json = con.env_vars.as_ref().map(|e| serde_json::to_string(e).unwrap_or_default());

    let quick_json = serde_json::to_string(&con.quick_commands).unwrap_or_else(|_| "[]".to_string());

    db.execute(
        &format!("INSERT OR REPLACE INTO consoles ({CONSOLE_COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24)"),
        params![con.id, con.project_id, con.name, con.shell_override, con.cwd_override, con.startup_cmd, env_json, con.sort_order, con.is_danger as i32, con.danger_label, con.connection_type, con.ssh_host, con.ssh_port, con.ssh_user, con.ssh_key_path, con.ssh_extra_args, con.ssh_passphrase, con.ssh_password, con.note, con.hosting, quick_json, con.icon, con.color, con.ssh_key_id],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

fn project_from_row(row: &Row) -> rusqlite::Result<Project> {
    let env_json: String = row.get(7)?;

    Ok(Project {
        id: row.get(0)?,
        workspace_id: row.get(1)?,
        name: row.get(2)?,
        icon: row.get(3)?,
        color: row.get(4)?,
        path: row.get(5)?,
        default_shell: row.get(6)?,
        env_vars: serde_json::from_str(&env_json).unwrap_or_default(),
        sort_order: row.get(8)?,
        is_expanded: row.get::<_, i32>(9)? != 0,
        is_danger: row.get::<_, i32>(10)? != 0,
        danger_label: row.get(11)?,
        consoles: Vec::new(),
    })
}

/// Колонки, добавленные миграциями, в старых строках могут быть NULL — читаем как значения по умолчанию
fn console_from_row(row: &Row) -> rusqlite::Result<ConsoleConfig> {
    let text = |i: usize| -> rusqlite::Result<String> { Ok(row.get::<_, Option<String>>(i)?.unwrap_or_default()) };

    let env_vars = row.get::<_, Option<String>>(6)?.and_then(|s| serde_json::from_str(&s).ok());

    let quick_commands = row
        .get::<_, Option<String>>(20)?
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    Ok(ConsoleConfig {
        id: row.get(0)?,
        project_id: row.get(1)?,
        name: row.get(2)?,
        shell_override: row.get(3)?,
        cwd_override: row.get(4)?,
        startup_cmd: row.get(5)?,
        env_vars,
        sort_order: row.get(7)?,
        is_danger: row.get::<_, i32>(8)? != 0,
        danger_label: row.get(9)?,
        connection_type: row.get::<_, Option<String>>(10)?.unwrap_or_else(|| "local".to_string()),
        ssh_host: text(11)?,
        ssh_port: row.get::<_, Option<i32>>(12)?.unwrap_or(22),
        ssh_user: text(13)?,
        ssh_key_path: text(14)?,
        ssh_extra_args: text(15)?,
        ssh_passphrase: text(16)?,
        ssh_password: text(17)?,
        note: text(18)?,
        hosting: text(19)?,
        quick_commands,
        icon: text(21)?,
        color: text(22)?,
        ssh_key_id: text(23)?,
    })
}

fn ssh_key_from_row(row: &Row) -> rusqlite::Result<SshKeyRecord> {
    Ok(SshKeyRecord {
        id: row.get(0)?,
        name: row.get(1)?,
        private_key: row.get(2)?,
        public_key: row.get(3)?,
        created_at: row.get(4)?,
    })
}

fn wiki_from_row(row: &Row) -> rusqlite::Result<WikiPage> {
    let tags_json: String = row.get(5)?;

    Ok(WikiPage {
        id: row.get(0)?,
        parent_type: row.get(1)?,
        parent_id: row.get(2)?,
        title: row.get(3)?,
        content: row.get(4)?,
        tags: serde_json::from_str(&tags_json).unwrap_or_default(),
        pinned: row.get::<_, i32>(6)? != 0,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

/// Выполнить запрос и собрать строки; строку, которая не разобралась, пропускаем
fn query_all<T>(
    db: &Connection,
    sql: &str,
    params: impl Params,
    map: impl FnMut(&Row) -> rusqlite::Result<T>,
) -> Result<Vec<T>, String> {
    let mut stmt = db.prepare(sql).map_err(|e| e.to_string())?;

    let rows: Vec<T> = stmt.query_map(params, map).map_err(|e| e.to_string())?.filter_map(|r| r.ok()).collect();

    Ok(rows)
}

/// Одна команда без результата
fn execute(sql: &str, params: impl Params) -> Result<(), String> {
    conn()?.execute(sql, params).map_err(|e| e.to_string())?;

    Ok(())
}

/// Значение настройки; None — нет такой или БД недоступна
fn setting(key: &str) -> Option<String> {
    let db = get_db().lock().ok()?;

    db.query_row("SELECT value FROM settings WHERE key = ?1", params![key], |row| row.get(0)).ok()
}

fn conn() -> Result<MutexGuard<'static, Connection>, String> {
    get_db().lock().map_err(|e| e.to_string())
}

fn get_db() -> &'static Mutex<Connection> {
    DB.get().expect("Database not initialized. Call db::init() first.")
}

fn now_local(format: &str) -> String {
    chrono::Local::now().format(format).to_string()
}

/// Папка данных приложения (БД, askpass-скрипт); создаётся при первом обращении
pub fn app_dir() -> PathBuf {
    // dirs::data_dir() возвращает:
    //   macOS:   ~/Library/Application Support/
    //   Linux:   ~/.local/share/
    //   Windows: C:\Users\<User>\AppData\Roaming\
    let dir = match std::env::var_os(DATA_DIR_ENV) {
        Some(dir) => PathBuf::from(dir),
        None => dirs::data_dir().unwrap_or_else(|| PathBuf::from(".")).join("consoles-work"),
    };

    // Не создалась — открытие файла в ней вернёт понятную ошибку
    std::fs::create_dir_all(&dir).ok();

    dir
}

fn db_path() -> PathBuf {
    app_dir().join("data.db")
}

/// Общая тестовая база для тестов всех модулей: глобальное соединение открыто на
/// файле во временной папке (там же askpass и публичные части ключей хранилища),
/// тесты с базой идут по одному, каждый начинает с пустых таблиц.
#[cfg(test)]
pub(crate) mod testing {
    use super::*;
    use std::sync::Once;

    static DIR: Once = Once::new();
    static OPENED: Once = Once::new();
    static SERIAL: Mutex<()> = Mutex::new(());

    /// Временная папка данных приложения — одна на прогон тестов
    pub fn data_dir() -> PathBuf {
        DIR.call_once(|| {
            let dir = std::env::temp_dir().join(format!("consoles-work-tests-{}", std::process::id()));

            let _ = std::fs::remove_dir_all(&dir);

            std::env::set_var(DATA_DIR_ENV, &dir);
        });

        app_dir()
    }

    /// Пустая база. Замок держать до конца теста — другие тесты с базой ждут
    pub fn fresh_db() -> MutexGuard<'static, ()> {
        // Упавший тест отравляет замок — следующим это не мешает
        let guard = SERIAL.lock().unwrap_or_else(|e| e.into_inner());

        data_dir();

        OPENED.call_once(|| init().expect("тестовая база не открылась"));

        conn()
            .expect("тестовая база занята")
            .execute_batch(
                "DELETE FROM workspaces; DELETE FROM wiki_pages;
                 DELETE FROM ai_sessions; DELETE FROM settings; DELETE FROM ssh_keys; DELETE FROM usage_stats;",
            )
            .expect("тестовая база не очистилась");

        guard
    }

    /// Новая in-memory база со всей схемой — для тестов SQL без глобального соединения
    pub fn memory_db() -> Connection {
        let conn = Connection::open_in_memory().expect("in-memory база");

        prepare(&conn).expect("схема");

        conn
    }

    pub fn workspace(id: &str, name: &str) -> Workspace {
        Workspace {
            id: id.into(),
            name: name.into(),
            icon: "📁".into(),
            color: "#58a6ff".into(),
            sort_order: 0,
            is_expanded: true,
            projects: Vec::new(),
        }
    }

    pub fn project(id: &str, workspace_id: &str) -> Project {
        Project {
            id: id.into(),
            workspace_id: workspace_id.into(),
            name: format!("project {id}"),
            icon: "📁".into(),
            color: "#58a6ff".into(),
            path: String::new(),
            default_shell: "bash".into(),
            env_vars: HashMap::new(),
            sort_order: 0,
            is_expanded: true,
            is_danger: false,
            danger_label: "PRODUCTION".into(),
            consoles: Vec::new(),
        }
    }

    /// SSH-консоль с паролем и passphrase — у секретов узнаваемые значения
    pub fn ssh_console(id: &str, project_id: &str) -> ConsoleConfig {
        ConsoleConfig {
            id: id.into(),
            project_id: project_id.into(),
            name: format!("console {id}"),
            shell_override: None,
            cwd_override: None,
            startup_cmd: None,
            env_vars: None,
            sort_order: 0,
            is_danger: false,
            danger_label: "PRODUCTION".into(),
            connection_type: "ssh".into(),
            ssh_host: "example.com".into(),
            ssh_port: 22,
            ssh_user: "deploy".into(),
            ssh_key_path: String::new(),
            ssh_extra_args: String::new(),
            ssh_passphrase: "SECRET-PHRASE".into(),
            ssh_password: "SECRET-PASSWORD".into(),
            note: String::new(),
            hosting: String::new(),
            quick_commands: Vec::new(),
            icon: String::new(),
            color: String::new(),
            ssh_key_id: String::new(),
        }
    }

    /// В глобальной базе: воркспейс w → проект p → консоль c
    pub fn seed_tree(w: &str, p: &str, c: &str) {
        save_workspace(&workspace(w, &format!("workspace {w}"))).expect("воркспейс");
        save_project(&project(p, w)).expect("проект");
        save_console(&ssh_console(c, p)).expect("консоль");
    }

    /// Новый ED25519: (приватный в OpenSSH, строка .pub с комментарием); passphrase пустая — без шифрования
    pub fn key_pair(comment: &str, passphrase: &str) -> (String, String) {
        use ssh_key::{Algorithm, LineEnding, PrivateKey};

        let mut rng = rand::rngs::OsRng;

        let mut key = PrivateKey::random(&mut rng, Algorithm::Ed25519).expect("ключ");

        key.set_comment(comment);

        let public = key.public_key().to_openssh().expect("публичная часть");

        let key = if passphrase.is_empty() { key } else { key.encrypt(&mut rng, passphrase).expect("шифрование ключа") };

        (key.to_openssh(LineEnding::LF).expect("OpenSSH").to_string(), public)
    }

    /// Временная папка для файлов одного теста
    pub fn temp_dir(name: &str) -> PathBuf {
        let dir = data_dir().join("tmp").join(name);

        let _ = std::fs::remove_dir_all(&dir);

        std::fs::create_dir_all(&dir).expect("временная папка");

        dir
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn expanded(conn: &Connection) -> i64 {
        conn.query_row("SELECT is_expanded FROM workspaces WHERE id = 'w'", [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn data_migrations_collapse_tree_once() {
        let conn = Connection::open_in_memory().unwrap();

        conn.execute_batch(SCHEMA).unwrap();

        conn.execute("INSERT INTO workspaces (id, name) VALUES ('w', 'w')", []).unwrap();

        apply_data_migrations(&conn).unwrap();

        assert_eq!(expanded(&conn), 0);

        // Пользователь раскрыл — повторный запуск не сворачивает снова
        conn.execute("UPDATE workspaces SET is_expanded = 1", []).unwrap();

        apply_data_migrations(&conn).unwrap();

        assert_eq!(expanded(&conn), 1);

        let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0)).unwrap();

        assert_eq!(version, DATA_MIGRATIONS.len() as i64);
    }

    fn ids(conn: &Connection, sql: &str) -> Vec<String> {
        query_all(conn, sql, [], |row| row.get(0)).unwrap()
    }

    #[test]
    fn reorder_moves_project_to_other_workspace_and_new_nodes_go_last() {
        let conn = Connection::open_in_memory().unwrap();

        conn.execute_batch(SCHEMA).unwrap();

        conn.execute_batch(
            "INSERT INTO workspaces (id, name) VALUES ('w1', 'w1'), ('w2', 'w2');
             INSERT INTO projects (id, workspace_id, name) VALUES ('a', 'w1', 'a'), ('b', 'w1', 'b'), ('c', 'w2', 'c');",
        )
        .unwrap();

        let order = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();

        // «b» перетащили в w2 перед «c»
        write_order(&conn, TreeLevel::Project, Some("w2"), &order(&["b", "c"])).unwrap();

        let w2 = "SELECT id FROM projects WHERE workspace_id = 'w2' ORDER BY sort_order, rowid";

        assert_eq!(ids(&conn, w2), ["b", "c"]);
        assert_eq!(ids(&conn, "SELECT id FROM projects WHERE workspace_id = 'w1'"), ["a"]);

        // Воркспейсы — без родителя
        write_order(&conn, TreeLevel::Workspace, None, &order(&["w2", "w1"])).unwrap();

        assert_eq!(ids(&conn, "SELECT id FROM workspaces ORDER BY sort_order, rowid"), ["w2", "w1"]);

        assert_eq!(next_sort_order_in(&conn, TreeLevel::Project, "w2").unwrap(), 2);
        assert_eq!(next_sort_order_in(&conn, TreeLevel::Project, "empty").unwrap(), 0);

        // Удалённый узел и проект без родителя — ошибка
        assert!(write_order(&conn, TreeLevel::Project, Some("w2"), &order(&["gone"])).is_err());
        assert!(write_order(&conn, TreeLevel::Console, None, &order(&["x"])).is_err());
    }

    // ── P0: схема, шифрование, каскады, секреты (docs/TESTING.md) ──

    fn tables(conn: &Connection) -> Vec<String> {
        ids(conn, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'wiki_fts_%' ORDER BY name")
    }

    /// R-DB-03
    #[test]
    fn prepare_creates_schema_and_is_idempotent() {
        let conn = testing::memory_db();

        let expected =
            ["ai_messages", "ai_sessions", "consoles", "projects", "settings", "ssh_keys", "usage_stats", "wiki_fts", "wiki_pages", "workspaces"];

        assert_eq!(tables(&conn), expected);

        conn.execute("INSERT INTO workspaces (id, name) VALUES ('w', 'keep me')", []).unwrap();

        prepare(&conn).unwrap();

        assert_eq!(ids(&conn, "SELECT name FROM workspaces"), ["keep me"]);
    }

    /// R-DB-04: база первых версий — без колонок, добавленных миграциями
    #[test]
    fn migrations_upgrade_old_console_table() {
        let conn = Connection::open_in_memory().unwrap();

        conn.execute_batch(
            "CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '📁',
                 color TEXT NOT NULL DEFAULT '#58a6ff', sort_order INTEGER NOT NULL DEFAULT 0, is_expanded INTEGER NOT NULL DEFAULT 1);
             CREATE TABLE projects (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
                 name TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '📁', color TEXT NOT NULL DEFAULT '#58a6ff', path TEXT NOT NULL DEFAULT '',
                 default_shell TEXT NOT NULL DEFAULT 'bash', env_vars TEXT NOT NULL DEFAULT '{}', sort_order INTEGER NOT NULL DEFAULT 0,
                 is_expanded INTEGER NOT NULL DEFAULT 1, is_danger INTEGER NOT NULL DEFAULT 0, danger_label TEXT NOT NULL DEFAULT 'PRODUCTION');
             CREATE TABLE consoles (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                 name TEXT NOT NULL, shell_override TEXT, cwd_override TEXT, startup_cmd TEXT, env_vars TEXT,
                 sort_order INTEGER NOT NULL DEFAULT 0, is_danger INTEGER NOT NULL DEFAULT 0, danger_label TEXT NOT NULL DEFAULT 'PRODUCTION',
                 connection_type TEXT NOT NULL DEFAULT 'local', ssh_host TEXT NOT NULL DEFAULT '', ssh_port INTEGER NOT NULL DEFAULT 22,
                 ssh_user TEXT NOT NULL DEFAULT '', ssh_passphrase TEXT NOT NULL DEFAULT '', ssh_password TEXT NOT NULL DEFAULT '',
                 ssh_key_path TEXT NOT NULL DEFAULT '', ssh_extra_args TEXT NOT NULL DEFAULT '');
             INSERT INTO workspaces (id, name) VALUES ('w', 'w');
             INSERT INTO projects (id, workspace_id, name) VALUES ('p', 'w', 'p');
             INSERT INTO consoles (id, project_id, name, connection_type, ssh_host) VALUES ('c', 'p', 'old', 'ssh', 'old.example');",
        )
        .unwrap();

        prepare(&conn).unwrap();

        let consoles = load_consoles(&conn, "p").unwrap();

        assert_eq!(consoles.len(), 1);
        assert_eq!((consoles[0].ssh_host.as_str(), consoles[0].ssh_key_id.as_str()), ("old.example", ""));
        assert!(consoles[0].quick_commands.is_empty());

        // Повторный запуск — миграции не ломаются на уже добавленных колонках
        prepare(&conn).unwrap();
    }

    /// R-DB-05
    #[test]
    fn database_file_is_encrypted() {
        let path = testing::temp_dir("encrypted").join("data.db");

        let conn = open_or_replace(&path).unwrap();

        prepare(&conn).unwrap();

        conn.execute("INSERT INTO settings (key, value) VALUES ('probe', 'PLAINTEXT-MARKER')", []).unwrap();

        drop(conn);

        let bytes = std::fs::read(&path).unwrap();

        assert!(!bytes.starts_with(b"SQLite format 3"));
        assert!(!bytes.windows(16).any(|w| w == b"PLAINTEXT-MARKER"));

        // Без ключа файл не читается
        let foreign = Connection::open(&path).unwrap();

        assert!(foreign.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)).is_err());

        // С ключом — читается
        let again = open_encrypted(&path).unwrap().expect("свой файл открывается");

        let value: String = again.query_row("SELECT value FROM settings WHERE key = 'probe'", [], |r| r.get(0)).unwrap();

        assert_eq!(value, "PLAINTEXT-MARKER");
    }

    /// R-DB-06
    #[test]
    fn plaintext_database_is_moved_aside() {
        let dir = testing::temp_dir("plaintext");
        let path = dir.join("data.db");

        let plain = Connection::open(&path).unwrap();

        plain.execute_batch("CREATE TABLE old (x TEXT); INSERT INTO old VALUES ('legacy');").unwrap();

        drop(plain);

        let conn = open_or_replace(&path).unwrap();

        assert!(tables(&conn).is_empty());

        let backup = Connection::open(dir.join("data.db.plaintext_backup")).unwrap();

        assert_eq!(ids(&backup, "SELECT x FROM old"), ["legacy"]);
    }

    /// R-DB-07
    #[test]
    fn deleting_parent_cascades_to_children() {
        let conn = testing::memory_db();

        conn.execute_batch(
            "INSERT INTO workspaces (id, name) VALUES ('w1', 'w1'), ('w2', 'w2');
             INSERT INTO projects (id, workspace_id, name) VALUES ('p1', 'w1', 'p1'), ('p2', 'w2', 'p2'), ('p3', 'w2', 'p3');
             INSERT INTO consoles (id, project_id, name) VALUES ('c1', 'p1', 'c1'), ('c2', 'p2', 'c2'), ('c3', 'p3', 'c3');
             INSERT INTO ai_sessions (id, created_at, updated_at) VALUES ('s1', '', ''), ('s2', '', '');
             INSERT INTO ai_messages (id, session_id, role, content, created_at) VALUES ('m1', 's1', 'user', 'a', ''), ('m2', 's2', 'user', 'b', '');",
        )
        .unwrap();

        conn.execute("DELETE FROM workspaces WHERE id = 'w1'", []).unwrap();

        assert_eq!(ids(&conn, "SELECT id FROM projects ORDER BY id"), ["p2", "p3"]);
        assert_eq!(ids(&conn, "SELECT id FROM consoles ORDER BY id"), ["c2", "c3"]);

        conn.execute("DELETE FROM projects WHERE id = 'p2'", []).unwrap();

        assert_eq!(ids(&conn, "SELECT id FROM consoles"), ["c3"]);

        conn.execute("DELETE FROM ai_sessions WHERE id = 's1'", []).unwrap();

        assert_eq!(ids(&conn, "SELECT id FROM ai_messages"), ["m2"]);
    }

    /// R-DB-07 через публичные функции: удалённый воркспейс не всплывает в дереве
    #[test]
    fn delete_workspace_removes_whole_subtree() {
        let _db = testing::fresh_db();

        testing::seed_tree("w1", "p1", "c1");
        testing::seed_tree("w2", "p2", "c2");

        delete_workspace_cascade("w1").unwrap();

        let tree = load_all_workspaces().unwrap();

        assert_eq!(tree.iter().map(|w| w.id.as_str()).collect::<Vec<_>>(), ["w2"]);

        let consoles: i64 = conn().unwrap().query_row("SELECT count(*) FROM consoles", [], |r| r.get(0)).unwrap();

        assert_eq!(consoles, 1);
    }

    /// R-DB-23
    #[test]
    fn deleting_ssh_key_unlinks_only_its_consoles() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c1");

        for (console, key) in [("c1", "k1"), ("c2", "k1"), ("c3", "k2")] {
            save_console(&ConsoleConfig { ssh_key_id: key.into(), ..testing::ssh_console(console, "p") }).unwrap();
        }

        for id in ["k1", "k2"] {
            insert_ssh_key(&SshKeyRecord {
                id: id.into(),
                name: id.into(),
                private_key: "PRIVATE".into(),
                public_key: "ssh-ed25519 AAAA".into(),
                created_at: String::new(),
            })
            .unwrap();
        }

        delete_ssh_key("k1").unwrap();

        assert!(get_ssh_key("k1").unwrap().is_none());
        assert!(get_ssh_key("k2").unwrap().is_some());

        let linked = ids(&conn().unwrap(), "SELECT id || '=' || ssh_key_id FROM consoles ORDER BY id");

        assert_eq!(linked, ["c1=", "c2=", "c3=k2"]);
    }

    /// R-DB-24
    #[test]
    fn security_settings_never_leave_the_database() {
        let _db = testing::fresh_db();

        set_setting_value("security.passwordHash", "$argon2id$secret").unwrap();
        set_setting_value("ui.theme", "dracula").unwrap();

        let all = get_all_settings().unwrap();

        assert_eq!(all.get("ui.theme").map(String::as_str), Some("dracula"));
        assert!(all.keys().all(|k| !k.starts_with("security.")));
    }

    /// R-DB-21: строка поиска — слова, а не синтаксис FTS5
    #[test]
    fn fts_query_quotes_every_word() {
        assert_eq!(fts_query("nginx reload").as_deref(), Some("\"nginx\"* \"reload\"*"));
        assert_eq!(fts_query("say \"hi\" -x NEAR(a b) *").as_deref(), Some("\"say\"* \"hi\"* \"-x\"* \"NEAR(a\"* \"b)\"* \"*\"*"));
        assert_eq!(fts_query("  \"\" "), None);
    }

    /// R-DB-21
    #[test]
    fn wiki_search_survives_special_characters() {
        let _db = testing::fresh_db();

        let page = |id: &str, title: &str, content: &str| WikiPage {
            id: id.into(),
            parent_type: "global".into(),
            parent_id: "global".into(),
            title: title.into(),
            content: content.into(),
            tags: vec![],
            pinned: false,
            created_at: String::new(),
            updated_at: String::new(),
        };

        upsert_wiki_page(&page("a", "Nginx", "sudo systemctl reload nginx")).unwrap();
        upsert_wiki_page(&page("b", "Postgres", "pg_dump -Fc mydb")).unwrap();

        let found = |q: &str| search_wiki_fts(q).unwrap().into_iter().map(|p| p.id).collect::<Vec<_>>();

        assert_eq!(found("ngi"), ["a"]);
        assert_eq!(found("RELOAD nginx"), ["a"]);
        assert!(found("reload postgres").is_empty());

        for query in ["\"", "-Fc", "pg_dump -", "NEAR", "a OR", "(", "*", "^", "nginx\"", "", "   "] {
            assert!(search_wiki_fts(query).is_ok(), "поиск {query:?} упал");
        }

        assert_eq!(found("-Fc"), ["b"]);
    }

    // ── P1: индекс поиска wiki следует за страницами (R-DB-19, R-DB-22) ──

    fn page(id: &str, title: &str) -> WikiPage {
        WikiPage {
            id: id.into(),
            parent_type: "global".into(),
            parent_id: "global".into(),
            title: title.into(),
            content: String::new(),
            tags: vec![],
            pinned: false,
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    fn search(q: &str) -> Vec<String> {
        search_wiki_fts(q).unwrap().into_iter().map(|p| format!("{}:{}", p.id, p.title)).collect()
    }

    /// R-DB-19, R-DB-22: правка, удаление и новая страница на освободившемся месте
    #[test]
    fn wiki_index_follows_edits_and_deletes() {
        let _db = testing::fresh_db();

        upsert_wiki_page(&page("a", "alpha")).unwrap();
        upsert_wiki_page(&page("a", "beta")).unwrap();

        assert!(search("alpha").is_empty());
        assert_eq!(search("beta"), ["a:beta"]);

        delete_wiki_page_by_id("a").unwrap();

        upsert_wiki_page(&page("b", "gamma")).unwrap();

        assert!(search("alpha").is_empty());
        assert!(search("beta").is_empty());
        assert_eq!(search("gamma"), ["b:gamma"]);

        delete_all_wiki_pages().unwrap();

        assert!(search("gamma").is_empty());
    }

    /// Старая база с накопленным мусором в индексе — правка данных №2 его убирает
    #[test]
    fn data_migration_rebuilds_stale_wiki_index() {
        let conn = Connection::open_in_memory().unwrap();

        conn.execute_batch(SCHEMA).unwrap();

        // Как в старых версиях: запись индекса без страницы и страница без записи
        conn.execute_batch(
            "DROP TRIGGER wiki_fts_insert;
             INSERT INTO wiki_fts(rowid, title, content, tags) VALUES (1, 'ghost', '', '[]');
             INSERT INTO wiki_pages (rowid, id, parent_type, parent_id, title, created_at, updated_at)
                 VALUES (1, 'real', 'global', 'global', 'actual', '', '');
             PRAGMA user_version = 1;",
        )
        .unwrap();

        apply_data_migrations(&conn).unwrap();

        let found = |q: &str| ids(&conn, &format!("SELECT wp.id FROM wiki_pages wp JOIN wiki_fts ON wp.rowid = wiki_fts.rowid WHERE wiki_fts MATCH '{q}'"));

        assert!(found("ghost").is_empty());
        assert_eq!(found("actual"), ["real"]);
    }

    // ── P1/P2: дерево, быстрые команды, wiki, AI, статистика (docs/TESTING.md) ──

    fn quick(id: &str) -> QuickCommand {
        QuickCommand {
            id: id.into(),
            label: id.into(),
            command: format!("echo {id}"),
            description: String::new(),
            color: String::new(),
            group: String::new(),
            confirm: false,
            run_count: 0,
            saved_chars: 0,
        }
    }

    fn console_ids() -> Vec<String> {
        ids(&conn().unwrap(), "SELECT id FROM consoles ORDER BY project_id, sort_order, rowid")
    }

    /// R-DB-08
    #[test]
    fn ai_session_delete_and_clear_touch_only_their_messages() {
        let _db = testing::fresh_db();

        create_ai_session("s1", "one", "openai", "").unwrap();
        create_ai_session("s2", "two", "openai", "").unwrap();

        for (id, session) in [("m1", "s1"), ("m2", "s1"), ("m3", "s2")] {
            save_ai_message(id, session, "user", id).unwrap();
        }

        clear_ai_session_messages("s1").unwrap();

        assert!(load_ai_messages("s1").unwrap().is_empty());
        assert_eq!(load_ai_messages("s2").unwrap().len(), 1);

        delete_ai_session("s2").unwrap();

        assert!(load_ai_messages("s2").unwrap().is_empty());
        assert_eq!(load_ai_sessions().unwrap().iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["s1"]);
    }

    /// R-DB-09
    #[test]
    fn tree_loads_in_sort_order() {
        let _db = testing::fresh_db();

        save_workspace(&Workspace { sort_order: 1, ..testing::workspace("w-second", "b") }).unwrap();
        save_workspace(&Workspace { sort_order: 0, ..testing::workspace("w-first", "a") }).unwrap();
        save_project(&Project { sort_order: 1, ..testing::project("p2", "w-first") }).unwrap();
        save_project(&testing::project("p1", "w-first")).unwrap();
        save_console(&ConsoleConfig { sort_order: 1, ..testing::ssh_console("c2", "p1") }).unwrap();
        save_console(&testing::ssh_console("c1", "p1")).unwrap();

        let tree = load_all_workspaces().unwrap();

        assert_eq!(tree.iter().map(|w| w.id.as_str()).collect::<Vec<_>>(), ["w-first", "w-second"]);
        assert_eq!(tree[0].projects.iter().map(|p| p.id.as_str()).collect::<Vec<_>>(), ["p1", "p2"]);
        assert_eq!(tree[0].projects[0].consoles.iter().map(|c| c.id.as_str()).collect::<Vec<_>>(), ["c1", "c2"]);
    }

    /// R-DB-10: правка из диалога не трогает порядок, раскрытие, команды и пометку «опасно»
    #[test]
    fn field_updates_keep_other_columns() {
        let _db = testing::fresh_db();

        save_workspace(&Workspace { sort_order: 5, is_expanded: false, ..testing::workspace("w", "old") }).unwrap();
        save_project(&Project { sort_order: 3, is_danger: true, ..testing::project("p", "w") }).unwrap();
        save_console(&ConsoleConfig { sort_order: 2, quick_commands: vec![quick("q")], ..testing::ssh_console("c", "p") }).unwrap();

        update_workspace_fields("w", "new", "🚀", "#fff").unwrap();

        update_project_fields(
            "p",
            &ProjectFields { name: "P".into(), icon: "x".into(), color: "#000".into(), path: "/srv".into(), default_shell: "zsh".into() },
        )
        .unwrap();

        update_console_config_fields("c", &ConsoleFields { name: "C".into(), ssh_host: "new.host".into(), ..Default::default() }).unwrap();

        let ws = &load_all_workspaces().unwrap()[0];
        let proj = &ws.projects[0];
        let con = &proj.consoles[0];

        assert_eq!((ws.name.as_str(), ws.sort_order, ws.is_expanded), ("new", 5, false));
        assert_eq!((proj.path.as_str(), proj.sort_order, proj.is_danger), ("/srv", 3, true));
        assert_eq!((con.ssh_host.as_str(), con.sort_order, con.quick_commands.len()), ("new.host", 2, 1));
        assert_eq!(con.ssh_password, "", "пароль из диалога пустой — очищается");
    }

    /// R-DB-11: JSON-колонки туда и обратно; испорченная — пустое значение, дерево загружается
    #[test]
    fn json_columns_roundtrip_and_survive_garbage() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c");

        let env = HashMap::from([("TOKEN".to_string(), "x=y".to_string())]);

        save_console(&ConsoleConfig { env_vars: Some(env.clone()), quick_commands: vec![quick("q")], ..testing::ssh_console("c2", "p") })
            .unwrap();

        conn().unwrap().execute("UPDATE consoles SET env_vars = '{broken', quick_commands = 'nope' WHERE id = 'c'", []).unwrap();
        conn().unwrap().execute("UPDATE projects SET env_vars = '[1]' WHERE id = 'p'", []).unwrap();

        let tree = load_all_workspaces().unwrap();

        let consoles = &tree[0].projects[0].consoles;

        assert!(tree[0].projects[0].env_vars.is_empty());
        assert_eq!((consoles[0].env_vars.clone(), consoles[0].quick_commands.len()), (None, 0));
        assert_eq!((consoles[1].env_vars.clone(), consoles[1].quick_commands[0].id.as_str()), (Some(env), "q"));
    }

    /// R-DB-12
    #[test]
    fn clone_console_copies_everything_but_identity() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c0");

        save_console(&ConsoleConfig {
            sort_order: 1,
            ssh_key_id: "key-1".into(),
            quick_commands: vec![quick("q")],
            ..testing::ssh_console("c", "p")
        })
        .unwrap();

        let copy = clone_console_by_id("c").unwrap();

        assert_ne!(copy.id, "c");
        assert_eq!(copy.name, "console c (copy)");
        assert_eq!(copy.sort_order, 2);
        assert_eq!((copy.ssh_key_id.as_str(), copy.ssh_password.as_str(), copy.quick_commands.len()), ("key-1", "SECRET-PASSWORD", 1));
        assert_eq!(console_ids().last(), Some(&copy.id));

        assert!(clone_console_by_id("missing").is_err());
    }

    /// R-DB-13
    #[test]
    fn clone_project_copies_consoles_with_new_ids() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c1");

        save_console(&testing::ssh_console("c2", "p")).unwrap();

        let copy = clone_project_by_id("p").unwrap();

        assert_eq!((copy.name.as_str(), copy.workspace_id.as_str(), copy.sort_order), ("project p (copy)", "w", 1));

        let reloaded = &load_all_workspaces().unwrap()[0].projects[1];

        assert_eq!(reloaded.id, copy.id);
        assert_eq!(reloaded.consoles.len(), 2);
        assert!(reloaded.consoles.iter().all(|c| c.project_id == copy.id && c.id != "c1" && c.id != "c2"));
    }

    /// R-DB-14
    #[test]
    fn quick_command_run_counts_only_its_command() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c0");

        save_console(&ConsoleConfig { quick_commands: vec![quick("a"), quick("b")], ..testing::ssh_console("c", "p") }).unwrap();

        record_quick_command_run("c", "b", 10).unwrap();

        let updated = record_quick_command_run("c", "b", 5).unwrap();

        assert_eq!((updated.run_count, updated.saved_chars), (2, 15));

        let commands = &load_all_workspaces().unwrap()[0].projects[0].consoles[1].quick_commands;

        assert_eq!((commands[0].run_count, commands[1].run_count), (0, 2));

        assert!(record_quick_command_run("c", "nope", 1).is_err());
        assert!(record_quick_command_run("nope", "a", 1).is_err());
    }

    /// R-DB-28: счётчик под общим замком — запуски из разных вкладок не теряются
    #[test]
    fn quick_command_runs_from_many_threads_are_not_lost() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c0");

        save_console(&ConsoleConfig { quick_commands: vec![quick("a")], ..testing::ssh_console("c", "p") }).unwrap();

        let threads: Vec<_> = (0..4)
            .map(|_| std::thread::spawn(|| (0..100).for_each(|_| { record_quick_command_run("c", "a", 1).unwrap(); })))
            .collect();

        threads.into_iter().for_each(|t| t.join().unwrap());

        let cmd = &load_all_workspaces().unwrap()[0].projects[0].consoles[1].quick_commands[0];

        assert_eq!((cmd.run_count, cmd.saved_chars), (400, 400));
    }

    /// R-DB-15, R-DB-16
    #[test]
    fn expanded_and_danger_flags() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c");

        set_node_expanded("w", "workspace", false).unwrap();
        set_node_expanded("p", "project", false).unwrap();
        set_node_expanded("c", "console", false).unwrap();

        update_node_danger("p", "project", true, "PROD").unwrap();
        update_node_danger("c", "console", true, "DB").unwrap();

        assert!(update_node_danger("w", "workspace", true, "x").is_err());

        let ws = &load_all_workspaces().unwrap()[0];
        let proj = &ws.projects[0];

        assert!(!ws.is_expanded && !proj.is_expanded);
        assert_eq!((proj.is_danger, proj.danger_label.as_str()), (true, "PROD"));
        assert_eq!((proj.consoles[0].is_danger, proj.consoles[0].danger_label.as_str()), (true, "DB"));
    }

    /// R-DB-17, R-DB-18
    #[test]
    fn reorder_consoles_across_projects() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p1", "a");

        save_project(&testing::project("p2", "w")).unwrap();
        save_console(&testing::ssh_console("b", "p1")).unwrap();
        save_console(&testing::ssh_console("x", "p2")).unwrap();

        reorder_nodes(TreeLevel::Console, Some("p2"), &["b".to_string(), "x".to_string()]).unwrap();

        assert_eq!(console_ids(), ["a", "b", "x"]);
        assert_eq!(ids(&conn().unwrap(), "SELECT project_id FROM consoles WHERE id = 'b'"), ["p2"]);

        reorder_nodes(TreeLevel::Console, Some("p1"), &[]).unwrap();

        assert_eq!(next_sort_order(TreeLevel::Console, "p2").unwrap(), 2);
        assert_eq!(next_sort_order(TreeLevel::Console, "empty").unwrap(), 0);
        assert_eq!(next_sort_order(TreeLevel::Workspace, "").unwrap(), 1);
    }

    /// R-DB-20
    #[test]
    fn wiki_pages_of_node_pinned_first_then_fresh() {
        let _db = testing::fresh_db();

        let page = |id: &str, parent: &str, pinned: bool, updated: &str| WikiPage {
            id: id.into(),
            parent_type: "console".into(),
            parent_id: parent.into(),
            title: id.into(),
            content: String::new(),
            tags: vec!["t".into()],
            pinned,
            created_at: String::new(),
            updated_at: updated.into(),
        };

        upsert_wiki_page(&page("old", "c", false, "2026-01-01")).unwrap();
        upsert_wiki_page(&page("new", "c", false, "2026-12-01")).unwrap();
        upsert_wiki_page(&page("pin", "c", true, "2025-01-01")).unwrap();
        upsert_wiki_page(&page("other", "c2", true, "2026-12-09")).unwrap();

        let pages = load_wiki_pages("console", "c").unwrap();

        assert_eq!(pages.iter().map(|p| p.id.as_str()).collect::<Vec<_>>(), ["pin", "new", "old"]);
        assert_eq!(pages[0].tags, ["t"]);
    }

    fn usage(day: &str, hour: i64, metric: &str, value: i64) -> UsageStat {
        UsageStat { day: day.into(), hour, console_id: "c".into(), project_id: "p".into(), metric: metric.into(), value }
    }

    /// R-DB-25, R-DB-26
    #[test]
    fn usage_stats_sum_skip_garbage_and_expire() {
        let _db = testing::fresh_db();

        let today = now_local("%Y-%m-%d");
        let old = (chrono::Local::now() - chrono::Duration::days(40)).format("%Y-%m-%d").to_string();

        record_usage_stats(&[
            usage(&today, 10, "input", 5),
            usage(&today, 10, "input", 7),
            usage(&today, 24, "input", 1),
            usage(&today, -1, "input", 1),
            usage("2026-1-1", 1, "input", 1),
            usage(&today, 11, "input", 0),
            usage(&today, 11, "", 3),
            usage(&old, 9, "input", 2),
        ])
        .unwrap();

        // Старое удаляется при чтении
        let stats = get_usage_stats("2000-01-01").unwrap();

        assert_eq!(stats.len(), 1);
        assert_eq!((stats[0].hour, stats[0].value), (10, 12));

        assert!(get_usage_stats("2999-01-01").unwrap().is_empty());

        clear_usage_stats().unwrap();

        assert!(get_usage_stats("2000-01-01").unwrap().is_empty());
    }

    /// R-DB-27: сообщения — в порядке записи, даже в одну миллисекунду; сессия поднимается наверх
    #[test]
    fn ai_messages_keep_order_and_bump_session() {
        let _db = testing::fresh_db();

        create_ai_session("s1", "one", "openai", "").unwrap();
        create_ai_session("s2", "two", "openai", "").unwrap();

        conn().unwrap().execute("UPDATE ai_sessions SET updated_at = '2000-01-01'", []).unwrap();

        for i in 0..50 {
            save_ai_message(&format!("m{i:02}"), "s1", "user", &i.to_string()).unwrap();
        }

        let order: Vec<String> = load_ai_messages("s1").unwrap().into_iter().map(|m| m.id).collect();

        assert_eq!(order, (0..50).map(|i| format!("m{i:02}")).collect::<Vec<_>>());
        assert_eq!(load_ai_sessions().unwrap()[0].id, "s1");

        update_ai_message_content("m00", "edited").unwrap();

        assert_eq!(load_ai_messages("s1").unwrap()[0].content, "edited");
    }
}
