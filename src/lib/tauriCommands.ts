// ══════════════════════════════════════════════
// tauriCommands — обёртки над Rust-командами (src-tauri/src/commands.rs)
// ══════════════════════════════════════════════
// Единственное место, где фронт вызывает invoke(). Аргументы — camelCase,
// Rust принимает их в snake_case (serde).

import { invoke } from "@tauri-apps/api/core";
import type { Workspace, Project, ConsoleConfig, QuickCommand, WikiPage, AiSession, AiMessage, SshKeyFile, SshKeysReport, SpawnPtyRequest, StoredSshKey, ProjectFields, ConsoleFields, TreeNodeType } from "../types";

export interface DbInfo {
  path: string;
  dirPath: string;
  sizeBytes: number;
  createdAt: string;
}

// ── Дерево проектов ──

export async function loadAllWorkspaces(): Promise<Workspace[]> {
  return invoke<Workspace[]>("load_workspaces");
}

export async function createWorkspace(
  name: string,
  icon: string,
  color: string
): Promise<Workspace> {
  return invoke<Workspace>("create_workspace", { name, icon, color });
}

export async function updateWorkspace(
  id: string,
  name: string,
  icon: string,
  color: string
): Promise<void> {
  return invoke("update_workspace", { id, name, icon, color });
}

export async function deleteWorkspace(id: string): Promise<void> {
  return invoke("delete_workspace", { id });
}

export async function createProject(workspaceId: string, fields: ProjectFields): Promise<Project> {
  return invoke<Project>("create_project", { workspaceId, fields });
}

export async function updateProject(id: string, fields: ProjectFields): Promise<void> {
  return invoke("update_project", { id, fields });
}

export async function deleteProject(id: string): Promise<void> {
  return invoke("delete_project", { id });
}

export async function createConsole(projectId: string, fields: ConsoleFields): Promise<ConsoleConfig> {
  return invoke<ConsoleConfig>("create_console", { projectId, fields });
}

export async function updateConsole(id: string, name: string): Promise<void> {
  return invoke("update_console", { id, name });
}

/** Все поля из диалога настроек консоли */
export async function updateConsoleConfig(id: string, fields: ConsoleFields): Promise<void> {
  return invoke("update_console_config", { id, fields });
}

export async function setConsoleQuickCommands(id: string, commands: QuickCommand[]): Promise<void> {
  return invoke("set_console_quick_commands", { id, commands });
}

// Учесть запуск быстрой команды; возвращает команду с обновлёнными счётчиками
/** savedChars — сэкономленные символы этого запуска (savedChars в quickCommandParams.ts) */
export async function recordQuickCommandRun(consoleId: string, commandId: string, savedChars: number): Promise<QuickCommand> {
  return invoke("record_quick_command_run", { consoleId, commandId, savedChars });
}

export async function deleteConsole(id: string): Promise<void> {
  return invoke("delete_console", { id });
}

// ── PTY (терминал) ──

/** Возвращает pty_id — id сессии на Rust-стороне */
export async function spawnPty(request: SpawnPtyRequest): Promise<number> {
  return invoke<number>("spawn_pty", { request });
}

export async function writeToPty(
  ptyId: number,
  data: string
): Promise<void> {
  return invoke("write_to_pty", { ptyId, data });
}

/** Двоичный ввод xterm (`onBinary`): каждый символ строки — один байт 0–255 */
export async function writeBinaryToPty(ptyId: number, data: string): Promise<void> {
  return invoke("write_binary_to_pty", { ptyId, data: Array.from(data, (c) => c.charCodeAt(0) & 0xff) });
}

export async function resizePty(
  ptyId: number,
  cols: number,
  rows: number
): Promise<void> {
  return invoke("resize_pty", { ptyId, cols, rows });
}

export async function killPty(ptyId: number): Promise<void> {
  return invoke("kill_pty", { ptyId });
}

// ── Wiki ──

export async function loadWikiPages(
  parentType: string,
  parentId: string
): Promise<WikiPage[]> {
  return invoke<WikiPage[]>("load_wiki_pages", { parentType, parentId });
}

export async function saveWikiPage(page: WikiPage): Promise<void> {
  return invoke("save_wiki_page", { page });
}

export async function deleteWikiPage(id: string): Promise<void> {
  return invoke("delete_wiki_page", { id });
}

export async function searchWiki(query: string): Promise<WikiPage[]> {
  return invoke<WikiPage[]>("search_wiki", { query });
}

export async function setNodeDanger(
  id: string,
  nodeType: string,
  isDanger: boolean,
  dangerLabel: string
): Promise<void> {
  return invoke("set_node_danger", { id, nodeType, isDanger, dangerLabel });
}

export async function setNodeExpanded(
  id: string,
  nodeType: string,
  isExpanded: boolean
): Promise<void> {
  return invoke("set_node_expanded", { id, nodeType, isExpanded });
}

export async function cloneConsole(id: string): Promise<ConsoleConfig> {
  return invoke<ConsoleConfig>("clone_console", { id });
}

export async function cloneProject(id: string): Promise<Project> {
  return invoke<Project>("clone_project", { id });
}

// ── Настройки ──

export async function getSettings(): Promise<Record<string, string>> {
  return invoke<Record<string, string>>("get_settings");
}

export async function setSetting(key: string, value: string): Promise<void> {
  return invoke("set_setting", { key, value });
}

// ── Окна ──

/** Окно тренажёра печати (app_shell.rs): открыть или показать уже открытое */
export async function openTypingWindow(title: string): Promise<void> {
  return invoke("open_typing_window", { title });
}

// ── Пароль на вход ──

export async function isPasswordSet(): Promise<boolean> {
  return invoke<boolean>("is_password_set");
}

export async function verifyPassword(password: string): Promise<boolean> {
  return invoke<boolean>("verify_password", { password });
}

/** current — текущий пароль (null, если ещё не задан); пустой newPassword снимает защиту */
export async function setPassword(current: string | null, newPassword: string): Promise<void> {
  return invoke("set_password", { current, newPassword });
}

export async function getDbInfo(): Promise<DbInfo> {
  return invoke<DbInfo>("get_db_info");
}

export async function quitApp(): Promise<void> {
  return invoke("quit_app");
}

export async function resetQuitDialog(): Promise<void> {
  return invoke("reset_quit_dialog");
}

// ── AI чат-сессии ──

export async function createAiSession(
  title: string,
  provider: string,
  model: string
): Promise<AiSession> {
  return invoke<AiSession>("create_ai_session", { title, provider, model });
}

export async function loadAiSessions(): Promise<AiSession[]> {
  return invoke<AiSession[]>("load_ai_sessions");
}

export async function renameAiSession(id: string, title: string): Promise<void> {
  return invoke("rename_ai_session", { id, title });
}

export async function deleteAiSession(id: string): Promise<void> {
  return invoke("delete_ai_session", { id });
}

export async function loadAiMessages(sessionId: string): Promise<AiMessage[]> {
  return invoke<AiMessage[]>("load_ai_messages", { sessionId });
}

export async function saveAiMessage(
  id: string,
  sessionId: string,
  role: string,
  content: string
): Promise<AiMessage> {
  return invoke<AiMessage>("save_ai_message", { id, sessionId, role, content });
}

export async function updateAiMessage(id: string, content: string): Promise<void> {
  return invoke("update_ai_message", { id, content });
}

export async function clearAiSession(sessionId: string): Promise<void> {
  return invoke("clear_ai_session", { sessionId });
}

// ── Экспорт/импорт ──

export interface ImportPreview {
  exportedAt: string;
  workspaceCount: number;
  projectCount: number;
  consoleCount: number;
  wikiCount: number;
  aiSessionCount: number;
  aiMessageCount: number;
  settingsCount: number;
  globalQuickCount: number;
  sshKeyCount: number;
  hasPassword: boolean;
}

/** Итог импорта — зеркало `ImportResult` в export.rs */
export interface ImportResult {
  globalQuickAdded: number;
  globalQuickSkipped: number;
  sshKeysAdded: number;
  sshKeysExisting: number; // уже были в хранилище (тот же отпечаток)
}

export async function saveTextFile(filePath: string, content: string): Promise<void> {
  return invoke("save_text_file", { filePath, content });
}

/** Какие разделы экспортировать / импортировать — зеркало `Sections` в export.rs */
export interface ExportSections {
  tree: boolean;
  wiki: boolean;
  ai: boolean;
  settings: boolean;
  globalQuick: boolean;
  sshKeys: boolean;
}

/** `workspaceIds` не задан — все воркспейсы */
export async function exportData(
  filePath: string,
  sections: ExportSections,
  userPassword?: string,
  workspaceIds?: string[]
): Promise<void> {
  return invoke("export_data", {
    filePath,
    sections,
    userPassword: userPassword || null,
    workspaceIds: workspaceIds || null,
  });
}

export async function previewImport(
  filePath: string,
  userPassword?: string
): Promise<ImportPreview> {
  return invoke<ImportPreview>("preview_import", {
    filePath,
    userPassword: userPassword || null,
  });
}

export async function applyImport(
  filePath: string,
  userPassword: string | undefined,
  sections: ExportSections,
  mode: "merge" | "replace"
): Promise<ImportResult> {
  return invoke<ImportResult>("apply_import", {
    filePath,
    userPassword: userPassword || null,
    sections,
    mode,
  });
}

// ── Порядок узлов дерева ──

/** Дети одного родителя в новом порядке; узел из другого родителя переезжает к `parentId` */
export async function reorderNodes(nodeType: TreeNodeType, parentId: string | null, orderedIds: string[]): Promise<void> {
  return invoke("reorder_nodes", { nodeType, parentId, orderedIds });
}

// ── Автозапуск ──

export async function enableAutostart(): Promise<void> {
  return invoke("enable_autostart");
}

export async function disableAutostart(): Promise<void> {
  return invoke("disable_autostart");
}

export async function getAutostartStatus(): Promise<boolean> {
  return invoke<boolean>("get_autostart_status");
}

export async function updateTrayLanguage(lang: string): Promise<void> {
  return invoke("update_tray_language", { lang });
}

// ── Локальный AI-движок (claude CLI) ──

/** Найти бинарь `claude` в системе. null — если не найден. */
export async function aiDetectBin(): Promise<string | null> {
  return invoke<string | null>("ai_detect_bin");
}

/** Проверить бинарь: вернёт «путь — версия». Токены не расходуются. */
export async function aiCheck(bin?: string): Promise<string> {
  return invoke<string>("ai_check", { bin: bin || null });
}

/**
 * Запустить генерацию. Возвращается сразу — ответ приходит событиями
 * `ai://chunk`, `ai://done`, `ai://error` (payload.sessionId).
 */
export async function aiRun(
  sessionId: string,
  model: string,
  system: string,
  prompt: string
): Promise<void> {
  return invoke("ai_run", { request: { sessionId, model, system, prompt } });
}

/** Прервать генерацию: убивает процесс сессии. */
export async function aiCancel(sessionId: string): Promise<void> {
  return invoke("ai_cancel", { sessionId });
}

// ── Статистика использования ──

export interface UsageStat {
  day: string;        // YYYY-MM-DD, локальная дата
  hour: number;       // 0..23
  consoleId: string;  // "" — уровень приложения
  projectId: string;
  metric: string;
  value: number;
}

export async function recordUsageStats(entries: UsageStat[]): Promise<void> {
  return invoke("record_usage_stats", { entries });
}

export async function getUsageStats(sinceDay: string): Promise<UsageStat[]> {
  return invoke<UsageStat[]>("get_usage_stats", { sinceDay });
}

export async function clearUsageStats(): Promise<void> {
  return invoke("clear_usage_stats");
}

// ── SSH-ключи (локальный аудит, к серверам не подключаемся) ──

export async function scanSshKeys(extraPaths: string[]): Promise<SshKeysReport> {
  return invoke<SshKeysReport>("scan_ssh_keys", { extraPaths });
}

export async function inspectSshKey(path: string): Promise<SshKeyFile> {
  return invoke<SshKeyFile>("inspect_ssh_key", { path });
}

export async function fixSshPermissions(path: string): Promise<void> {
  return invoke("fix_ssh_permissions", { path });
}

export async function generateSshKey(name: string, comment: string, passphrase: string): Promise<SshKeyFile> {
  return invoke<SshKeyFile>("generate_ssh_key", { name, comment, passphrase });
}

// ── Хранилище SSH-ключей приложения (ssh_vault.rs) ──

export async function listStoredSshKeys(): Promise<StoredSshKey[]> {
  return invoke<StoredSshKey[]>("list_stored_ssh_keys");
}

/** Импорт ключа из файла; тот же ключ уже в хранилище — вернётся он. Ошибка — код (sshVault.err.<код>) */
export async function importSshKey(path: string): Promise<StoredSshKey> {
  return invoke<StoredSshKey>("import_ssh_key", { path });
}

export async function renameStoredSshKey(id: string, name: string): Promise<void> {
  return invoke("rename_stored_ssh_key", { id, name });
}

/** Консоли с этим ключом бэкенд оставляет без ключа */
export async function deleteStoredSshKey(id: string): Promise<void> {
  return invoke("delete_stored_ssh_key", { id });
}

export async function saveStoredSshKey(id: string, path: string): Promise<void> {
  return invoke("save_stored_ssh_key", { id, path });
}
