import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DojoSession, runModesOf, stepStage, TIMED_DURATION_S, type DojoResult, type Heat, type RunMode } from "../../lib/typing/dojo";
import { getDojo } from "../../lib/typing/packs";
import { FINGER_HUE, keyFinger, LEFT_ROWS, RIGHT_ROWS, typedChar } from "../../lib/typing/keyboard";
import { playKey } from "../../lib/typing/sound";
import { EMPTY_RECORD, mergeStageRecord, parseJson, PROGRESS_KEY, type StageRecord } from "../../lib/typing/progress";
import { countFinishedTest, countKeystroke, countTypingTime } from "../../lib/typing/typingStats";
import { Pill, type TypingViewProps } from "./typingUi";

// ══════════════════════════════════════
// DojoView — уроки слепой печати (LEARN из TapType)
// ══════════════════════════════════════
// Необязательная часть: убрать = удалить этот файл, lib/typing/dojo.ts и вкладку
// LEARN в TypingWindow.tsx.
// 1. Выбор: урок (00 разминка … 12 full flow, звёзды — лучший результат),
//    подсказка (masked — видны только клавиши урока, full — все, blind — без
//    клавиатуры), режим (drill — до конца текста, timed — 60 с, endless).
//    Выбор запоминается (typing.dojo).
// 2. Печать: курсор стоит, пока не нажата верная клавиша; ошибка — вспышка
//    нажатой клавиши. Под текстом — клавиатура с подсвеченной клавишей и пальцем.
//    Tab / Esc — заново, ←/→ — урок, Enter в endless — закончить.
// 3. Итог: звёзды, точность, WPM, ритм, баланс рук, тепловая карта; рекорд —
//    typing.progress.

const DOJO_KEY = "typing.dojo";
const TICK_MS = 50;

type GuideMode = "masked" | "full" | "blind";
const GUIDES: GuideMode[] = ["masked", "full", "blind"];

interface Choice {
  stage: string;
  guide: GuideMode;
  runMode?: RunMode;
}

interface Finish {
  result: DojoResult;
  newBest: boolean;
}

const ERROR_COLOR = "#f85149";

export function DojoView({ settings, save, muted }: TypingViewProps) {
  const { t } = useTranslation();

  // 1. Выбор.
  const [choice, setChoice] = useState<Choice>(() => initialChoice(settings[DOJO_KEY]));
  const sessionRef = useRef<DojoSession | null>(null);
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [finish, setFinish] = useState<Finish | null>(null);

  sessionRef.current ??= new DojoSession(choice.stage, choice.runMode);

  const session = sessionRef.current;
  const progress = parseJson<Record<string, StageRecord>>(settings[PROGRESS_KEY]);

  const startSession = (stage: string, runMode?: RunMode) => {
    sessionRef.current = new DojoSession(stage, runMode);
    setFinish(null);
    rerender();
  };

  const choose = (patch: Partial<Choice>) => {
    const next = { ...choice, ...patch };

    setChoice(next);
    save(DOJO_KEY, JSON.stringify(next));

    // Подсказка не меняет урок — текст и время остаются
    if (patch.stage !== undefined || patch.runMode !== undefined) startSession(next.stage, next.runMode);
  };

  // 3. Итог.
  const onFinished = () => {
    const result = session.result();

    const { record, isNewBest } = mergeStageRecord(progress[result.stageId] ?? EMPTY_RECORD, result);

    save(PROGRESS_KEY, JSON.stringify({ ...progress, [result.stageId]: record }));
    countFinishedTest();
    setFinish({ result, newBest: isNewBest });
  };

  // Таймер: время, фазы разминки, конец timed, гаснущая вспышка ошибки.
  useEffect(() => {
    let last = performance.now();

    const id = window.setInterval(() => {
      const s = sessionRef.current!;
      const now = performance.now();

      if (s.started && !s.finished) countTypingTime((now - last) / 1000);

      last = now;

      const flashing = s.errorFlashUntil > 0;

      if (s.tick(now)) onFinished();

      if (s.started || flashing) rerender();
    }, TICK_MS);

    return () => window.clearInterval(id);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // 2. Клавиши.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = sessionRef.current!;
      const outcome = handleKey(e, s, muted);

      if (outcome === "restart") startSession(s.stage.id, s.runMode);
      else if (outcome === "prevStage" || outcome === "nextStage") choose({ stage: stepStage(s.stage.id, outcome === "prevStage" ? -1 : 1).id });
      else if (outcome === "finished") onFinished();
      else if (outcome === "changed") rerender();
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex-1 flex flex-col items-center min-h-0 px-8">
      <StagePicker choice={choice} session={session} progress={progress} onChoose={choose} />

      <div className="flex-1 flex flex-col justify-center items-center w-full max-w-4xl min-h-0 gap-6">
        <div className="text-center">
          <div className="font-mono text-accent text-lg">▶ {session.stage.title} ◀</div>
          <div className="text-xs text-text-secondary mt-0.5">{t(`typing.stageSub.${session.stage.id}`)}</div>
        </div>

        {finish ? (
          <DojoResultScreen result={finish.result} newBest={finish.newBest} />
        ) : (
          <>
            <DojoText session={session} />
            {choice.guide !== "blind" && <Guide session={session} masked={choice.guide === "masked"} />}
            <div className="text-xs text-text-secondary font-mono">{statusLine(session, t)}</div>
          </>
        )}
      </div>

      <div className="text-2xs text-text-muted py-3 shrink-0 text-center">{t(hintKey(session, finish !== null))}</div>
    </div>
  );
}

function initialChoice(raw: string | undefined): Choice {
  const saved = parseJson<Choice>(raw);

  return { stage: saved.stage ?? "00", guide: GUIDES.includes(saved.guide!) ? saved.guide! : "masked", runMode: saved.runMode };
}

function hintKey(s: DojoSession, finished: boolean): string {
  if (finished) return "typing.dojoResultHint";

  return s.runMode === "endless" && s.started ? "typing.dojoEndlessHint" : "typing.dojoHint";
}

// ── Шаг 2: клавиша → действие ──

type KeyOutcome = "restart" | "prevStage" | "nextStage" | "finished" | "changed" | null;

/** Tab / Esc (и Enter на итоге) — заново; ←/→ — урок; Enter в endless — итог; символ */
function handleKey(e: KeyboardEvent, s: DojoSession, muted: boolean): KeyOutcome {
  const outcome = controlKey(e, s);

  if (outcome) {
    e.preventDefault();

    return outcome;
  }

  const ch = typedChar(e);

  if (ch === null || s.finished) return null;

  e.preventDefault();

  const [accepted, correct] = s.typeChar(ch, performance.now());

  if (!accepted) return null;

  if (!muted) playKey(ch);

  countKeystroke(correct);

  return s.finished ? "finished" : "changed";
}

function controlKey(e: KeyboardEvent, s: DojoSession): KeyOutcome {
  if (e.key === "Tab" || e.key === "Escape" || (s.finished && e.key === "Enter")) return "restart";

  if (e.key === "ArrowLeft") return "prevStage";

  if (e.key === "ArrowRight") return "nextStage";

  if (e.key !== "Enter" || s.runMode !== "endless") return null;

  return s.finishNow(performance.now()) ? "finished" : "changed";
}

// ── Шаг 1: урок, подсказка, режим ──

function StagePicker({
  choice,
  session,
  progress,
  onChoose,
}: {
  choice: Choice;
  session: DojoSession;
  progress: Partial<Record<string, StageRecord>>;
  onChoose: (p: Partial<Choice>) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center gap-2 pt-5 pb-3 shrink-0">
      <div className="flex flex-wrap justify-center gap-1 max-w-4xl">
        {getDojo().stages.map((st) => (
          <Pill
            key={st.id}
            small
            active={st.id === session.stage.id}
            title={`${st.title} — ${t(`typing.stageSub.${st.id}`)}`}
            onClick={() => onChoose({ stage: st.id })}
          >
            {st.id}
            <Stars n={progress[st.id]?.bestStars ?? 0} />
          </Pill>
        ))}
      </div>
      <div className="flex items-center gap-1">
        {GUIDES.map((g) => (
          <Pill key={g} small active={g === choice.guide} title={t(`typing.guide.${g}`)} onClick={() => onChoose({ guide: g })}>
            {g}
          </Pill>
        ))}
        <span className="w-px h-4 bg-border mx-2" />
        {runModesOf(session.stage).map((m) => (
          <Pill key={m} small active={m === session.runMode} title={t(`typing.runMode.${m}`)} onClick={() => onChoose({ runMode: m })}>
            {m}
          </Pill>
        ))}
      </div>
    </div>
  );
}

/** Клавиатура с клавишей и пальцем; при ошибке — нажатая клавиша красным */
function Guide({ session, masked }: { session: DojoSession; masked: boolean }) {
  const { t } = useTranslation();

  const flashKey = session.errorFlashUntil > 0 ? session.lastErrorKey : null;
  const finger = keyFinger(session.currentChar);

  let color: string | undefined;

  if (flashKey) color = ERROR_COLOR;
  else if (finger) color = `hsl(${FINGER_HUE[finger]} 70% 60%)`;

  return (
    <>
      <SplitKeyboard activeKey={session.currentChar} flashKey={flashKey} focusKeys={session.focusKeys} masked={masked} />
      <div className="text-sm h-5" style={{ color }}>
        {finger ? t(`typing.finger.${finger}`) : ""}
      </div>
    </>
  );
}

function statusLine(s: DojoSession, t: (k: string, o?: Record<string, unknown>) => string): string {
  const acc = `${Math.round(s.liveAccuracy())}% acc`;

  if (s.runMode === "endless") {
    const sec = Math.floor(s.elapsed);

    return `∞ · ${s.pos} chars · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} · ${acc}`;
  }

  if (s.runMode === "timed") {
    const left = s.started ? Math.ceil(s.remaining) : TIMED_DURATION_S;

    const phase = s.stage.isWarmup ? `${t(`typing.warmupPhase.${s.warmupPhase}`)} · ` : "";

    return `${phase}${left}s · ${acc}`;
  }

  return `${Math.round(s.progress * 100)}% · ${acc}`;
}

function Stars({ n }: { n: number }) {
  if (n <= 0) return null;

  return <span className="ml-1 text-warning">{"★".repeat(n)}</span>;
}

// ── Текст урока: посимвольно, три строки ──

const LINE_HEIGHT = 40;

function DojoText({ session }: { session: DojoSession }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);

  // Строка курсора — по его положению в разметке; меняется только при движении курсора
  useLayoutEffect(() => {
    const el = innerRef.current?.querySelector<HTMLElement>("[data-current]");

    setOffset(el ? Math.max(0, el.offsetTop - LINE_HEIGHT) : 0);
  }, [session, session.pos, session.text]);

  const flashing = session.errorFlashUntil > 0;

  // Слова с пробелом после них — переносятся целиком
  const groups: { start: number; chars: string }[] = [];

  for (const m of session.text.matchAll(/\S+ ?| /g)) groups.push({ start: m.index ?? 0, chars: m[0] });

  return (
    <div className="relative overflow-hidden font-mono text-[1.45rem] w-full max-w-3xl" style={{ height: LINE_HEIGHT * 3 }}>
      <div
        ref={innerRef}
        className="relative flex flex-wrap transition-transform duration-100"
        style={{ transform: `translateY(-${offset}px)`, lineHeight: `${LINE_HEIGHT}px` }}
      >
        {groups.map((g) => (
          <span key={g.start} className="whitespace-pre">
            {[...g.chars].map((ch, j) => {
              const idx = g.start + j;
              const isCur = idx === session.pos;

              return (
                <span key={j} data-current={isCur ? "" : undefined} className={dojoCharCls(session, idx, flashing)}>
                  {ch}
                </span>
              );
            })}
          </span>
        ))}
      </div>
    </div>
  );
}

function dojoCharCls(s: DojoSession, idx: number, flashing: boolean): string {
  if (idx === s.pos) return flashing ? "bg-danger/40 text-text-primary rounded-sm" : "typing-caret text-text-primary";

  if (idx > s.pos) return "text-text-muted";

  return s.historyErrors[idx] ? "text-danger" : "text-text-primary";
}

// ── Раздельная клавиатура ──

function SplitKeyboard({
  activeKey,
  flashKey,
  focusKeys,
  masked,
  heatmap,
}: {
  activeKey?: string | null;
  flashKey?: string | null;
  focusKeys?: readonly string[];
  masked?: boolean;
  heatmap?: Record<string, Heat>;
}) {
  const focus = new Set(focusKeys ?? []);

  const keyCap = (ch: string) => {
    const finger = keyFinger(ch);

    let style: React.CSSProperties = {};
    let label = ch;
    let cls = "border-border text-text-secondary";

    if (heatmap) {
      const level = heatmap[ch];

      if (level) style = { backgroundColor: HEAT_COLOR[level], color: "#fff", borderColor: "transparent" };
      else cls = "border-border text-text-muted opacity-60";
    } else if (flashKey === ch) {
      style = { backgroundColor: ERROR_COLOR, color: "#fff", borderColor: "transparent" };
    } else if (activeKey === ch && finger) {
      style = { backgroundColor: `hsl(${FINGER_HUE[finger]} 70% 50%)`, color: "#fff", borderColor: "transparent" };
    } else if (masked && !focus.has(ch)) {
      label = "·";
      cls = "border-border/60 text-text-muted";
    }

    return (
      <div key={ch} className={`w-10 h-10 rounded-md border flex items-center justify-center font-mono text-sm ${cls}`} style={style}>
        {label}
      </div>
    );
  };

  const hand = (rows: readonly (readonly string[])[]) => (
    <div className="flex flex-col gap-1.5">
      {rows.map((row, r) => (
        <div key={r} className="flex gap-1.5" style={{ marginLeft: r * 14 }}>
          {row.map(keyCap)}
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex gap-12">
        {hand(LEFT_ROWS)}
        {hand(RIGHT_ROWS)}
      </div>
      {!heatmap && (
        <div
          className="w-64 h-7 rounded-md border border-border"
          style={activeKey === " " ? { backgroundColor: `hsl(${FINGER_HUE.THUMB} 70% 50%)`, borderColor: "transparent" } : undefined}
        />
      )}
    </div>
  );
}

const HEAT_COLOR: Record<Heat, string> = { good: "#2f9e5b", slow: "#c98500", bad: "#d73a3a" };

// ── Итог урока ──

function DojoResultScreen({ result, newBest }: { result: DojoResult; newBest: boolean }) {
  const { t } = useTranslation();

  const leftBlocks = Math.round(result.leftPct / 10);

  return (
    <div className="flex flex-col items-center gap-4 font-mono">
      <div className="text-3xl text-warning tracking-widest">
        {"★".repeat(result.stars)}
        <span className="text-text-muted">{"☆".repeat(3 - result.stars)}</span>
      </div>
      {newBest && <div className="text-sm text-success">{t("typing.newBest")}</div>}
      <div className="text-sm text-text-primary">
        acc {result.accuracy.toFixed(1)}% · wpm {result.wpm} · {t("typing.rhythm")} {Math.round(result.avgLatency)}ms ±
        {Math.round(result.jitter)}
      </div>
      <div className="flex items-center gap-2 text-xs" title={t("typing.handBalance")}>
        <span className="text-accent">L {Math.round(result.leftPct)}%</span>
        <div className="flex h-2.5 w-40 rounded-full overflow-hidden">
          <div className="bg-accent" style={{ width: `${leftBlocks * 10}%` }} />
          <div className="bg-warning" style={{ width: `${100 - leftBlocks * 10}%` }} />
        </div>
        <span className="text-warning">{Math.round(result.rightPct)}% R</span>
      </div>
      <SplitKeyboard heatmap={result.heatmap} />
      <div className="flex gap-4 text-2xs text-text-secondary">
        {(Object.keys(HEAT_COLOR) as Heat[]).map((h) => (
          <span key={h} className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: HEAT_COLOR[h] }} />
            {t(`typing.heat.${h}`)}
          </span>
        ))}
      </div>
    </div>
  );
}
