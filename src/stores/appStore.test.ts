// Стор интерфейса: дерево, вкладки терминала, недавние, wiki, AI, настройки (docs/TESTING.md, F-ST-*)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { project, sshConsole, storedKey, workspace } from "../test/fixtures";
import { callsOf, fakeBackend, type IpcCall } from "../test/ipc";
import type { AiSession, WikiPage } from "../types";
import i18n from "../lib/i18n";
import { parseRecentConsoles, useAppStore } from "./appStore";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

let calls: IpcCall[];

beforeEach(() => {
  useAppStore.setState(initial, true);

  calls = fakeBackend({ set_setting: null, set_node_expanded: null });

  useAppStore.setState({
    workspaces: [
      workspace({ id: "w1", projects: [project({ id: "p1", consoles: [sshConsole({ id: "c1" }), sshConsole({ id: "c2" })] })] }),
      workspace({ id: "w2", projects: [] }),
    ],
  });
});

/** Вызовы бэкенда уходят асинхронно — дождаться очереди микрозадач */
const flush = () => new Promise((r) => setTimeout(r, 0));

const tabs = () => store().sessions.map((s) => `${s.console_id}#${s.instance}`);

describe("дерево", () => {
  // F-ST-01
  it("add / update / remove меняют только свой узел", () => {
    store().addProject("w2", project({ id: "p2", workspaceId: "w2" }));
    store().addConsole("p2", sshConsole({ id: "c3", projectId: "p2" }));
    store().updateConsole("c1", { name: "renamed" });
    store().updateProject("p1", { name: "P!" });
    store().updateWorkspace("nope", { name: "x" });

    const [w1, w2] = store().workspaces;

    expect(w1.projects[0]).toMatchObject({ name: "P!", consoles: [{ id: "c1", name: "renamed" }, { id: "c2", name: "prod" }] });
    expect(w2.projects[0].consoles.map((c) => c.id)).toEqual(["c3"]);

    store().removeProject("p1");

    expect(store().workspaces[0].projects).toEqual([]);

    store().removeWorkspace("w2");

    expect(store().workspaces.map((w) => w.id)).toEqual(["w1"]);
  });

  // F-ST-02
  it("раскрытие — в дереве и в БД; у консоли его нет", async () => {
    store().toggleNodeExpanded("project", "p1");
    store().toggleNodeExpanded("workspace", "w2");
    store().toggleNodeExpanded("console", "c1");

    await flush();

    expect(store().workspaces[0].projects[0].isExpanded).toBe(false);
    expect(callsOf(calls, "set_node_expanded")).toEqual([
      { id: "p1", nodeType: "project", isExpanded: false },
      { id: "w2", nodeType: "workspace", isExpanded: false },
    ]);
  });

  // F-ST-03
  it("перетаскивание — узел на новом месте", () => {
    store().placeTreeNode({ type: "console", id: "c2", parentId: "p1", parentName: "", parentChanged: false, orderedIds: ["c2", "c1"] });

    expect(store().workspaces[0].projects[0].consoles.map((c) => c.id)).toEqual(["c2", "c1"]);
  });

  // F-ST-16
  it("ключ хранилища удалён — консоли с ним остаются без ключа", () => {
    store().updateConsole("c1", { sshKeyId: "key-1" });
    store().setStoredSshKeys([storedKey()]);
    store().addStoredSshKey(storedKey({ name: "renamed" }));
    store().addStoredSshKey(storedKey({ id: "key-2" }));

    expect(store().storedSshKeys.map((k) => k.name)).toEqual(["renamed", "deploy key"]);

    store().removeStoredSshKey("key-1");

    expect(store().storedSshKeys.map((k) => k.id)).toEqual(["key-2"]);
    expect(store().workspaces[0].projects[0].consoles[0].sshKeyId).toBe("");
  });
});

describe("вкладки терминала", () => {
  // F-ST-04
  it("консоль открывается один раз; новый экземпляр — рядом со своей консолью", () => {
    store().openConsole("c1", "one");
    store().openConsole("c2", "two");
    store().openConsole("c1", "one again");

    expect(tabs()).toEqual(["c1#1", "c2#1"]);
    expect(store().activeSessionId).toBe(store().sessions[0].id);
    expect(store().selectedNode).toEqual({ type: "console", id: "c1" });

    store().openConsole("c1", "second", true);

    expect(tabs()).toEqual(["c1#1", "c1#2", "c2#1"]);
  });

  it("экземпляры, открытые в одну миллисекунду, — разные вкладки", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);

    store().openConsole("c1", "a", true);
    store().openConsole("c1", "b", true);

    const ids = store().sessions.map((s) => s.id);

    expect(new Set(ids).size).toBe(2);

    store().closeSession(ids[0]);

    expect(store().sessions).toHaveLength(1);
  });

  // F-ST-05
  it("закрыли активную — фокус на другой экземпляр той же консоли, иначе на последнюю вкладку", () => {
    store().openConsole("c1", "a");
    store().openConsole("c2", "b");
    store().openConsole("c1", "a2", true);

    const [a1, a2, b] = store().sessions;

    store().closeSession(a2.id);

    expect(store().activeSessionId).toBe(a1.id);

    store().closeSession(a1.id);

    expect(store().activeSessionId).toBe(b.id);
    expect(store().selectedNode).toEqual({ type: "console", id: "c2" });

    store().closeSession(b.id);

    expect(store().activeSessionId).toBeNull();
    expect(store().selectedNode).toEqual({ type: "console", id: "c2" });

    store().closeSession("nope");
  });

  it("клик по консоли в дереве ведёт к последнему активному экземпляру", () => {
    store().openConsole("c1", "a");
    store().openConsole("c1", "a2", true);
    store().openConsole("c2", "b");

    const [a1] = store().sessions;

    store().setActiveSession(a1.id);
    store().setActiveSession(store().sessions[2].id);

    expect(store().activateConsole("c1")).toBe(true);
    expect(store().activeSessionId).toBe(a1.id);
    expect(store().activateConsole("unknown")).toBe(false);
  });

  // F-ST-06
  it("переподключение меняет ключ, вкладка та же", () => {
    store().openConsole("c1", "a");

    const id = store().sessions[0].id;

    store().reconnectSession(id);
    store().reconnectSession(id);

    expect(store().sessions[0]).toMatchObject({ id, reconnectKey: 2 });
  });

  // F-ST-07
  it("перестановка вкладок: консоль целиком и экземпляр внутри своей консоли", () => {
    store().openConsole("c1", "a");
    store().openConsole("c1", "a2", true);
    store().openConsole("c2", "b");

    store().moveConsoleTab("c2", "c1");

    expect(tabs()).toEqual(["c2#1", "c1#1", "c1#2"]);

    store().moveConsoleTab("c2", null);

    expect(tabs()).toEqual(["c1#1", "c1#2", "c2#1"]);

    const [a1, a2, b] = store().sessions;

    store().moveSessionTab(a2.id, a1.id);

    expect(tabs()).toEqual(["c1#2", "c1#1", "c2#1"]);

    // В чужую консоль экземпляр не уходит
    store().moveSessionTab(a2.id, b.id);

    expect(tabs()).toEqual(["c1#1", "c1#2", "c2#1"]);

    const before = store().sessions;

    store().moveSessionTab(b.id, null);

    expect(store().sessions).toBe(before);
  });
});

describe("недавние консоли", () => {
  // F-ST-08
  it("свежая — наверх без дублей, хранятся в настройке; повтор первой в БД не пишется", async () => {
    store().openConsole("c1", "a");
    store().openConsole("c2", "b");
    store().openConsole("c1", "a");

    await flush();

    expect(parseRecentConsoles(store().settings["ui.recentConsoles"])).toEqual(["c1", "c2"]);

    const writes = callsOf(calls, "set_setting").length;

    store().touchRecentConsole("c1");

    expect(callsOf(calls, "set_setting")).toHaveLength(writes);

    store().removeRecentConsole("c1");

    expect(parseRecentConsoles(store().settings["ui.recentConsoles"])).toEqual(["c2"]);

    store().clearRecentConsoles();

    expect(parseRecentConsoles(store().settings["ui.recentConsoles"])).toEqual([]);
  });

  it("не больше 20; испорченная настройка — пусто", () => {
    for (let i = 0; i < 25; i++) store().touchRecentConsole(`c${i}`);

    const ids = parseRecentConsoles(store().settings["ui.recentConsoles"]);

    expect(ids).toHaveLength(20);
    expect(ids[0]).toBe("c24");

    expect(parseRecentConsoles("oops")).toEqual([]);
    expect(parseRecentConsoles('[1,"a",null]')).toEqual(["a"]);
  });

  // F-ST-09: удаление консоли из дерева не трогает вкладки и недавние — недавние
  // отсеиваются при показе, терминал удалённой консоли доживает до закрытия вкладки
  it("удаление консоли меняет только дерево", () => {
    store().openConsole("c1", "a");

    store().removeConsole("c1");

    expect(store().workspaces[0].projects[0].consoles.map((c) => c.id)).toEqual(["c2"]);
    expect(store().sessions).toHaveLength(1);
  });
});

describe("wiki и AI", () => {
  const page = (id: string): WikiPage => ({
    id,
    parentType: "global",
    parentId: "global",
    title: id,
    content: "",
    tags: [],
    pinned: false,
    createdAt: "",
    updatedAt: "",
  });

  const chat = (id: string): AiSession => ({ id, title: id, provider: "openai", model: "", createdAt: "", updatedAt: "" });

  // F-ST-10
  it("страницы: первая открыта; новая — сверху и открыта; удалили открытую — следующая", () => {
    store().setWikiPages([page("a"), page("b")]);

    expect(store().activeWikiPageId).toBe("a");

    store().addWikiPage(page("n"));

    expect(store().currentWikiPages.map((p) => p.id)).toEqual(["n", "a", "b"]);

    store().removeWikiPage("n");

    expect(store().activeWikiPageId).toBe("a");

    store().setActiveWikiPage("b");
    store().removeWikiPage("a");

    expect(store().activeWikiPageId).toBe("b");

    store().removeWikiPage("b");

    expect(store().activeWikiPageId).toBeNull();

    store().setWikiPages([]);

    expect(store().activeWikiPageId).toBeNull();
  });

  // F-ST-11
  it("чаты: новый — сверху; удалили открытый — первый из оставшихся; сообщения — значением или функцией", () => {
    store().setAiSessions([chat("a"), chat("b")]);
    store().addAiSession(chat("n"));
    store().setActiveAiSessionId("n");
    store().updateAiSessionTitle("a", "renamed");

    expect(store().aiSessions.map((s) => s.title)).toEqual(["n", "renamed", "b"]);

    store().removeAiSession("n");

    expect(store().activeAiSessionId).toBe("a");

    store().setAiMessages([{ role: "user", content: "1" }]);
    store().setAiMessages((prev) => [...prev, { role: "assistant", content: "2" }]);

    expect(store().aiMessages.map((m) => m.content)).toEqual(["1", "2"]);
  });
});

describe("настройки, панели, тосты", () => {
  // F-ST-12
  it("saveSetting — сразу в сторе и в БД; ошибка БД — в интерфейсе уже применено", async () => {
    store().saveSetting("ui.theme", "dracula");

    await flush();

    expect(store().settings["ui.theme"]).toBe("dracula");
    expect(callsOf(calls, "set_setting")).toEqual([{ key: "ui.theme", value: "dracula" }]);

    fakeBackend({
      set_setting: () => {
        throw "disk full";
      },
    });

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    store().saveSetting("ui.scale", "xl");

    await flush();

    expect(store().settings["ui.scale"]).toBe("xl");
    expect(warn).toHaveBeenCalled();
  });

  // F-ST-13
  it("стандартный набор глобальных команд сохраняется один раз", async () => {
    const t = i18n.t.bind(i18n);

    await store().saveGlobalQuickIfUnsaved(t);

    expect(JSON.parse(store().settings["quickCommands.global"])).toHaveLength(27);

    await store().saveGlobalQuickIfUnsaved(t);

    expect(callsOf(calls, "set_setting").filter((c) => c.key === "quickCommands.global")).toHaveLength(1);
  });

  // F-ST-14
  it("панели переключаются и запоминаются", async () => {
    store().toggleTreePanel();
    store().toggleWikiPanel();
    store().toggleAiPanel();
    store().setAiPanelPosition("bottom");

    await flush();

    expect(store()).toMatchObject({ showTreePanel: false, showWikiPanel: false, showAiPanel: true, aiPanelPosition: "bottom" });

    expect(callsOf(calls, "set_setting")).toEqual([
      { key: "ui.showTreePanel", value: "false" },
      { key: "ui.showWikiPanel", value: "false" },
      { key: "ui.showAiPanel", value: "true" },
      { key: "ui.aiPanelPosition", value: "bottom" },
    ]);

    store().openSettings("quick", "q1");

    expect(store().settingsDialog).toEqual({ tab: "quick", editId: "q1" });

    store().openSettings();

    expect(store().settingsDialog).toEqual({ tab: "data", editId: undefined });
  });

  // F-ST-15
  it("тосты с одинаковым временем — разные; закрытие убирает только свой", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);

    store().showToast("success", "one");
    store().showToast("error", "two");

    const [first] = store().toasts;

    store().removeToast(first.id);

    expect(store().toasts.map((t) => t.message)).toEqual(["two"]);
  });
});
