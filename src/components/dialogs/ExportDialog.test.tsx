// Экспорт в .dchub: что уходит в файл (docs/TESTING.md, F-UI-10)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../../stores/appStore";
import { storedKey, workspace } from "../../test/fixtures";
import { callsOf, fakeBackend, type IpcCall } from "../../test/ipc";
import { ExportDialog } from "./ExportDialog";

const initial = useAppStore.getState();

const FILE = "/tmp/out.dchub";

beforeEach(() => {
  useAppStore.setState(initial, true);

  useAppStore.setState({
    workspaces: [workspace({ id: "w1", name: "Work" }), workspace({ id: "w2", name: "Home" })],
    settings: { "quickCommands.global": "[]" },
  });
});

function setup(savePath: string | null = FILE) {
  const calls: IpcCall[] = fakeBackend({ "plugin:dialog|save": savePath, export_data: null, set_setting: null });

  const onClose = vi.fn();

  render(<ExportDialog onClose={onClose} />);

  return { calls, onClose, exportButton: screen.getByRole("button", { name: /Экспортировать/ }) };
}

describe("ExportDialog", () => {
  it("по умолчанию: все воркспейсы (без списка), wiki, AI, глобальные команды; настройки и SSH-ключи — нет", async () => {
    const { calls, onClose, exportButton } = setup();

    await userEvent.click(exportButton);

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "export_data")).toEqual([
      {
        filePath: FILE,
        sections: { tree: true, wiki: true, ai: true, settings: false, globalQuick: true, sshKeys: false },
        userPassword: null,
        workspaceIds: null,
      },
    ]);
  });

  it("снятый воркспейс — в файл идёт список выбранных; пароль передаётся", async () => {
    const { calls, onClose, exportButton } = setup();

    await userEvent.click(screen.getByRole("checkbox", { name: /Home/ }));
    await userEvent.type(screen.getByPlaceholderText(/Оставьте пустым/), "p@ss");
    await userEvent.click(exportButton);

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "export_data")[0]).toMatchObject({ workspaceIds: ["w1"], userPassword: "p@ss" });
  });

  it("SSH-ключи — только по галочке; без пароля — предупреждение", async () => {
    useAppStore.setState({ storedSshKeys: [storedKey()] });

    const { calls, onClose, exportButton } = setup();

    const keys = screen.getByRole("checkbox", { name: /SSH-ключи из хранилища \(1\)/ });

    expect(keys).not.toBeChecked();

    await userEvent.click(keys);

    expect(screen.getByText(/приватные ключи/)).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText(/Оставьте пустым/), "x");

    expect(screen.queryByText(/приватные ключи/)).toBeNull();

    await userEvent.click(exportButton);

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "export_data")[0]).toMatchObject({ sections: { sshKeys: true } });
  });

  it("отмена выбора файла — ничего не экспортируется, диалог открыт", async () => {
    const { calls, onClose, exportButton } = setup(null);

    await userEvent.click(exportButton);

    await waitFor(() => expect(callsOf(calls, "plugin:dialog|save")).toHaveLength(1));

    expect(callsOf(calls, "export_data")).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("несохранённый стандартный набор глобальных команд сохраняется до экспорта", async () => {
    useAppStore.setState({ settings: {} });

    const { calls, onClose, exportButton } = setup();

    await userEvent.click(exportButton);

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    const order = calls.map((c) => c.cmd).filter((cmd) => cmd === "set_setting" || cmd === "export_data");

    expect(order).toEqual(["set_setting", "export_data"]);
    expect(JSON.parse(String(callsOf(calls, "set_setting")[0].value))).toHaveLength(27);
  });

  it("ошибка экспорта — тост, диалог открыт", async () => {
    fakeBackend({
      "plugin:dialog|save": FILE,
      export_data: () => {
        throw "disk full";
      },
    });

    const onClose = vi.fn();

    useAppStore.setState({ settings: { "quickCommands.global": "[]" } });

    render(<ExportDialog onClose={onClose} />);

    await userEvent.click(screen.getByRole("button", { name: /Экспортировать/ }));

    await waitFor(() => expect(useAppStore.getState().toasts).toHaveLength(1));

    expect(useAppStore.getState().toasts[0]).toMatchObject({ type: "error", message: "Ошибка экспорта: disk full" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
