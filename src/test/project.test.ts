// Проект целиком: версии, CSP, права окон, размер файлов (docs/TESTING.md, F-STAT-05…11)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");

const read = (path: string) => readFileSync(join(ROOT, path), "utf-8");

describe("версии", () => {
  // F-STAT-05
  it("version:check — копии версии совпадают с package.json", () => {
    const out = execFileSync("node", [join(ROOT, "scripts/version.mjs")], { encoding: "utf-8" });

    expect(out).toMatch(/копии совпадают/);
  });

  // F-STAT-06: на копии нужных файлов — настоящие не трогаются
  it("version:bump patch — все копии и CHANGELOG, в git ничего", () => {
    const dir = mkdtempSync(join(tmpdir(), "version-bump-"));

    try {
      const files = ["package.json", "package-lock.json", "CHANGELOG.md", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock", "scripts/version.mjs"];

      mkdirSync(join(dir, "src-tauri"));
      mkdirSync(join(dir, "scripts"));

      files.forEach((f) => copyFileSync(join(ROOT, f), join(dir, f)));

      const before = JSON.parse(read("package.json")).version as string;

      const [ma, mi, pa] = before.split(".").map(Number);

      const next = `${ma}.${mi}.${pa + 1}`;

      execFileSync("node", [join(dir, "scripts/version.mjs"), "patch"], { encoding: "utf-8" });

      const copy = (f: string) => readFileSync(join(dir, f), "utf-8");

      expect(JSON.parse(copy("package.json")).version).toBe(next);
      expect(JSON.parse(copy("package-lock.json")).version).toBe(next);
      expect(copy("src-tauri/Cargo.toml")).toMatch(new RegExp(`^version = "${next.replace(/\./g, "\\.")}"`, "m"));
      expect(copy("CHANGELOG.md")).toMatch(new RegExp(`## \\[Не выпущено\\]\\n\\n## \\[${next.replace(/\./g, "\\.")}\\] — \\d{4}-\\d{2}-\\d{2}`));

      // Неверный аргумент — отказ, файлы не меняются
      expect(() => execFileSync("node", [join(dir, "scripts/version.mjs"), "bigger"], { stdio: "pipe" })).toThrow();
      expect(JSON.parse(copy("package.json")).version).toBe(next);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Порог: новый код — в новый модуль, а не в самый большой файл. Тесты внутри .rs не считаются.
const LIMIT = 800;

// Уже больше порога: расти нельзя. Разрезал файл — снизь потолок или убери строку.
const CEILINGS: Record<string, number> = {
  "src/components/TerminalPanel.tsx": 1400,
  "src-tauri/src/db.rs": 1200,
  "src/components/SshKeysDialog.tsx": 1150,
  "src/components/SettingsDialog.tsx": 1100,
  "src-tauri/src/ssh_keys.rs": 1000,
  "src/components/TreePanel.tsx": 850,
};

describe("размер файлов", () => {
  const sizes = Object.fromEntries([...codeFiles("src", /\.tsx?$/), ...codeFiles("src-tauri/src", /\.rs$/)].map((f) => [f, codeLines(f)]));

  // F-STAT-10
  it("ни один файл кода не перерос свой потолок", () => {
    const tooBig = Object.entries(sizes).filter(([f, n]) => n > (CEILINGS[f] ?? LIMIT));

    expect(Object.keys(sizes).length).toBeGreaterThan(50);
    expect(tooBig, "вынеси часть в отдельный модуль").toEqual([]);
  });

  it("в списке исключений только файлы, которые всё ещё больше порога", () => {
    expect(Object.keys(CEILINGS).filter((f) => !((sizes[f] ?? 0) > LIMIT))).toEqual([]);
  });
});

function codeFiles(dir: string, ext: RegExp): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf-8" })
    .map((f) => `${dir}/${f.replace(/\\/g, "/")}`)
    .filter((f) => ext.test(f) && !/\.test\.tsx?$/.test(f));
}

function codeLines(path: string): number {
  return read(path).split(/^#\[cfg\(test\)\]\n(?:pub(?:\(crate\))? )?mod /m)[0].trimEnd().split("\n").length;
}

// F-STAT-11: без плагинов GStreamer внутри AppImage звук клавиш молчит у всех
it("AppImage собирается с плагинами GStreamer", () => {
  expect(JSON.parse(read("src-tauri/tauri.conf.json")).bundle.linux.appimage.bundleMediaFramework).toBe(true);
});

describe("безопасность окна", () => {
  // F-STAT-08: фронт ходит только к AI-провайдерам и на свой сайт (версия, кошелёк, уведомления)
  it("CSP: только свои ресурсы, OpenAI, Anthropic, локальная Ollama и consoles.work; без unsafe-eval", () => {
    const csp: string = JSON.parse(read("src-tauri/tauri.conf.json")).app.security.csp;

    const directives = Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

    expect(directives["default-src"]).toEqual(["'self'"]);
    expect(directives["script-src"]).toEqual(["'self'"]);
    expect(directives["connect-src"].sort()).toEqual(["'self'", "http://localhost:11434", "https://api.anthropic.com", "https://api.openai.com", "https://consoles.work"].sort());
    expect(csp).not.toContain("unsafe-eval");
  });

  // F-STAT-09: окно тренажёра не получает прав главного окна
  it("окно тренажёра — только базовые права; диалоги, shell и автозапуск — у главного окна", () => {
    const typing = JSON.parse(read("src-tauri/capabilities/typing.json"));
    const main = JSON.parse(read("src-tauri/capabilities/default.json"));

    expect(typing.windows).toEqual(["typing"]);
    expect(typing.permissions).toEqual(["core:default"]);
    expect(main.windows).toEqual(["main"]);
    expect(main.permissions).toContain("shell:allow-open");
  });
});
