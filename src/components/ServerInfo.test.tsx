// Сведения с сайта в интерфейсе: «О программе» и всплывающие уведомления (docs/TESTING.md, F-UI-22, F-UI-23)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_VERSION, openExternal } from "../lib/appInfo";
import { useAppStore } from "../stores/appStore";
import { callsOf, fakeBackend, type IpcCall } from "../test/ipc";
import { AboutDialog } from "./AboutDialog";
import { ServerNotices } from "./ServerNotices";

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

// F-UI-23
describe("всплывающие уведомления", () => {
  it("по одному; закрытое запоминается и после перезапуска не показывается", async () => {
    answer({ notices: [{ id: "a", title: { ru: "Первое", en: "First" }, text: "Text" }, { id: "b", title: "Second", level: "warning" }] });

    const { unmount } = render(<ServerNotices />);

    expect(await screen.findByText("Первое")).toBeInTheDocument();
    expect(screen.queryByText("Second")).toBeNull();

    await userEvent.click(screen.getByTitle("Закрыть"));

    expect(screen.queryByText("Первое")).toBeNull();
    expect(screen.getByText("Second")).toBeInTheDocument();
    expect(callsOf(calls, "set_setting")).toEqual([{ key: "notices.dismissed", value: '["a"]' }]);

    unmount();

    render(<ServerNotices />);

    expect(await screen.findByText("Second")).toBeInTheDocument();
  });

  it("«Подробнее» открывает ссылку и закрывает; небезопасная ссылка не показывается", async () => {
    answer({ notices: [{ id: "a", title: "First", url: "https://example.com/news" }, { id: "b", title: "Second", url: "javascript:alert(1)" }] });

    render(<ServerNotices />);

    await userEvent.click(await screen.findByText("Подробнее"));

    expect(openExternal).toHaveBeenCalledWith("https://example.com/news");
    expect(screen.getByText("Second")).toBeInTheDocument();
    expect(screen.queryByText("Подробнее")).toBeNull();
  });

  it("нет сети — ничего не показывается, тоста с ошибкой нет", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { container } = render(<ServerNotices />);

    await waitFor(() => expect(warn).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
    expect(useAppStore.getState().toasts).toEqual([]);

    warn.mockRestore();
  });
});
