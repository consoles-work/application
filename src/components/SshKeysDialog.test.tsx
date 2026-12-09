// Окно «SSH-ключи»: скан, проблемы, исправление прав, создание ключа, хранилище (docs/TESTING.md, F-UI-13)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useAppStore } from "../stores/appStore";
import { project, sshConsole, sshKeyFile, sshReport, storedKey, workspace } from "../test/fixtures";
import { callsOf, dialogAnswer, fakeBackend, type Handler, type IpcCall } from "../test/ipc";
import { SshKeysDialog } from "./SshKeysDialog";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

function setup(handlers: Record<string, Handler | unknown> = {}): IpcCall[] {
  useAppStore.setState(initial, true);

  useAppStore.setState({ workspaces: [workspace({ projects: [project({ consoles: [sshConsole({ id: "c1", sshKeyPath: "~/.ssh/k2" })] })] })] });

  return fakeBackend({
    scan_ssh_keys: () => sshReport({ keys: [sshKeyFile({ name: "id_ed25519", mode: 0o644 })] }),
    fix_ssh_permissions: null,
    generate_ssh_key: ({ name }: Record<string, unknown>) => sshKeyFile({ name: String(name) }),
    import_ssh_key: () => storedKey({ id: "key-9", name: "imported" }),
    delete_stored_ssh_key: null,
    "plugin:dialog|message": dialogAnswer(() => true),
    ...handlers,
  });
}

describe("SshKeysDialog", () => {
  it("скан с путями ключей консолей; проблемы — на первой вкладке; «Исправить права» — и повторный скан", async () => {
    const calls = setup();

    render(<SshKeysDialog onClose={vi.fn()} />);

    expect(await screen.findByText("id_ed25519: права 644 — ssh не примет ключ")).toBeInTheDocument();

    expect(callsOf(calls, "scan_ssh_keys")[0]).toEqual({ extraPaths: ["~/.ssh/k2"] });

    await userEvent.click(screen.getAllByRole("button", { name: /Исправить права/ })[0]);

    await waitFor(() => expect(callsOf(calls, "fix_ssh_permissions")).toEqual([{ path: "/home/me/.ssh/id_ed25519" }]));

    await waitFor(() => expect(callsOf(calls, "scan_ssh_keys")).toHaveLength(2));

    expect(store().toasts.map((t) => t.message)).toContain("Права исправлены");
  });

  it("скан не удался — тост", async () => {
    setup({
      scan_ssh_keys: () => {
        throw "no home";
      },
    });

    render(<SshKeysDialog onClose={vi.fn()} />);

    await waitFor(() => expect(store().toasts.map((t) => t.message)).toEqual(["Не удалось проверить ключи: no home"]));
  });

  it("создание ключа: имя проверяется, passphrase — дважды одинаково", async () => {
    const calls = setup();

    render(<SshKeysDialog onClose={vi.fn()} />);

    await userEvent.click(await screen.findByRole("tab", { name: /Ключи/ }));
    await userEvent.click(screen.getByRole("button", { name: /Создать ключ/ }));

    const name = screen.getByDisplayValue("id_ed25519_new");
    const submit = screen.getByRole("button", { name: "Создать" });

    await userEvent.clear(name);
    await userEvent.type(name, "../evil");

    expect(screen.getByText(/Латиница, цифры/)).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await userEvent.clear(name);
    await userEvent.type(name, "id_work");

    const [pass, pass2] = document.querySelectorAll<HTMLInputElement>('input[type="password"]');

    await userEvent.type(pass, "secret phrase");
    await userEvent.type(pass2, "secret");

    expect(screen.getByText("Не совпадает")).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await userEvent.type(pass2, " phrase");
    await userEvent.click(submit);

    await waitFor(() => expect(callsOf(calls, "generate_ssh_key")).toEqual([{ name: "id_work", comment: "", passphrase: "secret phrase" }]));
  });

  it("ключ хранилища удаляется после подтверждения, консоли с ним — без ключа", async () => {
    const calls = setup({ scan_ssh_keys: () => sshReport() });

    useAppStore.setState({ storedSshKeys: [storedKey({ id: "key-1", name: "vault key" })] });

    store().updateConsole("c1", { sshKeyId: "key-1", sshKeyPath: "" });

    render(<SshKeysDialog onClose={vi.fn()} />);

    await userEvent.click(await screen.findByRole("tab", { name: /Ключи/ }));
    await userEvent.click(screen.getByText("vault key"));
    await userEvent.click(screen.getByRole("button", { name: /Удалить/ }));

    await waitFor(() => expect(callsOf(calls, "delete_stored_ssh_key")).toEqual([{ id: "key-1" }]));

    expect(store().storedSshKeys).toEqual([]);
    expect(store().workspaces[0].projects[0].consoles[0].sshKeyId).toBe("");
  });
});
