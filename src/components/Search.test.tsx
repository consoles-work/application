// Переход к узлу (Cmd+P) и поиск по wiki (Cmd+Shift+K) — клавиатура (docs/TESTING.md, F-UI-17)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../stores/appStore";
import { project, sshConsole, workspace } from "../test/fixtures";
import { callsOf, fakeBackend } from "../test/ipc";
import type { WikiPage } from "../types";
import { CommandPalette } from "./CommandPalette";
import { GlobalSearch } from "./GlobalSearch";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

beforeEach(() => {
  useAppStore.setState(initial, true);

  useAppStore.setState({
    workspaces: [workspace({ name: "Work", projects: [project({ name: "Site", consoles: [sshConsole({ id: "c1", name: "web-prod" }), sshConsole({ id: "c2", name: "db-prod" })] })] })],
  });
});

describe("CommandPalette", () => {
  it("фильтр по имени, стрелки и Enter — консоль открывается", async () => {
    const onClose = vi.fn();

    render(<CommandPalette onClose={onClose} />);

    const input = screen.getByPlaceholderText(/\S/);

    expect(input).toHaveFocus();

    await userEvent.type(input, "prod");

    expect(screen.queryByText("Site")).toBeNull();

    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{Enter}");

    expect(store().selectedNode).toEqual({ type: "console", id: "c2" });
    expect(store().sessions.map((s) => s.console_id)).toEqual(["c2"]);
    expect(onClose).toHaveBeenCalled();
  });

  it("новый запрос — выбор снова на первом; Esc — закрыть", async () => {
    const onClose = vi.fn();

    render(<CommandPalette onClose={onClose} />);

    await userEvent.keyboard("{ArrowDown}");
    await userEvent.type(screen.getByPlaceholderText(/\S/), "web{Enter}");

    expect(store().selectedNode).toEqual({ type: "console", id: "c1" });

    render(<CommandPalette onClose={onClose} />);

    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("GlobalSearch", () => {
  const page = (id: string, parentType: WikiPage["parentType"], parentId: string): WikiPage => ({
    id,
    parentType,
    parentId,
    title: `page ${id}`,
    content: "",
    tags: [],
    pinned: false,
    createdAt: "",
    updatedAt: "",
  });

  it("после паузы — поиск; выбор переводит контекст на узел страницы", async () => {
    const calls = fakeBackend({ search_wiki: () => [page("a", "global", "global"), page("b", "project", "p1")] });

    const onClose = vi.fn();

    render(<GlobalSearch onClose={onClose} />);

    await userEvent.type(screen.getByPlaceholderText("Поиск по wiki..."), "  nginx ");

    expect(await screen.findByText("page b")).toBeInTheDocument();
    expect(callsOf(calls, "search_wiki")).toEqual([{ query: "nginx" }]);

    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(store().selectedNode).toEqual({ type: "project", id: "p1" });
    expect(store().activeWikiPageId).toBe("b");
  });

  it("глобальная страница снимает выбор узла; ошибка поиска — «ничего не найдено»", async () => {
    fakeBackend({ search_wiki: () => [page("a", "global", "global")] });

    store().selectNode({ type: "console", id: "c1" });

    const { unmount } = render(<GlobalSearch onClose={vi.fn()} />);

    await userEvent.type(screen.getByPlaceholderText("Поиск по wiki..."), "x");

    await userEvent.click(await screen.findByText("page a"));

    expect(store().selectedNode).toBeNull();

    unmount();

    fakeBackend({
      search_wiki: () => {
        throw "fts error";
      },
    });

    render(<GlobalSearch onClose={vi.fn()} />);

    await userEvent.type(screen.getByPlaceholderText("Поиск по wiki..."), "y");

    await waitFor(() => expect(screen.getByText("Ничего не найдено")).toBeInTheDocument());
  });
});
