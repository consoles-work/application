// Wiki: страницы узла, автосохранение, поиск, удаление (docs/TESTING.md, F-UI-14)
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useAppStore } from "../stores/appStore";
import { callsOf, fakeBackend, type Handler, type IpcCall } from "../test/ipc";
import type { WikiPage } from "../types";
import { WikiPanel } from "./WikiPanel";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

function page(id: string, over: Partial<WikiPage> = {}): WikiPage {
  return { id, parentType: "console", parentId: "c1", title: id, content: "", tags: [], pinned: false, createdAt: "", updatedAt: "", ...over };
}

function setup(handlers: Record<string, Handler | unknown> = {}): IpcCall[] {
  useAppStore.setState(initial, true);

  useAppStore.setState({ selectedNode: { type: "console", id: "c1" } });

  return fakeBackend({
    load_wiki_pages: ({ parentId }: Record<string, unknown>) => (parentId === "c1" ? [page("a", { title: "Nginx" }), page("b")] : [page("z", { parentId: String(parentId), title: "Other" })]),
    save_wiki_page: null,
    delete_wiki_page: null,
    search_wiki: () => [page("z", { parentId: "c9", title: "Other" })],
    ...handlers,
  });
}

const savedTitles = (calls: IpcCall[]) => callsOf(calls, "save_wiki_page").map((c) => (c.page as WikiPage).title);

describe("WikiPanel", () => {
  it("страницы выбранного узла; правка заголовка — сразу в интерфейсе, в БД — одной записью после паузы", async () => {
    const calls = setup();

    render(<WikiPanel />);

    const title = await screen.findByDisplayValue("Nginx");

    expect(callsOf(calls, "load_wiki_pages")[0]).toEqual({ parentType: "console", parentId: "c1" });

    await userEvent.type(title, " reload");

    expect(store().currentWikiPages[0].title).toBe("Nginx reload");
    expect(savedTitles(calls)).toEqual([]);

    await waitFor(() => expect(savedTitles(calls)).toEqual(["Nginx reload"]), { timeout: 2500 });
  });

  it("ушли на другой узел — ждущая правка сохраняется сразу", async () => {
    const calls = setup();

    render(<WikiPanel />);

    await userEvent.type(await screen.findByDisplayValue("Nginx"), "!");

    act(() => store().selectNode({ type: "project", id: "p1" }));

    await waitFor(() => expect(savedTitles(calls)).toEqual(["Nginx!"]));

    expect(await screen.findByDisplayValue("Other")).toBeInTheDocument();
  });

  it("новая страница сохраняется сразу; не сохранилось — тост", async () => {
    const calls = setup({
      save_wiki_page: () => {
        throw "disk full";
      },
    });

    render(<WikiPanel />);

    await screen.findByDisplayValue("Nginx");

    await userEvent.click(screen.getByTitle("Новая страница"));

    await waitFor(() => expect(callsOf(calls, "save_wiki_page")).toHaveLength(1));

    expect(callsOf(calls, "save_wiki_page")[0].page).toMatchObject({ parentType: "console", parentId: "c1" });

    await waitFor(() => expect(store().toasts.map((t) => t.message)).toEqual(["Не удалось сохранить страницу: disk full"]));
  });

  it("поиск: найденная страница открывается в своём контексте", async () => {
    const calls = setup();

    render(<WikiPanel />);

    await screen.findByDisplayValue("Nginx");

    await userEvent.click(screen.getByTitle("Поиск по wiki"));
    await userEvent.type(screen.getByPlaceholderText("Поиск по wiki..."), "oth");

    await userEvent.click(await screen.findByText("Other"));

    await waitFor(() => expect(store().activeWikiPageId).toBe("z"));

    expect(callsOf(calls, "search_wiki")).toEqual([{ query: "oth" }]);
    expect(callsOf(calls, "load_wiki_pages")).toContainEqual({ parentType: "console", parentId: "c9" });
  });

  it("удаление — только после подтверждения", async () => {
    const calls = setup();

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);

    render(<WikiPanel />);

    await screen.findByDisplayValue("Nginx");

    await userEvent.click(screen.getByTitle("Удалить страницу"));

    expect(callsOf(calls, "delete_wiki_page")).toEqual([]);

    confirm.mockReturnValue(true);

    await userEvent.click(screen.getByTitle("Удалить страницу"));

    await waitFor(() => expect(callsOf(calls, "delete_wiki_page")).toEqual([{ id: "a" }]));

    expect(store().currentWikiPages.map((p) => p.id)).toEqual(["b"]);
  });
});
