# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Правила — читать перед любой задачей

**Всегда сверяться с `docs/RULES.md`** и выполнять его правила. Главное из них: `docs/PLAN.md` и `docs/STATUS.md` держать актуальными — до работы записать в план, что собираемся делать, после — отметить, что сделано, в плане и в статусе. Когда новая фича готова — спросить владельца, запускать ли автопостинг в Telegram-канал (`docs/RULES.md`, п. 3, скилл `autopost`).

Код пишется по скиллу `rust-readable-flow` (общий скилл, база — `koval-projects/skills/`; уточнения проекта — `.claude/readable-flow.md`) (шапка файла — процесс по шагам, сценарии сверху вниз, плоский поток); метрики — `~/.claude/skills/rust-readable-flow/rust-metrics.sh` и `ts-metrics.sh`.

## Commands

```bash
npm install              # установить JS-зависимости
npm run tauri dev        # dev-режим (hot reload фронта + перекомпиляция Rust)
npm run tauri build      # сборка продакшн-бинарника под текущую ОС
npm run dev              # только фронтенд в браузере (без Tauri, для UI-разработки)
npm run build            # сборка фронтенда без Tauri
npm run version:check    # текущая версия + проверка, что копии совпадают
npm run version:bump -- patch|minor|major|X.Y.Z   # поднять версию (без git)
npm test                 # тесты фронта (Vitest + jsdom) и проверка типов тестов
npm run test:rust        # тесты Rust (cargo test)
npm run test:all         # всё вместе; test:watch / test:coverage — по ситуации
npm run test:e2e         # E2E интерфейса: Playwright, Chromium + WebKit, бэкенд подменён
npm run test:e2e:app     # E2E настоящего приложения: Docker, Linux, tauri-driver, sshd
```

Тесты: список, приоритеты и порядок внедрения — `docs/TESTING.md` (id теста стоит в комментарии над ним). Фронт — `src/**/*.test.ts(x)` рядом с модулем, общее — `src/test/` (setup, фабрики данных `fixtures.ts`, подмена бэкенда `ipc.ts` поверх `mockIPC`, контракты фронт ↔ Rust и переводов `contracts.test.ts`); типы тестов — `tsconfig.test.json` (в основном `tsconfig.json` тесты исключены, Node-типов там нет). Rust — `#[cfg(test)] mod tests` в модуле; общая тестовая база — `db::testing` (`fresh_db()` — пустая зашифрованная база во временной папке, тесты с ней идут по одному; `memory_db()`; фабрики дерева, `key_pair`). Папку данных подменяет env `CONSOLES_DATA_DIR` — тесты и E2E не трогают базу пользователя. Золотые файлы `.dchub` — `src-tauri/tests/fixtures/`, пересоздаются только при смене формата. E2E: `e2e/ui/` — Playwright, поддельный бэкенд Tauri `fake-backend.js` (подключается до загрузки страницы, данные в `localStorage`); `e2e/app/` — свой клиент WebDriver (`webdriver.mjs`, без зависимостей) и сценарии на `node:test`, запуск — `scripts/e2e-app.sh` в образе `docker/Dockerfile.e2e`. CI — `.github/workflows/test.yml` на каждый push/PR (E2E приложения — только `main` и теги); `build.yml` по тегу собирает релиз только после зелёных тестов.

Версия — только в `package.json` (`tauri.conf.json` ссылается на него, фронт берёт через `__APP_VERSION__`). Правила — `docs/RULES.md`, «Версии»; изменения — `CHANGELOG.md`.

На macOS `tauri dev` подписывает dev-бинарник постоянным сертификатом (`scripts/dev-sign-run.sh` — cargo runner из `src-tauri/.cargo/config.toml`), чтобы macOS не считала каждую пересборку новым приложением. Сертификат — `CONSOLES_DEV_SIGN_IDENTITY` или первый из связки ключей.

Первый `npm run tauri dev` занимает 3-5 минут (Cargo компилирует зависимости), последующие — 5-10 секунд.

Для продакшн-сборки нужен ключ шифрования БД:
```bash
export DB_ENCRYPTION_KEY="$(openssl rand -hex 32)"
npm run tauri build
```

## Архитектура

Приложение Tauri 2.0: четырёхпанельный GUI (дерево проектов / терминал / AI-ассистент / wiki).

### IPC-мост Rust ↔ TypeScript

Весь backend — это Rust-функции с `#[tauri::command]`. Вызов со стороны фронта:
```ts
// src/lib/tauriCommands.ts — единственное место для invoke()
invoke("rust_command_name", { camelCaseArgs })
```
Rust-функции объявлены в `src-tauri/src/commands.rs` (тонкий фасад: логика — в модулях `db`, `pty_manager`, `export`, `ssh_keys`, `ssh_vault`, `ai_local`, `security`, `app_shell`) и зарегистрированы через `tauri::generate_handler![]` **в `src-tauri/src/lib.rs`** — единственной точке сборки приложения. `main.rs` только вызывает `devconsole_hub_lib::run()`; незарегистрированная команда даёт в рантайме `command X not found`. Аргументы автоматически конвертируются через serde: Rust использует `snake_case`, TypeScript — `camelCase` (директива `#[serde(rename_all = "camelCase")]`). Команда с большим числом полей принимает структуру (`ConsoleFields`, `ProjectFields`, `SpawnRequest`, `Sections`, `RunRequest`), а не 15 аргументов.

### Слой данных

- **SQLCipher** (`src-tauri/src/db.rs`) — зашифрованная SQLite (AES-256-CBC). Файл БД: `~/Library/Application Support/devconsole-hub/data.db` (macOS). Глобальное соединение через `OnceLock<Mutex<Connection>>`. WAL-режим включён.
- Ключ шифрования встраивается в бинарник при компиляции через `build.rs` (читает `DB_ENCRYPTION_KEY` из env). В рантайме переменная не нужна.
- Иерархия: `workspaces` → `projects` → `consoles` с каскадным удалением (`ON DELETE CASCADE`). Wiki-страницы (`wiki_pages`) прикрепляются к любому уровню через `parent_type` + `parent_id`. FTS5-таблица `wiki_fts` для полнотекстового поиска.
- AI-сессии: таблицы `ai_sessions` и `ai_messages` (CASCADE delete).
- Настройки: таблица `settings` (key-value), ключи вида `ui.theme`, `terminal.fontSize`, `ai.provider`, `ai.apiKey.openai` и т.д.
- SSH-ключи хранилища: таблица `ssh_keys` (id, name, private_key, public_key, created_at); консоль ссылается через `consoles.ssh_key_id` (без FK — `delete_ssh_key` сам отвязывает консоли). Приватный ключ на фронт не отдаётся — фронт видит `StoredSshKey` без него.
- `env_vars` и `tags` хранятся как JSON-строки, десериализуются при чтении.

### PTY-менеджер

`src-tauri/src/pty_manager.rs` — реализован на `portable-pty`. `spawn()` запускает PTY-процесс, фоновый Rust-поток читает вывод и шлёт на фронт через `app.emit("pty-output", ...)`. Фронт пишет через `invoke("write_to_pty", ...)`, размер через `resize_pty`, завершение через `kill_pty`.

При запуске PTY явно выставляются `LANG`, `LC_CTYPE`, `TERM=xterm-256color` — Tauri-приложение, запущенное не из терминала, не наследует локаль пользователя.

SSH passphrase автоподставляется через `ssh-add`, пароль сервера — ssh, оба через `SSH_ASKPASS_REQUIRE=force` (+ `DISPLAY=dummy` для Linux). Askpass-скрипт один и без секрета — `<data_dir>/consoles-work/askpass.sh`, пишется в `pty_manager::init`; секрет он берёт из env `CONSOLESWORK_ASKPASS_SECRET`, которую получает только процесс ssh / ssh-add своей консоли; на повтор «Bad passphrase» не отвечает (иначе ssh-add крутится бесконечно). Старые файлы `/tmp/.consoleswork_pw_*` / `_askpass_*` удаляются при старте.

Ключ из хранилища приложения (`consoles.ssh_key_id`, модуль `ssh_vault.rs`): команда консоли запускается как `ssh-agent sh -c '<VAULT_LOADER>; exec ssh …'` — свой агент на сессию, завершается сам после выхода ssh. Ключ передаётся в `ssh-add -` через одноразовый FIFO в `<data_dir>/consoles-work/run/` (`VaultKey` в `pty_manager.rs`; не через env — его видно в `ps eww`), фронт подставляет `-i <publicKeyPath> -o IdentitiesOnly=yes` (`.pub` пишет `ssh_vault::launch_key`). Процесс закрытой сессии забирается `child.wait()` в `forward_output` — иначе агент сессии не завершается. Windows — не поддерживается (`vaultUnsupported`).

### Экспорт/импорт

`src-tauri/src/export.rs` — бинарный формат `.dchub`: magic `DCHUB1` + flags + salt(32) + nonce(12) + len(4) + AES-256-GCM ciphertext. Шифрование через compile-time app-секрет + опциональный пользовательский пароль (PBKDF2-HMAC-SHA256, 100k итераций). Три Tauri-команды: `export_data`, `preview_import`, `apply_import`. Payload содержит: дерево (workspace/project/console), wiki-страницы (все типы, при импорте перепривязываются через `old_id → new_id` маппинг), AI-сессии с сообщениями, настройки (опционально), глобальные быстрые команды (`global_quick_commands`, при импорте «Добавить» — без дублей по тексту команды; ключ `quickCommands.global` в разделе настроек не едет), SSH-ключи хранилища (`ssh_keys`, раздел по галочке; импорт до дерева, без дублей по отпечатку, консоли перепривязываются по карте id; в «Заменить» ключи не удаляются). `#[serde(default)]` на поле `settings` обеспечивает обратную совместимость со старыми файлами.

### Frontend

- **Zustand store** (`src/stores/appStore.ts`) — единственный источник истины для UI. Держит дерево `workspaces[]`, список `sessions[]` (runtime), `currentWikiPages[]`, `aiSessions[]`, `terminalSelection`, состояние панелей.
- `getFlatTree()` в store разворачивает вложенную иерархию в плоский массив `TreeNode[]` для рендера `TreePanel`.
- **Компоненты**:
  - `Layout.tsx` — четыре панели + resizable-сплиттеры + titlebar
  - `TreePanel.tsx`, `TerminalPanel.tsx`, `WikiPanel.tsx`, `AiPanel.tsx` — независимые панели
  - `WikiToolbar.tsx` — тулбар TipTap
  - `CommandPalette.tsx` — поиск по дереву (Cmd+P)
  - `SettingsDialog.tsx` — вкладки: Данные / Терминал / Интерфейс / Быстрые команды / Агенты / Безопасность; открывается через стор `openSettings(tab, editId)`
  - `ExportDialog.tsx`, `ImportDialog.tsx` — экспорт/импорт `.dchub`
  - `ContextMenu.tsx`, `Toast.tsx`, диалоги создания/редактирования
- **Wiki-редактор**: TipTap (ProseMirror). Контент хранится как TipTap JSON. Привязка к выбранному узлу или "global". Автосохранение debounce 1000ms.
- **Терминал**: xterm.js (`@xterm/xterm`) подключён к PTY-бэкенду через события Tauri.
- **AI-панель**: `AiPanel.tsx` — чат с историей в SQLite, стриминг SSE, позиция right/bottom (resizable). Провайдеры: OpenAI, Anthropic (`src/lib/aiProviders.ts`). API-ключи хранятся в зашифрованной SQLite как `ai.apiKey.openai` / `ai.apiKey.anthropic`.
- **Локализация**: i18next, 5 языков (ru/en/zh/fr/kk), файлы `src/locales/*.json`. Пока язык не выбран (`ui.language` нет) — английский: `DEFAULT_LANGUAGE` в `src/lib/i18n.ts` и в `app_shell.rs` (трей, диалог выхода). Тесты фронта и E2E интерфейса явно включают русский.
- **Темы**: 18 тем (9 тёмных + 9 светлых, флаг `dark` у темы), CSS-переменные, мгновенная смена. Функции в `src/lib/themes.ts`.
- **Тренажёр печати** (порт TapType, MIT): `src/lib/typing/` — движки `practice.ts` (тест скорости) и `dojo.ts` (уроки LEARN, необязательная часть), паки TapType в `data/`, свой режим `terminalCommands.ts` (настоящие команды, режим по умолчанию), `keyboard.ts` (ввод по физическим клавишам при нелатинской раскладке), `sound.ts` (он же — звук клавиш во всех полях главного окна: `src/hooks/useKeySounds.ts`, настройка `terminal.keySound`), рекорды — настройки `typing.best` / `typing.progress`, статистика — метрики `typing_*` через `typingStats.ts`. Окно — `src/components/typing/`.
- **Сведения с сайта**: `src/lib/serverInfo.ts` — `https://consoles.work/app/v1/info` (версия, кошелёк, уведомления; формат — `docs/SERVER_API.md`), запрос `fetch` с фронта. Показывают `AboutDialog.tsx` и `ServerNotices.tsx` (карточка и «колокольчик» `NoticesBell` в заголовке; состояние — `src/hooks/useNotices.ts`, настройки `notices.enabled`, `notices.dismissed`, `notices.cache`).
- **SSH-ключи**: `src-tauri/src/ssh_keys.rs` — локальный скан `~/.ssh`, файлов ключей из консолей и `IdentityFile`, разбор `~/.ssh/config` (+ `Include`), `ssh-add -l`; формат и шифрование ключа — по заголовку файла, отпечаток и randomart — свой код (совпадает с `ssh-keygen`), создание ED25519 — крейт `ssh-key`. Команды `scan_ssh_keys`, `inspect_ssh_key`, `fix_ssh_permissions`, `generate_ssh_key`. Аудит — `src/lib/sshAudit.ts` (чистые функции), окно — `SshKeysDialog.tsx`. К серверам не подключается.
- **Хранилище SSH-ключей**: `src-tauri/src/ssh_vault.rs` — импорт ключа из файла в БД (публичная часть: заголовок OpenSSH → `.pub` рядом → `ssh-keygen -y`), без дублей по отпечатку, удаление, сохранение в файл. Команды `list_stored_ssh_keys`, `import_ssh_key`, `rename_stored_ssh_key`, `delete_stored_ssh_key`, `save_stored_ssh_key`; ошибки — коды, фронт переводит (`sshVault.err.*`, `vaultErrorText`). Фронт: стор `storedSshKeys`, `src/lib/sshVault.ts`, поле `SshKeyField` в `ConsoleForm.tsx` («Файл / Хранилище»), ключи хранилища в `auditSsh` под путём `vault:<id>`.

### Важные особенности IPC (camelCase)

`#[serde(rename_all = "camelCase")]` на Rust-структурах означает, что **все поля в JSON между Rust и TypeScript используют camelCase**. TypeScript-интерфейсы для типов, которые передаются как структуры целиком (например `ConsoleConfig`, `WikiPage`), должны использовать camelCase: `parentType`, `parentId`, `startupCmd`, `sshKeyPath`, `sshPassphrase`, `sshPassword` и т.д. Ошибки десериализации в `.catch(() => {})` молча проглатываются — это опасно, проверяй поля при добавлении новых команд.

### Трей и автозапуск (macOS)

- **Системный трей, меню приложения macOS, выход**: `src-tauri/src/app_shell.rs` (`install` вызывается из `setup()` в `lib.rs`). Меню трея: "Открыть" + "Выход"; Cmd+Q и «Выход» идут через `confirm_quit`.
- **CloseRequested** (`app_shell::on_window_event`): только для главного окна — настройка `ui.closeToTray` (bool) — `true` прячет окно в трей, `false` — подтверждение выхода. Другие окна (тренажёр печати) закрываются как обычно.
- **Второе окно — тренажёр печати** (`typing`): `app_shell::open_typing_window` (команда `open_typing_window`, async), та же сборка фронта с `?window=typing` — `main.tsx` монтирует `TypingWindow` отдельным чанком вместо `App`. Права — своя capability `capabilities/typing.json` (`core:default`); у окна своя копия стора и модулей, общее с главным — только БД (настройки, `usage_stats`).
- **Автозапуск**: `tauri-plugin-autostart`, `MacosLauncher::LaunchAgent`. Команды: `enable_autostart`, `disable_autostart`, `get_autostart_status`. Настройка в Settings → Интерфейс.
- Capability: `core:tray:default`, `autostart:allow-*` в `capabilities/default.json`.

### Drag-and-drop в TreePanel

HTML5 DnD API **не работает в Tauri WebKit** — используется mouse-event подход:
- `onMouseDown` → `window.addEventListener("mousemove"/"mouseup")` для глобального трекинга
- Drag активируется после сдвига ≥ 6px
- Hit-test цели: строки `[data-nodeid]` + `getBoundingClientRect`; куда встанет узел (выше/ниже соседа, внутрь родителя) — чистые функции `src/lib/treeOrder.ts`, запись порядка — команда `reorder_nodes` (`sort_order` + родитель одной транзакцией)
- Ghost-лейбл через `createPortal(document.body)` с `pointerEvents: none`
- Всё это — хук `useTreeDrag` в `TreePanel.tsx` (воркспейсы, проекты, консоли; автопрокрутка у краёв); перетаскиваемый узел передаётся в `onDrop` аргументом, поэтому порядок очистки состояния не важен. Перестановка вкладок терминала — тот же подход (`useTabReorder` в `TerminalPanel.tsx`)

### Текущее состояние

MVP завершён полностью. Все панели рабочие. PTY, SSH (key + passphrase + password), wiki, AI-чат (OpenAI + Anthropic + Ollama, история в SQLite), экспорт/импорт (.dchub, AES-256-GCM, выборочный по воркспейсам, wiki с корректной перепривязкой ID, AI-чаты, настройки приложения), публичный экспорт списка серверов в .md (без секретов, поле «Хостинг» `consoles.hosting`), быстрые команды консоли (кнопки под терминалом, JSON-колонка `consoles.quick_commands`, едут в шифрованном экспорте вместе с деревом; счётчики `runCount`/`savedChars` увеличивает команда `record_quick_command_run`, оценка сэкономленного времени — `src/lib/quickCommandStats.ts`; группы — поле `group`, боксы под терминалом, `src/lib/quickCommandGroups.ts`; параметры — `??` в тексте команды, окно ввода с предпросмотром `dialogs/QuickCommandParamsDialog.tsx`, разбор и сэкономленные символы — `src/lib/quickCommandParams.ts`, последние значения — настройка `quickCommands.paramValues`), глобальные быстрые команды для всех консолей (настройка `quickCommands.global`, стандартный набор и счётчики — `src/lib/globalQuickCommands.ts`; панель под терминалом по кнопке ⚡ в заголовке, `ui.showGlobalQuick`; таблица по группам — «Настройки → Быстрые команды», `GlobalQuickCommandsTab.tsx`; форма общая с командами консоли — `dialogs/QuickCommandEditor.tsx`), тренажёр слепой печати в отдельном окне (порт TapType: тест скорости на командах терминала/коде/английском, уроки, метрики в статистике), перетаскивание в дереве (порядок воркспейсов/проектов/консолей, проект в другой воркспейс, консоль в другой проект), системный трей, один экземпляр приложения (`tauri-plugin-single-instance`), автозапуск, 18 тем, 5 языков локализации, шифрование БД (SQLCipher) — всё реализовано.

### Чеклист добавления новой Tauri-команды

1. Объявить функцию с `#[tauri::command]` в `src-tauri/src/commands.rs`
2. Добавить вспомогательную функцию в `src-tauri/src/db.rs` (если нужна БД)
3. Зарегистрировать в `src-tauri/src/lib.rs` → `invoke_handler![]`
4. Добавить TypeScript-обёртку в `src/lib/tauriCommands.ts`

### Файловая структура (ключевые файлы)

```
src/                              — Frontend (TypeScript + React)
  App.tsx                         — корневой компонент, горячие клавиши
  stores/appStore.ts              — Zustand store
  hooks/                          — useEscape, useListNavigation
  lib/
    tree.ts                       — чистые функции над деревом: поиск консоли/проекта, плоский список, поиск по дереву
    tauriCommands.ts              — ВСЕ invoke()-вызовы (единственное место)
    themes.ts                     — 18 тем UI + xterm-палитры + цвета водяного знака
    i18n.ts                       — локализация (i18next)
    aiProviders.ts                — OpenAI + Anthropic, стриминг SSE
    serversMarkdown.ts            — публичный Markdown-отчёт по серверам (ПКМ воркспейса/проекта)
    appInfo.ts                    — версия, ссылки на сайт и GitHub, openExternal
    sshAudit.ts                   — аудит SSH-ключей и консолей для окна «SSH-ключи»
    sshVault.ts                   — ключи хранилища приложения: ключ консоли, строка аудита, текст ошибки
    typing/                       — тренажёр печати: движки, паки TapType, команды режима terminal, звук, рекорды
  components/
    Layout.tsx                    — 4 панели + resizable-сплиттеры
    TreePanel.tsx                 — дерево + поиск + Export/Import кнопки
    TerminalPanel.tsx             — xterm.js + PTY + danger-баннер + SSH
    WikiPanel.tsx                 — TipTap + теги + FTS5-поиск
    AiPanel.tsx                   — AI-чат, сессии, стриминг, позиции right/bottom
    SettingsDialog.tsx            — 4 вкладки настроек
    ExportDialog.tsx / ImportDialog.tsx
    CommandPalette.tsx, ContextMenu.tsx, Toast.tsx
    AboutDialog.tsx               — «О программе» (меню macOS + Настройки → Интерфейс)
    SshKeysDialog.tsx             — «SSH-ключи»: инвентаризация и аудит (кнопка с ключом в заголовке)
    typing/                       — окно тренажёра печати (кнопка ⌨ в заголовке): TypingWindow, PracticeView, DojoView
    dialogs/                      — Create/Edit диалоги
  types/index.ts                  — TypeScript-интерфейсы (зеркало Rust-структур)
  locales/ru.json en.json zh.json fr.json kk.json
  styles/globals.css              — CSS-переменные тем

src-tauri/src/                    — Backend (Rust)
  main.rs                         — точка входа десктопа: вызывает lib::run()
  lib.rs                          — сборка приложения: модули, плагины, регистрация ~60 команд
  app_shell.rs                    — трей, меню приложения macOS, закрытие окна, подтверждение выхода, окно тренажёра печати
  ai_local.rs                     — локальный AI-движок (Claude Code CLI подпроцессом)
  security.rs                     — пароль на вход (Argon2id-хеш)
  commands.rs                     — #[tauri::command] функции + Rust-структуры
  db.rs                           — SQLite CRUD через rusqlite (SQLCipher)
  pty_manager.rs                  — PTY-сессии (portable-pty), SSH passphrase/password
  export.rs                       — экспорт/импорт .dchub (AES-256-GCM)
  ssh_keys.rs                     — SSH-ключи: скан, ~/.ssh/config, агент, права, создание ключа
  ssh_vault.rs                    — хранилище SSH-ключей в БД: импорт, удаление, сохранение в файл, ключ для запуска

src-tauri/
  build.rs                        — встраивает DB_ENCRYPTION_KEY в бинарник
  tauri.conf.json                 — конфигурация Tauri (CSP: api.openai.com, api.anthropic.com)
  Cargo.toml                      — rusqlite (bundled-sqlcipher), portable-pty, aes-gcm, pbkdf2, ...
  .env / .env.example             — DB_ENCRYPTION_KEY (в .gitignore)
```

### Горячие клавиши

- `Cmd/Ctrl+B` — показать/скрыть панель дерева
- `Cmd/Ctrl+\` — показать/скрыть wiki-панель
- `Cmd/Ctrl+I` — показать/скрыть AI-панель
- `Cmd/Ctrl+P` — CommandPalette (поиск по дереву)
- `Cmd/Ctrl+,` — окно настроек (Settings)
- `F2` — переименовать выбранный узел