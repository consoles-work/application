// Окно настроек: язык, тема и её предпросмотр, пароль на вход, глобальные быстрые команды
// (docs/TESTING.md, F-UI-12, F-UI-07)
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../lib/i18n";
import { useAppStore } from "../stores/appStore";
import { quickCommand } from "../test/fixtures";
import { callsOf, fakeBackend, type Handler, type IpcCall } from "../test/ipc";
import type { QuickCommand } from "../types";
import { SettingsDialog } from "./SettingsDialog";

const sound = vi.hoisted(() => ({ playKey: vi.fn() }));

vi.mock("../lib/typing/sound", async (original) => ({ ...(await original<typeof import("../lib/typing/sound")>()), playKey: sound.playKey }));

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

function setup(handlers: Record<string, Handler | unknown> = {}): IpcCall[] {
  useAppStore.setState(initial, true);

  return fakeBackend({
    get_db_info: { path: "/data/data.db", dirPath: "/data", sizeBytes: 1024, createdAt: "2026-01-01 10:00" },
    get_autostart_status: false,
    set_setting: null,
    update_tray_language: null,
    is_password_set: false,
    set_password: null,
    ...handlers,
  });
}

afterEach(async () => {
  await i18n.changeLanguage("ru");
});

describe("интерфейс", () => {
  it("язык — в БД, в интерфейс и в меню трея", async () => {
    const calls = setup();

    render(<SettingsDialog initialTab="interface" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: /English/ }));

    await waitFor(() => expect(callsOf(calls, "update_tray_language")).toEqual([{ lang: "en" }]));

    expect(callsOf(calls, "set_setting")).toContainEqual({ key: "ui.language", value: "en" });
    expect(store().settings["ui.language"]).toBe("en");
    expect(i18n.language).toBe("en");
  });

  it("не сохранилось — тост, в сторе прежнее значение", async () => {
    setup({
      set_setting: () => {
        throw "db locked";
      },
    });

    render(<SettingsDialog initialTab="interface" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "Dracula" }));

    await waitFor(() => expect(store().toasts.map((t) => t.message)).toEqual(["Ошибка сохранения настроек: db locked"]));

    expect(store().settings["ui.theme"]).toBeUndefined();
  });

  it("предпросмотр темы: через секунду на кнопке — примерка, ушли — откат, закрыли настройки — откат", async () => {
    setup();

    vi.useFakeTimers();

    try {
      const { unmount } = render(<SettingsDialog initialTab="interface" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

      const dracula = screen.getByRole("button", { name: "Dracula" });
      const nord = screen.getByRole("button", { name: "Nord" });

      fireEvent.mouseEnter(dracula);

      act(() => vi.advanceTimersByTime(900));

      expect(store().previewTheme).toBeNull();

      act(() => vi.advanceTimersByTime(200));

      expect(store().previewTheme).toBe("dracula");

      // Соседняя — сразу, без новой задержки
      fireEvent.mouseLeave(dracula);
      fireEvent.mouseEnter(nord);

      expect(store().previewTheme).toBe("nord");

      fireEvent.mouseLeave(nord);

      act(() => vi.advanceTimersByTime(200));

      expect(store().previewTheme).toBeNull();

      fireEvent.mouseEnter(nord);

      act(() => vi.advanceTimersByTime(1100));

      unmount();

      expect(store().previewTheme).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("пароль на вход", () => {
  it("включение: пустой и несовпадающий — тост; верный — set_password без текущего", async () => {
    let isSet = false;

    const calls = setup({
      is_password_set: () => isSet,
      set_password: () => {
        isSet = true;
      },
    });

    render(<SettingsDialog initialTab="security" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    const enable = await screen.findByRole("button", { name: /Включить пароль/ });

    await userEvent.click(enable);

    expect(store().toasts.at(-1)?.message).toBe("Введите новый пароль");

    const [next, confirm] = document.querySelectorAll<HTMLInputElement>('input[type="password"]');

    await userEvent.type(next, "one");
    await userEvent.type(confirm, "two{Enter}");

    expect(store().toasts.at(-1)?.message).toBe("Пароли не совпадают");

    await userEvent.clear(confirm);
    await userEvent.type(confirm, "one{Enter}");

    await waitFor(() => expect(callsOf(calls, "set_password")).toEqual([{ current: null, newPassword: "one" }]));

    expect(await screen.findByText("Пароль при входе включён")).toBeInTheDocument();
  });

  it("снятие — только с текущим паролем", async () => {
    const calls = setup({ is_password_set: true });

    render(<SettingsDialog initialTab="security" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    await userEvent.click(await screen.findByRole("button", { name: /Снять пароль/ }));

    expect(store().toasts.at(-1)?.message).toBe("Введите текущий пароль");
    expect(callsOf(calls, "set_password")).toEqual([]);

    await userEvent.type(document.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!, "old");
    await userEvent.click(screen.getByRole("button", { name: /Снять пароль/ }));

    await waitFor(() => expect(callsOf(calls, "set_password")).toEqual([{ current: "old", newPassword: "" }]));
  });
});

describe("звук клавиш", () => {
  // F-UI-12
  it("звук клавиш включён по умолчанию, выключается переключателем", async () => {
    const calls = setup();

    render(<SettingsDialog initialTab="interface" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "Звук клавиш" }));

    await waitFor(() => expect(callsOf(calls, "set_setting")).toEqual([{ key: "terminal.keySound", value: "false" }]));

    expect(store().settings["terminal.keySound"]).toBe("false");

    // Выключен — ползунка громкости нет
    expect(screen.queryByRole("slider", { name: /Громкость щелчков/ })).toBeNull();
  });

  it("ползунок громкости сохраняет значение и играет пробный щелчок", async () => {
    const calls = setup();

    render(<SettingsDialog initialTab="interface" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    fireEvent.change(screen.getByRole("slider", { name: "Громкость щелчков: 100%" }), { target: { value: "180" } });

    await waitFor(() => expect(callsOf(calls, "set_setting")).toEqual([{ key: "terminal.keySoundVolume", value: "180" }]));

    expect(sound.playKey).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("slider", { name: "Громкость щелчков: 180%" })).toHaveValue("180");
  });
});

describe("глобальные быстрые команды", () => {
  // F-UI-07
  it("«Вернуть стандартные» — только недостающие; нечего добавлять — сообщение", async () => {
    const calls = setup();

    useAppStore.setState({ settings: { "quickCommands.global": JSON.stringify([quickCommand({ id: "std.diskFree", label: "df" }), quickCommand({ id: "mine" })]) } });

    render(<SettingsDialog initialTab="quick" onClose={vi.fn()} onOpenAbout={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: /Вернуть стандартные/ }));

    await waitFor(() => expect(callsOf(calls, "set_setting")).toHaveLength(1));

    const saved = JSON.parse(String(callsOf(calls, "set_setting")[0].value)) as QuickCommand[];

    expect(saved).toHaveLength(2 + 26);
    expect(saved.slice(0, 2).map((c) => c.id)).toEqual(["std.diskFree", "mine"]);
    expect(store().toasts.at(-1)?.message).toBe("Добавлено стандартных команд: 26");

    await userEvent.click(screen.getByRole("button", { name: /Вернуть стандартные/ }));

    expect(store().toasts.at(-1)?.type).toBe("info");
  });
});
