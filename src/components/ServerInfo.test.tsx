// Сведения с сайта в интерфейсе: «О программе» и всплывающие уведомления (docs/TESTING.md, F-UI-22, 23, 25…27)
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_VERSION, openExternal } from "../lib/appInfo";
import i18n from "../lib/i18n";
import { useAppStore } from "../stores/appStore";
import { callsOf, fakeBackend, type IpcCall } from "../test/ipc";
import { AboutDialog } from "./AboutDialog";
import { NoticesBell, ServerNotices } from "./ServerNotices";

vi.mock("../lib/appInfo", async (original) => ({ ...(await original<typeof import("../lib/appInfo")>()), openExternal: vi.fn() }));

const ADDRESS = "TC81D5STPSxtYyWg13vb95ozJviLoveyoU";

const app = (version: string) => ({ version, download_url: "https://example.com/dl", changelog_url: "https://example.com/log" });

const donate = { address: ADDRESS, network: "TRC20", currencies: ["USDT", "TRX"] };

const initial = useAppStore.getState();

let calls: IpcCall[];

const answer = (json: unknown) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(json)));

beforeEach(() => {
  useAppStore.setState(initial, true);

  vi.mocked(openExternal).mockClear();

  calls = fakeBackend({ set_setting: null });
});

afterEach(() => vi.unstubAllGlobals());

// F-UI-22
describe("«О программе»", () => {
  it("новая версия — ссылки на загрузку и список изменений", async () => {
    answer({ app: app("99.0.0"), donate: null });

    render(<AboutDialog onClose={vi.fn()} />);

    expect(await screen.findByText("Доступна версия 99.0.0")).toBeInTheDocument();
    expect(screen.queryByText("Поддержать разработку")).toBeNull();

    await userEvent.click(screen.getByText("Скачать"));
    await userEvent.click(screen.getByText("Что нового"));

    expect(vi.mocked(openExternal).mock.calls).toEqual([["https://example.com/dl"], ["https://example.com/log"]]);
  });

  it("версия последняя; адрес кошелька копируется", async () => {
    answer({ app: app(APP_VERSION), donate });

    const user = userEvent.setup();

    render(<AboutDialog onClose={vi.fn()} />);

    expect(await screen.findByText("У вас последняя версия")).toBeInTheDocument();
    expect(screen.getByText("USDT / TRX · TRC20")).toBeInTheDocument();

    await user.click(screen.getByTitle("Скопировать адрес"));

    expect(await navigator.clipboard.readText()).toBe(ADDRESS);
    expect(useAppStore.getState().toasts.map((x) => x.message)).toEqual(["Адрес скопирован"]);
  });

  it("QR-код адреса — по своей кнопке, повторное нажатие прячет", async () => {
    answer({ app: app(APP_VERSION), donate });

    render(<AboutDialog onClose={vi.fn()} />);

    const button = await screen.findByTitle("QR-код адреса");

    expect(screen.queryByRole("img", { name: "QR-код адреса" })).toBeNull();

    await userEvent.click(button);

    expect(screen.getByRole("img", { name: "QR-код адреса" }).querySelector("path")?.getAttribute("d")).toMatch(/^M4 4h1v1/);

    await userEvent.click(button);

    expect(screen.queryByRole("img", { name: "QR-код адреса" })).toBeNull();
  });

  it("сайт недоступен — остальное окно работает, «Повторить» спрашивает снова", async () => {
    render(<AboutDialog onClose={vi.fn()} />);

    expect(await screen.findByText(/Не удалось проверить обновления/)).toBeInTheDocument();
    expect(screen.getByText("Исходный код на GitHub")).toBeInTheDocument();

    answer({ app: app(APP_VERSION), donate });

    await userEvent.click(screen.getByText("Повторить"));

    expect(await screen.findByText("У вас последняя версия")).toBeInTheDocument();
  });
});

/** Уведомления уже получали раньше: правило первого запуска не действует */
const notFirstRun = (dismissed: string[] = []) => useAppStore.getState().setSetting("notices.dismissed", JSON.stringify(dismissed));

const setting = (key: string) => useAppStore.getState().settings[key];

const ten = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, title: `News ${i}` }));

const noNetwork = () => vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("нет сети"))));

// F-UI-23
describe("всплывающие уведомления", () => {
  it("по одному; закрытое запоминается и после перезапуска не показывается", async () => {
    notFirstRun();

    answer({ notices: [{ id: "a", title: { ru: "Первое", en: "First" }, text: "Text" }, { id: "b", title: "Second", level: "warning" }] });

    const { unmount } = render(<ServerNotices />);

    expect(await screen.findByText("Первое")).toBeInTheDocument();
    expect(screen.queryByText("Second")).toBeNull();

    await userEvent.click(screen.getByTitle("Закрыть"));

    expect(screen.queryByText("Первое")).toBeNull();
    expect(screen.getByText("Second")).toBeInTheDocument();
    expect(callsOf(calls, "set_setting")).toContainEqual({ key: "notices.dismissed", value: '["a"]' });

    unmount();

    render(<ServerNotices />);

    expect(await screen.findByText("Second")).toBeInTheDocument();
  });

  it("«Подробнее» открывает ссылку и закрывает; небезопасная ссылка не показывается", async () => {
    notFirstRun();

    answer({ notices: [{ id: "a", title: "First", url: "https://example.com/news" }, { id: "b", title: "Second", url: "javascript:alert(1)" }] });

    render(<ServerNotices />);

    await userEvent.click(await screen.findByText("Подробнее"));

    expect(openExternal).toHaveBeenCalledWith("https://example.com/news");
    expect(screen.getByText("Second")).toBeInTheDocument();
    expect(screen.queryByText("Подробнее")).toBeNull();
  });

  it("смена языка сразу меняет открытую карточку — и текст, и дату", async () => {
    answer({ notices: [{ id: "a", date: "2026-12-22T10:00:00Z", title: { ru: "Новость", en: "News" }, text: { ru: "Текст", en: "Text" } }] });

    render(<ServerNotices />);

    expect(await screen.findByText("Новость")).toBeInTheDocument();
    expect(screen.getByText(/декабря 2026/)).toBeInTheDocument();

    await act(async () => void (await i18n.changeLanguage("fr")));

    expect(screen.getByText("News")).toBeInTheDocument();
    expect(screen.getByText("Text")).toBeInTheDocument();
    expect(screen.getByText(/décembre 2026/)).toBeInTheDocument();
  });
});

// F-UI-25
describe("первый запуск уведомлений", () => {
  it("чистая база и 10 сообщений — одна карточка; потом пришло 11-е — показано", async () => {
    answer({ notices: ten });

    const { unmount } = render(<ServerNotices />);

    expect(await screen.findByText("News 0")).toBeInTheDocument();

    await userEvent.click(screen.getByTitle("Закрыть"));

    expect(screen.queryByRole("status")).toBeNull();

    unmount();

    answer({ notices: [{ id: "n-new", title: "Eleventh" }, ...ten.slice(0, 9)] });

    render(<ServerNotices />);

    expect(await screen.findByText("Eleventh")).toBeInTheDocument();
  });

  it("нет сети — тихо и ничего не сохраняется; правило сработает при следующем удачном ответе", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { container, unmount } = render(<ServerNotices />);

    await waitFor(() => expect(warn).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
    expect(useAppStore.getState().toasts).toEqual([]);
    expect(callsOf(calls, "set_setting")).toEqual([]);

    warn.mockRestore();

    unmount();

    answer({ notices: ten });

    render(<ServerNotices />);

    expect(await screen.findByText("News 0")).toBeInTheDocument();
    expect(JSON.parse(setting("notices.dismissed"))).toHaveLength(9);
  });

  it("ответ без уведомлений — первый запуск состоялся, следующее сообщение новое", async () => {
    answer({ app: app(APP_VERSION) });

    render(<ServerNotices />);

    await waitFor(() => expect(setting("notices.dismissed")).toBe("[]"));

    expect(setting("notices.cache")).toBe("[]");
  });
});

// F-UI-26
describe("«колокольчик»", () => {
  const bell = () => screen.getByRole("button", { name: /уведомлен/i });

  const both = () =>
    render(
      <>
        <NoticesBell />
        <ServerNotices />
      </>
    );

  it("открыли — всё прочитано, карточка закрыта, выделение до закрытия списка; прочитанные в списке есть", async () => {
    notFirstRun(["c"]);

    answer({ notices: [{ id: "a", title: "First" }, { id: "b", title: "Second", level: "warning" }, { id: "c", title: "Third" }] });

    both();

    await screen.findByRole("status");

    expect(bell()).toHaveTextContent("2");

    await userEvent.click(bell());

    expect(screen.queryByRole("status")).toBeNull();
    expect(bell()).toHaveTextContent("");
    expect(JSON.parse(setting("notices.dismissed"))).toEqual(["c", "a", "b"]);

    const highlighted = () => screen.getAllByRole("listitem").map((li) => li.hasAttribute("data-unread"));

    expect(highlighted()).toEqual([true, true, false]);

    // Escape закрывает и возвращает фокус; при новом открытии выделять уже нечего
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell()).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    expect(highlighted()).toEqual([false, false, false]);

    await userEvent.click(document.body);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("первый запуск — старые сообщения в списке уже прочитанные", async () => {
    answer({ notices: ten });

    both();

    await screen.findByRole("status");

    expect(bell()).toHaveTextContent("1");

    await userEvent.click(bell());

    expect(screen.getAllByRole("listitem").map((li) => li.hasAttribute("data-unread"))).toEqual([true, ...Array(9).fill(false)]);
  });

  it("сообщение пришло при открытом списке — выделено и сразу прочитано", async () => {
    notFirstRun();

    render(<NoticesBell />);

    await userEvent.click(bell());

    expect(screen.getByText("Уведомлений нет")).toBeInTheDocument();

    act(() => useAppStore.getState().setSetting("notices.cache", JSON.stringify([{ id: "a", title: "First" }])));

    expect(screen.getByRole("listitem")).toHaveAttribute("data-unread");
    expect(setting("notices.dismissed")).toBe('["a"]');
    expect(bell()).toHaveTextContent("");
  });

  it("без сети список открывается из последнего ответа; удалённое на сайте исчезает", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    notFirstRun(["a", "b"]);

    useAppStore.getState().setSetting("notices.cache", JSON.stringify([{ id: "a", title: "First" }, { id: "b", title: "Second" }]));

    noNetwork();

    const { unmount } = both();

    await waitFor(() => expect(warn).toHaveBeenCalled());

    warn.mockRestore();

    await userEvent.click(bell());

    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    unmount();

    answer({ notices: [{ id: "b", title: "Second" }] });

    both();

    await userEvent.click(bell());

    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
  });
});

// F-UI-27
describe("опрос сайта во время работы", () => {
  const MINUTE = 60_000;

  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  beforeEach(() => void vi.useFakeTimers());

  afterEach(() => void vi.useRealTimers());

  it("каждые 30 минут; новое сообщение показывается без перезапуска; выключили — запросов нет", async () => {
    answer({ notices: [] });

    const { unmount } = render(<ServerNotices />);

    await pass(29 * MINUTE);

    expect(fetch).toHaveBeenCalledTimes(1);

    answer({ notices: [{ id: "a", title: "Fresh" }] });

    await pass(MINUTE);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Fresh")).toBeInTheDocument();

    unmount();

    await pass(60 * MINUTE);

    window.dispatchEvent(new Event("focus"));

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("возврат в окно: срок подошёл, пока таймеры спали, — запрос сразу; не подошёл — нет", async () => {
    answer({ notices: [] });

    render(<ServerNotices />);

    await pass(0);

    window.dispatchEvent(new Event("focus"));

    expect(fetch).toHaveBeenCalledTimes(1);

    // Часы ушли вперёд, таймеры не тикали
    vi.setSystemTime(Date.now() + 31 * MINUTE);

    window.dispatchEvent(new Event("focus"));

    await pass(0);

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("сайт не ответил — повтор через 5 минут", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    noNetwork();

    render(<ServerNotices />);

    await pass(4 * MINUTE);

    expect(fetch).toHaveBeenCalledTimes(1);

    await pass(MINUTE);

    expect(fetch).toHaveBeenCalledTimes(2);

    warn.mockRestore();
  });
});
