// Терминал: запуск сессии, быстрые команды, вкладки, опасные консоли (docs/TESTING.md, F-UI-08)
// xterm подменён (в jsdom нет canvas), события Tauri — тоже: тест сам шлёт «вывод PTY»
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useAppStore } from "../stores/appStore";
import { project, quickCommand, sshConsole, workspace } from "../test/fixtures";
import { callsOf, dialogAnswer, fakeBackend, type Handler, type IpcCall } from "../test/ipc";
import type { ConsoleConfig } from "../types";
import { TerminalPanel } from "./TerminalPanel";

const xterm = vi.hoisted(() => ({ terms: [] as { written: string[]; type: (data: string) => void; key: (e: KeyboardEvent) => boolean; disposed: boolean }[] }));

const sound = vi.hoisted(() => ({ playKey: vi.fn() }));

vi.mock("../lib/typing/sound", async (original) => ({ ...(await original<typeof import("../lib/typing/sound")>()), playKey: sound.playKey }));

const ptyOutput = vi.hoisted(() => ({ listeners: [] as ((e: { payload: { pty_id: number; data: string } }) => void)[] }));

vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    cols = 80;
    rows = 24;
    options: Record<string, unknown> = {};
    unicode = { activeVersion: "" };
    buffer = { active: { type: "normal" } };
    handle = { written: [] as string[], type: (_: string) => {}, key: (_: KeyboardEvent) => true, disposed: false };

    constructor() {
      xterm.terms.push(this.handle);
    }

    loadAddon() {}
    open() {}
    focus() {}
    reset() {}
    paste() {}
    getSelection() {
      return "";
    }
    hasSelection() {
      return false;
    }
    write(data: string) {
      this.handle.written.push(data);
    }
    onData(cb: (data: string) => void) {
      this.handle.type = cb;
    }
    onBinary() {}
    onResize() {}
    onSelectionChange() {}
    attachCustomKeyEventHandler(cb: (e: KeyboardEvent) => boolean) {
      this.handle.key = cb;
    }
    dispose() {
      this.handle.disposed = true;
    }
  },
}));

vi.mock("@xterm/addon-fit", () => ({ FitAddon: class { fit() {} } }));
vi.mock("@xterm/addon-unicode11", () => ({ Unicode11Addon: class {} }));
vi.mock("@xterm/addon-web-links", () => ({ WebLinksAddon: class {} }));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (_event: string, cb: (e: { payload: { pty_id: number; data: string } }) => void) => {
    ptyOutput.listeners.push(cb);

    return () => {
      ptyOutput.listeners = ptyOutput.listeners.filter((l) => l !== cb);
    };
  }),
}));

globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
  unobserve() {}
};

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

function setup(consoles: ConsoleConfig[], handlers: Record<string, Handler | unknown> = {}, isDangerProject = false): IpcCall[] {
  useAppStore.setState(initial, true);

  xterm.terms.length = 0;
  ptyOutput.listeners = [];

  useAppStore.setState({ workspaces: [workspace({ projects: [project({ id: "p1", isDanger: isDangerProject, consoles })] })] });

  let nextPty = 1;

  return fakeBackend({
    spawn_pty: () => nextPty++,
    write_to_pty: null,
    resize_pty: null,
    kill_pty: null,
    set_setting: null,
    record_quick_command_run: ({ commandId, savedChars }: Record<string, unknown>) => ({ ...quickCommand({ id: String(commandId) }), runCount: 1, savedChars }),
    "plugin:dialog|message": dialogAnswer(() => true),
    ...handlers,
  });
}

/** Открыть консоль и дождаться запуска сессии */
async function open(consoleId: string, title = consoleId) {
  act(() => store().openConsole(consoleId, title));

  await waitFor(() => expect(ptyOutput.listeners.length).toBeGreaterThan(0));
}

const writes = (calls: IpcCall[]) => callsOf(calls, "write_to_pty").map((c) => c.data);

describe("сессия терминала", () => {
  it("SSH-консоль запускается командой ssh с секретами для бэкенда; вывод и ввод идут в обе стороны", async () => {
    const calls = setup([sshConsole({ id: "c1", sshPassword: "pw", startupCmd: "" })]);

    render(<TerminalPanel />);

    await open("c1");

    expect(callsOf(calls, "spawn_pty")[0].request).toMatchObject({
      shell: "ssh -o StrictHostKeyChecking=accept-new -- deploy@example.com",
      sshPassword: "pw",
    });

    act(() => ptyOutput.listeners.forEach((l) => l({ payload: { pty_id: 1, data: "Welcome!" } })));
    act(() => ptyOutput.listeners.forEach((l) => l({ payload: { pty_id: 99, data: "чужой вывод" } })));

    expect(xterm.terms[0].written).toContain("Welcome!");
    expect(xterm.terms[0].written).not.toContain("чужой вывод");

    act(() => xterm.terms[0].type("ls\r"));

    expect(callsOf(calls, "write_to_pty")).toContainEqual({ ptyId: 1, data: "ls\r" });
  });

  it("звук — на нажатие клавиши, а не на ввод в сессию; выключается настройкой сразу", async () => {
    setup([sshConsole({ id: "c1" })]);

    sound.playKey.mockClear();

    render(<TerminalPanel />);

    await open("c1");

    // Вставка приходит в ввод без нажатия клавиши
    act(() => xterm.terms[0].type("вставленный текст"));

    expect(sound.playKey).not.toHaveBeenCalled();

    expect(xterm.terms[0].key(new KeyboardEvent("keydown", { key: "l" }))).toBe(true);
    expect(sound.playKey.mock.calls).toEqual([["l"]]);

    act(() => useAppStore.setState({ settings: { "terminal.keySound": "false" } }));

    expect(xterm.terms[0].key(new KeyboardEvent("keydown", { key: "s" }))).toBe(true);
    expect(sound.playKey).toHaveBeenCalledTimes(1);
  });

  it("не запустилась — ошибка красным в самом терминале, переведённая", async () => {
    setup([sshConsole({ id: "c1", sshKeyId: "gone" })], {
      spawn_pty: () => {
        throw "keyNotFound";
      },
    });

    render(<TerminalPanel />);

    act(() => store().openConsole("c1", "c1"));

    await waitFor(() => expect(xterm.terms[0]?.written.join("")).toMatch(/Ошибка запуска PTY: SSH-ключа консоли нет в хранилище/));
  });

  it("закрыли вкладку — сессия убита, xterm освобождён", async () => {
    const calls = setup([sshConsole({ id: "c1" })]);

    render(<TerminalPanel />);

    await open("c1");

    await waitFor(() => expect(callsOf(calls, "resize_pty")).toHaveLength(1));

    act(() => store().closeSession(store().sessions[0].id));

    await waitFor(() => expect(callsOf(calls, "kill_pty")).toEqual([{ ptyId: 1 }]));

    expect(xterm.terms[0].disposed).toBe(true);
  });

  it("опасная консоль — метка на вкладке и предупреждение", async () => {
    setup([sshConsole({ id: "c1", isDanger: true, dangerLabel: "PROD-DB" })]);

    render(<TerminalPanel />);

    await open("c1");

    expect(screen.getAllByText("PROD-DB").length).toBeGreaterThan(0);
    expect(screen.getByText(/Помечен как «PROD-DB»/)).toBeInTheDocument();
  });
});

describe("быстрые команды под терминалом", () => {
  it("кнопка — команда как набранная с Enter, счётчик считает бэкенд", async () => {
    const calls = setup([sshConsole({ id: "c1", quickCommands: [quickCommand({ id: "q1", label: "Список", command: "ls -la" })] })]);

    render(<TerminalPanel />);

    await open("c1");

    await userEvent.click(screen.getByRole("button", { name: "Список" }));

    await waitFor(() => expect(callsOf(calls, "record_quick_command_run")).toEqual([{ consoleId: "c1", commandId: "q1", savedChars: 7 }]));

    expect(writes(calls)).toContain("ls -la\r");
    expect(store().workspaces[0].projects[0].consoles[0].quickCommands?.[0].runCount).toBe(1);
  });

  it("многострочная команда — строки через \\r", async () => {
    const calls = setup([sshConsole({ id: "c1", quickCommands: [quickCommand({ label: "deploy", command: "cd /app\ngit pull" })] })]);

    render(<TerminalPanel />);

    await open("c1");

    await userEvent.click(screen.getByRole("button", { name: "deploy" }));

    await waitFor(() => expect(writes(calls)).toContain("cd /app\rgit pull\r"));
  });

  it("с предупреждением — только после «Да»", async () => {
    const answer = { value: false };

    const calls = setup([sshConsole({ id: "c1", quickCommands: [quickCommand({ label: "reboot", command: "sudo reboot", confirm: true })] })], {
      "plugin:dialog|message": dialogAnswer(() => answer.value),
    });

    render(<TerminalPanel />);

    await open("c1");

    await userEvent.click(screen.getByRole("button", { name: "reboot" }));

    await waitFor(() => expect(callsOf(calls, "plugin:dialog|message")).toHaveLength(1));

    expect(writes(calls)).not.toContain("sudo reboot\r");

    answer.value = true;

    await userEvent.click(screen.getByRole("button", { name: "reboot" }));

    await waitFor(() => expect(writes(calls)).toContain("sudo reboot\r"));
  });

  it("с параметрами — окно ввода, значение запоминается, в терминал — итоговая команда", async () => {
    const calls = setup([sshConsole({ id: "c1", quickCommands: [quickCommand({ id: "q1", label: "checkout", command: "git checkout ??" })] })]);

    render(<TerminalPanel />);

    await open("c1");

    await userEvent.click(screen.getByRole("button", { name: /checkout/ }));

    await userEvent.type(screen.getByRole("textbox"), "main{Enter}");

    await waitFor(() => expect(writes(calls)).toContain("git checkout main\r"));

    expect(callsOf(calls, "record_quick_command_run")[0]).toMatchObject({ savedChars: "git checkout ".length + 1 });
    expect(JSON.parse(store().settings["quickCommands.paramValues"])).toEqual({ "c1/q1": { "#1": "main" }, q1: { "#1": "main" } });
  });
});

describe("вкладки", () => {
  it("× — закрыть после подтверждения; ПКМ → «Закрыть другие вкладки»", async () => {
    const answer = { value: false };

    setup([sshConsole({ id: "c1", name: "one" }), sshConsole({ id: "c2", name: "two" }), sshConsole({ id: "c3", name: "three" })], {
      "plugin:dialog|message": dialogAnswer(() => answer.value),
    });

    render(<TerminalPanel />);

    await open("c1", "one");
    await open("c2", "two");
    await open("c3", "three");

    const tab = (title: string) => screen.getByText(title, { selector: ".terminal-tab span" }).closest(".terminal-tab") as HTMLElement;

    await userEvent.click(tab("one").querySelector(".terminal-tab-close") as HTMLElement);

    expect(store().sessions).toHaveLength(3);

    answer.value = true;

    await userEvent.click(tab("one").querySelector(".terminal-tab-close") as HTMLElement);

    await waitFor(() => expect(store().sessions.map((s) => s.console_id)).toEqual(["c2", "c3"]));

    fireEvent.contextMenu(tab("two"));

    await userEvent.click(screen.getByText("Закрыть другие вкладки"));

    await waitFor(() => expect(store().sessions.map((s) => s.console_id)).toEqual(["c2"]));
  });
});
