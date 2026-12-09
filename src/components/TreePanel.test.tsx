// Дерево: клик, поиск, переименование, перетаскивание мышью (docs/TESTING.md, F-UI-09)
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "../stores/appStore";
import { project, sshConsole, workspace } from "../test/fixtures";
import { callsOf, dialogAnswer, fakeBackend, type IpcCall } from "../test/ipc";
import { TreePanel } from "./TreePanel";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

let calls: IpcCall[];

beforeEach(() => {
  useAppStore.setState(initial, true);

  useAppStore.setState({
    workspaces: [
      workspace({
        id: "w1",
        name: "Work",
        projects: [
          project({ id: "p1", name: "Site", consoles: [sshConsole({ id: "c1", name: "web", projectId: "p1" }), sshConsole({ id: "c2", name: "db", projectId: "p1", note: "бэкап\nпароль в 1Password" })] }),
          project({ id: "p2", name: "Api", workspaceId: "w1", consoles: [] }),
        ],
      }),
    ],
  });

  calls = fakeBackend({
    set_node_expanded: null,
    set_setting: null,
    update_console: null,
    reorder_nodes: null,
    "plugin:dialog|message": dialogAnswer(() => true),
  });
});

const row = (id: string) => document.querySelector(`[data-nodeid="${id}"]`) as HTMLElement;

/** Клик в дереве — это mousedown и mouseup без сдвига */
function click(id: string) {
  fireEvent.mouseDown(row(id), { button: 0, clientX: 10, clientY: 10 });
  fireEvent.mouseUp(window);
}

/** Строки дерева по 24 px сверху вниз — в jsdom у элементов нет размеров */
function layoutRows() {
  document.querySelectorAll<HTMLElement>("[data-nodeid]").forEach((el, i) => {
    el.getBoundingClientRect = () => ({ left: 0, right: 200, top: i * 24, bottom: i * 24 + 24, width: 200, height: 24, x: 0, y: i * 24, toJSON: () => ({}) });
  });
}

describe("TreePanel", () => {
  it("клик по консоли открывает терминал; по проекту — сворачивает и запоминает", async () => {
    render(<TreePanel />);

    click("c1");

    expect(store().sessions.map((s) => s.console_id)).toEqual(["c1"]);

    click("p1");

    await waitFor(() => expect(callsOf(calls, "set_node_expanded")).toEqual([{ id: "p1", nodeType: "project", isExpanded: false }]));

    expect(row("c1")).toBeNull();
  });

  it("поиск: сначала по имени, затем по полям со строкой совпадения; выбор открывает консоль", async () => {
    render(<TreePanel />);

    await userEvent.click(screen.getByTitle("Поиск (Ctrl+F)"));
    await userEvent.type(screen.getByPlaceholderText("Поиск..."), "пароль");

    const hit = screen.getByText("пароль в 1Password");

    expect(hit.previousSibling?.textContent).toBe("Work › Site");

    await userEvent.click(hit);

    expect(store().sessions.map((s) => s.console_id)).toEqual(["c2"]);
    expect(screen.queryByPlaceholderText("Поиск...")).toBeNull();
  });

  it("F2 — переименовать выбранный узел; Enter сохраняет, Escape отменяет", async () => {
    render(<TreePanel />);

    act(() => store().selectNode({ type: "console", id: "c1" }));

    fireEvent.keyDown(window, { key: "F2" });

    const input = screen.getByDisplayValue("web");

    await userEvent.clear(input);
    await userEvent.type(input, "frontend{Enter}");

    await waitFor(() => expect(callsOf(calls, "update_console")).toEqual([{ id: "c1", name: "frontend" }]));

    expect(store().workspaces[0].projects[0].consoles[0].name).toBe("frontend");
    expect(store().toasts[0].message).toBe("Переименовано в «frontend»");

    fireEvent.keyDown(window, { key: "F2" });

    await userEvent.type(screen.getByDisplayValue("frontend"), "zzz{Escape}");

    expect(callsOf(calls, "update_console")).toHaveLength(1);
  });

  it("перетаскивание консоли в другой проект — с подтверждением, порядок пишется одной командой", async () => {
    render(<TreePanel />);

    layoutRows();

    // Строки: w1, p1, c1, c2, p2 — тащим c2 (y=84) на p2 (y=100)
    fireEvent.mouseDown(row("c2"), { button: 0, clientX: 10, clientY: 84 });
    fireEvent.mouseMove(window, { clientX: 10, clientY: 100 });
    fireEvent.mouseUp(window, { clientX: 10, clientY: 100 });

    await waitFor(() => expect(callsOf(calls, "reorder_nodes")).toEqual([{ nodeType: "console", parentId: "p2", orderedIds: ["c2"] }]));

    expect(callsOf(calls, "plugin:dialog|message")).toHaveLength(1);
    expect(store().workspaces[0].projects[1].consoles.map((c) => c.id)).toEqual(["c2"]);
    expect(store().toasts[0].message).toBe("Консоль «db» перемещена в «Api»");
  });

  it("перестановка внутри проекта — без вопросов; сдвиг меньше порога — это клик", async () => {
    render(<TreePanel />);

    layoutRows();

    fireEvent.mouseDown(row("c2"), { button: 0, clientX: 10, clientY: 74 });
    fireEvent.mouseMove(window, { clientX: 10, clientY: 50 });
    fireEvent.mouseUp(window, { clientX: 10, clientY: 50 });

    await waitFor(() => expect(callsOf(calls, "reorder_nodes")).toEqual([{ nodeType: "console", parentId: "p1", orderedIds: ["c2", "c1"] }]));

    expect(callsOf(calls, "plugin:dialog|message")).toEqual([]);

    fireEvent.mouseDown(row("c1"), { button: 0, clientX: 10, clientY: 74 });
    fireEvent.mouseMove(window, { clientX: 12, clientY: 76 });
    fireEvent.mouseUp(window, { clientX: 12, clientY: 76 });

    expect(store().sessions.map((s) => s.console_id)).toEqual(["c1"]);
  });
});
