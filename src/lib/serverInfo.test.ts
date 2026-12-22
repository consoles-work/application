// Сведения с сайта: разбор ответа, версии, отбор уведомлений (docs/TESTING.md, F-SI-*)
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDismissed,
  fetchServerInfo,
  isNewerVersion,
  noticeContent,
  parseDismissed,
  parseNotices,
  parseNoticesCache,
  parseServerInfo,
  readOnFirstRun,
  suitableNotices,
} from "./serverInfo";

// Настоящий ответ сайта от 2026-12-22
const RESPONSE = {
  app: {
    version: "0.2.0",
    download_url: "https://github.com/consoles-work/application/releases",
    changelog_url: "https://github.com/consoles-work/application/blob/main/CHANGELOG.md",
  },
  donate: { address: "TC81D5STPSxtYyWg13vb95ozJviLoveyoU", network: "TRC20", currencies: ["USDT", "TRX"] },
};

const notices = (...raw: unknown[]) => parseNotices(parseServerInfo({ notices: raw }).rawNotices);

const NOW = Date.parse("2026-12-22T00:00:00Z");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("разбор ответа", () => {
  // F-SI-01
  it("ответ сайта без уведомлений", () => {
    expect(parseServerInfo(RESPONSE)).toEqual({
      app: { version: "0.2.0", downloadUrl: RESPONSE.app.download_url, changelogUrl: RESPONSE.app.changelog_url },
      donate: RESPONSE.donate,
      rawNotices: [],
    });
  });

  // F-SI-02
  it("чего нет или что испорчено — пропускается, остальное остаётся", () => {
    expect(parseServerInfo({ ...RESPONSE, donate: null }).donate).toBeNull();
    expect(parseServerInfo({ app: "x", donate: { address: 5 }, notices: {} })).toEqual({ app: null, donate: null, rawNotices: [] });
    expect(parseServerInfo(null)).toEqual({ app: null, donate: null, rawNotices: [] });

    expect(notices(null, "x", { id: "no-title" }, { title: "без id" }, { id: "ok", title: "Hi", level: "unknown" })).toEqual([
      { id: "ok", date: "", level: "info", title: { en: "Hi" }, text: {}, url: "", minVersion: "", maxVersion: "", until: "" },
    ]);
  });
});

// F-SI-03
it("версии сравниваются числами; неразборчивая — не новее", () => {
  expect(isNewerVersion("0.10.0", "0.9.9")).toBe(true);
  expect(isNewerVersion("v1.0.0", "0.9.9")).toBe(true);
  expect(isNewerVersion("0.2.0", "0.2.0")).toBe(false);
  expect(isNewerVersion("0.1.9", "0.2.0")).toBe(false);
  expect(isNewerVersion("", "0.2.0")).toBe(false);
  expect(isNewerVersion("скоро", "0.2.0")).toBe(false);
});

// F-SI-04
it("уведомления: просроченные и для других версий не подходят", () => {
  const all = notices(
    { id: "plain", title: "a" },
    { id: "expired", title: "a", until: "2026-12-01T00:00:00Z" },
    { id: "actual", title: "a", until: "2027-01-01T00:00:00Z" },
    { id: "old-only", title: "a", max_version: "0.1.9" },
    { id: "up-to-this", title: "a", max_version: "0.2.0" },
    { id: "new-only", title: "a", min_version: "0.3.0" },
    { id: "from-this", title: "a", min_version: "0.2.0" }
  );

  expect(suitableNotices(all, "0.2.0", NOW).map((n) => n.id)).toEqual(["plain", "actual", "up-to-this", "from-this"]);
});

// F-SI-05
it("заголовок и текст — на одном языке: интерфейса → английский → какой есть", () => {
  const content = (title: unknown, text: unknown, lang: string) => noticeContent(notices({ id: "a", title, text })[0], lang);

  const both = { en: "Hi", ru: "Привет" };

  expect(content(both, both, "ru")).toEqual({ title: "Привет", text: "Привет" });
  expect(content(both, both, "kk")).toEqual({ title: "Hi", text: "Hi" });
  expect(content({ ru: "Привет" }, both, "kk")).toEqual({ title: "Привет", text: "Привет" });

  // Текста на языке заголовка нет — без текста, а не на другом языке
  expect(content(both, { ru: "Текст" }, "en")).toEqual({ title: "Hi", text: "" });
  expect(content(both, { en: "Text" }, "ru")).toEqual({ title: "Привет", text: "" });
});

// F-SI-06
it("прочитанные: без повторов, не больше ста, битая настройка — пустой список", () => {
  expect(parseDismissed(addDismissed('["a","b"]', ["a", "c"]))).toEqual(["b", "a", "c"]);
  expect(parseDismissed("{битое")).toEqual([]);
  expect(parseDismissed(undefined)).toEqual([]);

  const many = JSON.stringify(Array.from({ length: 100 }, (_, i) => `n${i}`));

  const next = parseDismissed(addDismissed(many, ["last"]));

  expect([next.length, next[0], next[99]]).toEqual([100, "n1", "last"]);
});

// F-SI-08
it("дата публикации: ISO 8601; нет или испорчена — пусто", () => {
  const dates = [{ date: "2026-12-22T10:00:00Z" }, {}, { date: "вчера" }, { date: "5" }, { date: 5 }, { date: "2026-99-99T10:00:00Z" }];

  expect(notices(...dates.map((d) => ({ id: "a", title: "a", ...d }))).map((n) => n.date)).toEqual(["2026-12-22T10:00:00Z", "", "", "", "", ""]);
});

// F-SI-09
it("первый запуск: прочитаны все, кроме самого нового подходящего", () => {
  const future = { id: "future", title: "a", min_version: "9.0.0" };

  expect(readOnFirstRun(notices(future, { id: "new", title: "a" }, { id: "old", title: "a" }), "0.2.0", NOW)).toEqual(["future", "old"]);
  expect(readOnFirstRun(notices(future), "0.2.0", NOW)).toEqual(["future"]);
  expect(readOnFirstRun([], "0.2.0", NOW)).toEqual([]);
});

// F-SI-10
it("сохранённый ответ: разбирается как ответ сайта; нет или испорчен — пусто", () => {
  expect(parseNoticesCache('[{"id":"a","title":"Hi","min_version":"0.1.0"},null]')).toEqual(notices({ id: "a", title: "Hi", min_version: "0.1.0" }));
  expect(parseNoticesCache("{битое")).toEqual([]);
  expect(parseNoticesCache(undefined)).toEqual([]);
});

describe("запрос", () => {
  // F-SI-07
  it("без cookie; ошибка сервера — ошибка", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(RESPONSE)));

    expect((await fetchServerInfo()).app?.version).toBe("0.2.0");

    const [url, init] = vi.mocked(fetch).mock.calls[0];

    expect(url).toBe("https://consoles.work/app/v1/info");
    expect(init?.credentials).toBe("omit");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));

    await expect(fetchServerInfo()).rejects.toThrow("503");
  });

  it("сайт молчит — через 10 секунд запрос обрывается", async () => {
    vi.useFakeTimers();

    vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("оборван")))));

    const result = expect(fetchServerInfo()).rejects.toThrow("оборван");

    await vi.advanceTimersByTimeAsync(10_000);

    await result;
  });
});
