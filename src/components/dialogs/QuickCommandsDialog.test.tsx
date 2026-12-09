// Быстрые команды консоли: добавить, править, удалить, переставить (docs/TESTING.md, F-UI-05, F-UI-07)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../../stores/appStore";
import { project, quickCommand, sshConsole, workspace } from "../../test/fixtures";
import { callsOf, dialogAnswer, fakeBackend, type Handler } from "../../test/ipc";
import type { QuickCommand } from "../../types";
import { QuickCommandsDialog } from "./QuickCommandsDialog";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

function withCommands(commands: QuickCommand[]) {
  useAppStore.setState(initial, true);

  useAppStore.setState({ workspaces: [workspace({ projects: [project({ consoles: [sshConsole({ id: "c1", quickCommands: commands })] })] })] });
}

function backend(extra: Record<string, Handler | unknown> = {}) {
  return fakeBackend({ set_console_quick_commands: null, "plugin:dialog|message": dialogAnswer(() => true), ...extra });
}

const saved = (calls: ReturnType<typeof backend>) =>
  callsOf(calls, "set_console_quick_commands").map((c) => (c.commands as QuickCommand[]).map((q) => q.label));

beforeEach(() => withCommands([]));

describe("QuickCommandsDialog", () => {
  it("пустой список — сразу форма; пустая команда — тост; параметры ?? подсказываются", async () => {
    const calls = backend();

    render(<QuickCommandsDialog consoleId="c1" onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "Добавить" }));

    expect(store().toasts.map((t) => t.message)).toEqual(["Укажите команду"]);
    expect(calls).toEqual([]);

    await userEvent.type(screen.getByPlaceholderText("docker compose ps"), "git checkout ??");

    expect(screen.getByText("Перед запуском спросит 1 параметр")).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("Например: Docker"), "git");
    await userEvent.click(screen.getByRole("button", { name: "Добавить" }));

    await waitFor(() => expect(saved(calls)).toEqual([["git checkout ??"]]));

    expect(store().workspaces[0].projects[0].consoles[0].quickCommands?.[0]).toMatchObject({ command: "git checkout ??", group: "git" });
  });

  it("удаление — только после подтверждения", async () => {
    withCommands([quickCommand({ id: "a", label: "ls" }), quickCommand({ id: "b", label: "df" })]);

    const answer = { value: false };

    const calls = backend({ "plugin:dialog|message": dialogAnswer(() => answer.value) });

    render(<QuickCommandsDialog consoleId="c1" onClose={vi.fn()} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Удалить" })[0]);

    await waitFor(() => expect(callsOf(calls, "plugin:dialog|message")).toHaveLength(1));

    expect(saved(calls)).toEqual([]);

    answer.value = true;

    await userEvent.click(screen.getAllByRole("button", { name: "Удалить" })[0]);

    await waitFor(() => expect(saved(calls)).toEqual([["df"]]));
  });

  it("«Ниже» переставляет внутри группы; правка сохраняет счётчики", async () => {
    withCommands([
      quickCommand({ id: "a", label: "first", group: "g" }),
      quickCommand({ id: "b", label: "other", group: "h" }),
      quickCommand({ id: "c", label: "second", group: "g", runCount: 3 }),
    ]);

    const calls = backend();

    render(<QuickCommandsDialog consoleId="c1" onClose={vi.fn()} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Ниже" })[0]);

    await waitFor(() => expect(saved(calls)).toEqual([["second", "other", "first"]]));

    await userEvent.click(screen.getAllByRole("button", { name: "Редактировать" })[0]);

    const label = screen.getByDisplayValue("second");

    await userEvent.clear(label);
    await userEvent.type(label, "renamed");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(saved(calls)[1]).toEqual(["renamed", "other", "first"]));

    expect((callsOf(calls, "set_console_quick_commands")[1].commands as QuickCommand[])[0].runCount).toBe(3);
  });

  it("не сохранилось — тост, форма остаётся", async () => {
    backend({
      set_console_quick_commands: () => {
        throw "db locked";
      },
    });

    render(<QuickCommandsDialog consoleId="c1" onClose={vi.fn()} />);

    await userEvent.type(screen.getByPlaceholderText("docker compose ps"), "uptime");
    await userEvent.click(screen.getByRole("button", { name: "Добавить" }));

    await waitFor(() => expect(store().toasts.map((t) => t.message)).toEqual(["Ошибка: db locked"]));

    expect(screen.getByPlaceholderText("docker compose ps")).toHaveValue("uptime");
  });

  it("консоль удалили, пока окно открыто, — окно закрывается", async () => {
    backend();

    const onClose = vi.fn();

    render(<QuickCommandsDialog consoleId="c1" onClose={onClose} />);

    store().removeConsole("c1");

    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
