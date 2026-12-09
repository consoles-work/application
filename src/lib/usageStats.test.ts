// Статистика использования: что считается, как копится и уходит в БД (docs/TESTING.md, F-US-*)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callsOf, fakeBackend, type IpcCall } from "../test/ipc";
import type { UsageStat } from "./tauriCommands";

/** У модуля своё состояние (очередь, флаги) — в каждом тесте свежая копия */
type Stats = typeof import("./usageStats");

let stats: Stats;
let calls: IpcCall[];

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 9, 10, 30));

  vi.resetModules();

  stats = await import("./usageStats");

  calls = fakeBackend({ record_usage_stats: null });

  stats.setUsageEnabled(true);
});

afterEach(() => vi.useRealTimers());

/** Всё, что ушло в БД: метрика → сумма */
function recorded(): Record<string, number> {
  const rows = callsOf(calls, "record_usage_stats").flatMap((c) => c.entries as UsageStat[]);

  return rows.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.metric]: (acc[r.metric] ?? 0) + r.value }), {});
}

describe("trackUsage / flushUsage", () => {
  // F-US-01
  it("выключено, на паузе, NaN, бесконечность, ноль и минус — не считается", async () => {
    stats.setUsageEnabled(false);
    stats.trackUsage(stats.METRICS.output, 10);

    stats.setUsageEnabled(true);
    stats.setUsagePaused(true);
    stats.trackUsage(stats.METRICS.output, 10);

    stats.setUsagePaused(false);

    for (const bad of [NaN, Infinity, 0, -5]) stats.trackUsage(stats.METRICS.output, bad);

    await stats.flushUsage();

    expect(callsOf(calls, "record_usage_stats")).toEqual([]);
  });

  it("одна строка на день, час, консоль и метрику; день и час — локальные", async () => {
    stats.trackUsage(stats.METRICS.output, 3, "c1");
    stats.trackUsage(stats.METRICS.output, 4, "c1");
    stats.trackUsage(stats.METRICS.output, 1, "c2");

    await stats.flushUsage();

    expect(callsOf(calls, "record_usage_stats")[0].entries).toEqual([
      { day: "2026-12-09", hour: 10, consoleId: "c1", metric: "output_chars", projectId: "", value: 7 },
      { day: "2026-12-09", hour: 10, consoleId: "c2", metric: "output_chars", projectId: "", value: 1 },
    ]);

    expect(stats.localDay(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  // F-US-02
  it("в БД — целые, дробный остаток ждёт следующего сброса", async () => {
    stats.trackUsage(stats.METRICS.active, 2.75);

    await stats.flushUsage();

    stats.trackUsage(stats.METRICS.active, 0.5);

    await stats.flushUsage();

    expect(callsOf(calls, "record_usage_stats").map((c) => (c.entries as UsageStat[])[0].value)).toEqual([2, 1]);
  });

  it("не записалось — пакет вернулся в очередь", async () => {
    fakeBackend({
      record_usage_stats: () => {
        throw "db locked";
      },
    });

    vi.spyOn(console, "warn").mockImplementation(() => {});

    stats.trackUsage(stats.METRICS.qcRuns, 1);

    await stats.flushUsage();

    calls = fakeBackend({ record_usage_stats: null });

    await stats.flushUsage();

    expect(recorded()).toEqual({ qc_runs: 1 });
  });
});

describe("ввод в терминал", () => {
  // F-US-03
  it("буква — набрано, Enter — команда, вставка — её длина, стрелки — ничего", async () => {
    stats.trackTerminalInput("c1", "l");
    stats.trackTerminalInput("c1", "й");
    stats.trackTerminalInput("c1", "\r");
    stats.trackTerminalInput("c1", "\x1b[200~git status\x1b[201~");
    stats.trackTerminalInput("c1", "ls -la");
    stats.trackTerminalInput("c1", "\x1b[A");
    stats.trackTerminalInput("c1", "\x03");
    stats.trackTerminalInput("c1", "\x7f");

    await stats.flushUsage();

    expect(recorded()).toEqual({ typed_chars: 2, enter_keys: 1, pasted_chars: 10 + 6 });
  });
});

describe("время", () => {
  // F-US-04
  it("окно видно — «открыто»; в фокусе и без простоя — «активно»; простой больше 5 мин — только «открыто»", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);

    const stop = stats.startUsageTracking();

    window.dispatchEvent(new Event("keydown"));

    vi.advanceTimersByTime(10_000);

    await stats.flushUsage();

    expect(recorded()).toEqual({ app_open_sec: 10, active_sec: 10 });

    vi.advanceTimersByTime(6 * 60_000);

    await stats.flushUsage();

    const total = recorded();

    expect(total.app_open_sec).toBe(10 + 360);
    expect(total.active_sec).toBeLessThan(10 + 360);

    stop();
  });

  it("разрыв больше 30 с (сон, трей) не засчитывается", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);

    const stop = stats.startUsageTracking();

    vi.setSystemTime(Date.now() + 3 * 60 * 60_000);

    vi.advanceTimersByTime(5_000);

    await stats.flushUsage();

    expect(recorded()).toEqual({});

    // Проснулись и нажали клавишу — дальше время идёт как обычно
    window.dispatchEvent(new Event("keydown"));

    vi.advanceTimersByTime(5_000);

    await stats.flushUsage();

    expect(recorded()).toEqual({ app_open_sec: 5, active_sec: 5 });

    stop();
  });
});
