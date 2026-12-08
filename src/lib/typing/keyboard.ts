// ══════════════════════════════════════
// Клавиатура тренажёра: ряды, пальцы, символ нажатой клавиши
// ══════════════════════════════════════
// Раскладка и пальцы — QWERTY, как в TapType (taptype/dojo.py).
// Символ берётся по физической клавише, если раскладка ОС не латинская: тренажёр
// английский, а переключать раскладку ради него неудобно — с русской раскладкой
// клавиша «а» печатает «f», как и положено слепой печати по QWERTY.

export type Finger =
  | "L_PINKY" | "L_RING" | "L_MIDDLE" | "L_INDEX" | "THUMB"
  | "R_INDEX" | "R_MIDDLE" | "R_RING" | "R_PINKY";

export const LEFT_ROWS = [
  ["q", "w", "e", "r", "t"],
  ["a", "s", "d", "f", "g"],
  ["z", "x", "c", "v", "b"],
] as const;

export const RIGHT_ROWS = [
  ["y", "u", "i", "o", "p"],
  ["h", "j", "k", "l", ";"],
  ["n", "m", ",", ".", "/"],
] as const;

const FINGER_KEYS: Record<Finger, string> = {
  L_PINKY: "qaz",
  L_RING: "wsx",
  L_MIDDLE: "edc",
  L_INDEX: "rtfgvb",
  THUMB: " ",
  R_INDEX: "yuhjnm",
  R_MIDDLE: "ik,",
  R_RING: "ol.",
  R_PINKY: "p;/",
};

const KEY_TO_FINGER = new Map<string, Finger>(
  (Object.entries(FINGER_KEYS) as [Finger, string][]).flatMap(([f, keys]) => [...keys].map((k) => [k, f] as const))
);

export function keyFinger(ch: string | null): Finger | null {
  return ch ? KEY_TO_FINGER.get(ch.toLowerCase()) ?? null : null;
}

/** Цвет пальца (оттенок HSL) — у каждого свой, левая и правая рука зеркальны */
export const FINGER_HUE: Record<Finger, number> = {
  L_PINKY: 330,
  L_RING: 270,
  L_MIDDLE: 210,
  L_INDEX: 150,
  THUMB: 45,
  R_INDEX: 150,
  R_MIDDLE: 210,
  R_RING: 270,
  R_PINKY: 330,
};

/** Физическая клавиша → символ QWERTY (без Shift и с Shift) */
const CODE_CHARS: Record<string, [string, string]> = {
  Semicolon: [";", ":"],
  Comma: [",", "<"],
  Period: [".", ">"],
  Slash: ["/", "?"],
  Quote: ["'", "\""],
  BracketLeft: ["[", "{"],
  BracketRight: ["]", "}"],
  Backslash: ["\\", "|"],
  Minus: ["-", "_"],
  Equal: ["=", "+"],
  Backquote: ["`", "~"],
  Digit1: ["1", "!"],
  Digit2: ["2", "@"],
  Digit3: ["3", "#"],
  Digit4: ["4", "$"],
  Digit5: ["5", "%"],
  Digit6: ["6", "^"],
  Digit7: ["7", "&"],
  Digit8: ["8", "*"],
  Digit9: ["9", "("],
  Digit0: ["0", ")"],
  Space: [" ", " "],
};

/**
 * Раскладка ОС латинская? Узнаём по последней буквенной клавише: при русской
 * раскладке «/» печатает «.», а Shift+7 — «?», то есть по одному символу знаки
 * не отличить, — нужна раскладка целиком.
 */
let latinLayout = true;

/**
 * Печатный символ нажатия или null (служебная клавиша, сочетание с Cmd/Ctrl/Alt).
 * Латинская раскладка — как есть (e.key); иная — по физической клавише (e.code).
 */
export function typedChar(e: KeyboardEvent): string | null {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.key.length !== 1) return null;

  const isLetterKey = /^Key[A-Z]$/.test(e.code);

  if (isLetterKey) latinLayout = isAsciiPrintable(e.key);

  if (latinLayout && isAsciiPrintable(e.key)) return e.key;

  return physicalChar(e) ?? (isAsciiPrintable(e.key) ? e.key : null);
}

/** Символ QWERTY по физической клавише; null — клавиши нет в таблице */
function physicalChar(e: KeyboardEvent): string | null {
  if (/^Key[A-Z]$/.test(e.code)) {
    const ch = e.code.slice(3);

    return e.shiftKey ? ch : ch.toLowerCase();
  }

  const pair = CODE_CHARS[e.code];

  return pair ? pair[e.shiftKey ? 1 : 0] : null;
}

function isAsciiPrintable(ch: string): boolean {
  const code = ch.charCodeAt(0);

  return ch.length === 1 && code >= 0x20 && code < 0x7f;
}
