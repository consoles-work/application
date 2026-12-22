import { SITE_URL } from "./appInfo";

// ══════════════════════════════════════
// Сведения о приложении с сайта: версия, кошелёк, уведомления
// ══════════════════════════════════════
// Нужны окну «О программе» и всплывающим уведомлениям. Формат ответа и правила
// его изменения — docs/SERVER_API.md.
//
// Запрос:
//  1. Берём открытый файл с сайта; о пользователе ничего не отправляем.
//     Сайт не ответил вовремя или ответил ошибкой — ошибка, решает вызывающий.
//  2. Разбираем по частям: чего нет или что испорчено, того не показываем,
//     остальное работает. Старая программа обязана пережить новый ответ сайта.
//
// Уведомление показывается, если его не закрывали, срок не вышел и оно
// адресовано этой версии программы.

export const NOTICES_ENABLED_KEY = "notices.enabled";
export const NOTICES_DISMISSED_KEY = "notices.dismissed";

const INFO_URL = `${SITE_URL}/app/v1/info`;

/** Шаг 1: сколько ждём ответа сайта */
const TIMEOUT_MS = 10_000;

/** Сколько закрытых уведомлений помним — чтобы настройка не росла вечно */
const DISMISSED_LIMIT = 100;

export interface ServerInfo {
  app: { version: string; downloadUrl: string; changelogUrl: string } | null;
  /** null — сбор на разработку выключен на сайте */
  donate: { address: string; network: string; currencies: string[] } | null;
  notices: Notice[];
}

export interface Notice {
  id: string;
  level: "info" | "warning";
  title: LocalizedText;
  text: LocalizedText;
  url: string;
  /** Границы версий включительно; пусто — без ограничения */
  minVersion: string;
  maxVersion: string;
  /** Момент, после которого не показывать; пусто — бессрочно */
  until: string;
}

/** Код языка → текст; строка без перевода лежит под `en` */
export type LocalizedText = Record<string, string>;

export async function fetchServerInfo(): Promise<ServerInfo> {
  // 1. Запрос.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(INFO_URL, { credentials: "omit", signal: abort.signal });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    // 2. Разбор.
    return parseServerInfo(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

/** Шаг 2: ответ сайта → то, что можно показать */
export function parseServerInfo(raw: unknown): ServerInfo {
  const info = record(raw);
  const app = record(info.app);
  const donate = record(info.donate);

  return {
    app: str(app.version) ? { version: str(app.version), downloadUrl: str(app.download_url), changelogUrl: str(app.changelog_url) } : null,
    donate: str(donate.address)
      ? { address: str(donate.address), network: str(donate.network), currencies: list(donate.currencies).map(str).filter(Boolean) }
      : null,
    notices: list(info.notices).map(parseNotice).filter((n) => n !== null),
  };
}

/** Первая версия новее второй; неразборчивую версию новой не считаем */
export function isNewerVersion(candidate: string, current: string): boolean {
  const a = versionParts(candidate);
  const b = versionParts(current);

  if (!a || !b) return false;

  const diff = a.map((n, i) => n - b[i]).find((d) => d !== 0) ?? 0;

  return diff > 0;
}

/** Уведомления, которые пора показать, в порядке сайта */
export function visibleNotices(notices: Notice[], dismissed: string[], appVersion: string, now: number): Notice[] {
  return notices.filter(
    (n) =>
      !dismissed.includes(n.id) &&
      !isExpired(n.until, now) &&
      !isNewerVersion(n.minVersion, appVersion) &&
      !isNewerVersion(appVersion, n.maxVersion)
  );
}

/** Текст на языке интерфейса, иначе английский, иначе какой есть */
export function localized(text: LocalizedText, lang: string): string {
  return text[lang] ?? text.en ?? Object.values(text)[0] ?? "";
}

export function parseDismissed(raw: string | undefined): string[] {
  if (!raw) return [];

  try {
    return list(JSON.parse(raw)).map(str).filter(Boolean);
  } catch {
    return [];
  }
}

export function addDismissed(raw: string | undefined, id: string): string {
  const others = parseDismissed(raw).filter((d) => d !== id);

  return JSON.stringify([...others, id].slice(-DISMISSED_LIMIT));
}

// ── Детали ──

/** Без id закрытие не запомнить, без заголовка нечего показать — такое пропускаем */
function parseNotice(raw: unknown): Notice | null {
  const n = record(raw);
  const id = str(n.id);
  const title = parseText(n.title);

  if (!id || Object.keys(title).length === 0) return null;

  return {
    id,
    level: n.level === "warning" ? "warning" : "info",
    title,
    text: parseText(n.text),
    url: str(n.url),
    minVersion: str(n.min_version),
    maxVersion: str(n.max_version),
    until: str(n.until),
  };
}

function parseText(raw: unknown): LocalizedText {
  if (typeof raw === "string") return raw ? { en: raw } : {};

  return Object.fromEntries(Object.entries(record(raw)).flatMap(([lang, text]) => (str(text) ? [[lang, str(text)]] : [])));
}

/** Срок не указан или не разобрался (NaN) — бессрочно */
function isExpired(until: string, now: number): boolean {
  return Date.parse(until) < now;
}

/** «v0.3.1» → [0, 3, 1] */
function versionParts(version: string): number[] | null {
  const m = version.match(/^v?(\d+)\.(\d+)\.(\d+)/);

  return m && m.slice(1).map(Number);
}

function record(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function list(raw: unknown): unknown[] {
  return Array.isArray(raw) ? raw : [];
}

function str(raw: unknown): string {
  return typeof raw === "string" ? raw : "";
}
