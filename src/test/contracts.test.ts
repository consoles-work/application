// ══════════════════════════════════════
// Контракты между частями проекта, которые компилятор не проверяет
// ══════════════════════════════════════
// docs/TESTING.md: R-IPC-01/02 (команды и их аргументы фронт ↔ Rust),
// F-STAT-01/02/03 (переводы), F-STAT-04 (invoke только в tauriCommands.ts).
// Ошибка здесь — то, что в приложении всплыло бы только в рантайме:
// «command X not found», аргумент не дошёл до Rust, ключ перевода на экране.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");

const read = (path: string) => readFileSync(join(ROOT, path), "utf-8");

const LANGS = ["ru", "en", "zh", "fr", "kk"] as const;

// ── Команды IPC ──

describe("команды IPC: фронт ↔ Rust", () => {
  const registered = registeredCommands(read("src-tauri/src/lib.rs"));
  const rust = rustCommands(read("src-tauri/src/commands.rs"));
  const front = frontInvokes(read("src/lib/tauriCommands.ts").replace(/^\s*\/\/.*$/gm, ""));

  it("каждая команда фронта зарегистрирована в lib.rs и объявлена в commands.rs", () => {
    expect(front.length).toBeGreaterThan(50);

    const names = [...new Set(front.map((c) => c.name))];

    expect(names.filter((n) => !registered.includes(n))).toEqual([]);
    expect(names.filter((n) => !rust.has(n))).toEqual([]);
  });

  it("каждая зарегистрированная команда объявлена и вызывается фронтом", () => {
    expect(registered.filter((n) => !rust.has(n))).toEqual([]);

    expect(registered.filter((n) => !front.some((c) => c.name === n))).toEqual([]);
  });

  it("аргументы фронта — ровно параметры Rust-команды в camelCase", () => {
    const mismatched = front
      .map((c) => ({ name: c.name, front: [...c.args].sort(), rust: [...(rust.get(c.name) ?? [])].map(camelCase).sort() }))
      .filter((c) => c.front.join() !== c.rust.join());

    expect(mismatched).toEqual([]);
  });
});

it("invoke() вызывается только в src/lib/tauriCommands.ts", () => {
  const offenders = sourceFiles("src")
    .filter((f) => !f.endsWith("src/lib/tauriCommands.ts") && !/\.test\.tsx?$/.test(f) && !f.includes("/src/test/"))
    .filter((f) => /\binvoke\s*[<(]/.test(readFileSync(f, "utf-8")));

  expect(offenders).toEqual([]);
});

// ── Переводы ──

describe("переводы", () => {
  const locales = Object.fromEntries(LANGS.map((l) => [l, flatten(JSON.parse(read(`src/locales/${l}.json`)))]));

  it("во всех языках одни и те же ключи (формы множественного числа у каждого языка свои)", () => {
    const base = (l: string) => new Set(Object.keys(locales[l]).map(pluralBase));

    const all = new Set(LANGS.flatMap((l) => [...base(l)]));

    const missing = LANGS.flatMap((l) => [...all].filter((k) => !base(l).has(k)).map((k) => `${l}: ${k}`));

    expect(missing).toEqual([]);
  });

  it("подстановки {{…}} одинаковые во всех языках", () => {
    const vars = (l: string) => {
      const byKey = new Map<string, Set<string>>();

      for (const [key, text] of Object.entries(locales[l])) {
        const set = byKey.get(pluralBase(key)) ?? new Set<string>();

        for (const m of text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) set.add(m[1]);

        byKey.set(pluralBase(key), set);
      }

      return byKey;
    };

    const ru = vars("ru");

    const differ = LANGS.flatMap((l) =>
      [...vars(l)]
        .filter(([key, set]) => [...set].sort().join() !== [...(ru.get(key) ?? [])].sort().join())
        .map(([key]) => `${l}: ${key}`)
    );

    expect(differ).toEqual([]);
  });

  it("каждый ключ t(\"…\") из кода есть в ru.json", () => {
    const keys = new Set(Object.keys(locales.ru).map(pluralBase));

    const used = sourceFiles("src")
      .filter((f) => !/\.test\.tsx?$/.test(f))
      .flatMap((f) => [...readFileSync(f, "utf-8").matchAll(/\bt\(\s*["']([\w-]+(?:\.[\w-]+)+)["']/g)].map((m) => m[1]));

    expect([...new Set(used)].filter((k) => !keys.has(k))).toEqual([]);
  });

  it("коды ошибок хранилища SSH-ключей из Rust переведены", () => {
    const codes = [
      ...read("src-tauri/src/ssh_vault.rs").matchAll(/const ERR_\w+: &str = "(\w+)"/g),
      ...read("src-tauri/src/pty_manager.rs").matchAll(/Err\("(\w+)"\.into\(\)\)/g),
    ].map((m) => m[1]);

    expect(codes.length).toBeGreaterThan(5);

    const missing = LANGS.flatMap((l) => codes.filter((c) => !(`sshVault.err.${c}` in locales[l])).map((c) => `${l}: ${c}`));

    expect(missing).toEqual([]);
  });
});

// ══════════════════════════════════════
// Разбор исходников
// ══════════════════════════════════════

interface FrontCall {
  name: string;
  args: string[];
}

/** Имена в generate_handler![…] */
function registeredCommands(lib: string): string[] {
  const body = lib.match(/generate_handler!\[([\s\S]*?)\]/)?.[1] ?? "";

  return body
    .split("\n")
    .map((l) => l.replace(/\/\/.*/, "").trim().replace(/,$/, ""))
    .filter(Boolean);
}

/** #[tauri::command] → имена параметров, которые передаёт фронт (AppHandle и т. п. Tauri подставляет сам) */
function rustCommands(src: string): Map<string, string[]> {
  const commands = new Map<string, string[]>();

  for (const m of src.matchAll(/#\[tauri::command[^\]]*\]\s*pub (?:async )?fn (\w+)\s*\(/g)) {
    const params = splitTopLevel(balanced(src, (m.index ?? 0) + m[0].length - 1, "(", ")"))
      .map((p) => p.match(/^\s*(?:mut\s+)?(\w+)\s*:\s*([\s\S]*)$/))
      .filter((p): p is RegExpMatchArray => p !== null)
      .filter((p) => !/AppHandle|Window|State</.test(p[2]))
      .map((p) => p[1]);

    commands.set(m[1], params);
  }

  return commands;
}

/** invoke("имя", { ключи }) из tauriCommands.ts */
function frontInvokes(src: string): FrontCall[] {
  return [...src.matchAll(/\binvoke(?:<.*?>)?\(/g)].map((m) => {
    const inner = balanced(src, (m.index ?? 0) + m[0].length - 1, "(", ")");

    const name = inner.match(/^\s*"([\w:|-]+)"/)?.[1] ?? "";

    const objStart = inner.indexOf("{");

    const args = objStart < 0 ? [] : splitTopLevel(balanced(inner, objStart, "{", "}")).map((part) => part.split(":")[0].trim());

    return { name, args: args.filter(Boolean) };
  });
}

/** Текст между открывающей скобкой в позиции `start` и парной ей закрывающей */
function balanced(text: string, start: number, open: string, close: string): string {
  let depth = 0;

  for (let i = start; i < text.length; i++) {
    if (text[i] === open) depth++;

    if (text[i] === close) depth--;

    if (depth === 0) return text.slice(start + 1, i);
  }

  throw new Error(`нет парной ${close} для позиции ${start}`);
}

/** Разбить по запятым верхнего уровня (не внутри <>, (), {}, []) */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];

  let depth = 0;
  let current = "";

  for (const ch of text) {
    if ("<({[".includes(ch)) depth++;

    if (">)}]".includes(ch) && !(ch === ">" && current.endsWith("="))) depth--;

    if (ch === "," && depth === 0) {
      parts.push(current);

      current = "";

      continue;
    }

    current += ch;
  }

  return [...parts, current].map((p) => p.trim()).filter(Boolean);
}

function camelCase(snake: string): string {
  return snake.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === "object" ? Object.entries(flatten(v as Record<string, unknown>, `${prefix}${k}.`)) : [[`${prefix}${k}`, String(v)]]
    )
  );
}

/** quickParams.willAsk_few → quickParams.willAsk */
function pluralBase(key: string): string {
  return key.replace(/_(zero|one|two|few|many|other)$/, "");
}

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}
