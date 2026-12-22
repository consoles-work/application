// Корень приложения: пароль на входе, загрузка данных, язык по умолчанию, горячие клавиши (docs/TESTING.md, F-UI-02, F-UI-18, F-UI-21, F-UI-24)
// Панели (Layout) и окно настроек заменены заглушками — их проверяют свои тесты
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import i18n, { DEFAULT_LANGUAGE } from "./lib/i18n";
import { useAppStore } from "./stores/appStore";
import { project, sshConsole, sshReport, workspace } from "./test/fixtures";
import { callsOf, fakeBackend, type Handler, type IpcCall } from "./test/ipc";

vi.mock("./components/Layout", () => ({ Layout: ({ showNotices }: { showNotices?: boolean }) => <div data-notices={showNotices}>панели</div> }));
vi.mock("./components/SettingsDialog", () => ({ SettingsDialog: () => <div>окно настроек</div> }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

function setup(handlers: Record<string, Handler | unknown> = {}): IpcCall[] {
  useAppStore.setState(initial, true);

  return fakeBackend({
    get_settings: { "ui.language": "ru", "ui.theme": "nord", "ui.showWikiPanel": "false", "ui.treePanelWidth": "9999" },
    is_password_set: false,
    verify_password: ({ password }: Record<string, unknown>) => password === "right",
    load_workspaces: [workspace({ projects: [project({ consoles: [sshConsole({ id: "c1", name: "one" }), sshConsole({ id: "c2", name: "two" })] })] })],
    list_stored_ssh_keys: [],
    scan_ssh_keys: sshReport(),
    load_ai_sessions: [],
    create_ai_session: ({ title }: Record<string, unknown>) => ({ id: "s1", title, provider: "openai", model: "", createdAt: "", updatedAt: "" }),
    record_usage_stats: null,
    set_setting: null,
    ...handlers,
  });
}

describe("вход", () => {
  it("пароль задан — до верного пароля данные не загружаются", async () => {
    const calls = setup({ is_password_set: true });

    render(<App />);

    const input = await screen.findByPlaceholderText("Пароль");

    expect(callsOf(calls, "load_workspaces")).toEqual([]);
    expect(screen.queryByText("панели")).toBeNull();

    await userEvent.type(input, "right{Enter}");

    expect(await screen.findByText("панели")).toBeInTheDocument();

    await waitFor(() => expect(callsOf(calls, "load_workspaces")).toHaveLength(1));
  });

  it("не удалось проверить, задан ли пароль, — не пускаем без пароля", async () => {
    setup({
      is_password_set: () => {
        throw "db locked";
      },
    });

    render(<App />);

    expect(await screen.findByPlaceholderText("Пароль")).toBeInTheDocument();
  });

  it("без пароля: дерево, первый чат создаётся, тема и раскладка из настроек", async () => {
    const calls = setup();

    render(<App />);

    await waitFor(() => expect(store().workspaces).toHaveLength(1));

    await waitFor(() => expect(callsOf(calls, "create_ai_session")).toHaveLength(1));

    expect(store().activeAiSessionId).toBe("s1");
    expect(document.documentElement.dataset.theme).toBe("nord");
    expect(store().showWikiPanel).toBe(false);
    expect(store().treePanelWidth).toBe(280);
  });
});

// F-UI-21: язык в настройках не выбран (первый запуск) — английский; выбранный — остаётся
describe("язык интерфейса", () => {
  it("первый запуск: языка в настройках нет — экран входа и приложение на английском", async () => {
    setup({ get_settings: {}, is_password_set: true });

    render(<App />);

    expect(DEFAULT_LANGUAGE).toBe("en");
    expect(await screen.findByPlaceholderText("Password")).toBeInTheDocument();
    expect(i18n.language).toBe("en");
  });

  it("язык выбран в настройках — он и остаётся", async () => {
    setup({ get_settings: { "ui.language": "fr" }, is_password_set: true });

    render(<App />);

    await waitFor(() => expect(i18n.language).toBe("fr"));
  });
});

// F-UI-24: запрос к сайту — только после загрузки настроек и если он не выключен
describe("уведомления с сайта", () => {
  it("включены по умолчанию — сайт спрашивается при запуске", async () => {
    const request = vi.spyOn(globalThis, "fetch");

    setup();

    render(<App />);

    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    expect(screen.getByText("панели")).toHaveAttribute("data-notices", "true");

    request.mockRestore();
  });

  it("выключены в настройках — ни запросов, ни колокольчика", async () => {
    const request = vi.spyOn(globalThis, "fetch");

    setup({ get_settings: { "ui.language": "ru", "notices.enabled": "false" } });

    render(<App />);

    await waitFor(() => expect(store().settings["notices.enabled"]).toBe("false"));

    expect(request).not.toHaveBeenCalled();
    expect(screen.getByText("панели")).toHaveAttribute("data-notices", "false");

    request.mockRestore();
  });
});

describe("горячие клавиши (Ctrl на Windows/Linux, Cmd на macOS)", () => {
  async function started() {
    setup();

    render(<App />);

    await waitFor(() => expect(store().workspaces).toHaveLength(1));
  }

  const press = (key: string, extra: Partial<KeyboardEventInit> = {}) => fireEvent.keyDown(window, { key, ctrlKey: true, ...extra });

  it("панели: B — дерево, \\ — wiki, I — AI; без модификатора — ничего", async () => {
    await started();

    press("b");
    press("i");
    fireEvent.keyDown(window, { key: "b" });

    expect(store()).toMatchObject({ showTreePanel: false, showAiPanel: true });

    press("\\", { metaKey: true, ctrlKey: false });

    expect(store().showWikiPanel).toBe(true);
  });

  it("P — переход к узлу, Shift+K — поиск по wiki, «,» — настройки", async () => {
    await started();

    act(() => {
      press("p");
    });

    expect(screen.getByPlaceholderText("Найти workspace, проект или консоль...")).toBeInTheDocument();

    act(() => {
      press("K", { shiftKey: true });
    });

    expect(screen.getByPlaceholderText("Поиск по wiki...")).toBeInTheDocument();

    act(() => {
      press(",");
    });

    expect(screen.getByText("окно настроек")).toBeInTheDocument();
  });

  it("вкладки: T — экземпляр выбранной консоли, Tab — по кругу, 1…9 — по номеру, W — закрыть", async () => {
    await started();

    act(() => store().openConsole("c1", "one"));
    act(() => store().openConsole("c2", "two"));
    act(() => store().selectNode({ type: "console", id: "c1" }));

    act(() => {
      press("t");
    });

    expect(store().sessions.map((s) => `${s.console_id}#${s.instance}`)).toEqual(["c1#1", "c1#2", "c2#1"]);

    act(() => {
      press("Tab");
    });

    expect(store().sessions.find((s) => s.id === store().activeSessionId)?.console_id).toBe("c2");

    act(() => {
      press("1");
    });

    expect(store().sessions.find((s) => s.id === store().activeSessionId)?.instance).toBe(2);

    // Вкладки №9 нет — клавиша не перехватывается
    const event = new KeyboardEvent("keydown", { key: "9", ctrlKey: true, cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);

    act(() => {
      press("w");
    });

    expect(store().sessions).toHaveLength(2);
  });
});
