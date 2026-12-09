// Окно статистики: периоды, время по проектам и консолям, очистка (docs/TESTING.md, F-UI-19)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { localDay } from "../lib/usageStats";
import { useAppStore } from "../stores/appStore";
import { project, sshConsole, workspace } from "../test/fixtures";
import { callsOf, dialogAnswer, fakeBackend, type Handler, type IpcCall } from "../test/ipc";
import type { UsageStat } from "../lib/tauriCommands";
import { StatsDialog } from "./StatsDialog";

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

const daysAgo = (n: number) => {
  const d = new Date();

  d.setDate(d.getDate() - n);

  return localDay(d);
};

const row = (day: string, metric: string, value: number, consoleId = "", projectId = ""): UsageStat => ({ day, hour: 9, consoleId, projectId, metric, value });

function setup(rows: UsageStat[], handlers: Record<string, Handler | unknown> = {}): IpcCall[] {
  useAppStore.setState(initial, true);

  useAppStore.setState({ workspaces: [workspace({ projects: [project({ id: "p1", name: "Site", consoles: [sshConsole({ id: "c1", name: "web" })] })] })] });

  return fakeBackend({
    get_usage_stats: rows,
    clear_usage_stats: null,
    record_usage_stats: null,
    "plugin:dialog|message": dialogAnswer(() => true),
    ...handlers,
  });
}

describe("StatsDialog", () => {
  it("пусто — подсказка; читается 30 дней", async () => {
    const calls = setup([]);

    render(<StatsDialog onClose={vi.fn()} />);

    expect(await screen.findByText(/Пока нет данных/)).toBeInTheDocument();
    expect(callsOf(calls, "get_usage_stats")).toEqual([{ sinceDay: daysAgo(29) }]);
  });

  it("сегодня и 7 дней: активное время, консоли по имени, удалённые — общей подписью", async () => {
    setup([
      row(daysAgo(0), "active_sec", 3725),
      row(daysAgo(0), "console_sec", 600, "c1", "p1"),
      row(daysAgo(0), "console_sec", 120, "gone", "p-gone"),
      row(daysAgo(3), "active_sec", 7200),
      row(daysAgo(40), "active_sec", 99999),
    ]);

    render(<StatsDialog onClose={vi.fn()} />);

    expect(await screen.findByText("1 ч 02 мин")).toBeInTheDocument();
    expect(screen.getAllByText("web").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Удалённая консоль").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "7 дней" }));

    expect(await screen.findByText("3 ч 02 мин")).toBeInTheDocument();
  });

  it("очистка — после подтверждения; ошибка чтения — тост", async () => {
    const calls = setup([row(daysAgo(0), "active_sec", 60)]);

    const { unmount } = render(<StatsDialog onClose={vi.fn()} />);

    await userEvent.click(await screen.findByRole("button", { name: /Очистить статистику/ }));

    await waitFor(() => expect(callsOf(calls, "clear_usage_stats")).toHaveLength(1));

    expect(await screen.findByText(/Пока нет данных/)).toBeInTheDocument();

    unmount();

    setup([], {
      get_usage_stats: () => {
        throw "db locked";
      },
    });

    render(<StatsDialog onClose={vi.fn()} />);

    await waitFor(() => expect(store().toasts.map((t) => t.message)).toEqual(["Не удалось загрузить статистику: db locked"]));
  });
});
