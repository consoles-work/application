// ══════════════════════════════════════
// PRACTICE — тест скорости печати (порт taptype/engine.py)
// ══════════════════════════════════════
// Сессия — изменяемый объект: окно держит его в ref и перерисовывается по счётчику.
//
// Ход теста:
//  1. reset: 300 случайных слов пула (без повтора в окне из 4 последних) или,
//     в режиме terminal, случайные команды целиком, разбитые по пробелам; таймер
//     30 или 50 с ещё не идёт.
//  2. Первая буква запускает таймер. Буква дописывается к текущему слову (не больше
//     длины слова + 8 лишних); пробел — следующее слово (пустое слово не пропустить);
//     Backspace стирает букву, а в начале слова — возвращает к предыдущему, если оно
//     набрано с ошибкой. До конца пула 40 слов — подкладываются ещё 80.
//  3. tick раз в кадр: время, раз в секунду — точка графика WPM и raw.
//  4. Время вышло — итог: WPM по верным символам (+ пробелы после верных слов),
//     raw по всем, точность по символам, разбор верные/ошибки/лишние/пропущенные.

import { getSubmode, type SubMode } from "./packs";

export const DURATIONS = [30, 50] as const;

const INITIAL_WORDS = 300;
const REPLENISH_THRESHOLD = 40;
const REPLENISH_BATCH = 80;
const MAX_EXTRA_CHARS = 8;

export interface PracticeResult {
  wpm: number;
  raw: number;
  acc: number;
  correct: number;
  incorrect: number;
  extra: number;
  missed: number;
  correctSpaces: number;
  rawChars: number;
}

export class PracticeSession {
  modeId: string;
  submode: SubMode;
  duration: number;
  words: string[] = [];
  inputs: string[] = [];
  curWord = 0;
  started = false;
  finished = false;
  startTime = 0;
  elapsed = 0;
  remaining = 0;
  totalKeystrokes = 0;
  correctKeystrokes = 0;
  wpmHistory: number[] = [];
  rawHistory: number[] = [];
  private lastSecond = -1;

  constructor(modeId: string, submodeId: string | undefined, duration: number) {
    this.modeId = modeId;
    this.submode = getSubmode(modeId, submodeId);
    this.duration = duration;
    this.reset();
  }

  // ── Шаг 1 ──

  reset() {
    this.words = nextWords(this.submode, INITIAL_WORDS);
    this.inputs = this.words.map(() => "");
    this.curWord = 0;
    this.started = false;
    this.finished = false;
    this.startTime = 0;
    this.elapsed = 0;
    this.remaining = this.duration;
    this.totalKeystrokes = 0;
    this.correctKeystrokes = 0;
    this.wpmHistory = [];
    this.rawHistory = [];
    this.lastSecond = -1;
  }

  // ── Шаг 2 ──

  /** Печатный символ; возвращает [принят, верный] */
  typeChar(ch: string, now: number): [boolean, boolean] {
    if (this.finished || ch.length !== 1 || ch === " ") return [false, false];

    // Только печатный ASCII: команды terminal содержат | ~ $ > и кавычки
    const code = ch.charCodeAt(0);

    if (code < 33 || code > 126) return [false, false];

    const cur = this.inputs[this.curWord];
    const word = this.words[this.curWord];

    if (cur.length >= word.length + MAX_EXTRA_CHARS) return [false, false];

    this.startIfNeeded(now);

    const pos = cur.length;

    this.inputs[this.curWord] = cur + ch;
    this.totalKeystrokes += 1;

    const correct = pos < word.length && ch === word[pos];

    if (correct) this.correctKeystrokes += 1;

    return [true, correct];
  }

  /** Пробел: следующее слово */
  advanceWord(now: number): boolean {
    if (this.finished) return false;

    const cur = this.inputs[this.curWord];

    if (cur === "") return false;

    this.startIfNeeded(now);
    this.totalKeystrokes += 1;

    if (cur === this.words[this.curWord]) this.correctKeystrokes += 1;

    this.curWord += 1;

    if (this.curWord >= this.words.length - REPLENISH_THRESHOLD) {
      const more = nextWords(this.submode, REPLENISH_BATCH);

      this.words.push(...more);
      this.inputs.push(...more.map(() => ""));
    }

    return true;
  }

  backspace(): boolean {
    if (this.finished) return false;

    const cur = this.inputs[this.curWord];

    if (cur) {
      this.inputs[this.curWord] = cur.slice(0, -1);

      return true;
    }

    const prev = this.curWord - 1;

    if (prev >= 0 && this.inputs[prev] !== this.words[prev]) {
      this.curWord = prev;

      return true;
    }

    return false;
  }

  /** Ctrl/Alt+Backspace — стереть всё слово */
  clearWord(): boolean {
    if (this.finished || !this.inputs[this.curWord]) return false;

    this.inputs[this.curWord] = "";

    return true;
  }

  // ── Шаг 3 ──

  /** Время; true — тест только что закончился */
  tick(now: number): boolean {
    if (!this.started || this.finished) return false;

    this.elapsed = Math.max(0, (now - this.startTime) / 1000);
    this.remaining = this.duration - this.elapsed;

    let justFinished = false;

    if (this.remaining <= 0) {
      this.remaining = 0;
      this.elapsed = this.duration;
      this.finished = true;
      justFinished = true;
    }

    const sec = Math.floor(this.elapsed);

    if (sec !== this.lastSecond && sec <= this.duration) {
      this.lastSecond = sec;

      const mins = Math.max(this.elapsed, 0.5) / 60;

      this.wpmHistory.push(Math.max(0, Math.floor(visibleCorrectChars(this) / 5 / mins)));
      this.rawHistory.push(Math.max(0, Math.floor(this.totalKeystrokes / 5 / mins)));
    }

    return justFinished;
  }

  liveMetrics(): { wpm: number; acc: number } {
    if (!this.started || this.finished) return { wpm: 0, acc: 100 };

    const mins = Math.max(this.elapsed, 0.2) / 60;

    const acc = this.totalKeystrokes > 0 ? (this.correctKeystrokes / this.totalKeystrokes) * 100 : 100;

    return { wpm: Math.floor(visibleCorrectChars(this) / 5 / mins), acc: Math.min(100, acc) };
  }

  // ── Шаг 4 ──

  result(): PracticeResult {
    return computeResult(this.words, this.inputs, this.curWord, this.elapsed);
  }

  private startIfNeeded(now: number) {
    if (this.started) return;

    this.started = true;
    this.startTime = now;
    this.elapsed = 0;
    this.remaining = this.duration;
    this.lastSecond = -1;
    this.wpmHistory = [];
    this.rawHistory = [];
  }
}

// ── Расчёты (чистые функции) ──

/** Не меньше n слов: из пула слов или целыми командами (terminal) */
function nextWords(sub: SubMode, n: number): string[] {
  if (!sub.lines) return generateSequence(n, sub.words);

  const out: string[] = [];

  // Строк меньше, чем слов, — берём с запасом и добираем
  while (out.length < n) out.push(...generateSequence(Math.ceil(n / 3), sub.lines).flatMap(splitWords));

  return out;
}

/** n случайных слов пула без повтора среди 4 последних (generate_sequence) */
export function generateSequence(n: number, pool: readonly string[]): string[] {
  if (n <= 0 || pool.length === 0) return [];

  const distinct = new Set(pool).size;

  if (distinct <= 1) return Array(n).fill(pool[0]);

  const window = Math.min(4, distinct - 1);

  const result: string[] = [];

  while (result.length < n) {
    const cand = pool[Math.floor(Math.random() * pool.length)];

    if (result.slice(-window).includes(cand)) continue;

    result.push(cand);
  }

  return result;
}

function splitWords(line: string): string[] {
  return line.split(" ").filter(Boolean);
}

/** Верные символы на экране (с пробелами после верных слов) — для живого WPM */
function visibleCorrectChars(s: PracticeSession): number {
  let correct = 0;

  for (let i = 0; i <= s.curWord && i < s.words.length; i++) {
    correct += tallyWord(s.words[i], s.inputs[i], false).correct;

    if (i < s.curWord && s.inputs[i] === s.words[i]) correct += 1;
  }

  return correct;
}

/** Верные / ошибки / лишние / пропущенные символы слова */
function tallyWord(word: string, typed: string, countMissed: boolean) {
  let correct = 0;
  let incorrect = 0;

  for (let i = 0; i < Math.min(word.length, typed.length); i++) {
    if (typed[i] === word[i]) correct += 1;
    else incorrect += 1;
  }

  const extra = Math.max(0, typed.length - word.length);
  const missed = countMissed ? Math.max(0, word.length - typed.length) : 0;

  return { correct, incorrect, extra, missed };
}

export function computeResult(words: string[], inputs: string[], curWord: number, elapsed: number): PracticeResult {
  const sum = { correct: 0, incorrect: 0, extra: 0, missed: 0 };

  let correctSpaces = 0;

  const completed = Math.min(curWord, words.length);

  for (let i = 0; i < completed; i++) {
    if (inputs[i] === words[i]) correctSpaces += 1;

    add(sum, tallyWord(words[i], inputs[i], true));
  }

  // Текущее слово: пропущенные считаем, только если его начали
  if (curWord < words.length) add(sum, tallyWord(words[curWord], inputs[curWord], inputs[curWord].length > 0));

  const typed = sum.correct + sum.incorrect + sum.extra;

  const rawChars = typed + sum.missed + completed;

  if (typed === 0) {
    return { wpm: 0, raw: 0, acc: 100, correct: 0, incorrect: 0, extra: 0, missed: 0, correctSpaces: 0, rawChars: 0 };
  }

  const mins = Math.max(elapsed, 1) / 60;

  return {
    wpm: Math.round((sum.correct + correctSpaces) / 5 / mins),
    raw: Math.round(rawChars / 5 / mins),
    acc: Math.round((sum.correct / typed) * 1000) / 10,
    ...sum,
    correctSpaces,
    rawChars,
  };
}

function add(sum: { correct: number; incorrect: number; extra: number; missed: number }, w: typeof sum) {
  sum.correct += w.correct;
  sum.incorrect += w.incorrect;
  sum.extra += w.extra;
  sum.missed += w.missed;
}
