// ══════════════════════════════════════════════════════════════════
// export.rs — шифрованный экспорт/импорт данных (.dchub)
// ══════════════════════════════════════════════════════════════════
//
// Перенос данных между установками; вызывается диалогами «Экспорт» и «Импорт».
//
// export_to_file — сохранить выбранное в файл:
//  1. Собираем разделы: дерево (все воркспейсы или выбранные), wiki — все
//     страницы, AI-чаты с сообщениями, глобальные быстрые команды, настройки
//     приложения, SSH-ключи хранилища (все, с приватной частью — поэтому
//     раздел только по явной галочке). Глобальные команды — отдельным разделом, не внутри настроек:
//     при импорте их сливают с текущими, а не перезаписывают. Стандартный
//     набор существует только на фронте, поэтому несохранённый список фронт
//     сохраняет до экспорта.
//  2. Шифруем: ключ из секрета приложения и, если задан, пароля пользователя.
//     Флаг пароля пишется в заголовок — импорт по нему понимает, что спросить пароль.
//  3. Пишем файл.
//
// preview_file — что внутри, без записи в БД:
//  1. Читаем и расшифровываем. Исходы: а) не .dchub или обрезан; б) файл под
//     паролем, а пароль не дан — диалог импорта по тексту этой ошибки
//     переходит к вводу пароля; в) неверный пароль; г) счётчики для превью.
//
// import_file — применить:
//  1. Расшифровываем, как в превью.
//  2. Режим «заменить» — сначала удаляем выбранные разделы (настройки не
//     удаляются, а перезаписываются; SSH-ключи не удаляются никогда — на них
//     могут ссылаться консоли, которые остаются).
//  2а. SSH-ключи — до дерева: тот же ключ (отпечаток), что уже есть, не
//     дублируется. Консоли из файла ссылаются на ключ в базе; ключа нет ни в
//     файле, ни в базе — ссылка остаётся, терминал скажет «ключ не найден».
//  3. Дерево — с новыми id, чтобы не столкнуться с существующими записями; в
//     режиме «добавить» одноимённый воркспейс получает суффикс «(import)».
//  4. Wiki: глобальные страницы — как есть; страницы узлов — к новым id узлов,
//     страница узла, которого нет в файле, пропускается. Дерево не
//     импортировали — страницы остаются на старых id (работает при импорте в ту же БД).
//  5. AI-чаты — новыми сессиями.
//  6. Настройки — поверх текущих, кроме пароля на вход (чужой пароль не
//     подхватываем) и глобальных команд (их раздел — шаг 7).
//  7. Глобальные быстрые команды. «Добавить» — к текущим только новые: дубль —
//     та же команда (без учёта пробелов); id, занятый другой командой, —
//     новый. «Заменить» — список из файла. Несохранённый список фронт
//     сохраняет до импорта, иначе стандартный набор пропал бы.
//  Исход: сколько глобальных команд и SSH-ключей добавлено и сколько
//  пропущено дублями — фронт пишет это в тост.
//  Транзакции нет: ошибка на середине оставляет уже записанное.
//
// Формат файла (менять только с новой версией MAGIC — старые файлы должны читаться):
//   [6 байт]   DCHUB1  — magic + версия
//   [1 байт]   flags   — 0x01 = защищён паролем пользователя
//   [32 байта] salt    — для PBKDF2
//   [12 байт]  nonce   — для AES-256-GCM
//   [4 байта]  len     — длина зашифрованных данных (LE u32)
//   [N байт]   ciphertext — AES-256-GCM(payload_json)
// Ключ: PBKDF2-HMAC-SHA256(APP_SECRET [+ ':' + user_password], salt, 100000)
// Payload: JSON с полем "_verify" — отличает верную расшифровку от мусора.

use std::collections::{HashMap, HashSet};

use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Key, Nonce,
};
use pbkdf2::pbkdf2_hmac;
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use sha2::Sha256;

use crate::commands::{AiMessage, AiSession, QuickCommand, WikiPage, Workspace};
use crate::db::TreeLevel;
use crate::ssh_vault::SshKeyRecord;

// Внутренний секрет приложения (не секретный от reverse-engineering,
// но защищает файл от случайного открытия другими программами)
const APP_SECRET: &[u8] = b"consoles-work-v1-app-2026";
const MAGIC: &[u8] = b"DCHUB1";
const PBKDF2_ITERATIONS: u32 = 100_000;
const VERIFY_VALUE: &str = "dchub-v1-ok";

const FLAG_USER_PASSWORD: u8 = 0x01;
const SALT_LEN: usize = 32;
const NONCE_LEN: usize = 12;
const HEADER_LEN: usize = MAGIC.len() + 1 + SALT_LEN + NONCE_LEN + 4;

/// Глобальные быстрые команды — JSON-список в этой настройке (то же имя — GLOBAL_QUICK_KEY в globalQuickCommands.ts)
const GLOBAL_QUICK_KEY: &str = "quickCommands.global";

/// Шаг «б» превью: по этому тексту ImportDialog переходит к вводу пароля
const ERR_PASSWORD_REQUIRED: &str = "Файл защищён паролем";

// ── Типы ──

/// Какие разделы экспортировать / импортировать
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sections {
    pub tree: bool,
    pub wiki: bool,
    pub ai: bool,
    pub settings: bool,
    /// Глобальные быстрые команды; старый фронт поля не шлёт — раздел выключен
    #[serde(default)]
    pub global_quick: bool,
    /// SSH-ключи хранилища приложения
    #[serde(default)]
    pub ssh_keys: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImportMode {
    /// Добавить к существующему, одноимённые воркспейсы — с суффиксом
    Merge,
    /// Удалить выбранные разделы и записать из файла
    Replace,
}

// Поля snake_case — это формат файла, не IPC: не переименовывать
#[derive(Debug, Serialize, Deserialize)]
pub struct ExportPayload {
    pub _verify: String,
    pub exported_at: String,
    pub tree: Vec<Workspace>,
    pub wiki: Vec<WikiPage>,
    pub ai: Vec<AiSessionExport>,
    #[serde(default)]
    pub settings: HashMap<String, String>,
    /// Файлы до этого раздела его не содержат — пустой список
    #[serde(default)]
    pub global_quick_commands: Vec<QuickCommand>,
    #[serde(default)]
    pub ssh_keys: Vec<SshKeyRecord>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AiSessionExport {
    pub session: AiSession,
    pub messages: Vec<AiMessage>,
}

/// Превью для ImportDialog
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreview {
    pub exported_at: String,
    pub workspace_count: usize,
    pub project_count: usize,
    pub console_count: usize,
    pub wiki_count: usize,
    pub ai_session_count: usize,
    pub ai_message_count: usize,
    pub settings_count: usize,
    pub global_quick_count: usize,
    pub ssh_key_count: usize,
    pub has_password: bool,
}

/// Итог импорта для тоста ImportDialog
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub global_quick_added: usize,
    pub global_quick_skipped: usize,
    pub ssh_keys_added: usize,
    /// Ключи, которые уже были в хранилище (тот же отпечаток)
    pub ssh_keys_existing: usize,
}

// ══════════════════════════════════════════════
// Сценарии
// ══════════════════════════════════════════════

/// `workspace_ids` пусто или None — все воркспейсы
pub fn export_to_file(
    path: &str,
    sections: Sections,
    user_password: Option<&str>,
    workspace_ids: Option<&[String]>,
) -> Result<(), String> {
    // 1. Разделы.
    let tree = if sections.tree {
        let all = crate::db::load_all_workspaces()?;

        match workspace_ids {
            Some(ids) if !ids.is_empty() => all.into_iter().filter(|ws| ids.contains(&ws.id)).collect(),
            _ => all,
        }
    } else {
        Vec::new()
    };

    let wiki = if sections.wiki { crate::db::load_all_wiki_pages()? } else { Vec::new() };

    let ai = if sections.ai {
        crate::db::load_ai_sessions()?
            .into_iter()
            .map(|session| {
                let messages = crate::db::load_ai_messages(&session.id)?;

                Ok(AiSessionExport { session, messages })
            })
            .collect::<Result<Vec<_>, String>>()?
    } else {
        Vec::new()
    };

    let settings = if sections.settings {
        let mut all = crate::db::get_all_settings()?;

        all.remove(GLOBAL_QUICK_KEY);

        all
    } else {
        HashMap::new()
    };

    let global_quick_commands = if sections.global_quick { load_global_quick() } else { Vec::new() };

    let ssh_keys = if sections.ssh_keys { crate::ssh_vault::records()? } else { Vec::new() };

    let payload = ExportPayload {
        _verify: VERIFY_VALUE.to_string(),
        exported_at: chrono::Utc::now().to_rfc3339(),
        tree,
        wiki,
        ai,
        settings,
        global_quick_commands,
        ssh_keys,
    };

    // 2. Шифрование.
    let json = serde_json::to_vec(&payload).map_err(|e| e.to_string())?;

    let encrypted = encrypt(&json, non_empty(user_password))?;

    // 3. Файл.
    std::fs::write(path, encrypted).map_err(|e| format!("Ошибка записи файла: {e}"))
}

pub fn preview_file(path: &str, user_password: Option<&str>) -> Result<ImportPreview, String> {
    // 1. Расшифровка.
    let password = non_empty(user_password);

    let payload = read_payload(path, password)?;

    // г) Счётчики.
    let projects = payload.tree.iter().flat_map(|ws| &ws.projects);

    Ok(ImportPreview {
        exported_at: payload.exported_at.clone(),
        workspace_count: payload.tree.len(),
        project_count: projects.clone().count(),
        console_count: projects.map(|p| p.consoles.len()).sum(),
        wiki_count: payload.wiki.len(),
        ai_session_count: payload.ai.len(),
        ai_message_count: payload.ai.iter().map(|s| s.messages.len()).sum(),
        settings_count: payload.settings.len(),
        global_quick_count: payload.global_quick_commands.len(),
        ssh_key_count: payload.ssh_keys.len(),
        has_password: password.is_some(),
    })
}

pub fn import_file(
    path: &str,
    user_password: Option<&str>,
    sections: Sections,
    mode: ImportMode,
) -> Result<ImportResult, String> {
    // 1. Расшифровка.
    let payload = read_payload(path, non_empty(user_password))?;

    // 2. «Заменить» — очистить выбранные разделы.
    if mode == ImportMode::Replace {
        clear_sections(sections)?;
    }

    // 2а. SSH-ключи: id в файле → id в базе, для консолей.
    let keys = if sections.ssh_keys { crate::ssh_vault::import_records(payload.ssh_keys)? } else { Default::default() };

    // 3. Дерево с новыми id: старый id → новый, для перепривязки wiki.
    let id_map = if sections.tree { import_tree(payload.tree, mode, &keys.id_map)? } else { HashMap::new() };

    // 4. Wiki.
    if sections.wiki {
        import_wiki(payload.wiki, sections.tree, &id_map)?;
    }

    // 5. AI-чаты.
    if sections.ai {
        import_ai(payload.ai)?;
    }

    // 6. Настройки, кроме пароля на вход и глобальных команд.
    if sections.settings {
        let applicable = payload
            .settings
            .iter()
            .filter(|(key, _)| !key.starts_with(crate::security::PREFIX) && key.as_str() != GLOBAL_QUICK_KEY);

        for (key, value) in applicable {
            crate::db::set_setting_value(key, value)?;
        }
    }

    // 7. Глобальные быстрые команды.
    let (quick_added, quick_skipped) =
        if sections.global_quick { import_global_quick(payload.global_quick_commands, mode)? } else { (0, 0) };

    Ok(ImportResult {
        global_quick_added: quick_added,
        global_quick_skipped: quick_skipped,
        ssh_keys_added: keys.added,
        ssh_keys_existing: keys.existing,
    })
}

// ══════════════════════════════════════════════
// Детали
// ══════════════════════════════════════════════

/// Пустой пароль из диалога — то же, что без пароля
fn non_empty(password: Option<&str>) -> Option<&str> {
    password.filter(|p| !p.is_empty())
}

/// Шаг 1 превью и импорта: прочитать, расшифровать и проверить файл
fn read_payload(path: &str, user_password: Option<&str>) -> Result<ExportPayload, String> {
    let file = std::fs::read(path).map_err(|e| format!("Ошибка чтения файла: {e}"))?;

    let json = decrypt(&file, user_password)?;

    let payload: ExportPayload =
        serde_json::from_slice(&json).map_err(|e| format!("Ошибка разбора файла: {e}"))?;

    if payload._verify != VERIFY_VALUE {
        return Err("Файл повреждён: неверная верификационная фраза".to_string());
    }

    Ok(payload)
}

/// Шаг 2 экспорта: payload → байты файла .dchub
fn encrypt(payload: &[u8], user_password: Option<&str>) -> Result<Vec<u8>, String> {
    let mut salt = [0u8; SALT_LEN];
    let mut nonce = [0u8; NONCE_LEN];

    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);

    let ciphertext = cipher(user_password, &salt)
        .encrypt(Nonce::from_slice(&nonce), payload)
        .map_err(|e| format!("Encryption error: {e}"))?;

    let flags = if user_password.is_some() { FLAG_USER_PASSWORD } else { 0 };

    let mut out = Vec::with_capacity(HEADER_LEN + ciphertext.len());

    out.extend_from_slice(MAGIC);
    out.push(flags);
    out.extend_from_slice(&salt);
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&(ciphertext.len() as u32).to_le_bytes());
    out.extend_from_slice(&ciphertext);

    Ok(out)
}

/// Шаг 1 превью: байты файла → payload; исходы «а»–«в»
fn decrypt(data: &[u8], user_password: Option<&str>) -> Result<Vec<u8>, String> {
    if data.len() < HEADER_LEN {
        return Err("Файл повреждён или имеет неверный формат".to_string());
    }

    let (magic, rest) = data.split_at(MAGIC.len());
    let (flags, rest) = (rest[0], &rest[1..]);
    let (salt, rest) = rest.split_at(SALT_LEN);
    let (nonce, rest) = rest.split_at(NONCE_LEN);
    let (len, ciphertext) = rest.split_at(4);

    if magic != MAGIC {
        return Err("Не является файлом .dchub".to_string());
    }

    if flags & FLAG_USER_PASSWORD != 0 && user_password.is_none() {
        return Err(ERR_PASSWORD_REQUIRED.to_string());
    }

    let len = u32::from_le_bytes([len[0], len[1], len[2], len[3]]) as usize;

    let Some(ciphertext) = ciphertext.get(..len) else {
        return Err("Файл обрезан или повреждён".to_string());
    };

    cipher(user_password, salt)
        .decrypt(Nonce::from_slice(nonce), ciphertext)
        .map_err(|_| "Неверный пароль или файл повреждён".to_string())
}

/// AES-256-GCM с ключом из секрета приложения и пароля пользователя
fn cipher(user_password: Option<&str>, salt: &[u8]) -> Aes256Gcm {
    let mut material = APP_SECRET.to_vec();

    if let Some(password) = user_password {
        material.push(b':');
        material.extend_from_slice(password.as_bytes());
    }

    let mut key = [0u8; 32];

    pbkdf2_hmac::<Sha256>(&material, salt, PBKDF2_ITERATIONS, &mut key);

    Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key))
}

/// Шаг 2 импорта: удалить выбранные разделы (настройки не удаляются — перезаписываются)
fn clear_sections(sections: Sections) -> Result<(), String> {
    if sections.tree {
        crate::db::delete_all_workspaces()?;
    }

    if sections.wiki {
        crate::db::delete_all_wiki_pages()?;
    }

    if sections.ai {
        crate::db::delete_all_ai_sessions()?;
    }

    Ok(())
}

/// Шаг 3 импорта: записать дерево с новыми id; вернуть карту «старый id → новый».
/// `key_map` — id SSH-ключей из файла → id в базе (шаг 2а)
fn import_tree(tree: Vec<Workspace>, mode: ImportMode, key_map: &HashMap<String, String>) -> Result<HashMap<String, String>, String> {
    let existing_names = crate::db::get_workspace_names()?;

    let mut id_map = HashMap::new();

    // Воркспейсы, затем их проекты, затем консоли — родитель всегда записан раньше
    let mut projects = Vec::new();

    for mut ws in tree {
        if mode == ImportMode::Merge && existing_names.contains(&ws.name) {
            ws.name = format!("{} (import)", ws.name);
        }

        let ws_id = assign_new_id(&mut ws.id, &mut id_map);

        // Импортированные воркспейсы — после уже имеющихся, в порядке файла
        ws.sort_order = crate::db::next_sort_order(TreeLevel::Workspace, "")?;

        crate::db::save_workspace(&ws)?;

        projects.extend(ws.projects.into_iter().map(|p| (ws_id.clone(), p)));
    }

    let mut consoles = Vec::new();

    for (ws_id, mut proj) in projects {
        proj.workspace_id = ws_id;

        let proj_id = assign_new_id(&mut proj.id, &mut id_map);

        crate::db::save_project(&proj)?;

        consoles.extend(proj.consoles.into_iter().map(|c| (proj_id.clone(), c)));
    }

    for (proj_id, mut con) in consoles {
        con.project_id = proj_id;

        if let Some(key_id) = key_map.get(&con.ssh_key_id) {
            con.ssh_key_id = key_id.clone();
        }

        assign_new_id(&mut con.id, &mut id_map);

        crate::db::save_console(&con)?;
    }

    Ok(id_map)
}

/// Шаг 3 импорта: дать узлу новый id, запомнить старый → новый; вернуть новый
fn assign_new_id(id: &mut String, id_map: &mut HashMap<String, String>) -> String {
    let new_id = uuid::Uuid::new_v4().to_string();

    id_map.insert(std::mem::replace(id, new_id.clone()), new_id.clone());

    new_id
}

/// Шаг 7 импорта: слить (или заменить) и сохранить список; (добавлено, пропущено дублями)
fn import_global_quick(incoming: Vec<QuickCommand>, mode: ImportMode) -> Result<(usize, usize), String> {
    let current = if mode == ImportMode::Replace { Vec::new() } else { load_global_quick() };

    let merged = merge_global_quick(current, incoming);

    let json = serde_json::to_string(&merged.commands).map_err(|e| e.to_string())?;

    crate::db::set_setting_value(GLOBAL_QUICK_KEY, &json)?;

    Ok((merged.added, merged.skipped))
}

/// Шаг 1 экспорта и шаг 7 импорта: список из настройки. Нет или битый — пусто:
/// несохранённый стандартный набор фронт записывает до вызова, битый на фронте
/// тоже показывается стандартным набором и тоже перезаписывается.
fn load_global_quick() -> Vec<QuickCommand> {
    let raw = crate::db::get_setting_str(GLOBAL_QUICK_KEY, "");

    serde_json::from_str(&raw).unwrap_or_default()
}

/// Шаг 7 импорта: итог слияния списков
struct MergedQuick {
    commands: Vec<QuickCommand>,
    added: usize,
    skipped: usize,
}

/// Шаг 7 импорта: к текущим — команды из файла, которых ещё нет. Дубль — та же
/// команда без учёта пробелов (в том числе повтор внутри самого файла); id,
/// уже занятый, заменяется новым. Счётчики запусков едут вместе с командой.
fn merge_global_quick(current: Vec<QuickCommand>, incoming: Vec<QuickCommand>) -> MergedQuick {
    let mut seen_commands: HashSet<String> = current.iter().map(|c| command_key(&c.command)).collect();
    let mut seen_ids: HashSet<String> = current.iter().map(|c| c.id.clone()).collect();
    let mut commands = current;
    let mut skipped = 0;

    let before = commands.len();

    for mut cmd in incoming {
        if !seen_commands.insert(command_key(&cmd.command)) {
            skipped += 1;

            continue;
        }

        if !seen_ids.insert(cmd.id.clone()) {
            cmd.id = uuid::Uuid::new_v4().to_string();

            seen_ids.insert(cmd.id.clone());
        }

        commands.push(cmd);
    }

    let added = commands.len() - before;

    MergedQuick { commands, added, skipped }
}

/// Шаг 7 импорта: команда для сравнения на дубли — пробелы и переводы строк схлопнуты
fn command_key(command: &str) -> String {
    command.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Шаг 4 импорта: страницы с новыми id, страницы узлов — к новым id узлов
fn import_wiki(pages: Vec<WikiPage>, tree_imported: bool, id_map: &HashMap<String, String>) -> Result<(), String> {
    for mut page in pages {
        let Some(parent_id) = wiki_parent(&page, tree_imported, id_map) else {
            continue;
        };

        page.id = uuid::Uuid::new_v4().to_string();
        page.parent_id = parent_id;

        crate::db::upsert_wiki_page(&page)?;
    }

    Ok(())
}

/// Шаг 4 импорта: к какому узлу привязать страницу; None — узла нет в файле, страница пропускается
fn wiki_parent(page: &WikiPage, tree_imported: bool, id_map: &HashMap<String, String>) -> Option<String> {
    if page.parent_type == "global" || !tree_imported {
        return Some(page.parent_id.clone());
    }

    id_map.get(&page.parent_id).cloned()
}

/// Шаг 5 импорта: каждый чат — новой сессией со своими сообщениями
fn import_ai(chats: Vec<AiSessionExport>) -> Result<(), String> {
    for AiSessionExport { session, messages } in chats {
        let session_id = uuid::Uuid::new_v4().to_string();

        crate::db::create_ai_session(&session_id, &session.title, &session.provider, &session.model)?;

        for msg in messages {
            crate::db::save_ai_message(&uuid::Uuid::new_v4().to_string(), &session_id, &msg.role, &msg.content)?;
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_with_and_without_password() {
        for password in [None, Some("secret")] {
            let file = encrypt(b"payload", password).unwrap();

            assert_eq!(decrypt(&file, password).unwrap(), b"payload");
        }
    }

    #[test]
    fn password_protected_file_asks_for_password() {
        let file = encrypt(b"payload", Some("secret")).unwrap();

        assert_eq!(decrypt(&file, None).unwrap_err(), ERR_PASSWORD_REQUIRED);
        assert!(decrypt(&file, Some("wrong")).is_err());
    }

    fn quick(id: &str, command: &str) -> QuickCommand {
        serde_json::from_value(serde_json::json!({ "id": id, "label": command, "command": command })).unwrap()
    }

    #[test]
    fn merge_global_quick_skips_duplicates_and_renames_taken_ids() {
        let current = vec![quick("std.diskFree", "df -h"), quick("a", "uptime")];

        let incoming = vec![
            quick("x", "df   -h"),         // та же команда, другие пробелы — дубль
            quick("a", "free -h"),         // новая команда с занятым id
            quick("y", "docker ps -a"),    // новая
            quick("z", "docker ps -a\n"), // повтор внутри файла — дубль
        ];

        let merged = merge_global_quick(current, incoming);

        let commands: Vec<&str> = merged.commands.iter().map(|c| c.command.as_str()).collect();

        assert_eq!(commands, ["df -h", "uptime", "free -h", "docker ps -a"]);
        assert_eq!((merged.added, merged.skipped), (2, 2));
        assert_ne!(merged.commands[2].id, "a");
        assert_eq!(merged.commands[3].id, "y");
    }

    #[test]
    fn old_files_without_global_quick_still_parse() {
        let json = r#"{"_verify":"dchub-v1-ok","exported_at":"","tree":[],"wiki":[],"ai":[]}"#;

        let payload: ExportPayload = serde_json::from_str(json).unwrap();

        assert!(payload.global_quick_commands.is_empty());
    }

    #[test]
    fn truncated_file_is_rejected() {
        let file = encrypt(b"payload", None).unwrap();

        assert!(decrypt(&file[..file.len() - 1], None).is_err());
        assert!(decrypt(&file[..HEADER_LEN - 1], None).is_err());
    }

    // ── P0: формат, пароль, импорт в базу (docs/TESTING.md, R-EX-*) ──

    use crate::commands::ConsoleConfig;
    use crate::db::testing;

    /// Файлы, выпущенные версией 0.2.0, — их должны читать все следующие версии
    const GOLDEN: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/export-v0.2.0.dchub");
    const GOLDEN_WITH_PASSWORD: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/export-v0.2.0-password.dchub");
    const GOLDEN_PASSWORD: &str = "golden";

    fn all_sections() -> Sections {
        Sections { tree: true, wiki: true, ai: true, settings: true, global_quick: true, ssh_keys: true }
    }

    fn write_payload(path: &std::path::Path, payload: &ExportPayload, password: Option<&str>) {
        std::fs::write(path, encrypt(&serde_json::to_vec(payload).unwrap(), password).unwrap()).unwrap();
    }

    fn wiki(id: &str, parent_type: &str, parent_id: &str) -> WikiPage {
        WikiPage {
            id: id.into(),
            parent_type: parent_type.into(),
            parent_id: parent_id.into(),
            title: format!("page {id}"),
            content: format!("text of {id}"),
            tags: vec![],
            pinned: false,
            created_at: "2026-12-01 10:00:00".into(),
            updated_at: "2026-12-01 10:00:00".into(),
        }
    }

    fn ai_session(id: &str) -> AiSession {
        AiSession {
            id: id.into(),
            title: "chat".into(),
            provider: "anthropic".into(),
            model: "claude".into(),
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    fn ai_message(id: &str, role: &str, content: &str) -> AiMessage {
        AiMessage { id: id.into(), session_id: "s-file".into(), role: role.into(), content: content.into(), created_at: String::new() }
    }

    /// Содержимое файла: воркспейс «Work» → проект → две консоли (одна с ключом из файла,
    /// другая — с ключом, которого нет нигде), wiki всех видов, чат, настройки с чужим
    /// паролем и чужими глобальными командами, две глобальные команды, ключ
    fn sample_payload(key: &(String, String)) -> ExportPayload {
        let mut ws = testing::workspace("w-file", "Work");
        let mut proj = testing::project("p-file", "w-file");

        proj.consoles = vec![
            ConsoleConfig { ssh_key_id: "k-file".into(), ..testing::ssh_console("c-file", "p-file") },
            ConsoleConfig { ssh_key_id: "missing-key".into(), ..testing::ssh_console("c-nokey", "p-file") },
        ];

        ws.projects = vec![proj];

        ExportPayload {
            _verify: VERIFY_VALUE.into(),
            exported_at: "2026-12-09T00:00:00Z".into(),
            tree: vec![ws],
            wiki: vec![
                wiki("g", "global", "global"),
                wiki("on-ws", "workspace", "w-file"),
                wiki("on-console", "console", "c-file"),
                wiki("orphan", "project", "not-in-file"),
            ],
            ai: vec![AiSessionExport {
                session: ai_session("s-file"),
                messages: vec![ai_message("m1", "user", "привет"), ai_message("m2", "assistant", "здравствуйте")],
            }],
            settings: HashMap::from([
                ("ui.theme".to_string(), "dracula".to_string()),
                ("security.passwordHash".to_string(), "$argon2id$someone-else".to_string()),
                (GLOBAL_QUICK_KEY.to_string(), r#"[{"id":"from-settings","label":"x","command":"rm -rf /"}]"#.to_string()),
            ]),
            global_quick_commands: vec![quick("q1", "uptime"), quick("q2", "df -h")],
            ssh_keys: vec![SshKeyRecord {
                id: "k-file".into(),
                name: "deploy".into(),
                private_key: key.0.clone(),
                public_key: key.1.clone(),
                created_at: String::new(),
            }],
        }
    }

    fn workspace_names() -> Vec<String> {
        crate::db::load_all_workspaces().unwrap().into_iter().map(|w| w.name).collect()
    }

    fn all_consoles() -> Vec<ConsoleConfig> {
        crate::db::load_all_workspaces().unwrap().into_iter().flat_map(|w| w.projects).flat_map(|p| p.consoles).collect()
    }

    /// Фронт (ImportDialog.tsx, isPasswordRequired) узнаёт «нужен пароль» по этому тексту
    #[test]
    fn password_required_error_matches_frontend() {
        assert!(ERR_PASSWORD_REQUIRED.contains("защищён паролем"));
    }

    /// R-EX-06, R-EX-07
    #[test]
    fn wrong_or_unexpected_password_is_an_error() {
        let protected = encrypt(b"payload", Some("pw")).unwrap();

        assert_eq!(decrypt(&protected, Some("bad")).unwrap_err(), "Неверный пароль или файл повреждён");

        let open = encrypt(b"payload", None).unwrap();

        assert!(decrypt(&open, Some("pw")).is_err());

        // Пустой пароль из диалога — то же, что без пароля
        let dir = testing::temp_dir("empty-password");

        let path = dir.join("p.dchub");

        std::fs::write(&path, &protected).unwrap();

        assert_eq!(read_payload(path.to_str().unwrap(), non_empty(Some(""))).unwrap_err(), ERR_PASSWORD_REQUIRED);
    }

    /// R-EX-08: порча любой части файла — ошибка, а не паника и не «пустой импорт»
    #[test]
    fn any_corruption_is_rejected() {
        let file = encrypt(b"payload", Some("pw")).unwrap();

        let corrupt = |pos: usize, value: u8| {
            let mut bytes = file.clone();

            bytes[pos] = value;

            bytes
        };

        let len_pos = MAGIC.len() + 1 + SALT_LEN + NONCE_LEN;

        let cases = [
            (corrupt(0, b'X'), Some("pw")),                                                 // magic
            (corrupt(MAGIC.len(), 0), None), // снят флаг пароля: без пароля всё равно не открыть
            (corrupt(MAGIC.len() + 1, file[MAGIC.len() + 1] ^ 1), Some("pw")),              // соль
            (corrupt(MAGIC.len() + 1 + SALT_LEN, file[MAGIC.len() + 1 + SALT_LEN] ^ 1), Some("pw")), // nonce
            (corrupt(len_pos + 3, 0xFF), Some("pw")),                                       // длина больше файла
            (corrupt(len_pos, file[len_pos].wrapping_sub(1)), Some("pw")),                  // длина на байт меньше
            (corrupt(file.len() - 1, file[file.len() - 1] ^ 1), Some("pw")),                // бит шифротекста
        ];

        for (i, (bytes, password)) in cases.iter().enumerate() {
            assert!(decrypt(bytes, *password).is_err(), "случай {i} прошёл");
        }
    }

    /// R-EX-10
    #[test]
    fn every_export_has_fresh_salt_and_nonce() {
        let a = encrypt(b"same", Some("pw")).unwrap();
        let b = encrypt(b"same", Some("pw")).unwrap();

        let salt_nonce = MAGIC.len() + 1..MAGIC.len() + 1 + SALT_LEN + NONCE_LEN;

        assert_ne!(a[salt_nonce.clone()], b[salt_nonce]);
        assert_ne!(a, b);
    }

    /// R-EX-11
    #[test]
    fn exported_file_has_no_plaintext() {
        let _db = testing::fresh_db();

        let key = testing::key_pair("k", "");

        testing::seed_tree("w", "p", "c");

        crate::db::upsert_wiki_page(&wiki("x", "global", "global")).unwrap();

        crate::db::insert_ssh_key(&sample_payload(&key).ssh_keys[0]).unwrap();

        let path = testing::temp_dir("plaintext-export").join("out.dchub");

        export_to_file(path.to_str().unwrap(), all_sections(), None, None).unwrap();

        let bytes = std::fs::read(&path).unwrap();

        for marker in ["SECRET-PASSWORD", "SECRET-PHRASE", "example.com", "PRIVATE KEY", "text of x", "_verify"] {
            assert!(!bytes.windows(marker.len()).any(|w| w == marker.as_bytes()), "{marker} в файле открытым текстом");
        }
    }

    /// R-EX-15: «Объединить» — одноимённый воркспейс с суффиксом, всё с новыми id, своё не тронуто
    #[test]
    fn merge_import_keeps_existing_data() {
        let _db = testing::fresh_db();

        crate::db::save_workspace(&testing::workspace("w-db", "Work")).unwrap();
        crate::db::save_project(&testing::project("p-db", "w-db")).unwrap();
        crate::db::save_console(&testing::ssh_console("c-db", "p-db")).unwrap();

        let path = testing::temp_dir("merge").join("in.dchub");

        write_payload(&path, &sample_payload(&testing::key_pair("k", "")), None);

        import_file(path.to_str().unwrap(), None, all_sections(), ImportMode::Merge).unwrap();

        assert_eq!(workspace_names(), ["Work", "Work (import)"]);

        let ids: Vec<String> = all_consoles().into_iter().map(|c| c.id).collect();

        assert!(ids.contains(&"c-db".to_string()));
        assert!(!ids.contains(&"c-file".to_string()));
        assert_eq!(ids.len(), 3);
    }

    /// R-EX-16: «Заменить» — дерево, wiki, чаты из файла; ключи хранилища не удаляются
    #[test]
    fn replace_import_keeps_vault_keys() {
        let _db = testing::fresh_db();

        testing::seed_tree("w-db", "p-db", "c-db");

        crate::db::upsert_wiki_page(&wiki("old", "global", "global")).unwrap();
        crate::db::create_ai_session("s-db", "old chat", "openai", "").unwrap();
        crate::db::set_setting_value("ui.theme", "light").unwrap();

        let own_key = testing::key_pair("own", "");

        crate::db::insert_ssh_key(&SshKeyRecord {
            id: "k-db".into(),
            name: "own".into(),
            private_key: own_key.0,
            public_key: own_key.1,
            created_at: String::new(),
        })
        .unwrap();

        let path = testing::temp_dir("replace").join("in.dchub");

        write_payload(&path, &sample_payload(&testing::key_pair("k", "")), Some("pw"));

        import_file(path.to_str().unwrap(), Some("pw"), all_sections(), ImportMode::Replace).unwrap();

        assert_eq!(workspace_names(), ["Work"]);

        let titles: Vec<String> = crate::db::load_all_wiki_pages().unwrap().into_iter().map(|p| p.title).collect();

        assert!(!titles.contains(&"page old".to_string()));

        let chats: Vec<String> = crate::db::load_ai_sessions().unwrap().into_iter().map(|s| s.title).collect();

        assert_eq!(chats, ["chat"]);

        assert_eq!(crate::db::load_ssh_keys().unwrap().len(), 2);
        assert_eq!(crate::db::get_setting_str("ui.theme", ""), "dracula");
    }

    /// R-EX-17: тот же файл дважды — копия, без конфликтов id и без второго ключа
    #[test]
    fn importing_same_file_twice_does_not_collide() {
        let _db = testing::fresh_db();

        let path = testing::temp_dir("twice").join("in.dchub");

        write_payload(&path, &sample_payload(&testing::key_pair("k", "")), None);

        let first = import_file(path.to_str().unwrap(), None, all_sections(), ImportMode::Merge).unwrap();
        let second = import_file(path.to_str().unwrap(), None, all_sections(), ImportMode::Merge).unwrap();

        assert_eq!(workspace_names(), ["Work", "Work (import)"]);
        assert_eq!((first.ssh_keys_added, second.ssh_keys_added, second.ssh_keys_existing), (1, 0, 1));
        assert_eq!((second.global_quick_added, second.global_quick_skipped), (0, 2));

        let ids: HashSet<String> = all_consoles().into_iter().map(|c| c.id).collect();

        assert_eq!(ids.len(), 4);
    }

    /// R-EX-20: чужой пароль на вход и глобальные команды из раздела настроек не применяются
    #[test]
    fn imported_settings_skip_password_and_global_quick() {
        let _db = testing::fresh_db();

        let path = testing::temp_dir("settings").join("in.dchub");

        write_payload(&path, &sample_payload(&testing::key_pair("k", "")), None);

        import_file(path.to_str().unwrap(), None, all_sections(), ImportMode::Merge).unwrap();

        assert_eq!(crate::db::get_setting_str("security.passwordHash", ""), "");
        assert!(!crate::security::is_set());

        let quick: Vec<String> = load_global_quick().into_iter().map(|c| c.id).collect();

        assert_eq!(quick, ["q1", "q2"]);
    }

    /// R-EX-21: ключ импортируется до дерева, консоли ссылаются на ключ в базе
    #[test]
    fn imported_consoles_point_to_vault_keys() {
        let _db = testing::fresh_db();

        let key = testing::key_pair("k", "");

        // Тот же ключ уже есть в базе под своим id — дубля не будет
        crate::db::insert_ssh_key(&SshKeyRecord {
            id: "6f9619ff-8b86-d011-b42d-00cf4fc964ff".into(),
            name: "already here".into(),
            private_key: key.0.clone(),
            public_key: key.1.clone(),
            created_at: String::new(),
        })
        .unwrap();

        let path = testing::temp_dir("keys").join("in.dchub");

        write_payload(&path, &sample_payload(&key), None);

        let result = import_file(path.to_str().unwrap(), None, all_sections(), ImportMode::Merge).unwrap();

        assert_eq!((result.ssh_keys_added, result.ssh_keys_existing), (0, 1));

        let links: HashSet<String> = all_consoles().into_iter().map(|c| c.ssh_key_id).collect();

        assert_eq!(links, HashSet::from(["6f9619ff-8b86-d011-b42d-00cf4fc964ff".to_string(), "missing-key".to_string()]));
    }

    /// R-EX-09: файлы версии 0.2.0 читаются и импортируются
    #[test]
    fn golden_files_from_v0_2_0_still_import() {
        let _db = testing::fresh_db();

        let plain = preview_file(GOLDEN, None).unwrap();
        let protected = preview_file(GOLDEN_WITH_PASSWORD, Some(GOLDEN_PASSWORD)).unwrap();

        assert_eq!(preview_file(GOLDEN_WITH_PASSWORD, None).unwrap_err(), ERR_PASSWORD_REQUIRED);

        for preview in [&plain, &protected] {
            let counts = (preview.workspace_count, preview.project_count, preview.console_count, preview.wiki_count);

            assert_eq!(counts, (1, 1, 2, 4));
            assert_eq!((preview.ai_session_count, preview.ai_message_count), (1, 2));
            assert_eq!((preview.settings_count, preview.global_quick_count, preview.ssh_key_count), (3, 2, 1));
        }

        import_file(GOLDEN_WITH_PASSWORD, Some(GOLDEN_PASSWORD), all_sections(), ImportMode::Merge).unwrap();

        assert_eq!(workspace_names(), ["Work"]);

        let keys = crate::db::load_ssh_keys().unwrap();

        assert_eq!(keys.len(), 1);

        let consoles = all_consoles();

        assert!(consoles.iter().any(|c| c.ssh_key_id == keys[0].id && c.ssh_password == "SECRET-PASSWORD"));

        // Wiki: страница воркспейса — у нового id, страница узла не из файла — пропущена
        let ws_id = crate::db::load_all_workspaces().unwrap()[0].id.clone();

        let pages = crate::db::load_all_wiki_pages().unwrap();

        assert_eq!(pages.len(), 3);
        assert!(pages.iter().any(|p| p.parent_type == "workspace" && p.parent_id == ws_id));
    }

    /// Пересоздать золотые файлы — только при осознанной смене формата (новый MAGIC):
    /// cargo test write_golden_files -- --ignored
    #[test]
    #[ignore]
    fn write_golden_files() {
        let payload = sample_payload(&testing::key_pair("golden", ""));

        write_payload(std::path::Path::new(GOLDEN), &payload, None);
        write_payload(std::path::Path::new(GOLDEN_WITH_PASSWORD), &payload, Some(GOLDEN_PASSWORD));
    }

    // ── P1/P2: что попадает в файл и как ложится в базу (docs/TESTING.md) ──

    fn export_and_read(sections: Sections, workspace_ids: Option<&[String]>) -> ExportPayload {
        let path = testing::temp_dir("export-read").join("out.dchub");

        export_to_file(path.to_str().unwrap(), sections, None, workspace_ids).unwrap();

        read_payload(path.to_str().unwrap(), None).unwrap()
    }

    /// R-EX-12, R-EX-13
    #[test]
    fn export_selected_workspaces_and_preview_counts() {
        let _db = testing::fresh_db();

        testing::seed_tree("w1", "p1", "c1");
        testing::seed_tree("w2", "p2", "c2");

        crate::db::save_console(&testing::ssh_console("c3", "p2")).unwrap();

        let only_w2 = export_and_read(all_sections(), Some(&["w2".to_string()]));

        assert_eq!(only_w2.tree.iter().map(|w| w.id.as_str()).collect::<Vec<_>>(), ["w2"]);

        assert_eq!(export_and_read(all_sections(), Some(&[])).tree.len(), 2);

        let path = testing::temp_dir("preview").join("all.dchub");

        export_to_file(path.to_str().unwrap(), all_sections(), None, None).unwrap();

        let preview = preview_file(path.to_str().unwrap(), None).unwrap();

        assert_eq!((preview.workspace_count, preview.project_count, preview.console_count, preview.has_password), (2, 2, 3, false));
    }

    /// R-EX-14
    #[test]
    fn sections_left_out_stay_empty() {
        let _db = testing::fresh_db();

        testing::seed_tree("w", "p", "c");

        crate::db::upsert_wiki_page(&wiki("x", "global", "global")).unwrap();
        crate::db::create_ai_session("s", "chat", "openai", "").unwrap();
        crate::db::set_setting_value("ui.theme", "dracula").unwrap();
        crate::db::set_setting_value(GLOBAL_QUICK_KEY, r#"[{"id":"q","label":"q","command":"uptime"}]"#).unwrap();

        let nothing = Sections { tree: false, wiki: false, ai: false, settings: false, global_quick: false, ssh_keys: false };

        let empty = export_and_read(nothing, None);

        assert!(empty.tree.is_empty() && empty.wiki.is_empty() && empty.ai.is_empty() && empty.settings.is_empty());
        assert!(empty.global_quick_commands.is_empty() && empty.ssh_keys.is_empty());

        let full = export_and_read(all_sections(), None);

        assert_eq!(full.settings.get("ui.theme").map(String::as_str), Some("dracula"));
        assert!(!full.settings.contains_key(GLOBAL_QUICK_KEY), "глобальные команды — своим разделом");
        assert_eq!(full.global_quick_commands.len(), 1);
    }

    /// R-EX-22, R-EX-24
    #[test]
    fn imported_chats_and_workspaces_keep_order() {
        let _db = testing::fresh_db();

        testing::seed_tree("w-db", "p-db", "c-db");

        let mut payload = sample_payload(&testing::key_pair("k", ""));

        payload.tree.push(testing::workspace("w-file-2", "Second"));

        payload.ai[0].messages = (0..30).map(|i| ai_message(&format!("m{i}"), "user", &format!("text {i}"))).collect();

        let path = testing::temp_dir("order").join("in.dchub");

        write_payload(&path, &payload, None);

        import_file(path.to_str().unwrap(), None, all_sections(), ImportMode::Merge).unwrap();

        assert_eq!(workspace_names(), ["workspace w-db", "Work", "Second"]);

        let session = &crate::db::load_ai_sessions().unwrap()[0];

        assert_ne!(session.id, "s-file");

        let texts: Vec<String> = crate::db::load_ai_messages(&session.id).unwrap().into_iter().map(|m| m.content).collect();

        assert_eq!(texts, (0..30).map(|i| format!("text {i}")).collect::<Vec<_>>());
    }

    /// R-EX-23: «Заменить» — список ровно из файла
    #[test]
    fn replace_takes_global_quick_list_from_file() {
        let _db = testing::fresh_db();

        crate::db::set_setting_value(GLOBAL_QUICK_KEY, r#"[{"id":"mine","label":"m","command":"htop"}]"#).unwrap();

        let path = testing::temp_dir("quick-replace").join("in.dchub");

        write_payload(&path, &sample_payload(&testing::key_pair("k", "")), None);

        let only_quick = Sections { tree: false, wiki: false, ai: false, settings: false, global_quick: true, ssh_keys: false };

        let result = import_file(path.to_str().unwrap(), None, only_quick, ImportMode::Replace).unwrap();

        assert_eq!((result.global_quick_added, result.global_quick_skipped), (2, 0));
        assert_eq!(load_global_quick().into_iter().map(|c| c.id).collect::<Vec<_>>(), ["q1", "q2"]);
        assert!(workspace_names().is_empty(), "дерево не выбрано — не тронуто");
    }

    /// R-EX-25
    #[test]
    fn large_export_roundtrips() {
        let _db = testing::fresh_db();

        let mut ws = testing::workspace("w", "Big");

        ws.projects = (0..20)
            .map(|p| {
                let mut proj = testing::project(&format!("p{p}"), "w");

                proj.consoles = (0..50).map(|c| testing::ssh_console(&format!("c{p}-{c}"), &proj.id)).collect();

                proj
            })
            .collect();

        let mut payload = sample_payload(&testing::key_pair("k", ""));

        payload.tree = vec![ws];
        payload.wiki = (0..500).map(|i| WikiPage { content: "x".repeat(2000), ..wiki(&format!("g{i}"), "global", "global") }).collect();

        let path = testing::temp_dir("large").join("big.dchub");

        let started = std::time::Instant::now();

        write_payload(&path, &payload, Some("pw"));

        let preview = preview_file(path.to_str().unwrap(), Some("pw")).unwrap();

        import_file(path.to_str().unwrap(), Some("pw"), all_sections(), ImportMode::Merge).unwrap();

        assert_eq!((preview.console_count, preview.wiki_count), (1000, 500));
        assert_eq!(all_consoles().len(), 1000);
        assert!(started.elapsed() < std::time::Duration::from_secs(30), "{:?}", started.elapsed());
    }

    /// R-EX-19: wiki без дерева — страницы на прежних id узлов (импорт в ту же базу), все до одной
    #[test]
    fn wiki_without_tree_keeps_parent_ids() {
        let _db = testing::fresh_db();

        let path = testing::temp_dir("wiki-only").join("in.dchub");

        write_payload(&path, &sample_payload(&testing::key_pair("k", "")), None);

        let wiki_only = Sections { tree: false, wiki: true, ai: false, settings: false, global_quick: false, ssh_keys: false };

        import_file(path.to_str().unwrap(), None, wiki_only, ImportMode::Merge).unwrap();

        let mut parents: Vec<String> = crate::db::load_all_wiki_pages().unwrap().into_iter().map(|p| p.parent_id).collect();

        parents.sort();

        assert_eq!(parents, ["c-file", "global", "not-in-file", "w-file"]);
        assert!(workspace_names().is_empty());
    }
}

