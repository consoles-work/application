// ══════════════════════════════════════
// Словари и уроки тренажёра печати (порт TapType)
// ══════════════════════════════════════
// Источник — JSON-паки TapType (https://github.com/rhymezip/TapType, MIT, лицензия —
// data/LICENSE): english (standard 200 слов, 5k), code (15 языков), dojo (уроки).
// Python-оригинал: taptype/packs.py, modes.py, dojo.py (reload_dojo).
//
// При первом обращении:
//  1. Слова паков чистятся как в оригинале (clean_tokens "ascii_alpha"): строчные,
//     только латинские буквы, без повторов.
//  2. PRACTICE: terminal (свой набор, terminalCommands.ts — режим по умолчанию:
//     тренажёр для тех, кто живёт в консоли) — целые команды, «mix» = все группы;
//     code — сначала «all» (ядро всех языков), затем языки в порядке оригинала;
//     english — паки как есть, по умолчанию standard.
//  3. LEARN: у каждого урока свой пул — готовые паттерны, отбор слов из 5k по набору
//     клавиш, слова с чередованием рук или «полный поток» (весь словарь, адаптивно).
//     Фазы разминки берут пул урока-источника, свой отбор или standard.

import standardPack from "./data/practice/english/standard.json";
import fiveKPack from "./data/practice/english/5k.json";
import dojoPack from "./data/dojo/default.json";
import { TERMINAL_COMMANDS } from "./terminalCommands";

// ── Типы ──

export interface SubMode {
  id: string;
  label: string;
  /** Пул слов (english, code) */
  words: readonly string[];
  /** Целые команды (terminal): берутся строками, слова — по пробелам */
  lines?: readonly string[];
}

export type PracticeModeId = "terminal" | "code" | "english";

export const DEFAULT_PRACTICE_MODE: PracticeModeId = "terminal";

export interface PracticeMode {
  id: PracticeModeId;
  submodes: SubMode[];
  defaultSubmode: string;
}

export interface DojoStage {
  id: string;
  title: string;
  /** Ключ перевода подзаголовка — typing.stage.<slug> */
  slug: string;
  isWarmup: boolean;
  targetChars: number;
  focusKeys: readonly string[];
  adaptive: boolean;
  generator: string;
}

interface RawPracticePack {
  id: string;
  label: string;
  words?: string[];
  pools?: { core: string[]; extended?: string[] };
}

interface RawStage {
  id: string;
  slug: string;
  title: string;
  is_warmup: boolean;
  target_chars: number;
  focus_keys: string[];
  adaptive: boolean;
  generator: string;
  patterns?: string[];
  curated_words?: string[];
  words?: string[];
  text?: string;
  allowed_keys?: string;
  required_any_keys?: string;
  min_required_keys?: string;
  min_required_count?: number;
  min_len?: number;
  max_len?: number;
}

interface RawPhase {
  label: string;
  focus_keys: string[];
  source_stage?: string;
  source_practice?: string;
  generator?: string;
  allowed_keys?: string;
  required_any_keys?: string;
  min_len?: number;
  max_len?: number;
  fallback_stage?: string;
}

/** Порядок языков в режиме code — как в оригинале (CANONICAL_CODE_LANGUAGES) */
const CODE_ORDER = [
  "python", "javascript", "typescript", "cpp", "c", "csharp", "java", "swift",
  "kotlin", "react_native", "html", "css", "go", "rust", "sql",
];

/** Символы, допустимые в уроках LEARN без особых паков (ALLOWED_DRILL_CHARS без пробела) */
const DRILL_CHARS = new Set("abcdefghijklmnopqrstuvwxyz;");

const codePacks = import.meta.glob<RawPracticePack>("./data/practice/code/*.json", { eager: true, import: "default" });

// ── Шаг 1: чистка слов ──

export function cleanTokens(raw: readonly string[]): string[] {
  const seen = new Set<string>();

  const out: string[] = [];

  for (const r of raw) {
    const token = String(r).trim().toLowerCase();

    if (!/^[a-z]+$/.test(token) || seen.has(token)) continue;

    seen.add(token);
    out.push(token);
  }

  return out;
}

export const WORDS_200: readonly string[] = cleanTokens((standardPack as RawPracticePack).words ?? []);
export const WORDS_5K: readonly string[] = cleanTokens((fiveKPack as RawPracticePack).words ?? []);

// ── Шаг 2: режимы PRACTICE ──

let practiceModes: PracticeMode[] | null = null;

export function getPracticeModes(): PracticeMode[] {
  if (practiceModes) return practiceModes;

  const code = CODE_ORDER.flatMap((id) => {
    const pack = Object.entries(codePacks).find(([path]) => path.endsWith(`/${id}.json`))?.[1];

    return pack ? [pack] : [];
  });

  const all: SubMode = {
    id: "all",
    label: "all",
    words: cleanTokens(code.flatMap((p) => p.pools?.core ?? p.words ?? [])),
  };

  const terminal = Object.entries(TERMINAL_COMMANDS).map(([id, lines]) => ({ id, label: id, words: [], lines }));

  practiceModes = [
    {
      id: "terminal",
      submodes: [{ id: "mix", label: "mix", words: [], lines: terminal.flatMap((s) => s.lines) }, ...terminal],
      defaultSubmode: "mix",
    },
    {
      id: "code",
      submodes: [all, ...code.map((p) => ({ id: p.id, label: p.label, words: packWords(p) }))],
      defaultSubmode: "all",
    },
    {
      id: "english",
      submodes: [
        { id: "standard", label: "standard", words: WORDS_200 },
        { id: "5k", label: "5k", words: WORDS_5K },
      ],
      defaultSubmode: "standard",
    },
  ];

  return practiceModes;
}

export function getSubmode(modeId: string, submodeId?: string): SubMode {
  const mode = getPracticeModes().find((m) => m.id === modeId) ?? getPracticeModes()[0];

  return mode.submodes.find((s) => s.id === submodeId) ?? mode.submodes.find((s) => s.id === mode.defaultSubmode)!;
}

/** Ядро + расширенный словарь, ядро первым, без повторов */
function packWords(p: RawPracticePack): string[] {
  if (p.pools) return cleanTokens([...p.pools.core, ...(p.pools.extended ?? [])]);

  return cleanTokens(p.words ?? []);
}

// ── Шаг 3: уроки LEARN ──

interface DojoData {
  stages: DojoStage[];
  /** Пул слов/паттернов урока; full_flow — весь словарь */
  stagePools: Map<string, readonly string[]>;
  warmupPhases: { label: string; focusKeys: readonly string[]; pool: readonly string[] }[];
  warmupPhaseSeconds: number;
  fullFlowPool: readonly string[];
}

let dojo: DojoData | null = null;

export function getDojo(): DojoData {
  if (dojo) return dojo;

  const raw = dojoPack as unknown as { stages: RawStage[]; warmup: { phase_seconds: number; phases: RawPhase[] } };

  const stagePools = new Map<string, readonly string[]>();

  for (const s of raw.stages) {
    const pool = stagePool(s);

    if (pool) stagePools.set(s.id, pool);
  }

  const warmupPhases = raw.warmup.phases.map((ph) => ({
    label: ph.label,
    focusKeys: ph.focus_keys,
    pool: phasePool(ph, stagePools),
  }));

  dojo = {
    stages: raw.stages.map((s) => ({
      id: s.id,
      title: s.title,
      slug: s.slug,
      isWarmup: s.is_warmup,
      targetChars: s.target_chars,
      focusKeys: s.focus_keys,
      adaptive: s.adaptive,
      generator: s.generator,
    })),
    stagePools,
    warmupPhases,
    warmupPhaseSeconds: raw.warmup.phase_seconds,
    fullFlowPool: dedupeAllowed([...WORDS_200, ...WORDS_5K], false),
  };

  return dojo;
}

function stagePool(s: RawStage): readonly string[] | null {
  switch (s.generator) {
    case "pattern_pool":
      return s.patterns ?? [];

    case "keyset_filter":
      return filterKeyset(WORDS_5K, s.curated_words ?? [], {
        allowed: s.allowed_keys ?? "",
        requiredAny: s.required_any_keys ?? "",
        minRequired: s.min_required_keys ?? "",
        minRequiredCount: s.min_required_count ?? 0,
        minLen: s.min_len ?? 1,
        maxLen: s.max_len ?? 32,
      });

    case "alternating":
      return dedupeAllowed(
        WORDS_5K.filter((w) => w.length >= (s.min_len ?? 1) && w.length <= (s.max_len ?? 32) && isAlternatingWord(w)),
        false
      );

    case "custom_text":
      return (s.words ?? s.text?.split(/\s+/) ?? []).map((w) => w.trim()).filter(Boolean);

    default:
      return null;
  }
}

function phasePool(ph: RawPhase, stagePools: Map<string, readonly string[]>): readonly string[] {
  const fromStage = ph.source_stage ? stagePools.get(ph.source_stage) : undefined;

  if (fromStage) return fromStage;

  if (ph.generator === "keyset_filter") {
    const pool = filterKeyset(WORDS_5K, [], {
      allowed: ph.allowed_keys ?? "",
      requiredAny: ph.required_any_keys ?? "",
      minRequired: "",
      minRequiredCount: 0,
      minLen: ph.min_len ?? 1,
      maxLen: ph.max_len ?? 32,
    });

    if (pool.length > 0 || !ph.fallback_stage) return pool;

    return stagePools.get(ph.fallback_stage) ?? [];
  }

  return WORDS_200;
}

interface KeysetFilter {
  allowed: string;
  requiredAny: string;
  minRequired: string;
  minRequiredCount: number;
  minLen: number;
  maxLen: number;
}

/** Слова только из разрешённых клавиш (+ обязательные клавиши), как _filter_keyset_pool */
function filterKeyset(base: readonly string[], curated: readonly string[], f: KeysetFilter): string[] {
  const allowed = new Set(f.allowed);
  const reqAny = new Set(f.requiredAny);
  const minReq = new Set(f.minRequired);

  const fits = (w: string) => {
    const chars = [...w];

    if (w.length < f.minLen || w.length > f.maxLen) return false;

    if (allowed.size > 0 && !chars.every((ch) => allowed.has(ch))) return false;

    if (reqAny.size > 0 && !chars.some((ch) => reqAny.has(ch))) return false;

    return !(minReq.size > 0 && f.minRequiredCount > 0 && chars.filter((ch) => minReq.has(ch)).length < f.minRequiredCount);
  };

  const anyPrintable = [...allowed].some((ch) => !DRILL_CHARS.has(ch));

  return dedupeAllowed([...base, ...curated].filter(fits), anyPrintable);
}

function dedupeAllowed(words: readonly string[], anyPrintable: boolean): string[] {
  const ok = (w: string) => (anyPrintable ? /^\S+$/.test(w) : [...w].every((ch) => DRILL_CHARS.has(ch)));

  return [...new Set(words.filter((w) => w && ok(w)))];
}

// ── Руки (нужны и для отбора слов, и для статистики сессии) ──

const LEFT_KEYS = new Set("qwertasdfgzxcvb");
const RIGHT_KEYS = new Set("yuiophjkl;nm,./");

export function keyHand(ch: string): "left" | "right" | "thumb" | null {
  const c = ch.toLowerCase();

  if (c === " ") return "thumb";

  if (LEFT_KEYS.has(c)) return "left";

  return RIGHT_KEYS.has(c) ? "right" : null;
}

/** Каждая пара соседних букв — разными руками */
function isAlternatingWord(word: string): boolean {
  if (word.length < 2) return false;

  const hands = [...word].map(keyHand);

  return hands.every((h, i) => (h === "left" || h === "right") && (i === 0 || h !== hands[i - 1]));
}
