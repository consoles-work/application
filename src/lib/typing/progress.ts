// ══════════════════════════════════════
// Рекорды тренажёра: в настройках приложения (зашифрованная БД), не в файле
// ══════════════════════════════════════
// typing.best     — лучший WPM теста PRACTICE по ключу «режим:подрежим:секунды»;
// typing.progress — лучшие результаты уроков LEARN (как progress.json TapType).
// Битая настройка — начинаем с пустых рекордов.
// Настройки едут в .dchub вместе с разделом настроек.

import type { DojoResult } from "./dojo";

export const BEST_KEY = "typing.best";
export const PROGRESS_KEY = "typing.progress";

export interface StageRecord {
  bestStars: number;
  bestAcc: number;
  bestWpm: number;
  bestLatency: number;
  completions: number;
}

export const EMPTY_RECORD: StageRecord = { bestStars: 0, bestAcc: 0, bestWpm: 0, bestLatency: 0, completions: 0 };

export function parseJson<T extends object>(raw: string | undefined): Partial<T> {
  try {
    const v = JSON.parse(raw ?? "{}");

    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Ключ рекорда теста */
export function bestKey(mode: string, submode: string, duration: number): string {
  return `${mode}:${submode}:${duration}`;
}

/** Новый рекорд урока и признак «лучше прежнего» (record_result из progress.py) */
export function mergeStageRecord(prev: StageRecord, r: DojoResult): { record: StageRecord; isNewBest: boolean } {
  const isNewBest = prev.completions === 0 || r.stars > prev.bestStars || r.wpm > prev.bestWpm || r.accuracy > prev.bestAcc;

  const bestLatency = bestOf(prev.bestLatency, r.avgLatency);

  return {
    record: {
      bestStars: Math.max(prev.bestStars, r.stars),
      bestAcc: Math.max(prev.bestAcc, r.accuracy),
      bestWpm: Math.max(prev.bestWpm, r.wpm),
      bestLatency: Math.round(bestLatency * 10) / 10,
      completions: prev.completions + 1,
    },
    isNewBest,
  };
}

/** Лучшая (меньшая) задержка; 0 — замера не было */
function bestOf(prev: number, cur: number): number {
  if (cur <= 0) return prev;

  return prev > 0 ? Math.min(prev, cur) : cur;
}
