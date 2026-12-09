// Диалоги воркспейса и проекта (docs/TESTING.md, F-UI-04)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../../stores/appStore";
import { project, workspace } from "../../test/fixtures";
import { callsOf, fakeBackend } from "../../test/ipc";
import { CreateProjectDialog } from "./CreateProjectDialog";
import { CreateWorkspaceDialog } from "./CreateWorkspaceDialog";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

beforeEach(() => {
  useAppStore.setState(initial, true);

  useAppStore.setState({ workspaces: [workspace({ id: "w1", projects: [project({ id: "p1", name: "Site", icon: "🦀" })] })] });
});

describe("воркспейс", () => {
  it("создание: имя обрезано, выбранная иконка; в дереве и тост", async () => {
    const calls = fakeBackend({
      create_workspace: ({ name, icon, color }: Record<string, unknown>) => workspace({ id: "w2", name: String(name), icon: String(icon), color: String(color) }),
    });

    const onClose = vi.fn();

    render(<CreateWorkspaceDialog onClose={onClose} />);

    const name = screen.getByPlaceholderText("Название...");

    expect(name).toHaveFocus();

    await userEvent.type(name, "  Клиенты  ");
    await userEvent.click(screen.getByRole("button", { name: "🚀" }));
    await userEvent.click(screen.getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "create_workspace")).toEqual([{ name: "Клиенты", icon: "🚀", color: "#58a6ff" }]);
    expect(store().workspaces.map((w) => w.name)).toEqual(["Work", "Клиенты"]);
    expect(store().toasts[0].message).toBe("Workspace «Клиенты» создан");
  });

  it("правка — update, не create; пустое имя не сохраняется", async () => {
    const calls = fakeBackend({ update_workspace: null });

    const onClose = vi.fn();

    render(<CreateWorkspaceDialog workspace={store().workspaces[0]} onClose={onClose} />);

    const name = screen.getByDisplayValue("Work");

    await userEvent.clear(name);

    expect(screen.getByRole("button", { name: "Сохранить" })).toBeDisabled();

    await userEvent.type(name, "Main{Enter}");

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "update_workspace")).toEqual([{ id: "w1", name: "Main", icon: "📁", color: "#58a6ff" }]);
    expect(store().workspaces[0].name).toBe("Main");
  });
});

describe("проект", () => {
  it("новый «опасный» проект — пометка отдельной командой, в дереве с меткой", async () => {
    const calls = fakeBackend({
      create_project: ({ workspaceId, fields }: Record<string, unknown>) => ({ ...project({ id: "p2", workspaceId: String(workspaceId) }), ...(fields as object) }),
      set_node_danger: null,
    });

    const onClose = vi.fn();

    render(<CreateProjectDialog workspaceId="w1" onClose={onClose} />);

    await userEvent.type(screen.getByPlaceholderText("Название проекта..."), "API");
    await userEvent.type(screen.getByPlaceholderText("Путь к директории..."), "/srv/api");
    await userEvent.click(screen.getByRole("checkbox", { name: /Пометить как опасный/ }));
    await userEvent.clear(screen.getByPlaceholderText("Метка (PRODUCTION, STAGING...)"));
    await userEvent.type(screen.getByPlaceholderText("Метка (PRODUCTION, STAGING...)"), "PROD-EU");
    await userEvent.click(screen.getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "create_project")[0]).toEqual({
      workspaceId: "w1",
      fields: { name: "API", icon: "📁", color: "#58a6ff", path: "/srv/api", defaultShell: "zsh" },
    });

    expect(callsOf(calls, "set_node_danger")).toEqual([{ id: "p2", nodeType: "project", isDanger: true, dangerLabel: "PROD-EU" }]);
    expect(store().workspaces[0].projects[1]).toMatchObject({ name: "API", isDanger: true, dangerLabel: "PROD-EU" });
  });

  it("правка без изменения пометки — пометка не переписывается; чужая иконка видна в наборе", async () => {
    const calls = fakeBackend({ update_project: null, set_node_danger: null });

    const onClose = vi.fn();

    render(<CreateProjectDialog project={store().workspaces[0].projects[0]} onClose={onClose} />);

    expect(screen.getByRole("button", { name: "🦀" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "update_project")).toHaveLength(1);
    expect(callsOf(calls, "set_node_danger")).toEqual([]);
    expect(store().toasts[0].message).toBe("Проект «Site» обновлён");
  });
});
