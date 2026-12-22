// Сквозные сценарии интерфейса (docs/TESTING.md, раздел 6.1, E2E-UI-01…13)
import { readFileSync } from "node:fs";
import { backendCalls, expect, openApp, seedTree, sshConsole, test, treeRow } from "./fixtures";

test("E2E-UI-01: пустое приложение → воркспейс → проект → локальная консоль → терминал", async ({ page }) => {
  await openApp(page);

  await page.getByTitle("Создать Workspace").click();
  await page.getByPlaceholder("Название...").fill("Клиенты");
  await page.getByRole("button", { name: "Создать", exact: true }).click();

  await treeRow(page, "Клиенты").click({ button: "right" });
  await page.getByText("Добавить проект").click();
  await page.getByPlaceholder("Название проекта...").fill("Сайт");
  await page.getByRole("button", { name: "Создать", exact: true }).click();

  await treeRow(page, "Сайт").click({ button: "right" });
  await page.getByText("Добавить консоль").click();
  await page.getByPlaceholder("Название (dev-server, prod-web...)").fill("локальная");
  await page.getByRole("tab", { name: "💻 Local" }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();

  await treeRow(page, "локальная").click();

  // Терминал поднялся: ввод уходит в PTY и возвращается эхом
  await page.locator(".xterm").first().click();
  await page.keyboard.type("echo e2e-ok");

  await expect(page.locator(".xterm-rows").first()).toContainText("echo e2e-ok");

  const spawn = (await backendCalls(page, "spawn_pty")).at(-1)!;

  // Шелл консоли — из проекта (по умолчанию zsh), папка — домашняя
  expect(spawn.request).toMatchObject({ shell: "zsh", cwd: "" });
});

test("E2E-UI-02: SSH-консоль с паролем — ssh-команда и пароль уходят бэкенду, пароля нет в команде", async ({ page }) => {
  await openApp(page, { workspaces: seedTree(sshConsole("c1", "prod", { sshPassword: "s3cret", sshPort: 2222 })) });

  await treeRow(page, "prod").click();

  // В dev-режиме React (StrictMode) монтирует терминал дважды: первая сессия сразу убивается
  await expect.poll(async () => (await backendCalls(page, "spawn_pty")).length).toBeGreaterThan(0);

  const { request } = (await backendCalls(page, "spawn_pty")).at(-1) as { request: { shell: string; sshPassword: string } };

  expect(request.shell).toBe("ssh -o StrictHostKeyChecking=accept-new -p 2222 -- deploy@example.com");
  expect(request.sshPassword).toBe("s3cret");
});

test("E2E-UI-03: быстрая команда с ?? — окно ввода, команда в терминал, значение запомнено", async ({ page }) => {
  const quick = [{ id: "q1", label: "checkout", command: "git checkout ??" }];

  await openApp(page, { workspaces: seedTree(sshConsole("c1", "repo", { quickCommands: quick })) });

  await treeRow(page, "repo").click();

  await page.getByRole("button", { name: /checkout/ }).click();
  await page.getByRole("textbox", { name: /Параметр 1/ }).fill("main");
  await page.keyboard.press("Enter");

  await expect(page.locator(".xterm-rows").first()).toContainText("git checkout main");

  await expect.poll(async () => (await backendCalls(page, "write_to_pty")).map((c) => c.data)).toContain("git checkout main\r");

  // Второй запуск — значение уже стоит
  await page.getByRole("button", { name: /checkout/ }).click();

  await expect(page.getByRole("textbox", { name: /Параметр 1/ })).toHaveValue("main");
});

test("E2E-UI-04: консоль перетаскивается в другой проект и остаётся там после перезапуска", async ({ page }) => {
  await openApp(page, { workspaces: seedTree(sshConsole("c1", "web")) });

  const from = await treeRow(page, "web").boundingBox();
  const to = await treeRow(page, "Api").boundingBox();

  await page.mouse.move(from!.x + 20, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + 20, to!.y + to!.height / 2, { steps: 8 });
  await page.mouse.up();

  await expect(page.getByText("Консоль «web» перемещена в «Api»")).toBeVisible();

  await page.reload();

  const rows = await page.locator("[data-nodeid]").allTextContents();

  expect(rows.findIndex((r) => r.includes("web"))).toBeGreaterThan(rows.findIndex((r) => r.includes("Api")));
});

test("E2E-UI-05: страница wiki переживает перезапуск и находится поиском", async ({ page }) => {
  await openApp(page);

  await page.getByTitle("Новая страница").click();
  await page.getByPlaceholder("Заголовок страницы...").fill("Деплой nginx");

  // Автосохранение — через секунду после правки
  await expect.poll(() => backendCalls(page, "save_wiki_page"), { timeout: 5000 }).not.toHaveLength(1);

  await page.reload();

  await expect(page.getByPlaceholder("Заголовок страницы...")).toHaveValue("Деплой nginx");

  await page.getByTitle("Поиск по wiki").click();
  await page.getByPlaceholder("Поиск по wiki...").fill("nginx");

  await expect(page.getByText("Деплой nginx").last()).toBeVisible();
});

test("E2E-UI-06: экспорт и импорт «Объединить» — копия воркспейса с суффиксом", async ({ page }) => {
  await openApp(page, { workspaces: seedTree(sshConsole("c1", "web")) });

  await page.getByTitle("Экспортировать (.dchub)").click();
  await page.getByRole("button", { name: "↑ Экспортировать" }).click();

  await expect(page.getByText("Экспорт успешно сохранён")).toBeVisible();

  await page.getByTitle("Импортировать (.dchub)").click();
  await page.getByRole("button", { name: /Выбрать файл/ }).click();
  await page.getByRole("button", { name: "↓ Импортировать" }).click();

  await expect(treeRow(page, "Work (import)")).toBeVisible();
});

test("E2E-UI-07: пароль на вход — включить, перезапустить, неверный и верный", async ({ page }) => {
  await openApp(page, { workspaces: seedTree(sshConsole("c1", "web")) });

  await page.getByTitle("Настройки (Cmd+,)").click();
  await page.getByRole("button", { name: "Безопасность" }).click();

  const fields = page.locator('input[type="password"]');

  await fields.nth(0).fill("p@ss");
  await fields.nth(1).fill("p@ss");
  await page.getByRole("button", { name: /Включить пароль/ }).click();

  await expect(page.getByText("Пароль при входе включён")).toBeVisible();

  await page.reload();

  await expect(page.locator("[data-nodeid]")).toHaveCount(0);

  await page.getByPlaceholder("Пароль").fill("wrong");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Неверный пароль")).toBeVisible();

  await page.getByPlaceholder("Пароль").fill("p@ss");
  await page.keyboard.press("Enter");

  await expect(treeRow(page, "web")).toBeVisible();
});

test("E2E-UI-10: сведения с сайта — уведомление закрывается навсегда, в «О программе» новая версия и кошелёк", async ({ page }) => {
  const info = {
    app: { version: "99.0.0", download_url: "https://example.com/dl", changelog_url: "https://example.com/log" },
    donate: { address: "TC81D5STPSxtYyWg13vb95ozJviLoveyoU", network: "TRC20", currencies: ["USDT", "TRX"] },
    notices: [{ id: "n1", title: { ru: "Важная новость", en: "News" }, text: { ru: "Текст новости" }, url: "https://example.com/news" }],
  };

  await openApp(page, {}, info);

  await expect(page.getByText("Важная новость")).toBeVisible();

  await page.getByRole("status").getByTitle("Закрыть").click();

  await expect(page.getByText("Важная новость")).toBeHidden();

  // После перезапуска ответ сайта пришёл, но закрытое не вернулось
  const answered = page.waitForResponse("https://consoles.work/app/v1/info");

  await page.reload();

  await answered;

  await page.getByTitle(/Cmd\+,/).click();
  await page.getByText("Интерфейс", { exact: true }).click();
  await page.getByRole("button", { name: "О программе" }).click();

  await expect(page.getByText("Доступна версия 99.0.0")).toBeVisible();
  await expect(page.getByText(info.donate.address)).toBeVisible();

  // Самое низкое окно приложения (minHeight): QR прокручивается в видимую часть целиком
  await page.setViewportSize({ width: 800, height: 600 });

  await page.getByTitle("QR-код адреса").click();

  await expect(page.getByRole("img", { name: "QR-код адреса" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("Важная новость")).toBeHidden();
});

test("E2E-UI-11: уведомления — на чистой базе одна карточка, новое показывается, список в «колокольчике» работает без сети", async ({ page }) => {
  const INFO = "https://consoles.work/app/v1/info";

  const old = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, date: "2026-12-20T10:00:00Z", title: { en: `News ${i}`, ru: `Новость ${i}` }, text: { en: "Text", ru: "Текст" } }));
  const fresh = { id: "fresh", date: "2026-12-22T10:00:00Z", level: "warning", title: { en: "Only English" }, text: { en: "English text" } };

  const card = page.getByRole("status");
  const list = page.getByRole("dialog", { name: "Уведомления" });

  await openApp(page, {}, { notices: old });

  await expect(card).toContainText("Новость 0");
  await expect(card).toContainText("20 декабря 2026");

  // Карточка в правом нижнем углу, тост рядом с ней, а не поверх
  await page.evaluate(async (store) => (await import(store)).useAppStore.getState().showToast("info", "Проверочный тост"), "/src/stores/appStore.ts");

  const toast = page.getByText("Проверочный тост").locator("..");

  await expect(toast).toBeVisible();

  const [cardBox, toastBox] = [(await card.boundingBox())!, (await toast.boundingBox())!];

  expect(Math.round(cardBox.x + cardBox.width)).toBe(1400 - 16);
  expect(Math.round(cardBox.y + cardBox.height)).toBe(900 - 16);
  expect(toastBox.x + toastBox.width).toBeLessThan(cardBox.x);

  await card.getByTitle("Закрыть").click();

  await expect(card).toBeHidden();

  // Пришло 11-е
  await page.route(INFO, (route) => route.fulfill({ json: { notices: [fresh, ...old.slice(0, 9)] }, headers: { "Access-Control-Allow-Origin": "*" } }));

  await page.reload();

  await expect(card).toContainText("Only English");

  await page.getByRole("button", { name: "Непрочитанных уведомлений — 1" }).click();

  await expect(card).toBeHidden();
  await expect(list.getByRole("listitem")).toHaveCount(10);
  await expect(list.locator("[data-unread]")).toHaveCount(1);
  await expect(list).toBeInViewport({ ratio: 1 });

  await page.keyboard.press("Escape");

  await expect(list).toBeHidden();

  // Перезапуск без сети: список на месте, непрочитанных нет
  await page.route(INFO, (route) => route.abort());

  await page.reload();

  await page.getByRole("button", { name: "Уведомления", exact: true }).click();

  await expect(list.getByRole("listitem")).toHaveCount(10);
  await expect(list.locator("[data-unread]")).toHaveCount(0);
});

test("E2E-UI-12: заголовок окна — панели и инструменты слева, статистика, уведомления и настройки справа", async ({ page }) => {
  // Самое узкое окно приложения (minWidth)
  await page.setViewportSize({ width: 800, height: 600 });

  await openApp(page);

  const buttons = page.locator(".drag-region button");

  await expect(buttons).toHaveCount(9);

  const boxes = await buttons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map(({ left, right }) => ({ left, right })));

  const typing = await page.locator(".drag-region button:has(.lucide-keyboard)").boundingBox();
  const stats = await page.getByTitle("Статистика", { exact: false }).first().boundingBox();

  // Порядок слева направо без наложений; просвет между группами — после тренажёра
  expect(boxes.every((b, i) => i === 0 || b.left >= boxes[i - 1].right)).toBe(true);
  expect(typing!.x + typing!.width).toBeLessThan(400);
  expect(stats!.x).toBeGreaterThan(600);
  expect(boxes[8].right).toBeLessThanOrEqual(800);
});

test("E2E-UI-13: настройки — при переключении вкладок сами вкладки остаются на месте", async ({ page }) => {
  await openApp(page);

  await page.getByTitle("Настройки (Cmd+,)").click();

  const tabs = page.locator(".border-b-2");

  await expect(tabs).toHaveCount(6);

  const places = () => tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map(({ x, y }) => ({ x, y })));

  const before = await places();

  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(tab).toHaveClass(/text-accent/);

    expect(await places(), await tab.innerText()).toEqual(before);
  }
});

test("E2E-UI-14: звук клавиш — один щелчок на нажатие в поиске, wiki и терминале; выключили — тишина", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __clicks: number };
    const start = AudioBufferSourceNode.prototype.start;

    w.__clicks = 0;

    AudioBufferSourceNode.prototype.start = function (...args) {
      w.__clicks++;

      return start.apply(this, args);
    };
  });

  await openApp(page, { workspaces: seedTree(sshConsole("c1", "web")) });

  /** Щелчков за набор трёх букв */
  const clicks = async () => {
    const count = () => page.evaluate(() => (window as unknown as { __clicks: number }).__clicks);
    const before = await count();

    await page.keyboard.type("abc", { delay: 30 });

    return (await count()) - before;
  };

  // Первое нажатие только загружает записи
  await page.getByRole("button", { name: /Создать страницу/ }).click();
  await page.locator(".ProseMirror").click();
  await page.keyboard.type("a");

  await expect.poll(clicks).toBe(3);

  await treeRow(page, "web").click();
  await page.locator(".xterm").first().click();

  expect(await clicks()).toBe(3);

  await page.keyboard.press("ControlOrMeta+p");

  expect(await clicks()).toBe(3);

  await page.keyboard.press("Escape");

  await page.getByTitle(/Cmd\+,/).click();
  await page.getByText("Интерфейс", { exact: true }).click();
  await page.getByRole("button", { name: "Звук клавиш" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+p");

  expect(await clicks()).toBe(0);
  await expect(page.locator("input:focus")).toHaveValue("abc");
});

const LOCALE_SECTIONS = Object.keys(JSON.parse(readFileSync(new URL("../../src/locales/ru.json", import.meta.url), "utf-8")));

for (const lang of ["ru", "en", "zh", "fr", "kk"]) {
  test(`E2E-UI-08: язык ${lang} — на главном экране и в настройках нет непереведённых ключей`, async ({ page }) => {
    await openApp(page, { workspaces: seedTree(sshConsole("c1", "web")), settings: { "ui.language": lang } });

    await expect(treeRow(page, "web")).toBeVisible();

    await page.getByTitle(/Cmd\+,/).click();

    for (const tab of await page.locator(".border-b-2").all()) {
      await tab.click();

      const text = await page.locator("body").innerText();

      const raw = LOCALE_SECTIONS.flatMap((section) => text.match(new RegExp(`\\b${section}\\.[a-zA-Z][\\w.]*`, "g")) ?? []);

      expect(raw, `${lang}: ${raw.join(", ")}`).toEqual([]);
    }
  });
}
