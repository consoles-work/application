// Форма консоли: создание, настройки, источник ключа, подсказки (docs/TESTING.md, F-UI-03, F-UI-04)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../../stores/appStore";
import { project, sshConsole, sshKeyFile, storedKey, workspace } from "../../test/fixtures";
import { callsOf, fakeBackend, type Handler } from "../../test/ipc";
import { CreateConsoleDialog } from "./CreateConsoleDialog";
import { EditConsoleDialog } from "./EditConsoleDialog";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

beforeEach(() => {
  useAppStore.setState(initial, true);

  useAppStore.setState({ workspaces: [workspace({ projects: [project({ id: "p1", consoles: [sshConsole({ id: "c1", hosting: "Hetzner" })] })] })] });
});

function backend(extra: Record<string, Handler | unknown> = {}) {
  return fakeBackend({
    create_console: ({ projectId, fields }: Record<string, unknown>) => ({ ...sshConsole({ id: "new", projectId: String(projectId) }), ...(fields as object) }),
    update_console_config: null,
    set_node_danger: null,
    inspect_ssh_key: () => sshKeyFile({ privateExists: false, publicExists: false }),
    ...extra,
  });
}

const field = (placeholder: string) => screen.getByPlaceholderText(placeholder);

describe("новая консоль", () => {
  it("без имени сохранить нельзя; SSH без хоста — тост, в БД ничего", async () => {
    const calls = backend();

    render(<CreateConsoleDialog projectId="p1" onClose={vi.fn()} />);

    const create = screen.getByRole("button", { name: "Создать" });

    expect(create).toBeDisabled();
    expect(field("Название (dev-server, prod-web...)")).toHaveFocus();

    await userEvent.type(field("Название (dev-server, prod-web...)"), "prod");
    await userEvent.click(create);

    expect(store().toasts.map((t) => t.message)).toEqual(["Укажите SSH хост"]);
    expect(callsOf(calls, "create_console")).toEqual([]);
  });

  it("SSH-консоль: поля обрезаны, порт числом, пароль скрыт; консоль — в дереве", async () => {
    const calls = backend();

    const onClose = vi.fn();

    render(<CreateConsoleDialog projectId="p1" onClose={onClose} />);

    await userEvent.type(field("Название (dev-server, prod-web...)"), "  prod  ");
    await userEvent.type(field("192.168.1.10"), " 10.0.0.5 ");
    await userEvent.clear(field("22"));
    await userEvent.type(field("22"), "2222");
    await userEvent.type(field("root"), "deploy");

    const password = screen.getAllByDisplayValue("").find((el) => el.getAttribute("type") === "password");

    expect(password).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "create_console")[0]).toMatchObject({
      projectId: "p1",
      fields: { name: "prod", connectionType: "ssh", sshHost: "10.0.0.5", sshPort: 2222, sshUser: "deploy", sshKeyPath: "", sshKeyId: "" },
    });

    expect(callsOf(calls, "set_node_danger")).toEqual([]);
    expect(store().workspaces[0].projects[0].consoles.map((c) => c.name)).toEqual(["prod", "prod"]);
    expect(store().toasts[0]).toMatchObject({ type: "success", message: "Консоль «prod» создана" });
  });

  it("ошибка сохранения — тост, форма остаётся открытой", async () => {
    backend({
      create_console: () => {
        throw "disk full";
      },
    });

    const onClose = vi.fn();

    render(<CreateConsoleDialog projectId="p1" onClose={onClose} />);

    await userEvent.type(field("Название (dev-server, prod-web...)"), "x");
    await userEvent.type(field("192.168.1.10"), "h");
    await userEvent.click(screen.getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(store().toasts[0]?.message).toBe("Ошибка: disk full"));

    expect(onClose).not.toHaveBeenCalled();
    expect(field("Название (dev-server, prod-web...)")).toHaveValue("x");
  });

  it("Esc закрывает без сохранения", async () => {
    const calls = backend();

    const onClose = vi.fn();

    render(<CreateConsoleDialog projectId="p1" onClose={onClose} />);

    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});

describe("настройки консоли и ключ", () => {
  it("переключили на хранилище и выбрали ключ — путь к файлу не сохраняется", async () => {
    const calls = backend();

    useAppStore.setState({ storedSshKeys: [storedKey({ id: "key-1", name: "deploy key" })] });

    const con = sshConsole({ id: "c1", sshKeyPath: "~/.ssh/old" });

    const onClose = vi.fn();

    render(<EditConsoleDialog console_={con} onClose={onClose} />);

    await userEvent.click(screen.getByRole("tab", { name: "Хранилище" }));
    await userEvent.selectOptions(screen.getByRole("combobox"), "key-1");

    expect(screen.getByText(/SHA256:abc/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "update_console_config")[0]).toMatchObject({ id: "c1", fields: { sshKeyPath: "", sshKeyId: "key-1" } });
    expect(callsOf(calls, "set_node_danger")[0]).toMatchObject({ id: "c1", isDanger: false });
    expect(store().workspaces[0].projects[0].consoles[0].sshKeyId).toBe("key-1");
  });

  it("ключ-файл: после паузы в наборе — подсказка о файле", async () => {
    const calls = backend({ inspect_ssh_key: () => sshKeyFile({ mode: 0o644, encrypted: false }) });

    render(<EditConsoleDialog console_={sshConsole({ id: "c1" })} onClose={vi.fn()} />);

    await userEvent.type(field("~/.ssh/id_rsa"), "~/.ssh/k");

    expect(await screen.findByText(/Права 644: ssh не примет ключ/, {}, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByText(/Ключ без passphrase/)).toBeInTheDocument();

    // Одна проверка на паузу, а не на каждую букву
    expect(callsOf(calls, "inspect_ssh_key")).toEqual([{ path: "~/.ssh/k" }]);
  });

  it("ключ хранилища удалён — подсказка выбрать другой", () => {
    backend();

    render(<EditConsoleDialog console_={sshConsole({ id: "c1", sshKeyId: "gone" })} onClose={vi.fn()} />);

    expect(screen.getByText(/Этого ключа больше нет в хранилище/)).toBeInTheDocument();
  });
});
