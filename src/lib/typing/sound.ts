// ══════════════════════════════════════
// Звук клавиш тренажёра и полей ввода главного окна (hooks/useKeySounds.ts): записи свитчей NK Cream (MIT, src/assets/typing-sounds/LICENSE)
// ══════════════════════════════════════
// Как в TapType (taptype/sound.py): у буквы — один из 5 вариантов, не тот же, что
// в прошлый раз; у пробела, Backspace и Enter — свои. Ошибка звучит так же.
//  1. Первое нажатие создаёт AudioContext (до жеста пользователя WebKit его не
//     запускает) и декодирует все записи в память.
//  2. Каждое нажатие — новый AudioBufferSourceNode: звуки накладываются без задержки.
//  3. Пауза в наборе — аудиовыход засыпает до следующего нажатия: терминал открыт
//     весь день, а работающий AudioContext держит звуковое устройство занятым.
//  Не загрузилось — набор идёт молча.

import key0 from "../../assets/typing-sounds/key_0.wav?url";
import key1 from "../../assets/typing-sounds/key_1.wav?url";
import key2 from "../../assets/typing-sounds/key_2.wav?url";
import key3 from "../../assets/typing-sounds/key_3.wav?url";
import key4 from "../../assets/typing-sounds/key_4.wav?url";
import space from "../../assets/typing-sounds/space.wav?url";
import backspace from "../../assets/typing-sounds/backspace.wav?url";
import enter from "../../assets/typing-sounds/enter.wav?url";

type SoundKey = "space" | "backspace" | "enter" | "key";

const KEY_URLS = [key0, key1, key2, key3, key4];
const SPECIAL_URLS: Record<Exclude<SoundKey, "key">, string> = { space, backspace, enter };

const SPECIAL_CHARS: Record<string, SoundKey> = { " ": "space", "\b": "backspace", "\n": "enter" };

const VOLUME = 0.6;

/** Клавиши, которые сами ничего не набирают */
const SILENT_KEYS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Fn"]);

/** Имя клавиши → символ для playKey; остальные звучат как буква */
const KEY_CHARS: Record<string, string> = { Backspace: "\b", Enter: "\n" };

/** Шаг 3: сколько тишины ждать до засыпания */
const IDLE_SUSPEND_MS = 10_000;

let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let keyBuffers: AudioBuffer[] = [];
const specialBuffers: Partial<Record<SoundKey, AudioBuffer>> = {};
let lastVariant = -1;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

/** Щелчок клавиши: " " — пробел, "\b" — Backspace, "\n" — Enter, иначе буква */
export function playKey(ch: string) {
  if (!ensureLoaded()) return;

  const kind: SoundKey = SPECIAL_CHARS[ch] ?? "key";

  const buffer = kind === "key" ? pickVariant() : specialBuffers[kind];

  if (!buffer || !ctx || !gain) return;

  const src = ctx.createBufferSource();

  src.buffer = buffer;
  src.connect(gain);
  src.start();

  suspendWhenIdle();
}

/**
 * Каким звуком отвечает нажатие при наборе (символ для playKey), null — молча:
 * одни модификаторы, сочетания с Cmd (это команды приложения, не набор) и
 * автоповтор удерживаемой клавиши — у настоящей клавиатуры щелчок один.
 */
export function keyPressChar(e: Pick<KeyboardEvent, "type" | "key" | "metaKey" | "repeat">): string | null {
  if (e.type !== "keydown" || e.metaKey || e.repeat || SILENT_KEYS.has(e.key)) return null;

  return KEY_CHARS[e.key] ?? e.key;
}

// ── Шаг 1 ──

function ensureLoaded(): boolean {
  if (ctx) {
    // Не возобновился — этот щелчок просто не прозвучит, следующий попробует снова
    if (ctx.state === "suspended") ctx.resume().catch((e) => console.warn("typing sound resume", e));

    return true;
  }

  try {
    ctx = new AudioContext();
    gain = ctx.createGain();
    gain.gain.value = VOLUME;
    gain.connect(ctx.destination);
  } catch (e) {
    console.warn("typing sound", e);

    return false;
  }

  Promise.all(KEY_URLS.map(decode))
    .then((buffers) => (keyBuffers = buffers))
    .catch((e) => console.warn("typing sound", e));

  for (const [kind, url] of Object.entries(SPECIAL_URLS)) {
    decode(url)
      .then((b) => (specialBuffers[kind as SoundKey] = b))
      .catch((e) => console.warn("typing sound", e));
  }

  return true;
}

async function decode(url: string): Promise<AudioBuffer> {
  const data = await (await fetch(url)).arrayBuffer();

  return ctx!.decodeAudioData(data);
}

/** Шаг 3: каждое нажатие отодвигает засыпание */
function suspendWhenIdle() {
  clearTimeout(idleTimer);

  idleTimer = setTimeout(() => {
    ctx?.suspend().catch((e) => console.warn("typing sound suspend", e));
  }, IDLE_SUSPEND_MS);
}

/** Вариант щелчка буквы — не тот же, что прошлый */
function pickVariant(): AudioBuffer | undefined {
  if (keyBuffers.length === 0) return undefined;

  let idx = Math.floor(Math.random() * keyBuffers.length);

  if (idx === lastVariant && keyBuffers.length > 1) idx = (idx + 1) % keyBuffers.length;

  lastVariant = idx;

  return keyBuffers[idx];
}
