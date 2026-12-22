// Общее для сценариев E2E: страница с поддельным бэкендом и начальными данными
import { test as base, expect, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

export interface Seed {
  workspaces?: unknown[];
  settings?: Record<string, string>;
  wiki?: unknown[];
  password?: string;
}

/** Ответ сайта /app/v1/info по умолчанию: обновлений и уведомлений нет */
const SERVER_INFO = { app: { version: "0.0.1", download_url: "https://example.com/dl", changelog_url: "https://example.com/log" }, donate: null };

/** Открыть приложение с этими данными в «базе»; сценарии написаны по-русски — язык русский, если seed не задал другой */
export async function openApp(page: Page, seed: Seed = {}, serverInfo: unknown = SERVER_INFO) {
  // Настоящий сайт сценарии не трогают
  await page.route("https://consoles.work/**", (route) => route.fulfill({ json: serverInfo, headers: { "Access-Control-Allow-Origin": "*" } }));

  const settings = { "ui.language": "ru", ...seed.settings };

  const db = { workspaces: [], wiki: [], aiSessions: [], aiMessages: [], password: "", files: {}, ...seed, settings };

  await page.addInitScript((data) => {
    (window as unknown as { __E2E_SEED__: unknown }).__E2E_SEED__ = data;
  }, db);

  await page.addInitScript({ path: fileURLToPath(new URL("fake-backend.js", import.meta.url)) });

  await page.goto("/");
}

/** Вызовы бэкенда за время сценария */
export async function backendCalls(page: Page, cmd: string): Promise<Record<string, unknown>[]> {
  return page.evaluate(
    (name) => (window as unknown as { __E2E__: { calls: { cmd: string; args: Record<string, unknown> }[] } }).__E2E__.calls.filter((c) => c.cmd === name).map((c) => c.args),
    cmd
  );
}

/** Строка дерева по имени узла */
export function treeRow(page: Page, name: string) {
  return page.locator("[data-nodeid]").filter({ hasText: name }).first();
}

export function sshConsole(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id, projectId: "p1", name, sortOrder: 0, isDanger: false, dangerLabel: "PRODUCTION", connectionType: "ssh",
    sshHost: "example.com", sshPort: 22, sshUser: "deploy", sshKeyPath: "", sshExtraArgs: "", sshPassphrase: "", sshPassword: "",
    quickCommands: [], ...extra,
  };
}

export function seedTree(...consoles: ReturnType<typeof sshConsole>[]) {
  return [
    {
      id: "w1", name: "Work", icon: "💼", color: "#58a6ff", sortOrder: 0, isExpanded: true,
      projects: [
        { id: "p1", workspaceId: "w1", name: "Site", icon: "📁", color: "#58a6ff", path: "", defaultShell: "zsh", envVars: {}, sortOrder: 0, isExpanded: true, isDanger: false, dangerLabel: "PRODUCTION", consoles },
        { id: "p2", workspaceId: "w1", name: "Api", icon: "📁", color: "#58a6ff", path: "", defaultShell: "zsh", envVars: {}, sortOrder: 1, isExpanded: true, isDanger: false, dangerLabel: "PRODUCTION", consoles: [] },
      ],
    },
  ];
}

export const test = base;
export { expect };
