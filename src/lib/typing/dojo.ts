// ══════════════════════════════════════
// LEARN — уроки слепой печати (порт taptype/dojo.py, DojoSession)
// ══════════════════════════════════════
// Необязательная часть тренажёра: убрать уроки = удалить этот файл, DojoView.tsx
// и вкладку LEARN в TypingWindow.tsx.
//
// Ход урока:
//  1. reset: текст урока — слова его пула через пробел (drill — длина урока,
//     timed/endless и разминка — 120 символов с подкладкой). Разминка — всегда
//     timed/endless, 4 фазы по 15 с, у фазы свой пул и свои клавиши.
//  2. Нажатие: верный символ — курсор дальше, задержка от прошлого верного
//     (15–2000 мс) — в статистику клавиши и общий ритм, рука — в баланс; неверный —
//     промах по клавише и вспышка (180 мс). Позиция с ошибкой помечается красным.
//  3. tick: время, смена фазы разминки (новый текст со следующего слова), конец timed.
//  4. Итог: точность, WPM, средняя задержка и разброс, баланс рук, звёзды
//     (≥96% и ≥30 WPM — 3, ≥90% и ≥18 — 2), тепловая карта (ошибки > 15% — bad,
//     медленнее медианы ×1.25 — slow). full flow подмешивает слабые клавиши ×4.

import { getDojo, keyHand, type DojoStage } from "./packs";

export type RunMode = "drill" | "timed" | "endless";

export type Heat = "good" | "slow" | "bad";

export const TIMED_DURATION_S = 60;

const ERROR_FLASH_MS = 180;

interface KeyStats {
  hits: number;
  misses: number;
  latencies: number[];
}

export interface DojoResult {
  stageId: string;
  accuracy: number;
  wpm: number;
  avgLatency: number;
  jitter: number;
  leftPct: number;
  rightPct: number;
  stars: number;
  correct: number;
  errors: number;
  elapsed: number;
  heatmap: Record<string, Heat>;
}

export class DojoSession {
  stage: DojoStage;
  runMode: RunMode;
  text = "";
  pos = 0;
  /** Была ли ошибка на каждой пройденной позиции */
  historyErrors: boolean[] = [];
  started = false;
  finished = false;
  startTime = 0;
  elapsed = 0;
  remaining = 0;
  correct = 0;
  errors = 0;
  leftHits = 0;
  rightHits = 0;
  latencies: number[] = [];
  keyStats = new Map<string, KeyStats>();
  lastErrorKey: string | null = null;
  errorFlashUntil = 0;
  warmupPhase = 0;
  private lastKeyTime: number | null = null;
  private posHadError = false;

  constructor(stageId: string, runMode?: RunMode) {
    this.stage = findStage(stageId);
    this.runMode = resolveRunMode(this.stage, runMode);
    this.reset();
  }

  // ── Шаг 1 ──

  reset() {
    this.pos = 0;
    this.historyErrors = [];
    this.started = false;
    this.finished = false;
    this.startTime = 0;
    this.elapsed = 0;
    this.remaining = this.runMode === "timed" ? TIMED_DURATION_S : 0;
    this.correct = 0;
    this.errors = 0;
    this.leftHits = 0;
    this.rightHits = 0;
    this.latencies = [];
    this.keyStats = new Map();
    this.lastErrorKey = null;
    this.errorFlashUntil = 0;
    this.warmupPhase = 0;
    this.lastKeyTime = null;
    this.posHadError = false;

    this.text = stageText(this.stage, initialChars(this.stage, this.runMode), 0, null);
  }

  get currentChar(): string | null {
    return this.finished || this.pos >= this.text.length ? null : this.text[this.pos];
  }

  /** Клавиши, видимые в подсказке masked */
  get focusKeys(): readonly string[] {
    return this.stage.isWarmup ? getDojo().warmupPhases[this.warmupPhase]?.focusKeys ?? [] : this.stage.focusKeys;
  }

  get progress(): number {
    if (this.finished) return 1;

    if (this.runMode === "timed") return Math.min(1, this.elapsed / TIMED_DURATION_S);

    if (this.runMode === "endless") return 0;

    return Math.min(1, this.pos / Math.max(1, this.text.length));
  }

  // ── Шаг 2 ──

  /** Нажатие; возвращает [принято, верно] */
  typeChar(ch: string, now: number): [boolean, boolean] {
    const target = this.currentChar;

    if (target === null || ch.length !== 1) return [false, false];

    this.start(now);

    const stats = this.keyStats.get(target) ?? { hits: 0, misses: 0, latencies: [] };

    this.keyStats.set(target, stats);

    if (ch !== target) {
      this.errors += 1;
      stats.misses += 1;
      this.posHadError = true;
      this.lastErrorKey = ch.toLowerCase();
      this.errorFlashUntil = now + ERROR_FLASH_MS;

      return [true, false];
    }

    if (this.lastKeyTime !== null) {
      const delta = Math.max(15, Math.min(2000, now - this.lastKeyTime));

      this.latencies.push(delta);
      stats.latencies.push(delta);
    }

    this.lastKeyTime = now;
    stats.hits += 1;
    this.correct += 1;

    const hand = keyHand(target);

    if (hand === "left") this.leftHits += 1;
    else if (hand === "right") this.rightHits += 1;

    this.lastErrorKey = null;
    this.errorFlashUntil = 0;
    this.historyErrors.push(this.posHadError);
    this.posHadError = false;
    this.pos += 1;

    this.replenish();

    if (this.runMode === "drill" && this.pos >= this.text.length) {
      this.elapsed = Math.max(0.1, (now - this.startTime) / 1000);
      this.finished = true;
    }

    return [true, true];
  }

  /** Завершить сейчас (endless — посмотреть итог) */
  finishNow(now: number): boolean {
    if (!this.started || this.finished) return false;

    this.elapsed = Math.max(0.1, (now - this.startTime) / 1000);
    this.finished = true;
    this.lastErrorKey = null;
    this.errorFlashUntil = 0;

    return true;
  }

  // ── Шаг 3 ──

  /** true — урок только что закончился */
  tick(now: number): boolean {
    if (this.errorFlashUntil > 0 && now >= this.errorFlashUntil) {
      this.errorFlashUntil = 0;
      this.lastErrorKey = null;
    }

    if (!this.started || this.finished) return false;

    this.elapsed = Math.max(0, (now - this.startTime) / 1000);

    if (this.stage.isWarmup) this.switchWarmupPhase();

    if (this.runMode !== "timed") return false;

    this.remaining = Math.max(0, TIMED_DURATION_S - this.elapsed);

    if (this.remaining > 0) return false;

    this.elapsed = TIMED_DURATION_S;
    this.finished = true;

    return true;
  }

  liveAccuracy(): number {
    const total = this.correct + this.errors;

    return total > 0 ? Math.round((this.correct / total) * 1000) / 10 : 100;
  }

  // ── Шаг 4 ──

  result(): DojoResult {
    const accuracy = this.liveAccuracy();

    const wpm = this.started && this.correct > 0 ? Math.round(this.correct / 5 / (Math.max(this.elapsed, 0.25) / 60)) : 0;

    const lr = this.leftHits + this.rightHits;

    const leftPct = lr > 0 ? Math.round((this.leftHits / lr) * 1000) / 10 : 50;

    return {
      stageId: this.stage.id,
      accuracy,
      wpm,
      avgLatency: round1(mean(this.latencies)),
      jitter: round1(this.latencies.length >= 2 ? pstdev(this.latencies) : 0),
      leftPct,
      rightPct: Math.round((100 - leftPct) * 10) / 10,
      stars: computeStars(accuracy, wpm, this.correct),
      correct: this.correct,
      errors: this.errors,
      elapsed: this.elapsed,
      heatmap: this.heatmap(),
    };
  }

  private start(now: number) {
    if (this.started || this.finished) return;

    this.started = true;
    this.startTime = now;
    this.elapsed = 0;

    if (this.runMode === "timed") this.remaining = TIMED_DURATION_S;
  }

  /** Подкладка текста: timed/endless/разминка — всегда, full flow — до длины урока */
  private replenish() {
    const left = this.text.length - this.pos;

    if (this.runMode !== "drill" || this.stage.isWarmup) {
      if (left < 50) this.text += " " + stageText(this.stage, 80, this.warmupPhase, this.stage.adaptive ? this.weakKeys() : null);

      return;
    }

    if (!this.stage.adaptive || this.text.length >= this.stage.targetChars || left >= 25) return;

    const need = Math.min(40, this.stage.targetChars - this.text.length);

    this.text += " " + stageText(this.stage, Math.max(12, need), 0, this.weakKeys());
  }

  /** Новая фаза разминки — новый текст со следующего слова */
  private switchWarmupPhase() {
    const { warmupPhases, warmupPhaseSeconds } = getDojo();

    const phase = Math.min(warmupPhases.length - 1, Math.floor(this.elapsed / warmupPhaseSeconds));

    if (phase === this.warmupPhase) return;

    this.warmupPhase = phase;

    let cut = this.text.indexOf(" ", this.pos);

    if (cut === -1 || cut - this.pos > 12) cut = Math.min(this.text.length, this.pos + 8);

    const prefix = this.text.slice(0, cut).trimEnd();
    const tail = stageText(this.stage, 100, phase, null);

    this.text = prefix ? `${prefix} ${tail}` : tail;
  }

  /** Клавиши с ошибками или медленнее max(200 мс, медиана ×1.2) */
  private weakKeys(): Set<string> {
    const threshold = Math.max(200, (this.latencies.length ? median(this.latencies) : 200) * 1.2);

    const weak = new Set<string>();

    for (const [ch, st] of this.keyStats) {
      if (ch !== " " && (st.misses > 0 || (st.latencies.length > 0 && mean(st.latencies) > threshold))) weak.add(ch);
    }

    return weak;
  }

  private heatmap(): Record<string, Heat> {
    const slow = Math.max(220, (this.latencies.length ? median(this.latencies) : 200) * 1.25);

    const map: Record<string, Heat> = {};

    for (const [ch, st] of this.keyStats) {
      const attempts = st.hits + st.misses;

      if (ch === " " || attempts === 0) continue;

      const errRate = st.misses / attempts;

      if (errRate > 0.15 || (st.misses >= 2 && errRate > 0.1)) map[ch] = "bad";
      else if (st.latencies.length > 0 && mean(st.latencies) > slow) map[ch] = "slow";
      else map[ch] = "good";
    }

    return map;
  }
}

// ── Уроки и режимы ──

export function findStage(id: string): DojoStage {
  const { stages } = getDojo();

  return stages.find((s) => s.id === id) ?? stages[0];
}

export function stepStage(id: string, delta: number): DojoStage {
  const { stages } = getDojo();

  const idx = stages.findIndex((s) => s.id === id);

  return stages[(idx + delta + stages.length) % stages.length];
}

/** Режимы урока: разминка — без drill */
export function runModesOf(stage: DojoStage): RunMode[] {
  return stage.isWarmup ? ["timed", "endless"] : ["drill", "timed", "endless"];
}

/** Длина начального текста: с подкладкой — 120, full flow — 45 и дальше по ходу, иначе — длина урока */
function initialChars(stage: DojoStage, runMode: RunMode): number {
  if (stage.isWarmup || runMode !== "drill") return 120;

  return stage.adaptive ? 45 : stage.targetChars;
}

function resolveRunMode(stage: DojoStage, wanted?: RunMode): RunMode {
  const modes = runModesOf(stage);

  return wanted && modes.includes(wanted) ? wanted : modes[0];
}

export function computeStars(accuracy: number, wpm: number, correct: number): number {
  if (correct <= 0) return 0;

  if (accuracy >= 96 && wpm >= 30) return 3;

  return accuracy >= 90 && wpm >= 18 ? 2 : 1;
}

// ── Текст урока ──

/** Слова пула через пробел, не короче minChars; слабые клавиши — вес ×4 */
function stageText(stage: DojoStage, minChars: number, warmupPhase: number, weak: Set<string> | null): string {
  const pool = stageWords(stage, warmupPhase);

  if (pool.length === 0) return "fj jf ".repeat(Math.max(1, Math.floor(minChars / 6))).trim();

  const pick = picker(pool, weak);

  const tokens: string[] = [];

  let total = 0;

  while (total < minChars) {
    const word = pick();

    if (pool.length > 1 && word === tokens[tokens.length - 1]) continue;

    total += word.length + (tokens.length > 0 ? 1 : 0);
    tokens.push(word);
  }

  return tokens.join(" ");
}

function stageWords(stage: DojoStage, warmupPhase: number): readonly string[] {
  const dojo = getDojo();

  if (stage.generator === "warmup") return dojo.warmupPhases[Math.min(warmupPhase, dojo.warmupPhases.length - 1)]?.pool ?? [];

  if (stage.generator === "full_flow") return dojo.fullFlowPool;

  return dojo.stagePools.get(stage.id) ?? [];
}

/** Случайное слово пула; есть слабые клавиши — слова с ними в 4 раза чаще */
function picker(pool: readonly string[], weak: Set<string> | null): () => string {
  if (!weak || weak.size === 0) return () => pool[Math.floor(Math.random() * pool.length)];

  const weights = pool.map((w) => ([...w].some((ch) => weak.has(ch)) ? 4 : 1));

  return () => weightedPick(pool, weights);
}

function weightedPick(pool: readonly string[], weights: number[]): string {
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);

  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];

    if (r < 0) return pool[i];
  }

  return pool[pool.length - 1];
}

// ── Числа ──

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;

  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function pstdev(xs: number[]): number {
  const m = mean(xs);

  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
