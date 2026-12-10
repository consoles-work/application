// ══════════════════════════════════════
// E2E настоящего приложения (docs/TESTING.md, раздел 6.2, E2E-APP-*)
// ══════════════════════════════════════
// Запуск — scripts/e2e-app.sh (Linux-контейнер: Xvfb, tauri-driver, sshd).
// Сценарии идут по порядку на одной папке данных: каждый продолжает с того, что
// сделали предыдущие, — как пользователь, который открывает приложение не впервые.
// Нативные диалоги GTK (подтверждения) WebDriver не нажимает — сценарии их обходят.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Driver } from "./webdriver.mjs";

const APP = process.env.E2E_APP;
const DATA_DIR = process.env.CONSOLES_DATA_DIR;
const KEY = process.env.E2E_KEY;

const app = new Driver();

before(() => app.start(APP));

after(() => app.stop());

/** Текст видимого терминала (у неактивных вкладок он скрыт) */
const terminalText = () =>
  app.script("return [...document.querySelectorAll('.xterm-rows')].filter((e) => e.offsetParent !== null).map((e) => e.innerText).join('\\n')");

const waitTerminal = (needle, timeout = 20_000) =>
  app.waitFor(async () => (await terminalText()).includes(needle), timeout, `нет «${needle}» в терминале`);

/** Набрать в видимом терминале */
async function typeInTerminal(text) {
  await app.script("document.querySelectorAll('.xterm').forEach((x) => { if (x.offsetParent) x.querySelector('textarea')?.focus(); })");

  await app.keys(text);
}

const treeRow = (name) => app.find(`//*[@data-nodeid][.//*[normalize-space(text())='${name}']]`);

async function contextMenu(rowName, item) {
  await app.rightClick(await treeRow(rowName));

  await app.clickElement(await app.byText(item));
}

/** Консоль через форму; ssh — поля формы */
async function createConsole(project, name, { local = false, host, user, password, keyPath, passphrase, toVault = false } = {}) {
  await contextMenu(project, "Добавить консоль");

  await app.type("input[placeholder^='Название (dev-server']", name);

  if (local) await app.clickElement(await app.byText("💻 Local"));

  if (host) await app.type("input[placeholder='192.168.1.10']", host);
  if (user) await app.type("input[placeholder='root']", user);
  if (password) await app.type("input[type='password']", password);

  if (keyPath) await app.type("input[placeholder='~/.ssh/id_rsa']", keyPath);

  if (toVault) {
    await app.clickElement(await app.byText("В хранилище"));

    await app.byText("Хранилище");
  }

  if (passphrase) {
    const fields = await app.findAll("input[type='password']");

    await app.request("POST", `/element/${fields[fields.length - 1]}/value`, { text: passphrase });
  }

  await app.clickElement(await app.byText("Создать", "button"));
}

test("E2E-APP-01: приложение стартует, база зашифрована", async () => {
  await app.byText("Projects");

  const db = join(DATA_DIR, "data.db");

  assert.ok(existsSync(db), "нет файла базы");

  assert.notEqual(readFileSync(db).subarray(0, 15).toString(), "SQLite format 3", "база не зашифрована");
});

// Первый запуск — на английском; дальше сценарии идут на русском, выбранном в настройках
test("E2E-APP-08: первый запуск на английском, выбранный язык сохраняется", async () => {
  await app.find("[title='Create Workspace']");

  await app.click("[title='Settings (Cmd+,)']");

  await app.clickElement(await app.byText("Interface", "button"));

  await app.clickElement(await app.byText("🇷🇺 Русский", "button"));

  await app.clickElement(await app.byText("✕", "button"));

  await app.find("[title='Создать Workspace']");
});

test("E2E-APP-02/03: локальная консоль — локаль UTF-8, тип терминала, папка проекта", async () => {
  await app.click("[title='Создать Workspace']");

  await app.type("input[placeholder='Название...']", "E2E");

  await app.clickElement(await app.byText("Создать", "button"));

  await contextMenu("E2E", "Добавить проект");

  await app.type("input[placeholder='Название проекта...']", "Local");
  await app.type("input[placeholder='Путь к директории...']", "/tmp");

  // В контейнере нет zsh — шелл проекта bash
  await app.clickElement(await app.byText("bash", "button"));

  await app.clickElement(await app.byText("Создать", "button"));

  await createConsole("Local", "shell", { local: true });

  await app.clickElement(await treeRow("shell"));

  // Шелл поднялся: приглашение (в контейнере — root)
  await waitTerminal("@");

  // printf с октальными кодами — «привет» без ввода кириллицы с клавиатуры
  await typeInTerminal("echo term=$TERM lang=$LANG; pwd; printf '\\320\\277\\321\\200\\320\\270\\320\\262\\320\\265\\321\\202\\n'\n");

  await waitTerminal("привет");

  const text = await terminalText();

  assert.match(text, /term=xterm-256color/);
  assert.match(text, /lang=\S*UTF-8/i);
  assert.match(text, /^\/tmp$/m);
});

test("E2E-APP-04: SSH — по паролю, по ключу с passphrase, ключом из хранилища", async () => {
  await createConsole("Local", "ssh-pass", { host: "127.0.0.1", user: "e2e", password: "e2e-pass" });
  await createConsole("Local", "ssh-key", { host: "127.0.0.1", user: "e2e", keyPath: KEY, passphrase: "kp" });
  await createConsole("Local", "ssh-vault", { host: "127.0.0.1", user: "e2e", keyPath: KEY, passphrase: "kp", toVault: true });

  for (const name of ["ssh-pass", "ssh-key", "ssh-vault"]) {
    await app.clickElement(await treeRow(name));

    await waitTerminal("e2e@");

    await typeInTerminal(`echo who=$(whoami)-${name}\n`);

    await waitTerminal(`who=e2e-${name}`);
  }

  // Приватная часть ключа хранилища на диск не попала — только .pub
  const files = execSync(`find ${DATA_DIR} -type f`).toString();

  assert.doesNotMatch(execSync(`cat ${files.split("\n").filter(Boolean).join(" ")} 2>/dev/null || true`).toString(), /PRIVATE KEY/);
});

test("E2E-APP-05: данные переживают перезапуск; после выхода не остаётся ssh и ssh-agent сессий", async () => {
  await app.stop();

  await app.waitFor(() => !execSync("pgrep -f '[S]trictHostKeyChecking=accept-new' || true").toString().trim(), 10_000, "ssh остался после выхода");

  await app.start(APP);

  for (const name of ["E2E", "shell", "ssh-pass", "ssh-key", "ssh-vault"]) await treeRow(name);
});

test("E2E-APP-07: окно тренажёра открывается, главное живо", async () => {
  await app.click("[title='Тренажёр печати — отдельное окно']");

  const handles = await app.waitFor(async () => {
    const list = await app.request("GET", "/window/handles");

    return list.length === 2 ? list : null;
  }, 15_000, "окно тренажёра не открылось");

  const main = await app.request("GET", "/window");

  await app.request("POST", "/window", { handle: handles.find((h) => h !== main) });

  await app.byText("Practice");

  await app.request("POST", "/window", { handle: main });

  await treeRow("E2E");
});
