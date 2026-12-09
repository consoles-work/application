// ══════════════════════════════════════
// Минимальный клиент W3C WebDriver для tauri-driver — без зависимостей
// ══════════════════════════════════════
// Только то, что нужно сценариям e2e/app: сессия (запуск приложения), поиск
// элементов по CSS и XPath, клик, ввод, текст, клавиши, окна. Ожидания — опросом.

const W3C_ELEMENT = "element-6066-11e4-a52e-4f735466cecf";

export class Driver {
  constructor(base = "http://127.0.0.1:4444") {
    this.base = base;
    this.session = null;
  }

  /** Запрос в текущую сессию */
  async request(method, path, body) {
    const url = `${this.base}/session/${this.session}${path}`;

    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

    const json = await res.json().catch(() => ({}));

    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json.value ?? json).slice(0, 300)}`);

    return json.value;
  }

  /** Запустить приложение: tauri-driver поднимает его на сессию */
  async start(application) {
    const value = await fetch(`${this.base}/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ capabilities: { alwaysMatch: { "tauri:options": { application } } } }),
    }).then((r) => r.json());

    if (!value.value?.sessionId) throw new Error(`сессия не создана: ${JSON.stringify(value).slice(0, 300)}`);

    this.session = value.value.sessionId;
  }

  /** Закрыть приложение */
  async stop() {
    if (!this.session) return;

    await this.request("DELETE", "").catch(() => {});

    this.session = null;
  }

  /** Первый элемент; ждёт появления до timeout */
  async find(selector, { timeout = 10_000 } = {}) {
    const using = selector.startsWith("/") || selector.startsWith("(") ? "xpath" : "css selector";

    return this.waitFor(async () => {
      const found = await this.request("POST", "/elements", { using, value: selector });

      return found.length > 0 ? found[0][W3C_ELEMENT] : null;
    }, timeout, `нет элемента ${selector}`);
  }

  async findAll(selector) {
    const using = selector.startsWith("/") ? "xpath" : "css selector";

    return (await this.request("POST", "/elements", { using, value: selector })).map((e) => e[W3C_ELEMENT]);
  }

  /** Элемент с этим текстом (точно) */
  byText(text, tag = "*") {
    return this.find(`//${tag}[normalize-space(text())=${xpathString(text)}]`);
  }

  async click(selector) {
    await this.clickElement(await this.find(selector));
  }

  async clickElement(id) {
    await this.request("POST", `/element/${id}/click`, {});
  }

  /** Правый клик — через события страницы: в WebKitGTK действия мышью ограничены */
  async rightClick(id) {
    await this.script("arguments[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 50 }))", [{ [W3C_ELEMENT]: id }]);
  }

  async type(selector, text) {
    const id = await this.find(selector);

    await this.request("POST", `/element/${id}/clear`, {}).catch(() => {});

    await this.request("POST", `/element/${id}/value`, { text });
  }

  /** Клавиши в элемент с фокусом */
  async keys(text) {
    const actions = [...text].flatMap((ch) => [{ type: "keyDown", value: ch }, { type: "keyUp", value: ch }]);

    await this.request("POST", "/actions", { actions: [{ type: "key", id: "kbd", actions }] });
  }

  async text(selector) {
    const id = await this.find(selector);

    return this.request("GET", `/element/${id}/text`);
  }

  script(code, args = []) {
    return this.request("POST", "/execute/sync", { script: code, args });
  }

  async waitFor(probe, timeout = 10_000, message = "не дождались") {
    const deadline = Date.now() + timeout;

    let last;

    for (;;) {
      try {
        const value = await probe();

        if (value) return value;
      } catch (e) {
        last = e;
      }

      if (Date.now() > deadline) throw new Error(`${message}${last ? `: ${last.message}` : ""}`);

      await new Promise((r) => setTimeout(r, 200));
    }
  }

  /** Ждать, пока в тексте элемента появится needle */
  waitText(selector, needle, timeout = 15_000) {
    return this.waitFor(async () => (await this.text(selector)).includes(needle), timeout, `нет «${needle}» в ${selector}`);
  }
}

/** Строка для XPath с любыми кавычками */
function xpathString(s) {
  if (!s.includes("'")) return `'${s}'`;

  return `concat('${s.split("'").join(`', "'", '`)}')`;
}
