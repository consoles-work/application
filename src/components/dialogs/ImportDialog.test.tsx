// Импорт .dchub: пароль, превью, режимы (docs/TESTING.md, F-UI-11)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportPreview } from "../../lib/tauriCommands";
import { useAppStore } from "../../stores/appStore";
import { workspace } from "../../test/fixtures";
import { callsOf, fakeBackend, type Handler } from "../../test/ipc";
import { ImportDialog } from "./ImportDialog";

const initial = useAppStore.getState();

const FILE = "/tmp/backup.dchub";

/** Текст ошибки бэкенда о пароле — export.rs, ERR_PASSWORD_REQUIRED (фронт узнаёт ошибку по нему) */
const PASSWORD_REQUIRED = "Файл защищён паролем";

const PREVIEW: ImportPreview = {
  exportedAt: "2026-12-01T10:00:00Z",
  workspaceCount: 1,
  projectCount: 2,
  consoleCount: 3,
  wikiCount: 0,
  aiSessionCount: 0,
  aiMessageCount: 0,
  settingsCount: 0,
  globalQuickCount: 2,
  sshKeyCount: 1,
  hasPassword: false,
};

beforeEach(() => {
  useAppStore.setState(initial, true);

  useAppStore.setState({ settings: { "quickCommands.global": "[]" } });
});

function setup(preview: Handler) {
  const calls = fakeBackend({
    "plugin:dialog|open": FILE,
    preview_import: preview,
    apply_import: { globalQuickAdded: 1, globalQuickSkipped: 1, sshKeysAdded: 0, sshKeysExisting: 1 },
    load_workspaces: [workspace({ name: "Imported" })],
    list_stored_ssh_keys: [],
    get_settings: {},
    load_ai_sessions: [],
    set_setting: null,
  });

  const onClose = vi.fn();

  render(<ImportDialog onClose={onClose} />);

  return { calls, onClose };
}

describe("ImportDialog", () => {
  it("файл без пароля — превью, «Объединить» по умолчанию, данные перечитаны, итог в тосте", async () => {
    const { calls, onClose } = setup(() => PREVIEW);

    await userEvent.click(screen.getByRole("button", { name: /Выбрать файл/ }));

    expect(await screen.findByText("backup.dchub")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Импортировать/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "apply_import")).toEqual([
      {
        filePath: FILE,
        userPassword: null,
        sections: { tree: true, wiki: true, ai: true, settings: false, globalQuick: true, sshKeys: true },
        mode: "merge",
      },
    ]);

    expect(useAppStore.getState().workspaces.map((w) => w.name)).toEqual(["Imported"]);
    expect(useAppStore.getState().toasts[0].message).toBe(
      "Импорт завершён. Глобальных команд добавлено: 1, дублей пропущено: 1 SSH-ключей добавлено: 0, уже были: 1"
    );
  });

  it("файл под паролем: шаг пароля, неверный — сообщение, верный — превью и импорт с паролем", async () => {
    const { calls, onClose } = setup(({ userPassword }) => {
      if (!userPassword) throw PASSWORD_REQUIRED;

      if (userPassword !== "right") throw "aead::Error";

      return { ...PREVIEW, hasPassword: true };
    });

    await userEvent.click(screen.getByRole("button", { name: /Выбрать файл/ }));

    const input = await screen.findByPlaceholderText("Введите пароль");

    expect(input).toHaveAttribute("type", "password");

    await userEvent.type(input, "wrong{Enter}");

    expect(await screen.findByText("Неверный пароль или файл повреждён")).toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, "right{Enter}");

    await userEvent.click(await screen.findByRole("button", { name: /Импортировать/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "apply_import")[0]).toMatchObject({ userPassword: "right" });
  });

  it("не .dchub — текст ошибки в диалоге, импорта нет", async () => {
    const { calls } = setup(() => {
      throw "Неверный формат файла";
    });

    await userEvent.click(screen.getByRole("button", { name: /Выбрать файл/ }));

    expect(await screen.findByText("Неверный формат файла")).toBeInTheDocument();
    expect(callsOf(calls, "apply_import")).toEqual([]);
  });

  it("«Заменить» — предупреждение и режим replace", async () => {
    const { calls, onClose } = setup(() => PREVIEW);

    await userEvent.click(screen.getByRole("button", { name: /Выбрать файл/ }));
    await userEvent.click(await screen.findByRole("radio", { name: /Заменить/ }));

    expect(screen.getByText(/удалит выбранные данные безвозвратно/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Импортировать/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "apply_import")[0]).toMatchObject({ mode: "replace" });
  });

  it("в файле нет глобальных команд и ключей — эти разделы не трогаются даже при «Заменить»", async () => {
    const { calls, onClose } = setup(() => ({ ...PREVIEW, globalQuickCount: 0, sshKeyCount: 0 }));

    await userEvent.click(screen.getByRole("button", { name: /Выбрать файл/ }));
    await userEvent.click(await screen.findByRole("radio", { name: /Заменить/ }));
    await userEvent.click(screen.getByRole("button", { name: /Импортировать/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsOf(calls, "apply_import")[0]).toMatchObject({ sections: { globalQuick: false, sshKeys: false } });
  });
});
