// ══════════════════════════════════════
// Поддельный бэкенд Tauri для E2E в браузере (docs/TESTING.md, раздел 6.1)
// ══════════════════════════════════════
// Подключается Playwright-ом до загрузки страницы (addInitScript): ставит
// window.__TAURI_INTERNALS__ — то, через что @tauri-apps/api вызывает команды и
// подписывается на события. Данные — в памяти и в localStorage, поэтому
// переживают перезагрузку страницы, как база приложения переживает перезапуск.
// PTY — эхо: введённое приходит обратно событием pty-output.
// Тест видит журнал вызовов: window.__E2E__.calls.
(() => {
  const STORE = "e2e-backend";

  const empty = () => ({ workspaces: [], settings: {}, wiki: [], aiSessions: [], aiMessages: [], password: "", files: {} });

  const db = JSON.parse(localStorage.getItem(STORE) || "null") || window.__E2E_SEED__ || empty();

  const save = () => localStorage.setItem(STORE, JSON.stringify(db));

  const uuid = () => crypto.randomUUID();

  const calls = [];

  // ── Колбэки и события ──
  const callbacks = new Map();
  const listeners = new Map(); // event → [{ eventId, handler }]
  let nextId = 1;

  function emit(event, payload) {
    for (const l of listeners.get(event) || []) callbacks.get(l.handler)?.({ event, id: l.eventId, payload });
  }

  // ── Дерево ──
  const projects = () => db.workspaces.flatMap((w) => w.projects);
  const consoles = () => projects().flatMap((p) => p.consoles);
  const findProject = (id) => projects().find((p) => p.id === id);
  const findConsole = (id) => consoles().find((c) => c.id === id);
  const parentOfConsole = (id) => projects().find((p) => p.consoles.some((c) => c.id === id));

  let nextPty = 1;

  const commands = {
    // Настройки и безопасность
    get_settings: () => db.settings,
    set_setting: ({ key, value }) => {
      db.settings[key] = value;
    },
    is_password_set: () => db.password !== "",
    verify_password: ({ password }) => db.password !== "" && password === db.password,
    set_password: ({ current, newPassword }) => {
      if (db.password && current !== db.password) throw "Текущий пароль неверный";

      db.password = newPassword;
    },
    get_db_info: () => ({ path: "/e2e/data.db", dirPath: "/e2e", sizeBytes: 4096, createdAt: "2026-12-09 10:00" }),
    get_autostart_status: () => false,
    update_tray_language: () => null,

    // Дерево
    load_workspaces: () => db.workspaces,
    create_workspace: ({ name, icon, color }) => {
      const ws = { id: uuid(), name, icon, color, sortOrder: db.workspaces.length, isExpanded: true, projects: [] };

      db.workspaces.push(ws);

      return ws;
    },
    create_project: ({ workspaceId, fields }) => {
      const ws = db.workspaces.find((w) => w.id === workspaceId);

      const p = { id: uuid(), workspaceId, ...fields, envVars: {}, sortOrder: ws.projects.length, isExpanded: true, isDanger: false, dangerLabel: "PRODUCTION", consoles: [] };

      ws.projects.push(p);

      return p;
    },
    create_console: ({ projectId, fields }) => {
      const p = findProject(projectId);

      const c = { id: uuid(), projectId, ...fields, sortOrder: p.consoles.length, isDanger: false, dangerLabel: "PRODUCTION", quickCommands: [] };

      p.consoles.push(c);

      return c;
    },
    update_console_config: ({ id, fields }) => Object.assign(findConsole(id), fields) && null,
    update_console: ({ id, name }) => {
      findConsole(id).name = name;
    },
    set_node_danger: ({ id, isDanger, dangerLabel }) => Object.assign(findProject(id) || findConsole(id), { isDanger, dangerLabel }) && null,
    set_node_expanded: ({ id, isExpanded }) => {
      const node = db.workspaces.find((w) => w.id === id) || findProject(id);

      if (node) node.isExpanded = isExpanded;
    },
    set_console_quick_commands: ({ id, commands: list }) => {
      findConsole(id).quickCommands = list;
    },
    record_quick_command_run: ({ consoleId, commandId, savedChars }) => {
      const cmd = findConsole(consoleId).quickCommands.find((q) => q.id === commandId);

      cmd.runCount = (cmd.runCount || 0) + 1;
      cmd.savedChars = (cmd.savedChars || 0) + savedChars;

      return cmd;
    },
    reorder_nodes: ({ nodeType, parentId, orderedIds }) => {
      if (nodeType !== "console") throw `e2e: перестановка ${nodeType} не нужна сценариям`;

      const moved = orderedIds.map((id) => {
        const from = parentOfConsole(id);

        const c = from.consoles.find((x) => x.id === id);

        from.consoles = from.consoles.filter((x) => x.id !== id);

        return c;
      });

      const target = findProject(parentId);

      target.consoles = moved.map((c, i) => ({ ...c, projectId: parentId, sortOrder: i }));
    },

    // Терминал: эхо
    spawn_pty: () => nextPty++,
    write_to_pty: ({ ptyId, data }) => {
      setTimeout(() => emit("pty-output", { pty_id: ptyId, data: data.replace(/\r/g, "\r\n") }), 0);
    },
    write_binary_to_pty: () => null,
    resize_pty: () => null,
    kill_pty: () => null,

    // Wiki
    load_wiki_pages: ({ parentType, parentId }) =>
      db.wiki.filter((p) => p.parentType === parentType && p.parentId === parentId).sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    save_wiki_page: ({ page }) => {
      db.wiki = [...db.wiki.filter((p) => p.id !== page.id), page];
    },
    delete_wiki_page: ({ id }) => {
      db.wiki = db.wiki.filter((p) => p.id !== id);
    },
    search_wiki: ({ query }) => db.wiki.filter((p) => `${p.title} ${p.content}`.toLowerCase().includes(query.toLowerCase())),

    // AI
    load_ai_sessions: () => db.aiSessions,
    create_ai_session: ({ title, provider, model }) => {
      const s = { id: uuid(), title, provider, model, createdAt: "", updatedAt: "" };

      db.aiSessions.unshift(s);

      return s;
    },
    load_ai_messages: ({ sessionId }) => db.aiMessages.filter((m) => m.sessionId === sessionId),
    save_ai_message: ({ id, sessionId, role, content }) => {
      const m = { id, sessionId, role, content, createdAt: "" };

      db.aiMessages.push(m);

      return m;
    },
    update_ai_message: ({ id, content }) => {
      const m = db.aiMessages.find((x) => x.id === id);

      if (m) m.content = content;
    },

    // SSH-ключи и статистика
    list_stored_ssh_keys: () => [],
    scan_ssh_keys: () => ({
      home: "/home/e2e", sshDir: "~/.ssh", sshDirExists: true, sshDirMode: 448, keys: [], configPath: "~/.ssh/config",
      configExists: false, configHosts: [], agentStatus: "empty", agentFingerprints: [], defaultIdentities: [],
    }),
    inspect_ssh_key: ({ path }) => ({ path, displayPath: path, name: path, privateExists: false, publicExists: false, inSshDir: false, keyType: "", bits: 0, fingerprint: "", comment: "", publicKey: "", encrypted: null, privateFormat: "", agentLoaded: false, hasCertificate: false, mode: null, modified: null, randomart: "", error: "" }),
    record_usage_stats: () => null,
    get_usage_stats: () => [],

    // Экспорт / импорт: «файл» — копия дерева в памяти
    export_data: ({ filePath, userPassword }) => {
      db.files[filePath] = { password: userPassword || "", tree: JSON.parse(JSON.stringify(db.workspaces)) };
    },
    preview_import: ({ filePath, userPassword }) => {
      const file = db.files[filePath];

      if (!file) throw "Не является файлом .dchub";

      if (file.password && !userPassword) throw "Файл защищён паролем";

      if (file.password && userPassword !== file.password) throw "Неверный пароль или файл повреждён";

      const ps = file.tree.flatMap((w) => w.projects);

      return {
        exportedAt: "2026-12-09T10:00:00Z", workspaceCount: file.tree.length, projectCount: ps.length,
        consoleCount: ps.flatMap((p) => p.consoles).length, wikiCount: 0, aiSessionCount: 0, aiMessageCount: 0,
        settingsCount: 0, globalQuickCount: 0, sshKeyCount: 0, hasPassword: !!file.password,
      };
    },
    apply_import: ({ filePath }) => {
      const names = new Set(db.workspaces.map((w) => w.name));

      for (const ws of JSON.parse(JSON.stringify(db.files[filePath].tree))) {
        db.workspaces.push({ ...ws, id: uuid(), name: names.has(ws.name) ? `${ws.name} (import)` : ws.name });
      }

      return { globalQuickAdded: 0, globalQuickSkipped: 0, sshKeysAdded: 0, sshKeysExisting: 0 };
    },

    // Плагины
    "plugin:event|listen": ({ event, handler }) => {
      const eventId = nextId++;

      listeners.set(event, [...(listeners.get(event) || []), { eventId, handler }]);

      return eventId;
    },
    "plugin:event|unlisten": () => null,
    // Диалоги: «Да» на вопросы; выбор файла — путь из window.__E2E__.nextFile
    "plugin:dialog|message": ({ buttons }) => (typeof buttons === "object" && buttons.ok ? buttons.ok : "Yes"),
    "plugin:dialog|save": () => window.__E2E__.nextFile,
    "plugin:dialog|open": () => window.__E2E__.nextFile,
    "plugin:shell|open": () => null,
  };

  window.__TAURI_INTERNALS__ = {
    transformCallback(cb, once) {
      const id = nextId++;

      callbacks.set(id, (data) => {
        if (once) callbacks.delete(id);

        return cb(data);
      });

      return id;
    },
    unregisterCallback: (id) => callbacks.delete(id),
    async invoke(cmd, args = {}) {
      calls.push({ cmd, args });

      const handler = commands[cmd];

      if (!handler) throw `command ${cmd} not found`;

      const result = await handler(args);

      save();

      return result === undefined ? null : result;
    },
    convertFileSrc: (p) => p,
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
  };

  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener(event, eventId) {
      listeners.set(event, (listeners.get(event) || []).filter((l) => l.eventId !== eventId));
    },
  };

  window.__E2E__ = { calls, nextFile: "/e2e/export.dchub", db };
})();
