// ══════════════════════════════════════
// Тренажёр печати → общая статистика приложения
// ══════════════════════════════════════
// Окно тренажёра — отдельный webview со своей копией usageStats.ts: приращения
// копятся там и сбрасываются в ту же таблицу usage_stats, что и у главного окна.
//  1. start: статистика включена в настройках (stats.enabled) — считаем; сброс
//     в БД раз в 30 с, при уходе окна в фон и при закрытии.
//  2. Нажатие: верное — typing_chars, ошибочное — typing_errors.
//  3. Кадр, пока тест идёт: прошедшее время — typing_sec (не больше секунды за
//     кадр: окно в фоне кадров не получает, этот разрыв не засчитываем).
//  4. Тест или урок закончен — typing_tests.
// Средняя скорость в окне статистики — typing_chars / 5 за минуту typing_sec.

import { flushUsage, setUsageEnabled, trackUsage, METRICS } from "../usageStats";

const FLUSH_MS = 30_000;
const MAX_FRAME_SEC = 1;

// ── Шаг 1 ──

/** Включить учёт; возвращает функцию остановки (со сбросом в БД) */
export function startTypingStats(enabled: boolean): () => void {
  setUsageEnabled(enabled);

  const onHide = () => {
    if (document.visibilityState === "hidden") flushUsage();
  };

  const onPageHide = () => flushUsage();

  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", onPageHide);

  const timer = window.setInterval(flushUsage, FLUSH_MS);

  return () => {
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", onPageHide);
    window.clearInterval(timer);

    flushUsage();
  };
}

// ── Шаги 2–4 ──

export function countKeystroke(correct: boolean) {
  trackUsage(correct ? METRICS.typingChars : METRICS.typingErrors, 1);
}

export function countTypingTime(sec: number) {
  trackUsage(METRICS.typingSec, Math.min(sec, MAX_FRAME_SEC));
}

export function countFinishedTest() {
  trackUsage(METRICS.typingTests, 1);

  flushUsage();
}
