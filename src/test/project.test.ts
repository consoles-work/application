// Проект целиком: версии, CSP, права окон (docs/TESTING.md, F-STAT-05…09)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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

describe("безопасность окна", () => {
  // F-STAT-08: фронт ходит только туда, куда нужно AI-провайдерам
  it("CSP: только свои ресурсы, OpenAI, Anthropic и локальная Ollama; без unsafe-eval", () => {
    const csp: string = JSON.parse(read("src-tauri/tauri.conf.json")).app.security.csp;

    const directives = Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

    expect(directives["default-src"]).toEqual(["'self'"]);
    expect(directives["script-src"]).toEqual(["'self'"]);
    expect(directives["connect-src"].sort()).toEqual(["'self'", "http://localhost:11434", "https://api.anthropic.com", "https://api.openai.com"].sort());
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
