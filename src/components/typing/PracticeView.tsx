import { memo, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DURATIONS, PracticeSession, type PracticeResult } from "../../lib/typing/practice";
import { DEFAULT_PRACTICE_MODE, getPracticeModes } from "../../lib/typing/packs";
import { typedChar } from "../../lib/typing/keyboard";
import { playKey } from "../../lib/typing/sound";
import { BEST_KEY, bestKey, parseJson } from "../../lib/typing/progress";
import { countFinishedTest, countKeystroke, countTypingTime } from "../../lib/typing/typingStats";
import { Pill, type TypingViewProps } from "./typingUi";

// ══════════════════════════════════════
// PracticeView — тест скорости (PRACTICE из TapType)
// ══════════════════════════════════════
// 1. Выбор: режим (terminal / code / english), подрежим, 30 или 50 с. Выбор
//    запоминается (typing.practice), смена — новый тест.
// 2. Печать: первая буква запускает таймер; пробел — следующее слово, Backspace —
//    буква или возврат к слову с ошибкой, Alt/Ctrl+Backspace — слово целиком,
//    Tab / Esc — заново. Три строки текста, текущая — вторая.
// 3. Таймер 10 раз в секунду: время в статистику, конец теста.
// 4. Итог: WPM, точность, raw, разбор символов, график; рекорд — typing.best.
//    Enter / Tab — следующий тест.

const PRACTICE_KEY = "typing.practice";
const TICK_MS = 100;

/** Рекорд засчитывается только при такой точности — иначе это не скорость, а мусор */
const MIN_BEST_ACC = 75;

interface Choice {
  mode: string;
  submode: string;
  duration: number;
}

interface Finish {
  result: PracticeResult;
  newBest: boolean;
  prevBest: number;
}

export function PracticeView({ settings, save, muted }: TypingViewProps) {
  const { t } = useTranslation();

  // 1. Выбор.
  const [choice, setChoice] = useState<Choice>(() => initialChoice(settings[PRACTICE_KEY]));
  const sessionRef = useRef<PracticeSession | null>(null);
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [finish, setFinish] = useState<Finish | null>(null);

  sessionRef.current ??= new PracticeSession(choice.mode, choice.submode, choice.duration);

  const session = sessionRef.current;

  const restart = (next: Choice = choice) => {
    sessionRef.current = new PracticeSession(next.mode, next.submode, next.duration);
    setFinish(null);
    rerender();
  };

  const choose = (patch: Partial<Choice>) => {
    const next = { ...choice, ...patch };

    if (patch.mode) next.submode = getPracticeModes().find((m) => m.id === patch.mode)!.defaultSubmode;

    setChoice(next);
    save(PRACTICE_KEY, JSON.stringify(next));
    restart(next);
  };

  const best = parseJson<Record<string, number>>(settings[BEST_KEY]);
  const curKey = bestKey(choice.mode, session.submode.id, choice.duration);

  // 4. Итог и рекорд.
  const onFinished = () => {
    const result = session.result();
    const prevBest = best[curKey] ?? 0;
    const newBest = result.wpm > prevBest && result.acc >= MIN_BEST_ACC;

    if (newBest) save(BEST_KEY, JSON.stringify({ ...best, [curKey]: result.wpm }));

    countFinishedTest();
    setFinish({ result, newBest, prevBest });
  };

  // 3. Таймер.
  useEffect(() => {
    let last = performance.now();

    const id = window.setInterval(() => {
      const s = sessionRef.current!;
      const now = performance.now();
      const running = s.started && !s.finished;

      if (running) countTypingTime((now - last) / 1000);

      last = now;

      if (!running) return;

      if (s.tick(now)) onFinished();

      rerender();
    }, TICK_MS);

    return () => window.clearInterval(id);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // 2. Клавиши.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const outcome = handleKey(e, sessionRef.current!, muted);

      if (outcome === "restart") restart();
      else if (outcome === "changed") rerender();
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex-1 flex flex-col items-center min-h-0 px-8">
      <ModePicker choice={choice} submode={session.submode.id} onChoose={choose} />

      <div className="flex-1 flex flex-col justify-center w-full max-w-4xl min-h-0">
        {finish ? (
          <ResultScreen
            finish={finish}
            wpmHistory={session.wpmHistory}
            rawHistory={session.rawHistory}
            label={`${choice.mode} · ${session.submode.label} · ${choice.duration}s`}
          />
        ) : (
          <>
            <LiveBar session={session} best={best[curKey] ?? 0} />
            <WordsBlock session={session} />
          </>
        )}
      </div>

      <div className="text-2xs text-text-muted py-3 shrink-0 text-center">
        {finish ? t("typing.practiceResultHint") : t("typing.practiceHint")}
      </div>
    </div>
  );
}

// ── Шаг 2: клавиша → действие ──

type KeyOutcome = "restart" | "changed" | null;

/** Tab / Esc (и Enter на итоге) — заново; Backspace; пробел; символ */
function handleKey(e: KeyboardEvent, s: PracticeSession, muted: boolean): KeyOutcome {
  const sound = (ch: string) => {
    if (!muted) playKey(ch);
  };

  if (e.key === "Tab" || e.key === "Escape" || (s.finished && e.key === "Enter")) {
    e.preventDefault();

    return "restart";
  }

  if (s.finished) return null;

  if (e.key === "Backspace") {
    e.preventDefault();
    sound("\b");

    const changed = e.altKey || e.ctrlKey ? s.clearWord() : s.backspace();

    return changed ? "changed" : null;
  }

  const ch = typedChar(e);

  if (ch === null) return null;

  e.preventDefault();

  return ch === " " ? typeSpace(s, sound) : typeLetter(s, ch, sound);
}

function typeSpace(s: PracticeSession, sound: (ch: string) => void): KeyOutcome {
  const wordOk = s.inputs[s.curWord] === s.words[s.curWord];

  if (!s.advanceWord(performance.now())) return null;

  sound(" ");
  countKeystroke(wordOk);

  return "changed";
}

function typeLetter(s: PracticeSession, ch: string, sound: (ch: string) => void): KeyOutcome {
  const [accepted, correct] = s.typeChar(ch, performance.now());

  sound(ch);

  if (!accepted) return null;

  countKeystroke(correct);

  return "changed";
}

// ── Шаг 1: выбор режима ──

function ModePicker({ choice, submode, onChoose }: { choice: Choice; submode: string; onChoose: (p: Partial<Choice>) => void }) {
  const mode = getPracticeModes().find((m) => m.id === choice.mode)!;

  return (
    <div className="flex flex-col items-center gap-2 pt-5 pb-3 shrink-0">
      <div className="flex items-center gap-1">
        {getPracticeModes().map((m) => (
          <Pill key={m.id} active={m.id === choice.mode} onClick={() => onChoose({ mode: m.id })}>
            {m.id}
          </Pill>
        ))}
        <span className="w-px h-4 bg-border mx-2" />
        {DURATIONS.map((d) => (
          <Pill key={d} active={d === choice.duration} onClick={() => onChoose({ duration: d })}>
            {d}s
          </Pill>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-1 max-w-3xl">
        {mode.submodes.map((s) => (
          <Pill key={s.id} small active={s.id === submode} onClick={() => onChoose({ submode: s.id })}>
            {s.label}
          </Pill>
        ))}
      </div>
    </div>
  );
}

/** Над текстом: секунды (до старта — длительность) и WPM · точность (до старта — рекорд) */
function LiveBar({ session, best }: { session: PracticeSession; best: number }) {
  const { t } = useTranslation();

  if (!session.started) {
    return (
      <div className="flex items-baseline justify-between font-mono mb-3 h-8">
        <span className="text-2xl text-accent/50">{session.duration}</span>
        <span className="text-sm text-text-secondary">{best > 0 ? t("typing.bestWpm", { wpm: best }) : t("typing.typeToStart")}</span>
      </div>
    );
  }

  const live = session.liveMetrics();
  const secLeft = Math.max(0, Math.ceil(session.remaining - 1e-6));

  return (
    <div className="flex items-baseline justify-between font-mono mb-3 h-8">
      <span className={`text-2xl ${secLeft <= 5 ? "text-danger" : "text-accent"}`}>{secLeft}</span>
      <span className="text-sm text-text-secondary">{`${live.wpm} wpm · ${Math.round(live.acc)}%`}</span>
    </div>
  );
}

function initialChoice(raw: string | undefined): Choice {
  const saved = parseJson<Choice>(raw);

  const mode = getPracticeModes().find((m) => m.id === saved.mode) ?? getPracticeModes().find((m) => m.id === DEFAULT_PRACTICE_MODE)!;

  const submode = mode.submodes.some((s) => s.id === saved.submode) ? saved.submode! : mode.defaultSubmode;

  const duration = (DURATIONS as readonly number[]).includes(saved.duration ?? 0) ? saved.duration! : DURATIONS[0];

  return { mode: mode.id, submode, duration };
}

// ── Текст: три строки, текущая — вторая ──

const LINE_HEIGHT = 44;
/** Слов впереди курсора в разметке — больше трёх строк не видно */
const WORDS_AHEAD = 80;

function WordsBlock({ session }: { session: PracticeSession }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);

  const cursor = `${session.curWord}:${session.inputs[session.curWord]?.length}:${session.words.length}`;

  // Строка текущего слова — по его положению в разметке; меняется только при движении курсора
  useLayoutEffect(() => {
    const el = innerRef.current?.querySelector<HTMLElement>("[data-current]");

    if (el) setOffset(Math.max(0, el.offsetTop - LINE_HEIGHT));
  }, [cursor, session]);

  const end = Math.min(session.words.length, session.curWord + WORDS_AHEAD);

  return (
    <div className="relative overflow-hidden font-mono text-[1.6rem]" style={{ height: LINE_HEIGHT * 3 }}>
      <div
        ref={innerRef}
        // relative — чтобы offsetTop слов считался от этого блока
        className="relative flex flex-wrap gap-x-[0.6em] transition-transform duration-100"
        style={{ transform: `translateY(-${offset}px)`, lineHeight: `${LINE_HEIGHT}px` }}
      >
        {session.words.slice(0, end).map((w, i) => (
          <Word
            key={i}
            word={w}
            typed={session.inputs[i]}
            state={wordState(i, session.curWord)}
          />
        ))}
      </div>
    </div>
  );
}

type WordState = "past" | "current" | "future";

const Word = memo(function Word({ word, typed, state }: { word: string; typed: string; state: WordState }) {
  const wrong = state === "past" && typed !== word;

  return (
    <span
      data-current={state === "current" ? "" : undefined}
      className={`whitespace-pre ${wrong ? "underline decoration-danger/60 underline-offset-[6px]" : ""}`}
    >
      {[...word].map((ch, j) => (
        <span key={j} className={charCls(ch, j, typed, state)}>
          {ch}
        </span>
      ))}
      {typed.length > word.length && (
        <span className={state === "current" ? "text-danger" : "text-danger/60"}>{typed.slice(word.length)}</span>
      )}
      {state === "current" && typed.length >= word.length && <span className="typing-caret-end" />}
    </span>
  );
});

function charCls(ch: string, j: number, typed: string, state: WordState): string {
  if (state === "current" && j === typed.length) return "typing-caret text-text-secondary";

  if (state !== "future" && j < typed.length) return typed[j] === ch ? "text-text-primary" : "text-danger";

  if (state === "past") return "text-danger/50";

  return "text-text-muted";
}

function wordState(i: number, curWord: number): WordState {
  if (i < curWord) return "past";

  return i === curWord ? "current" : "future";
}

// ── Итог ──

function ResultScreen({
  finish,
  wpmHistory,
  rawHistory,
  label,
}: {
  finish: Finish;
  wpmHistory: number[];
  rawHistory: number[];
  label: string;
}) {
  const { t } = useTranslation();
  const { result, newBest, prevBest } = finish;

  return (
    <div className="flex flex-col items-center gap-4 font-mono">
      <div className="flex items-baseline gap-10">
        <Big label="wpm" value={String(result.wpm)} />
        <Big label="acc" value={`${result.acc.toFixed(1)}%`} />
      </div>
      {newBest && (
        <div className="text-sm text-success">
          {prevBest > 0 ? t("typing.newBestWas", { wpm: prevBest }) : t("typing.newBest")}
        </div>
      )}
      <div className="text-xs text-text-secondary flex flex-wrap justify-center gap-x-5 gap-y-1">
        <span>raw <b className="text-text-primary font-normal">{result.raw}</b></span>
        <span title={t("typing.charsTooltip")}>
          chars <b className="text-text-primary font-normal">{result.correct + result.correctSpaces}/{result.rawChars}</b>{" "}
          <span className="text-text-muted">
            ({result.correct}/{result.incorrect}/{result.extra}/{result.missed})
          </span>
        </span>
        <span className="text-text-primary">{label}</span>
      </div>
      <WpmGraph wpm={wpmHistory} raw={rawHistory} />
    </div>
  );
}

function Big({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-lg text-text-secondary">{label}</span>
      <span className="text-5xl text-accent">{value}</span>
    </div>
  );
}

/** График WPM (заливка) и raw (линия) по секундам */
function WpmGraph({ wpm, raw }: { wpm: number[]; raw: number[] }) {
  const { t } = useTranslation();

  if (wpm.length < 2) return null;

  const w = 560;
  const h = 120;
  const max = Math.max(30, Math.ceil((Math.max(...wpm, ...raw, 20) * 1.1) / 10) * 10);
  const x = (i: number) => (i / (wpm.length - 1)) * w;
  const y = (v: number) => h - (v / max) * h;
  const line = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

  return (
    <div className="mt-2">
      <div className="text-2xs text-text-muted mb-1">{t("typing.wpmHistory")}</div>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-2xs text-text-muted text-right w-6" style={{ height: h }}>
          <span>{max}</span>
          <span>{max / 2}</span>
          <span>0</span>
        </div>
        <svg width={w} height={h} className="overflow-visible">
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="var(--border)" strokeDasharray="3 4" />
          <line x1={0} y1={h} x2={w} y2={h} stroke="var(--border)" />
          <path d={`${line(wpm)} L${w},${h} L0,${h} Z`} fill="rgb(var(--accent) / 0.15)" />
          <path d={line(raw)} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="4 3" />
          <path d={line(wpm)} fill="none" stroke="rgb(var(--accent))" strokeWidth={2} />
        </svg>
      </div>
      <div className="flex justify-between text-2xs text-text-muted pl-8">
        <span>0s</span>
        <span>{wpm.length - 1}s</span>
      </div>
    </div>
  );
}
