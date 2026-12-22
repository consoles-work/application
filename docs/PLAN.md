# DevConsole Hub — План разработки

> Последнее обновление: 2026-12-22 (Этап 69 — громкость щелчков клавиш; Этап 68 — звук клавиш во всём приложении; Этап 67 — вкладки настроек на одном месте; Этап 66 — звук в AppImage; Этап 65 — опрос уведомлений каждые 30 минут; Этап 64 — звук клавиш в терминале, как в тренажёре печати; Этап 63 — кнопки панелей и инструментов в заголовке окна слева; Этап 62 — уведомления с сайта: «колокольчик» с историей, правило первого запуска, дата, один язык у заголовка и текста; Этап 61 — версия и кошелёк с сайта в «О программе», основа всплывающих уведомлений; Этап 60 — порог на размер файлов, тест F-STAT-10; Этап 59 — английский язык по умолчанию: без выбранного языка интерфейс, трей и диалог выхода на английском, выбранный в настройках язык остаётся; Этап 58 — автотесты выполнены: 116 Rust + 297 фронт, E2E интерфейса (Playwright, Chromium + WebKit) и настоящего приложения (Linux-контейнер, tauri-driver, sshd), CI; исправлены поиск wiki, экранирование SSH-команды, закрытие вкладки терминала, одинаковые id вкладок/тостов; исправлены поиск wiki (спецсимволы, устаревший индекс) и экранирование SSH-команды; P1, E2E, P2 — TODO; Этап 57 — тренажёр слепой печати: порт TapType в отдельном окне по кнопке ⌨, режим terminal с настоящими командами, уроки LEARN, метрики в статистике; Этап 56 — параметры `??` в быстрых командах: окно ввода с предпросмотром, запоминание значений; Этап 55 — сайт со статьями, каталогом страниц и CMS: стек Grav 2, сайт собран локально в отдельном репозитории `devconsole-hub-site`, деплой подготовлен; Этап 54.1 — переименование ключа хранилища в окне «SSH-ключи»; Этап 54 — SSH-ключи в зашифрованной базе приложения: импорт из файла, отдельный ssh-agent на сессию, ключ через одноразовый FIFO, раздел в `.dchub`; Этап 53 — пароль SSH и passphrase больше не пишутся во временный файл: askpass-скрипт без секрета, секрет в env процесса ssh своей консоли, остатки старых версий в /tmp удаляются при старте; Этап 52 — SSH-консоль с ключом входит только этим ключом: `IdentitiesOnly=yes`, ключи из ssh-agent больше не подменяют ключ консоли; Этап 51 — масштаб интерфейса S / M / L / XL в «Настройки → Интерфейс»; Этап 50 — меню вкладок терминала по ПКМ: закрыть вкладку, другие, все; Этап 49 — ответы AI-чата рендерятся как Markdown, блоки кода с кнопкой «Копировать»; Этап 48 — текст ответов AI-чата можно выделять и копировать; Этап 47 — цвет текста в wiki: палитра из 7 цветов в тулбаре, свои оттенки для тёмных и светлых тем; Этап 46 — порядок воркспейсов, проектов и консолей перетаскиванием, перенос проекта в другой воркспейс; Этап 45 — глобальные быстрые команды отдельным разделом экспорта/импорта `.dchub`, при импорте без дублей; Этап 44 — глобальные быстрые команды: панель под терминалом по кнопке ⚡, вкладка «Быстрые команды» в настройках с таблицей по группам и стандартным набором из 27 команд; Этап 43 — предпросмотр темы при наведении в настройках; Этап 42 — новая иконка приложения из `icon2.png`; Этап 41 — сайт consoles.work: новые возможности, новый дизайн, 5 языков, светлая тема, удалена PHP-версия; Этап 40 — клики мышью в терминале (htop, mc) доходят до программы: X10-отчёты мыши через `onBinary`; Этап 39 — чёрный экран при запуске: падение wiki на TipTap 3, ErrorBoundary; Этап 38 — дерево больше не открывается полностью раскрытым после рефакторинга; Этап 37 — группы быстрых команд, крупнее кнопки под терминалом; Этап 36 — исправлены уязвимости по Trivy: TipTap 3, prosemirror-view, rand/serde_with, сборщик Linux на Node 24; Этап 35 — скилл `trivy-scan` для проверки зависимостей на уязвимости; Этап 34 — рефакторинг всего кода по `readable-flow`, исправлены snake_case-поля дерева, автосохранение wiki, пометка «опасно»; Этап 33 — скилл `readable-flow` для приведения кода Rust + TS в порядок; Этап 32 — перестановка вкладок терминала перетаскиванием; Этап 31 — кликабельные ссылки в терминале, wiki, AI-чате и заметке консоли; Этап 30 — недавние консоли в левой панели; Этап 29 — сброс цвета, протёкшего из прерванной программы; Этап 28 — раздел «SSH-ключи»: инвентаризация и аудит; Этап 27 — постоянная подпись dev-сборки на macOS; Этап 26 — ссылка на сайт, «О программе», версионирование, версия 0.2.0; Этап 25 — крестик закрытия на всех вкладках терминала; Этап 24 — окно из трея по запуску из «Программ»/Dock на macOS; Этап 23 — настройки воркспейса и проекта, убраны VS Code/Finder; Этап 22 — вкладки в диалоге консоли, хостинг-комбобокс, иконка и цвет консоли; Этап 21 — статистика использования; Этап 20.3 — счётчик запусков быстрых команд и сэкономленное время; Этап 19 — ключ БД из пароля, запланирован)

---

## Этап 1: Рабочий терминал — ВЫПОЛНЕН

### 1.1 db.rs: PRAGMA foreign_keys — ВЫПОЛНЕНО
### 1.2 lib.rs + main.rs: AppHandle глобально — ВЫПОЛНЕНО
### 1.3 pty_manager.rs: реальный PTY — ВЫПОЛНЕНО
- portable-pty: spawn/write/resize/kill
- фоновый поток с emit "pty-output"
- автоопределение шелла по ОС
- исправлен запуск команд с пробелами (ssh и т.д.) через `sh -c`
### 1.4 TerminalPanel.tsx: xterm.js — ВЫПОЛНЕНО
- Terminal + FitAddon, ResizeObserver
- подписка на pty-output, ввод через writeToPty
- startup commands, корректный lifecycle (скрыть/показать, не пересоздавать)
### Дополнительно
- Capabilities: core:event listen/unlisten/emit
- CSS xterm.js подключён

---

## Этап 2: Дерево проектов — ВЫПОЛНЕН

### 2.1 Загрузка данных из SQLite — ВЫПОЛНЕНО
- App.tsx: loadAllWorkspaces() вместо демо-данных
### 2.2 Toast-уведомления — ВЫПОЛНЕНО
- Toast.tsx: success/error/info, 3 сек автоисчезновение
- showToast/removeToast в Zustand store
### 2.3 Контекстное меню — ВЫПОЛНЕНО
- ContextMenu.tsx: портал в body, позиция по клику, Escape/клик вне
- Workspace: добавить проект, переименовать, удалить
- Project: добавить консоль, дублировать, переименовать, удалить (в этапе 23 убраны «Открыть в VS Code/Finder», «Переименовать» заменён на «Настройки...»)
- Console: запустить, настройки подключения, дублировать, переименовать, удалить («Переименовать» убран в этапе 23 — имя меняется в настройках, F2)
- Подтверждение удаления через нативный ask() для всех типов узлов
### 2.4 Диалоги создания — ВЫПОЛНЕНО
- CreateWorkspaceDialog: имя, emoji, цвет
- CreateProjectDialog: имя, Browse (plugin-dialog), shell, emoji, цвет
- CreateConsoleDialog: имя, тип подключения, SSH-поля, startup команды
### 2.5 Inline rename — ВЫПОЛНЕНО
- F2 или двойной клик → input в строке дерева
- Enter = сохранить через Rust + store, Escape = отмена
### 2.6 Новые Rust-команды — ВЫПОЛНЕНО
- update_project, update_console, update_console_config в commands.rs + db.rs
- tauri-plugin-dialog подключён в Rust и capabilities
### 2.7 UX-улучшения дерева — ВЫПОЛНЕНО
- Иконки раскрытия: ChevronRight/ChevronDown
- Клик по строке workspace/project раскрывает/сворачивает (не только по иконке)
- SSH badge (синий) для SSH-консолей
### 2.8 Пометка "Опасный узел" — ВЫПОЛНЕНО
- Поля is_danger + danger_label в projects и consoles (SQLite + Rust)
- Красный badge ⚠ PRODUCTION в дереве
- Контекстное меню: "Пометить как опасный..." / "Снять пометку"

### Остаток Этапа 2
- Drag-and-drop (перетаскивание) — реализовано в Этапе 13.3

---

## Этап 3: Wiki — TipTap редактор — ВЫПОЛНЕН

### 3.1 Подключить TipTap в WikiPanel.tsx — ВЫПОЛНЕНО
- TipTap с StarterKit, CodeBlockLowlight, Placeholder, TaskList, TaskItem
- Контент сохраняется как TipTap JSON
### 3.2 WikiToolbar.tsx — ВЫПОЛНЕНО
- H1/H2/H3, Bold/Italic/Code, BulletList/OrderedList/TaskList, CodeBlock, HR, Undo/Redo
- Иконки из lucide-react
### 3.3 Контекстная привязка к дереву — ВЫПОЛНЕНО
- selectedNode=null → global wiki (parentType="global", parentId="global")
- selectedNode=workspace/project/console → привязка к узлу
- Список страниц (выпадающий), переключение, кнопка "Новая страница"
### 3.4 Автосохранение — ВЫПОЛНЕНО
- debounce 1000ms → saveWikiPage() → Rust upsert
- Сохранение при размонтировании компонента
- Исправлен баг camelCase/snake_case: WikiPage поля теперь parentType/parentId/createdAt/updatedAt
- Исправлен stale closure в TipTap onUpdate (activePageRef)
### 3.5 Теги — ВЫПОЛНЕНО
- Ввод через Enter/запятую, пилюли с удалением
- Сохраняются в WikiPage.tags
### 3.6 Блоки кода — кнопки действий — ОТЛОЖЕНО
- Требует TipTap NodeView (Post-MVP)

---

## Этап 4: Поиск и навигация — ВЫПОЛНЕН

### 4.1 CommandPalette.tsx (Cmd+P) — ВЫПОЛНЕНО
- Модал по центру, fuzzy-поиск (подстрока) по именам узлов
- Результаты с типом (WS/PRJ/CON), иконкой, danger-badge
- Клавиши: Escape закрыть, стрелки навигация, Enter перейти
- Открытие сессии при выборе консоли

### 4.2 Поиск по дереву в TreePanel — ВЫПОЛНЕНО
- Иконка 🔍 в header TreePanel открывает поле ввода
- Поиск по всем узлам (включая свёрнутые), подстрока по имени
- Результаты: имя, тип (WS/PRJ/CON), breadcrumb-путь
- Клик → выбор узла / открытие сессии; Escape → выход

### 4.3 Поиск по wiki в WikiPanel — ВЫПОЛНЕНО
- Иконка 🔍 в header WikiPanel открывает поле ввода
- FTS5 поиск через `searchWiki(query)`, debounce 300ms
- Результаты: заголовок страницы, тип контекста, теги
- Клик → загружает контекст, открывает страницу, закрывает поиск

### 4.4 GlobalSearch.tsx (Cmd+Shift+K) — Post-MVP
- Глобальный модал поиска с preview и подсветкой совпадений

---

## Этап 5: Настройки и UX-polish — ЧАСТИЧНО ВЫПОЛНЕН

### 5.1 Горячие клавиши — ЧАСТИЧНО ВЫПОЛНЕНО
Работают: Cmd+B, Cmd+\, F2, Cmd+P, Cmd+,
Осталось (Post-MVP):
- Cmd+Shift+K → GlobalSearch
- Cmd+T → новая вкладка
- Cmd+W → закрыть активную вкладку
- Cmd+Tab / Cmd+Shift+Tab → переключение вкладок
- Cmd+1..9 → вкладка N
- Delete → удалить выбранный узел

### 5.2 Settings (Cmd+,) — ВЫПОЛНЕНО
- Компонент: `src/components/SettingsDialog.tsx`
- Кнопка "Settings" в titlebar
- Вкладка "Данные": путь к БД, "Показать в Finder", "Скопировать путь", размер, дата создания
- Вкладка "Терминал": шрифт (4 варианта), размер (12–20px), scrollback (1k–50k), курсор
- Вкладка "Интерфейс": выбор темы (10 тем + случайная), заготовка языка
- Настройки сохраняются в SQLite `settings (key, value)`, загружаются при старте

### 5.3 Drag-and-drop — реализовано в Этапе 13.3

### 5.4 UX-улучшения — ВЫПОЛНЕНО
- Подтверждение закрытия вкладки через нативный ask()
- Подтверждение удаления узлов (workspace / project / console) через ask()
- Danger-пометка: баннер + красный градиент в терминале, индикатор в табе
- Danger-пометка при создании проекта/консоли (чекбокс в диалоге)

---

## Этап 16: UX-фиксы — ВЫПОЛНЕН (2026-04-13)

### 16.1 Переподключение консоли — ВЫПОЛНЕНО
- ПКМ на консоли → пункт "Переподключить" (только если сессия открыта)
- Реализация: `reconnectKey` в `TerminalSession` + `reconnectSession()` в Zustand store
- Инкремент `reconnectKey` меняет `key` у `TerminalView` → React пересоздаёт компонент
- PTY старого процесса корректно завершается через cleanup в `useEffect`
- Локализация на 5 языков (ru/en/zh/fr/kk)

### 16.2 Убрать нативное контекстное меню WebKit — ВЫПОЛНЕНО
- При ПКМ на пустом месте показывался нативный пункт "Reload" из WebKit
- Фикс: глобальный `document.addEventListener("contextmenu", e => e.preventDefault())` в `App.tsx`
- Кастомные контекстные меню работают корректно (они уже вызывают `e.preventDefault()` в обработчике)

### 16.3 Терминал не на всю ширину при первом открытии — ВЫПОЛНЕНО
- `fitAddon.fit()` вызывался до того как WebKit вычислял финальные размеры контейнера
- Фикс: дополнительные вызовы `fit()` через 100ms и 400ms после `term.open()`
- Также добавлен повторный `fit()` через 200ms при переключении на активную вкладку

---

## Этап 6: Конфигурация подключения консоли — ВЫПОЛНЕН

### 6.1 Типы подключения — ВЫПОЛНЕНО
- `connection_type`: `"local"` (шелл) или `"ssh"` (удалённый сервер)
- Поля: `ssh_host`, `ssh_port` (default 22), `ssh_user`, `ssh_key_path`, `ssh_extra_args`
- При открытии SSH-консоли PTY автоматически запускает: `ssh [-p port] [-i key] [extra] user@host`

### 6.2 Startup-команды — ВЫПОЛНЕНО
- Поле `startup_cmd` многострочное (textarea)
- Каждая строка = отдельная команда, выполняется последовательно с задержкой 400ms
- Работает и для local, и для SSH

### 6.3 Backend (Rust + SQLite) — ВЫПОЛНЕНО
- Новые колонки в таблице `consoles`: `connection_type`, `ssh_*`
- Автомиграция для существующих БД
- Команда `update_console_config`

### 6.4 Frontend — ВЫПОЛНЕНО
- `CreateConsoleDialog` — переключатель Local/SSH, все SSH-поля, Browse для ключа
- `EditConsoleDialog` — редактирование через контекстное меню "Настройки подключения..."
- SSH badge (синий) в дереве

---

## Этап 7: Клонирование и настройки — ВЫПОЛНЕН

### 7.1 Клонирование консоли — ВЫПОЛНЕНО
- Контекстное меню консоли → "Дублировать консоль"
- Копия с именем `{имя} (copy)`, новый UUID, тот же project
- Копирует все поля: connection_type, SSH-параметры, startup_cmd, is_danger, danger_label
- Backend: `clone_console(id)` → db.rs + commands.rs + main.rs + lib.rs
- Frontend: `onCloneConsole` в ContextMenu, обработчик ищет проект через workspaces (обход camelCase-мисматча)

### 7.2 Клонирование проекта — ВЫПОЛНЕНО
- Контекстное меню проекта → "Дублировать проект"
- Копия с именем `{имя} (copy)` + все консоли с новыми UUID
- Backend: `clone_project(id)` — транзакция: INSERT project + INSERT все consoles
- Frontend: `onCloneProject`, ищет workspace через workspaces

### 7.3 Окно настроек — ВЫПОЛНЕНО (см. 5.2)

### 7.4 Система тем — ВЫПОЛНЕНО
- 10 тем: GitHub Dark, GitHub Light, Dracula, Monokai, Nord, Solarized Dark, Tokyo Night, Catppuccin, One Dark, Gruvbox Dark
- Режим "Случайная" — каждый запуск новая тема из 10
- CSS-переменные на `[data-theme="X"]` — мгновенная смена без перезагрузки
- Tailwind использует CSS-переменные для всех цветов UI
- xterm.js: каждая тема имеет полную 16-цветную ANSI-палитру, применяется при смене темы
- Настройка сохраняется в SQLite, применяется при старте

---

## Этап 8: Локализация — ВЫПОЛНЕН

### 8.1 Выбор библиотеки — ВЫПОЛНЕНО
- `i18next` + `react-i18next`
- Файлы переводов: `src/locales/ru.json`, `src/locales/en.json`
- Конфиг: `src/lib/i18n.ts` (bundled, без HTTP — совместимо с Tauri)

### 8.2 Что переводится — ВЫПОЛНЕНО
- Все UI-строки: кнопки, placeholder-ы, toast-сообщения, заголовки диалогов
- Контекстные меню, тулбары, хинты, пустые состояния
- Компоненты: Layout, TreePanel, ContextMenu, TerminalPanel, WikiPanel, WikiToolbar,
  CommandPalette, SettingsDialog, все диалоги создания/редактирования

### 8.3 Что НЕ переводится — ВЫПОЛНЕНО
- Данные пользователя (имена воркспейсов, консолей, wiki-контент)
- Технические идентификаторы (ssh, local, bash, zsh, Local, SSH)

### 8.4 Переключение языка — ВЫПОЛНЕНО
- Settings → "Интерфейс" → кнопки ru / en / zh / fr / kk
- Сохраняется в `settings` (key: `ui.language`)
- Применяется мгновенно через `i18n.changeLanguage(lang)`
- Загружается из SQLite при старте в App.tsx

---

## Этап 8.5: Баг-фиксы и UX — ВЫПОЛНЕН

### 8.5.1 Исправлен camelCase-мисматч в ConsoleConfig — ВЫПОЛНЕНО
- Rust возвращает поля в camelCase (`startupCmd`, `shellOverride`, `cwdOverride`, `envVars`, `projectId`, `sortOrder`)
- TypeScript-тип `ConsoleConfig` теперь полностью camelCase (исправлено: `startup_cmd` → `startupCmd` и др.)
- `TerminalPanel.tsx`: стартовые команды теперь корректно читаются из `consoleConfig.startupCmd`
- `EditConsoleDialog.tsx`: инициализация `startupCmd` и сохранение через `startupCmd:` вместо `startup_cmd:`

### 8.5.2 Исправлено сохранение icon/color при создании проекта — ВЫПОЛНЕНО
- `create_project` (Rust) принимал только `name/path/default_shell`, игнорировал `icon`/`color` → хардкодил `📁 / #58a6ff`
- Добавлены параметры `icon: String, color: String` в `create_project` (commands.rs)
- Обновлены: `tauriCommands.ts` → `createProject(...)`, `CreateProjectDialog.tsx` → передаёт реальные значения
- Теперь выбранные emoji и цвет сохраняются в БД и не сбрасываются при перезапуске

### 8.5.3 Подтверждение закрытия приложения — ВЫПОЛНЕНО
- При нажатии кнопки закрытия окна показывается нативный диалог: "Are you sure you want to quit?" / "Quit"
- Реализовано **полностью на стороне Rust** в `on_window_event` (`main.rs` + `lib.rs`):
  - `CloseRequested` → `api.prevent_close()` → диалог в отдельном потоке (`std::thread::spawn`)
  - `AtomicBool QUIT_DIALOG_ACTIVE` — предотвращает повторные срабатывания пока диалог открыт
  - При «OK» → `app.exit(0)` завершает процесс напрямую
  - При «Cancel» → флаг сбрасывается, следующее нажатие X снова покажет диалог
- Использует `tauri_plugin_dialog::MessageDialogButtons::OkCancel` + `MessageDialogKind::Warning`
- JS не участвует — исключает цикличность spurious CloseRequested событий на macOS
- Текст на английском (i18n из Rust недоступен)
- *Позже (этап 12) диалог убрали в пользу трея; вернули и расширили на все пути выхода в этапе 20.2.*

---

## Этап 9: Шифрование БД — ВЫПОЛНЕН

### 9.1 SQLCipher — ВЫПОЛНЕНО
- `Cargo.toml`: `bundled` → `bundled-sqlcipher` (AES-256 шифрование всего файла)
- `build.rs`: читает `.env` из корня проекта; встраивает `DB_ENCRYPTION_KEY` в бинарник через `env!()`
- `db.rs`: `PRAGMA key='...'` как первая операция после открытия соединения
- Автомиграция: если найдена plain-text БД → backup + пересоздание зашифрованной

### 9.2 Переменные окружения — ВЫПОЛНЕНО
- `.env` — локальный файл с ключом (в `.gitignore`)
- `.env.example` — шаблон для новых разработчиков
- Для продакшн: `export DB_ENCRYPTION_KEY="$(openssl rand -hex 32)" && npm run tauri build`

---

## Этап 10: AI Ассистент — ПРОТОТИП ВЫПОЛНЕН

### 10.1 Провайдеры AI — ВЫПОЛНЕНО
- `src/lib/aiProviders.ts` — абстракция `AiProvider`: OpenAI + Anthropic
- Стриминг SSE через `fetch()` + `ReadableStream` (без новых Rust-команд)
- CSP в `tauri.conf.json` разрешает `connect-src` для AI-эндпоинтов

### 10.2 AiPanel.tsx — ВЫПОЛНЕНО
- Чат с историей сообщений (только в памяти — для прототипа)
- Стриминг ответа в реальном времени (эффект "печатающего текста")
- Контекст из выделения терминала: блок с превью и кнопкой убрать
- Кнопки позиции Right/Bottom в заголовке (мгновенное переключение)
- Стоп-кнопка для прерывания стриминга (`AbortController`)
- Быстрый выбор провайдера если не настроен

### 10.3 Layout — ВЫПОЛНЕНО
- Позиция "справа": панель между терминалом и wiki, resizable-сплиттер
- Позиция "снизу": панель под терминалом, горизонтальный resizable-сплиттер
- Кнопка AI в title bar с индикатором-точкой при наличии выделения

### 10.4 TerminalPanel — ВЫПОЛНЕНО
- `terminal.onSelectionChange` → `terminalSelection` в Zustand store
- Кнопка `Bot` в баре вкладок: открывает AI панель, индикатор при выделении

### 10.5 Settings → вкладка "Агенты" — ВЫПОЛНЕНО
- Выбор провайдера (OpenAI / Anthropic)
- API-ключ с show/hide
- Выбор модели (кнопки, список зависит от провайдера)
- Позиция панели (Right / Bottom)
- Кнопка "Проверить подключение" → Toast с результатом

### 10.6 Горячая клавиша — ВЫПОЛНЕНО
- `Cmd/Ctrl+I` — toggle AI панели
- Состояние сохраняется в SQLite, восстанавливается при старте

### 10.x Остаток (Post-prototype)
- Drag-and-drop смены позиции панели (мышью)
- Ollama: локальные модели без API-ключа
- Локализация AI-ключей для zh/fr/kk
- OS Keychain для API-ключей (сейчас в зашифрованной SQLite)

---

## Этап 10.7: Чат-сессии AI — ВЫПОЛНЕН

По аналогии с wiki: именованные сессии, которые можно создавать, переключать, переименовывать, удалять. История каждой сессии сохраняется в зашифрованной SQLite.

### Что реализовано

**Backend (Rust + SQLite):**
- Две новые таблицы: `ai_sessions` и `ai_messages` (CASCADE delete)
- 8 Tauri-команд: `create_ai_session`, `load_ai_sessions`, `rename_ai_session`, `delete_ai_session`, `load_ai_messages`, `save_ai_message`, `update_ai_message`, `clear_ai_session`
- Зарегистрированы в обоих `main.rs` и `lib.rs`

**TypeScript:**
- `AiSession`, `AiMessage` интерфейсы в `types/index.ts`
- Полные IPC-обёртки в `tauriCommands.ts`
- Store: `aiSessions[]`, `activeAiSessionId`, `aiStreamingMsgId`, CRUD-экшены
- `App.tsx`: загружает сессии при старте, создаёт дефолтную если список пуст

**UX в AiPanel:**
- Дропдаун сессий по клику на заголовок панели
- Кнопка "+" — новая сессия
- Inline-переименование (иконка карандаша → input → Enter/blur)
- Удаление сессии (последняя — только очищает сообщения, не удаляет)
- При смене сессии — история загружается из SQLite
- Каждое сообщение сохраняется в БД сразу при отправке
- После завершения стриминга — финализация content через `update_ai_message`
- Автозаголовок: первые 40 символов ответа AI становятся именем сессии

### Привязка к контексту (опционально, Post-MVP)

Аналогично wiki: сессии можно привязывать к workspace/project/console.

---

## Этап 10.8: Баг-фиксы AI панели — ВЫПОЛНЕН

### 10.8.1 Убрана дублирующая AI-кнопка из таббара терминала — ВЫПОЛНЕНО
- Кнопка `Bot` в правом углу таббара была избыточной — AI панель уже открывается через кнопку в title bar и через `Cmd+I`
- Оставлен только индикатор-точка (`.accent`) при наличии выделенного текста в терминале — он не занимает места и сигнализирует что есть контекст для AI

### 10.8.2 Подтверждение перед удалением чата — ВЫПОЛНЕНО
- `handleDeleteSession`: добавлен `window.confirm("Удалить чат «...»? ...")` перед удалением сессии
- `handleClearChat`: добавлен `window.confirm(...)` перед очисткой истории текущего чата
- Без подтверждения история удалялась случайным кликом без возможности отмены

### 10.8.3 Потеря текста стриминга при смене позиции панели — ВЫПОЛНЕНО
- **Причина**: при смене позиции right ↔ bottom компонент `AiPanel` ремонтируется; `useEffect([activeAiSessionId])` запускался снова и перезагружал сообщения из БД — а там ответ ассистента ещё был пустым (финализация происходит после окончания стриминга)
- **Решение**: добавлена модульная переменная `_loadedSessionId`. `useEffect` пропускает загрузку если та же сессия уже была загружена (`_loadedSessionId === activeAiSessionId`). Загрузка из БД происходит только при реальной смене сессии, не при ремонте компонента

---

## Этап 10.9: UX-улучшения — ВЫПОЛНЕН

### Иконка типа консоли в дереве — ВЫПОЛНЕНО
- `appStore.ts` `getFlatTree()`: `icon: con.connectionType === "ssh" ? "S" : "L"` вместо `">_"`
- `TreePanel.tsx`: иконка консоли рендерится как цветной бейдж (синий для SSH, серый для Local)
- В поиске по дереву (`allNodes`) иконки обновлены аналогично

### Раздельные API-ключи для AI-провайдеров — ВЫПОЛНЕНО
- Ключи хранятся в SQLite как `ai.apiKey.openai` и `ai.apiKey.anthropic`
- `SettingsDialog.tsx` (AgentsTab): одно поле, значение переключается при смене провайдера
- `AiPanel.tsx`: читает ключ по `ai.apiKey.<provider>`, fallback на `ai.apiKey`

### Сохранение состояния раскрытия дерева — ВЫПОЛНЕНО
- Новая функция `set_node_expanded` в db.rs + команда `set_node_expanded` в commands.rs
- Зарегистрирована в main.rs и lib.rs
- `appStore.ts` `toggleNodeExpanded` вызывает `persistNodeExpanded` при каждом переключении

### SSH passphrase — сохранение и автоподстановка — ВЫПОЛНЕНО
- Новая колонка `ssh_passphrase` в таблице `consoles` (automigration)
- Поля passphrase в `CreateConsoleDialog` и `EditConsoleDialog` (маска + show/hide)
- `pty_manager.rs`: `add_key_to_agent()` — SSH_ASKPASS trick для автодобавления ключа в ssh-agent без ввода пароля вручную

---

---

## Этап 10.10: Светлые темы + UX-fix — ВЫПОЛНЕН

### Светлые темы — ВЫПОЛНЕНО
- `themes.ts`: `Solarized Light`, `Catppuccin Latte`, `One Light` с полными xterm-палитрами
- `globals.css`: CSS-переменные для каждой новой темы
- Итого тем: 13 (10 тёмных + 3 светлых)

### UX-фиксы консолей в дереве — ВЫПОЛНЕНО
- `TreePanel.tsx`: убран буквенный badge S/L; SSH-badge перенесён **перед** именем; emoji-иконка у консолей скрыта
- Структура строки консоли: `ssh` (badge) → имя → `⚠ LABEL`

### Сохранение ширины панели дерева — ВЫПОЛНЕНО
- Дефолтная ширина увеличена 250 → 280px
- `Layout.tsx`: при mouseup после ресайза сохраняет `ui.treePanelWidth` в SQLite
- `App.tsx`: восстанавливает ширину из настроек при старте

---

## Этап 10.11: Экспорт/импорт (.dchub) — ВЫПОЛНЕН

### Цели
Возможность сделать резервную копию данных в портативный зашифрованный файл и восстановить их на другой машине.

### Что реализовано

**Rust — новый модуль `export.rs`:**
- Бинарный формат `.dchub`: magic `DCHUB1` (6 байт) + flags (1 байт) + salt (32 байта) + nonce (12 байт) + len (4 байта) + AES-256-GCM ciphertext
- Шифрование: всегда через внутренний app-секрет; опциональный пользовательский пароль добавляет второй слой (PBKDF2-HMAC-SHA256, 100 000 итераций)
- Валидация при импорте: поле `"_verify": "dchub-v1-ok"` в JSON-payload; неверный пароль → ошибка аутентификации GCM
- Функции: `build_export_payload`, `encrypt_export`, `decrypt_export`, `parse_preview`, `apply_import`

**Rust — три новые Tauri-команды:**
- `export_data(file_path, include_tree, include_wiki, include_ai, user_password)` — собирает данные, шифрует, пишет файл
- `preview_import(file_path, user_password)` → `ImportPreview` — расшифровывает, возвращает статистику без изменения БД
- `apply_import(file_path, user_password, include_*, mode)` — применяет импорт (merge / replace)

**Rust — новые функции в `db.rs`:**
- `load_all_wiki_pages()` — все wiki-страницы без фильтрации
- `delete_all_workspaces/wiki_pages/ai_sessions()` — для режима replace
- `get_workspace_names()` — HashSet имён для определения конфликтов

**Cargo.toml — новые зависимости:**
- `aes-gcm = "0.10"`, `pbkdf2 = "0.12"`, `sha2 = "0.10"`, `hmac = "0.12"`, `rand = "0.8"`

**Frontend:**
- `tauriCommands.ts`: обёртки `exportData`, `previewImport`, `applyImport` + интерфейс `ImportPreview`
- `ExportDialog.tsx`: чекбоксы (дерево обязательно, wiki/AI опционально), поле пароля (show/hide)
- `ImportDialog.tsx`: 3-шаговый UI — выбор файла → ввод пароля (если защищён) → превью со статистикой + опции режима + чекбоксы что импортировать
- `TreePanel.tsx`: кнопки Upload (↑ экспорт) и Download (↓ импорт) в header рядом с поиском

### Логика при импорте конфликтов
- Режим **merge**: при совпадении имени workspace добавляет суффикс `(import)`; всем записям назначаются новые UUID
- Режим **replace**: удаляет выбранные данные из БД, затем вставляет из файла
- Wiki, привязанная к конкретным workspace/project/console: **игнорируется** при импорте (ID сменились); импортируются только `parent_type = "global"` страницы ← **исправлено в Этапе 15**

---

## Этап 10.12: UX SSH + локализация экспорт/импорт — ВЫПОЛНЕН

### SSH: пароль сервера + passphrase по условию — ВЫПОЛНЕНО

**Проблема:** в форме SSH отсутствовало поле пароля для аутентификации на сервере (password-based SSH); поле passphrase показывалось всегда, хотя актуально только при наличии ключа.

**Backend:**
- `db.rs`: новая колонка `ssh_password TEXT NOT NULL DEFAULT ''` в `consoles` (automigration)
- `commands.rs`: поле `ssh_password: String` добавлено в `ConsoleConfig`; параметры обновлены в `create_console`, `update_console_config`, `spawn_pty`
- `db.rs`: все запросы (SELECT / INSERT / UPDATE / clone) обновлены
- `pty_manager.rs`: новая логика — если `ssh_password` задан, создаётся временный `SSH_ASKPASS`-скрипт `/tmp/.devconsole_pw_<pid>`, SSH получает переменные `SSH_ASKPASS_REQUIRE=force` и `DISPLAY=dummy`; ключ/passphrase и пароль сервера — независимые пути

**Frontend:**
- `types/index.ts`: `sshPassword: string` в `ConsoleConfig`
- `tauriCommands.ts`: `sshPassword` добавлен во все 3 вызова (`createConsole`, `updateConsoleConfig`, `spawnPty`)
- `CreateConsoleDialog` + `EditConsoleDialog`: новое поле "SSH пароль" (show/hide) видно всегда в SSH-секции; поле "Пароль к ключу" (passphrase) — только когда поле ключа непустое

### SSH по умолчанию в форме — ВЫПОЛНЕНО
- `CreateConsoleDialog`: дефолтный тип изменён `"local"` → `"ssh"`
- В обоих диалогах кнопки переключатора переставлены: `["ssh", "local"]` (SSH — первая кнопка)

### Универсальный текст danger-баннера — ВЫПОЛНЕНО
- `TerminalPanel.tsx`: компонент `DangerWarning` теперь принимает `label: string` и вставляет его в текст
- Вместо "это продакшн-окружение" → "Помечен как «LABEL»" — показывает саму метку пользователя
- Обновлено в 5 локалях: `terminalPanel.dangerWarning` теперь с интерполяцией `{{label}}`

### Локализация ExportDialog и ImportDialog — ВЫПОЛНЕНО
- `ExportDialog.tsx`: полностью переведён на `useTranslation`; убраны все хардкоженные русские строки
- `ImportDialog.tsx`: аналогично; строка ошибки неверного пароля теперь через `t("import.wrongPassword")`
- Новые секции `"export"` и `"import"` добавлены во все 5 локалей: `ru.json`, `en.json`, `zh.json`, `fr.json`, `kk.json`
- Также добавлены недостающие ключи `agentsShowKey`/`agentsHideKey` в `zh.json`, `fr.json`, `kk.json`
- Ключи `sshPassword`, `sshPasswordNote`, `sshPasswordPlaceholder` добавлены в диалоговые секции всех 5 локалей

---

## Этап 15: Исправления экспорта/импорта + настройки в экспорте — ВЫПОЛНЕН

### 15.1 Исправлен импорт wiki-страниц — ВЫПОЛНЕНО

**Проблема:** при импорте дерева всем workspace/project/console назначались новые UUID (чтобы избежать коллизий с существующими записями), но wiki-страницы с `parent_type != "global"` содержали старые `parent_id` — ссылки на не существующие записи. Поэтому они молча отбрасывались, и импортировались только глобальные страницы.

**Исправление в `export.rs` → `apply_import()`:**
- Во время импорта дерева строится `HashMap<String, String>` — маппинг `old_id → new_id` для всех workspace, project и console
- Wiki-страницы с `parent_type = "global"` — импортируются как раньше
- Wiki-страницы с `parent_type = workspace|project|console` + `include_tree = true`: `parent_id` ищется в маппинге → заменяется новым ID → страница сохраняется; если родитель не найден в маппинге — страница пропускается
- Wiki-страницы + `include_tree = false`: сохраняются с оригинальным `parent_id` (работает при merge в ту же БД)

### 15.2 Проверен импорт AI-чатов — ПОДТВЕРЖДЕНО

Код в `apply_import()` корректно:
- Назначает новый UUID каждой сессии
- Назначает новый UUID каждому сообщению
- Связывает сообщения через новый `session_id`
- Вызывает `create_ai_session` + `save_ai_message` — штатные db-функции

### 15.3 Экспорт/импорт настроек — ВЫПОЛНЕНО

**`export.rs`:**
- `ExportPayload`: новое поле `settings: HashMap<String, String>` (с `#[serde(default)]` — обратная совместимость со старыми файлами)
- `ImportPreview`: новое поле `settings_count: usize`
- `build_export_payload(include_settings: bool)`: если `true` — собирает все настройки через `db::get_all_settings()`
- `apply_import(include_settings: bool)`: если `true` и payload не пустой — применяет каждый key-value через `db::set_setting_value()`

**`commands.rs`:**
- `export_data` + `apply_import` — новый параметр `include_settings: bool`

**TypeScript:**
- `ImportPreview`: добавлено `settingsCount: number`
- `exportData()`: новый параметр `includeSettings: boolean`
- `applyImport()`: новый параметр `includeSettings: boolean`

**Frontend:**
- `ExportDialog.tsx`: чекбокс «Настройки приложения» (по умолчанию выключен)
- `ImportDialog.tsx`: строка статистики «Настроек: N» (только если файл содержит настройки); чекбокс «Применить настройки из файла» (только если файл содержит настройки)

**Локализация:** ключи `export.includeSettings`, `import.statsSettings`, `import.includeSettings` во все 5 локалей

---

## Этап 11: Post-MVP

- GlobalSearch (Cmd+Shift+K) — FTS5 по wiki с подсветкой
- Горячие клавиши: Cmd+T/W/Tab/1-9/Delete
- Сплит-терминал (Ctrl+Shift+H / V)
- Broadcast-режим (ввод одновременно в несколько консолей)
- Snippets / быстрые команды с параметрами (быстрые команды без параметров — этап 20.1)
- Интеграции: Git (текущая ветка), Docker (статус)
- Wiki: блоки кода с кнопками "Копировать" и "Вставить в терминал" (TipTap NodeView)
- AI панель: drag-and-drop смены позиции (мышью)
- AI панель: Ollama (локальные модели без API-ключа)
- AI панель: привязка сессий к контексту дерева (workspace/project/console)
- OS Keychain для API-ключей

---

## Этап 12: Системная интеграция macOS — ВЫПОЛНЕН (12.1, 12.2; 12.3 пропущен)

---

### 12.1 Автозапуск при входе в систему — ВЫПОЛНЕНО

**Цель:** галочка в Settings → Интерфейс — "Запускать при входе в систему".

**Реализация:**

1. **Rust — плагин** `tauri-plugin-autostart` (официальный Tauri v2 плагин):
  - `Cargo.toml`: добавить `tauri-plugin-autostart`
  - `main.rs` / `lib.rs`: `.plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))`
  - Плагин создаёт `~/Library/LaunchAgents/com.devconsole-hub.plist` при включении и удаляет при отключении

2. **Rust — две команды** в `commands.rs`:
  - `enable_autostart(app: AppHandle)` — вызывает `AutostartManager::enable()`
  - `disable_autostart(app: AppHandle)` — вызывает `AutostartManager::disable()`
  - `get_autostart_status(app: AppHandle) → bool` — текущее состояние
  - Зарегистрировать в `main.rs` и `lib.rs`

3. **SQLite** — настройка `ui.autostart` (key-value в таблице `settings`)

4. **Frontend:**
  - `tauriCommands.ts`: обёртки `enableAutostart`, `disableAutostart`, `getAutostartStatus`
  - `SettingsDialog.tsx` (вкладка "Интерфейс"): чекбокс "Запускать при входе в систему"
  - При смене чекбокса — сразу вызов команды (без кнопки "Сохранить")
  - `App.tsx`: при старте читает статус из плагина (не из SQLite — источник истины сам LaunchAgent)

5. **Локализация**: ключ `autostart` во все 5 локалей

---

### 12.2 Сворачивание в системный трей — ВЫПОЛНЕНО

**Цель:** по умолчанию крестик сворачивает приложение в трей, а не закрывает; из трея можно открыть или завершить.

**Реализация:**

1. **Rust — плагин** `tauri-plugin-tray` (встроен в Tauri v2, включить capability):
  - `tauri.conf.json` → capabilities: добавить `tray-icon:default`
  - `main.rs` / `lib.rs`: создать `TrayIconBuilder` с иконкой (`icon.png`) и контекстным меню

2. **Контекстное меню трея** (Rust, в `main.rs`):
   ```rust
   let menu = Menu::with_items(app, &[
       &MenuItem::new(app, "Открыть DevConsole Hub", true, None::<&str>),
       &PredefinedMenuItem::separator(app),
       &MenuItem::new(app, "Выход", true, None::<&str>),
   ]);
   ```
  - Клик по иконке трея → `app.get_webview_window("main").show() + set_focus()`
  - "Выход" → `app.exit(0)`

3. **Изменение CloseRequested** (сейчас показывает диалог — этап 8.5.3):
  - Убрать `AtomicBool QUIT_DIALOG_ACTIVE` и диалог подтверждения из `CloseRequested`
  - Новая логика: `CloseRequested` → `api.prevent_close()` → `window.hide()`
  - Завершение только через меню трея ("Выход") или `app.exit(0)`
  - **Опция в Settings**: "При закрытии окна" — переключатель "Свернуть в трей" / "Завершить программу"
  - Настройка `ui.closeToTray` в SQLite (bool, default `true`)
  - В `CloseRequested`: читать настройку и либо `hide()`, либо `app.exit(0)`

4. **Frontend (Settings → Интерфейс)**:
  - Переключатель "При закрытии окна" с двумя вариантами
  - `tauriCommands.ts`: команды не нужны — настройка пишется в SQLite как обычный `set_setting`
  - При запуске из трея (macOS): приложение стартует скрыто — обработать `app_ready` событие

5. **Локализация**: ключи `closeBehavior`, `closeToTray`, `closeAndQuit` в 5 локалей

**Важно для macOS:** при `window.hide()` приложение пропадает из Cmd+Tab (dock), это нормальное поведение для трей-приложений. Если нужно остаться в Dock при скрытии — использовать `NSApp.setActivationPolicy(.accessory)` через Rust FFI (опционально).

---

### 12.3 Подпись и нотаризация macOS (Code Signing + Notarization)

**Цель:** убрать диалог "Приложение от неизвестного разработчика" при первом запуске. Нужен Apple Developer сертификат (уже есть).

**Реализация:**

1. **Конфигурация `tauri.conf.json`**:
   ```json
   "bundle": {
     "macOS": {
       "signingIdentity": "Developer ID Application: <ИМЯ> (<TEAM_ID>)",
       "entitlements": "entitlements.plist",
       "hardenedRuntime": true
     }
   }
   ```

2. **`entitlements.plist`** (создать в корне `src-tauri/`):
   ```xml
   <key>com.apple.security.cs.allow-jit</key><true/>
   <key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/>
   <key>com.apple.security.cs.disable-library-validation</key><true/>
   ```
   Эти права нужны для WebView (WKWebView) в Hardened Runtime.

3. **Нотаризация** — через `notarytool` (Apple ID + App-specific password или API-ключ):
   ```bash
   xcrun notarytool submit devconsole-hub.dmg \
     --apple-id "<APPLE_ID>" \
     --password "<APP_SPECIFIC_PASSWORD>" \
     --team-id "<TEAM_ID>" \
     --wait
   xcrun stapler staple devconsole-hub.dmg
   ```
   Tauri v2 делает это **автоматически** при наличии переменных окружения:
   ```bash
   export APPLE_SIGNING_IDENTITY="Developer ID Application: ..."
   export APPLE_ID="..."
   export APPLE_PASSWORD="..."   # App-specific password из appleid.apple.com
   export APPLE_TEAM_ID="..."
   npm run tauri build
   ```

4. **GitHub Actions** (`.github/workflows/build.yml`) — добавить secrets:
  - `APPLE_CERTIFICATE` (base64 от `.p12` файла сертификата)
  - `APPLE_CERTIFICATE_PASSWORD`
  - `APPLE_SIGNING_IDENTITY`
  - `APPLE_ID`
  - `APPLE_PASSWORD`
  - `APPLE_TEAM_ID`
  - В workflow: шаг импорта сертификата в macOS Keychain перед `npm run tauri build`

5. **Локальная сборка** — один раз прописать переменные в `.env` (не коммитить) или в `.zshrc`:
   ```bash
   export APPLE_SIGNING_IDENTITY="Developer ID Application: Rocky ... (XXXXXXXXXX)"
   export APPLE_ID="..."
   export APPLE_PASSWORD="..."
   export APPLE_TEAM_ID="XXXXXXXXXX"
   ```

6. **Проверка подписи** после сборки:
   ```bash
   codesign --verify --deep --strict --verbose=2 "src-tauri/target/release/bundle/macos/DevConsole Hub.app"
   spctl --assess --type execute "src-tauri/target/release/bundle/macos/DevConsole Hub.app"
   ```

**Результат:** первый запуск без диалога Gatekeeper, установка из DMG работает штатно как у App Store-приложений.

---

## Этап 13: Улучшения экспорта и редактирование danger-метки — ВЫПОЛНЕН

---

### 13.1 Выборочный экспорт по воркспейсам — ВЫПОЛНЕНО

**Цель:** в диалоге экспорта можно выбрать конкретные воркспейсы (а не "всё дерево целиком").

**Текущее состояние:** `export_data(filePath, includeTree, includeWiki, includeAi, userPassword)` — флаг `includeTree` включает/исключает дерево целиком. Выбора по воркспейсам нет.

**Реализация:**

1. **Rust — `export_data` в `commands.rs` + `export.rs`:**
    - Новый параметр: `workspace_ids: Option<Vec<String>>` (если `None` или пустой → экспортировать все)
    - `build_export_payload()` в `export.rs`: принимает фильтр workspace_ids, при сборке дерева фильтрует `workspaces` по списку; wiki/AI фильтруется автоматически (только страницы/сессии, привязанные к выбранным workspace+project+console)
    - Зарегистрировать обновлённую команду в `main.rs` и `lib.rs`

2. **TypeScript — `tauriCommands.ts`:**
    - `exportData(..., workspaceIds?: string[])` — добавить опциональный параметр

3. **Frontend — `ExportDialog.tsx`:**
    - Когда `includeTree = true`, показать список воркспейсов из store с чекбоксами (получить через `useAppStore().workspaces`)
    - По умолчанию все чекбоксы отмечены (= поведение как сейчас)
    - Если сняты все → кнопка экспорта заблокирована
    - Если все отмечены → передавать `workspaceIds = undefined` (бэкенд включит всё)
    - Иначе → передавать список отмеченных ID

4. **Локализация:** ключ `export.selectWorkspaces` и `export.allWorkspaces` в 5 локалей

---

### 13.2 Danger-метка: перенос в настройки подключения, удаление из контекстного меню — ВЫПОЛНЕНО

**Проблема:** `EditConsoleDialog` не содержит danger-полей — если при создании допустил ошибку в метке, исправить её нельзя (только снять через контекстное меню и выставить заново через `window.prompt`).

**Решение:** добавить danger-секцию в `EditConsoleDialog` (идентично `CreateConsoleDialog`) и убрать пункт "Пометить/Снять пометку" из контекстного меню — управление меткой полностью переходит в диалог настроек.

**Файлы:**
- `src/components/dialogs/EditConsoleDialog.tsx` — добавить danger-поля
- `src/components/ContextMenu.tsx` — убрать `onToggleDanger` пункт для console
- `src/components/TreePanel.tsx` — убрать `handleToggleDanger` и его передачу в ContextMenu

**Реализация:**

1. **`EditConsoleDialog.tsx`:**
    - Инициализировать state из `ConsoleConfig`: `const [isDanger, setIsDanger] = useState(config.isDanger ?? false)` и `const [dangerLabel, setDangerLabel] = useState(config.dangerLabel || "PRODUCTION")`
    - В форме — тот же блок что в `CreateConsoleDialog` (чекбокс + поле ввода метки при `isDanger = true`)
    - При сохранении: после `updateConsoleConfig(...)` вызвать `setNodeDanger(id, "console", isDanger, finalLabel)` и обновить store

2. **`ContextMenu.tsx`:**
    - Убрать `onToggleDanger` из `ContextMenuProps` и из `buildMenuItems()` для console и project
    - Убрать `import { setNodeDanger }` если он больше нигде не используется в этом файле

3. **`TreePanel.tsx`:**
    - Убрать `handleToggleDanger`, его передачу в `ContextMenu`
    - Убрать `import { setNodeDanger }` если остался только там

4. **Проект** (project-уровень): там тоже есть danger-пометка, но нет диалога редактирования — оставить пункт контекстного меню для проекта как есть (через `window.prompt`), пока не появится `EditProjectDialog`

---

### 13.3 Drag-and-drop консолей между проектами — ВЫПОЛНЕНО

**Цель:** перетащить консоль из одного проекта в другой мышью прямо в дереве.

**Реализация:**

1. **Rust** — команда `move_console(id, target_project_id)` → `UPDATE consoles SET project_id = ?`. Зарегистрирована в `main.rs` и `lib.rs`.

2. **TypeScript** — `moveConsole(id, targetProjectId)` в `tauriCommands.ts`.

3. **Store** — `moveConsoleToProject(consoleId, targetProjectId)` в `appStore.ts`: удаляет консоль из старого проекта, вставляет в новый.

4. **Frontend — `TreePanel.tsx` — mouse-event DnD** (HTML5 DnD API не работает в Tauri WebKit):
    - `onMouseDown` на строках консолей запускает трекер через `window.addEventListener("mousemove"/"mouseup")`
    - Drag активируется после сдвига ≥ 6px (порог, чтобы отличить клик от тащения)
    - Порталовый ghost-элемент следует за курсором, показывает имя консоли и имя проекта-цели
    - Hit-test цели по `getBoundingClientRect` строк с `data-nodetype="project"`
    - Проект-цель подсвечивается (`ring-accent + bg-accent/5`) во время перетаскивания
    - При отпускании — нативный диалог подтверждения (`ask()`), затем `moveConsole` + `moveConsoleToProject`

5. **Ключевой баг:** `draggingConsoleRef.current` обнулялся до вызова дроп-хендлера → хендлер получал `null` и выходил без действия. Исправлено: сначала вызов хендлера, потом очистка ref.

6. **Локализация:** ключи `moveConfirm`, `moveConfirmTitle`, `toastConsoleMoved`, `toastMoveError` во все 5 локалей.

---

## Следующий порядок работы

```
Этап 19   Безопасность: ключ БД из пароля пользователя + исправление ограничений (см. ниже)
Post-MVP  Горячие клавиши: Delete (удалить выбранный узел)
Post-MVP  AI панель: drag-and-drop смены позиции (11.E — НЕ ДЕЛАЕМ)
Post-MVP  Wiki: блоки кода с кнопками (TipTap NodeView)
Post-MVP  OS Keychain для API-ключей
Post-MVP  Сплит-терминал, Broadcast-режим, Snippets
Post-MVP  macOS Code Signing + Notarization (§12.3)
```

**MVP + AI (OpenAI/Anthropic/Ollama) + GlobalSearch + горячие клавиши вкладок + локализация трея + экспорт/импорт + системная интеграция macOS — всё завершено.**

---

## Этап 11 — Детали реализации незавершённых пунктов

### 11.A Локализация вкладки "Агенты" (zh / fr / kk) — ВЫПОЛНЕНО

**Проблема:** ключи `agentsProvider`, `agentsApiKey`, `agentsModel`, `agentsPanelPosition`, `agentsTestConnection`, `agentsTestSuccess`, `agentsTestError` присутствуют в `ru.json` и `en.json`, но отсутствуют в `zh.json`, `fr.json`, `kk.json` → i18next использует fallback на ключ.

**Файлы:** `src/locales/zh.json`, `src/locales/fr.json`, `src/locales/kk.json`

**Реализация:** скопировать блок `agents*` из `en.json`, перевести значения. Никаких изменений в Rust или TypeScript не требуется. Это чисто текстовая правка трёх файлов.

---

### 11.B GlobalSearch (Cmd+Shift+K) — ВЫПОЛНЕНО

**Цель:** глобальный модал поиска по всем wiki-страницам с подсветкой совпадений в фрагменте контента.

**Backend (уже есть):** FTS5 через `search_wiki(query: String)` возвращает `Vec<WikiSearchResult>` с `title`, `parent_type`, `parent_id`, `snippet`. Новых Rust-команд не нужно.

**Frontend — новый компонент `src/components/GlobalSearch.tsx`:**
1. Модал поверх всего (portal в `document.body`), открывается по `Cmd+Shift+K` в `App.tsx`
2. Input с debounce 300ms → `searchWiki(query)` → список результатов
3. Каждый результат: заголовок страницы, breadcrumb (parentType / parentId), фрагмент контента со `<mark>`-подсветкой из SQLite FTS5 snippet
4. Клик на результат: закрыть модал, выбрать соответствующий узел в дереве, открыть wiki-страницу
5. Навигация стрелками + Enter, Escape — закрыть

**App.tsx:** добавить хоткей `Cmd+Shift+K` аналогично Cmd+P; состояние `showGlobalSearch` в Zustand store.

**Локализация:** ключ `globalSearch`, `globalSearchPlaceholder`, `globalSearchEmpty` в 5 локалях.

---

### 11.C Горячие клавиши для вкладок терминала — ВЫПОЛНЕНО

Все клавиши работают в `TerminalPanel.tsx` через `useEffect` на `keydown` (или в `App.tsx`).

| Комбинация | Действие | Реализация |
|-----------|----------|------------|
| `Cmd+T` | Открыть новую вкладку для выбранной консоли | Найти активную консоль или первую доступную → `openSession()` |
| `Cmd+W` | Закрыть активную вкладку | `closeSession(activeSessionId)` — уже есть в store |
| `Cmd+Tab` | Следующая вкладка | `setActiveSession(sessions[(idx+1) % len].id)` |
| `Cmd+Shift+Tab` | Предыдущая вкладка | `setActiveSession(sessions[(idx-1+len) % len].id)` |
| `Cmd+1..9` | Вкладка N | `setActiveSession(sessions[N-1]?.id)` если существует |
| `Delete` | Удалить выбранный узел дерева | Вызвать ту же логику что в ContextMenu (с подтверждением) |

**Важно:** `Cmd+T` и `Cmd+W` перехватываются WebView до JS — нужно добавить их в `tauri.conf.json` → `app.windows[0].shortcuts` (Tauri v2) или обрабатывать через `preventDefault` в глобальном keydown при фокусе внутри приложения.

---

### 11.D AI панель: Ollama — ВЫПОЛНЕНО

**Цель:** поддержка локальных моделей через Ollama API (localhost:11434) без API-ключа.

**`src/lib/aiProviders.ts`:**
1. Добавить провайдер `"ollama"` в тип `AiProvider`
2. Эндпоинт: `http://localhost:11434/v1/chat/completions` (Ollama поддерживает OpenAI-совместимый API)
3. Заголовок `Authorization` не нужен (или пустой)
4. Список моделей — динамический: `GET http://localhost:11434/api/tags` → `{ models: [{ name }] }`

**`SettingsDialog.tsx` (AgentsTab):**
- Добавить кнопку "Ollama" к переключателю провайдеров
- При выборе Ollama: поле API-ключа скрыто; вместо хардкоженного списка моделей — fetch к localhost + выпадающий список
- Кнопка "Проверить подключение" → `GET localhost:11434/api/tags` → success если ответил

**`tauri.conf.json`:** `connect-src` уже содержит `localhost:11434` (добавлено при реализации AI-прототипа).

**Локализация:** ключи `agentsOllamaNote`, `agentsOllamaNoModels`, `agentsOllamaFetchError` в 5 локалях.

---

### 11.E AI панель: drag-and-drop смены позиции — TODO (низкий приоритет) - пока не делаем

Аналогично DnD консолей в дереве — mouse-event подход (HTML5 DnD не работает в Tauri WebKit).

Реализация: захват за заголовок AI-панели → при перетаскивании определять позицию относительно терминала → если курсор в нижней половине экрана → `aiPanelPosition = "bottom"`, иначе `"right"`. Визуальный ghost с подсветкой зоны.

---

## Этап 14: Локализация системного трея — ВЫПОЛНЕНО

### Проблема

Надписи в меню системного трея (`"Открыть Consoles.work"` и `"Выход"`) захардкожены в `main.rs` на русском языке (`src-tauri/src/main.rs:55-57`). Они не меняются при переключении языка в Settings → Интерфейс, хотя механизм локализации (i18next + SQLite `ui.language`) уже реализован на фронтенде.

Проблема в том, что трей создаётся Rust-кодом, который не имеет доступа к i18next. Решение — читать язык из SQLite в Rust и использовать статическую таблицу переводов.

### Механизм

- Язык хранится в SQLite: ключ `ui.language` (значения: `"ru"`, `"en"`, `"zh"`, `"fr"`, `"kk"`).
- `db.rs` уже имеет функцию `get_setting(key)` → `Option<String>`.
- При запуске: прочитать язык из БД → создать меню с правильными надписями.
- При смене языка пользователем: фронтенд вызывает новую Tauri-команду `update_tray_language(lang)` → Rust пересоздаёт меню трея.

### Реализация

**Шаг 1 — Функция переводов в `main.rs`**

```rust
fn tray_labels(lang: &str) -> (&'static str, &'static str) {
    // Возвращает (show_label, quit_label)
    match lang {
        "en" => ("Open Consoles.work", "Quit"),
        "zh" => ("打开 Consoles.work", "退出"),
        "fr" => ("Ouvrir Consoles.work", "Quitter"),
        "kk" => ("Consoles.work ашу", "Шығу"),
        _    => ("Открыть Consoles.work", "Выход"), // ru + fallback
    }
}
```

**Шаг 2 — Инициализация при старте (`main.rs` → `setup()`)**

```rust
// После db::init():
let lang = db::get_setting("ui.language").unwrap_or_else(|| "ru".to_string());
let (show_label, quit_label) = tray_labels(&lang);
let show_item = MenuItem::with_id(app, "show", show_label, true, None::<&str>)?;
let quit_item = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
```

Вместо нынешних строк 55-57 с хардкоженным русским текстом.

**Шаг 3 — Хранение `TrayIcon` для обновления**

`TrayIconBuilder::build(app)?` возвращает `TrayIcon`. Сохранить его в глобальном `OnceLock`:

```rust
static TRAY_ICON: OnceLock<tauri::tray::TrayIcon> = OnceLock::new();

// В setup():
let tray = TrayIconBuilder::new()
    .icon(...)
    .menu(&menu)
    // ... обработчики ...
    .build(app)?;
TRAY_ICON.set(tray).ok();
```

**Шаг 4 — Новая функция `rebuild_tray_menu` в `main.rs`**

```rust
pub fn rebuild_tray_menu(app: &tauri::AppHandle, lang: &str) {
    if let Some(tray) = TRAY_ICON.get() {
        let (show_label, quit_label) = tray_labels(lang);
        if let (Ok(show_item), Ok(sep), Ok(quit_item)) = (
            MenuItem::with_id(app, "show", show_label, true, None::<&str>),
            PredefinedMenuItem::separator(app),
            MenuItem::with_id(app, "quit", quit_label, true, None::<&str>),
        ) {
            if let Ok(menu) = Menu::with_items(app, &[&show_item, &sep, &quit_item]) {
                let _ = tray.set_menu(Some(menu));
            }
        }
    }
}
```

**Шаг 5 — Новая Tauri-команда `update_tray_language` в `commands.rs`**

```rust
#[tauri::command]
pub fn update_tray_language(app: tauri::AppHandle, lang: String) -> Result<(), String> {
    crate::rebuild_tray_menu(&app, &lang);
    Ok(())
}
```

Зарегистрировать в `main.rs` → `invoke_handler![]` и в `lib.rs` → `invoke_handler![]`.

**Шаг 6 — TypeScript-обёртка в `tauriCommands.ts`**

```ts
export async function updateTrayLanguage(lang: string): Promise<void> {
    await invoke("update_tray_language", { lang });
}
```

**Шаг 7 — Вызов при смене языка в `SettingsDialog.tsx`**

Найти место где вызывается `i18n.changeLanguage(lang)` и `setSetting("ui.language", lang)` — добавить после них:

```ts
await updateTrayLanguage(lang);
```

### Нюанс: `TrayIcon` и `Send + Sync`

`OnceLock<TrayIcon>` работает только если `TrayIcon: Send + Sync`. В Tauri v2 `TrayIcon` реализует оба трейта. Если компилятор выдаст ошибку — обернуть в `Mutex` и снять блокировку при обновлении.

### Альтернативный подход (проще, без глобального стейта)

Вместо хранения `TrayIcon` — использовать `app.tray_by_id("default")` если в `TrayIconBuilder` задан явный ID:

```rust
TrayIconBuilder::new().id("main_tray").icon(...).build(app)?;
// ...
// В команде:
if let Some(tray) = app.tray_by_id("main_tray") {
    let _ = tray.set_menu(Some(new_menu));
}
```

Это чище: не нужен глобальный `OnceLock`, `AppHandle` уже есть в команде.

### Файлы, которые нужно изменить

| Файл | Изменение |
|------|-----------|
| `src-tauri/src/main.rs` | `tray_labels()`, `rebuild_tray_menu()`, явный ID трея `"main_tray"`, использовать язык из БД при инициализации |
| `src-tauri/src/commands.rs` | Новая команда `update_tray_language` |
| `src-tauri/src/main.rs` | Зарегистрировать команду в `invoke_handler![]` |
| `src-tauri/src/lib.rs` | Зарегистрировать команду в `invoke_handler![]` |
| `src/lib/tauriCommands.ts` | Обёртка `updateTrayLanguage(lang)` |
| `src/components/SettingsDialog.tsx` | Вызов `updateTrayLanguage(lang)` при смене языка |

---

## Этап 18: Пароль на вход — ВЫПОЛНЕН (2026-10-03)

- `src-tauri/src/security.rs` — Argon2id-хеш (крейт `argon2 0.5`) в `settings` под ключом `security.passwordHash`; `is_set` / `verify` / `set_password` (смена и снятие — только с верным текущим паролем)
- Команды `is_password_set`, `verify_password`, `set_password` (зарегистрированы в `main.rs` и `lib.rs`)
- Ключи `security.*` закрыты: `get_all_settings` их не отдаёт (а значит, и экспорт), `set_setting` их не пишет, `apply_import` их пропускает
- `src/components/LockScreen.tsx` — полноэкранный экран блокировки, фон — анимированный «терминальный» вывод на canvas в цветах темы
- `App.tsx` — гейт: пока пароль не введён, `MainApp` не монтируется и данные из БД не загружаются (тема и язык применяются заранее)
- `SettingsDialog.tsx` — вкладка «Безопасность»; локализация `security.*` на 5 языков
- **Автоблокировка по бездействию:** настройка `ui.autoLockMinutes` (0 — выкл; пресеты 1/5/10/15/30/60 + произвольное число до 1440). `App.tsx` ловит `mousemove`/`mousedown`/`keydown`/`wheel`/`touchstart` в capture-фазе, сравнивает метку последней активности с порогом раз в 10 с и при `focus`/`visibilitychange` (после сна и возврата из трея). При срабатывании `MainApp` не размонтируется (иначе оборвутся PTY) — `LockScreen` ложится оверлеем `z-[10000]`, интерфейс под ним получает `inert`, а `stopPropagation` в `onKeyDown` оверлея не пускает клавиши к глобальным хоткеям

Известные ограничения — README, раздел «Безопасность и известные ограничения». Их исправление — этап 19.

---

## Этап 20: Быстрые команды + подтверждение выхода — ВЫПОЛНЕН (2026-10-12)

### 20.1 Быстрые команды консоли — ВЫПОЛНЕНО

- У каждой консоли свой список кнопок: подпись, команда (может быть многострочной), необязательное описание
- **Хранение:** JSON-колонка `consoles.quick_commands` (`TEXT NOT NULL DEFAULT '[]'`, миграция через `ALTER TABLE ... .ok()`); Rust-тип `QuickCommand`, поле `ConsoleConfig.quick_commands` с `#[serde(default)]`
- Команда `set_console_quick_commands(id, commands)` — заменяет список целиком (зарегистрирована в `main.rs` и `lib.rs`), обёртка `setConsoleQuickCommands` в `tauriCommands.ts`
- `db.rs`: общие `CONSOLE_COLUMNS` / `console_from_row` / `write_console` вместо четырёх копий INSERT/SELECT консоли (загрузка, сохранение, клон консоли, клон проекта)
- **Экспорт/импорт `.dchub`:** команды едут вместе с деревом автоматически (часть `ConsoleConfig`); старые файлы импортируются без них. Публичный `.md`-экспорт серверов их не включает
- Клонирование консоли/проекта копирует команды
- **UI:**
  - ПКМ по консоли в дереве → «⚡ Быстрые команды...» → `dialogs/QuickCommandsDialog.tsx`: список, добавить / редактировать / удалить (с подтверждением) / порядок стрелками; при пустом списке сразу форма добавления
  - Панель `QuickCommandsBar` под терминалом (`TerminalPanel.tsx`) — показывается, только если команды есть. Клик — команда в PTY (`\n` → `\r`, в конце Enter), ПКМ по кнопке — редактирование, ⚙ — весь список. Подсказка: описание + команда
  - Подтверждение перед запуском — только у команд с галочкой «Показывать предупреждение» (`QuickCommand.confirm`, по умолчанию выключена; не зависит от `isDanger` консоли). Такие команды помечены ⚠ в списке и в подсказке
  - На кнопке иконка ▶ (Play). Необязательный цвет `QuickCommand.color` — палитра из 6 цветов в `src/lib/quickCommandColors.ts` (полупрозрачный фон + рамка); красный — для опасных команд. В форме — выбор цвета и превью кнопки, в списке — цветная точка
  - Своя подсказка `QuickCommandHint` при наведении (подпись, описание, команда): нативный `title` в WebKit у Tauri показывается ненадёжно
- Локализация `quickCommands.*` + `contextMenu.quickCommands` на 5 языков

### 20.2 Подтверждение выхода — ВЫПОЛНЕНО

- `commands.rs` → `confirm_quit(app)`: единая точка для всех путей выхода — пункт «Выход» в трее, закрытие окна при `ui.closeToTray = false`, Cmd+Q
- Нативный диалог `tauri_plugin_dialog` (`OkCancelCustom`, `Warning`), текст на языке из `ui.language` (5 языков, `quit_dialog_labels`); окно перед показом достаётся из трея, диалог привязан к нему
- `QUIT_DIALOG_ACTIVE` снова используется — не даёт открыть второй диалог
- **Cmd+Q на macOS:** штатный `PredefinedMenuItem::quit` из меню по умолчанию вызывает `terminate:` в обход приложения (tao 0.34 не шлёт `ExitRequested`). `install_app_menu()` берёт `Menu::default`, заменяет последний пункт подменю приложения своим `app_quit` с `CmdOrCtrl+Q`; обработчик — `app.on_menu_event`. Надпись обновляется в `update_tray_language`
- Ограничение: «Завершить» из контекстного меню иконки в Dock по-прежнему закрывает приложение без вопроса (тот же `terminate:`)

### 20.3 Счётчик запусков быстрых команд и сэкономленное время — ВЫПОЛНЕНО (2026-10-13)

- Поля `QuickCommand.run_count` / `saved_chars` (`#[serde(default)]`) — хранятся в той же колонке `consoles.quick_commands`, миграция не нужна; едут в `.dchub`, старые записи читаются с нулями
- Команда `record_quick_command_run(console_id, command_id)` → обновлённая `QuickCommand` (зарегистрирована в `main.rs` и `lib.rs`, обёртка `recordQuickCommandRun`). `db.rs`: read-modify-write под общим локом БД; `+1` запуск, `+ (символов в команде + 1 за Enter)`
- `TerminalPanel.tsx` → `runQuickCommand`: после отправки в PTY пишет запуск, результат кладёт в store
- Оценка времени — `src/lib/quickCommandStats.ts`: `символы ÷ TYPING_CHARS_PER_MINUTE` (200 симв/мин ≈ 40 слов/мин), формат «≈ N сек / мин / ч мин». Намеренно грубо
- Символы копятся в момент запуска: правка текста команды не пересчитывает уже накопленное
- **UI:** в подсказке над кнопкой и в списке `QuickCommandsDialog` — «Запусков: N · сэкономлено ≈ X» (или «Ещё не запускалась»); внизу списка итог по консоли + строка с формулой
- Локализация `quickCommands.stats*` / `saved*` на 5 языков

---

## Этап 21: Статистика использования — ВЫПОЛНЕНО (2026-10-15)

**Цель:** в конце дня открыть окно и увидеть, сколько работал, сколько сэкономили быстрые команды, сколько набрано руками и в каком проекте ушло больше всего времени — за сегодня / 7 дней / 30 дней.

- [x] **БД:** таблица `usage_stats (day, hour, console_id, project_id, metric, value)`, PK `(day, hour, console_id, metric)`; запись — upsert `value = value + excluded.value`. `console_id = ''` — метрики уровня приложения; `project_id` — проект консоли на момент записи (время остаётся за проектом, даже если консоль перенесли/удалили). Без FK. Строки старше 31 дня удаляются при старте (`db::init`) и при каждом чтении (`prune_usage_stats`)
- [x] **Команды** (в `main.rs` и `lib.rs`, обёртки в `tauriCommands.ts`): `record_usage_stats(entries)` — пакет одной транзакцией, мусор (день не `YYYY-MM-DD`, час вне 0..23, value ≤ 0) отбрасывается; `get_usage_stats(since_day)`; `clear_usage_stats`. Структура `UsageStat` в `commands.rs`
- [x] **Трекер** `src/lib/usageStats.ts`: приращения копятся в памяти, сброс в БД раз в 30 с и при скрытии окна (дробные секунды докапливаются). Метрики `METRICS`: `app_open_sec` (окно видно), `active_sec` (окно в фокусе и ввод/мышь не реже раза в 5 мин), `console_sec` (активное время на вкладке консоли → диаграмма по проектам), `typed_chars` / `pasted_chars` / `enter_keys` (разбор `term.onData`: одна клавиша — набор, bracketed paste или несколько символов разом — вставка, ESC-последовательности не считаются), `output_chars`, `sessions_opened` (включая переподключения), `qc_runs` / `qc_saved_chars` (та же формула, что `record_quick_command_run`), `ai_messages`, `wiki_edits` (одно debounce-сохранение). Тик 5 с, разрыв > 30 с (сон, трей) не засчитывается
- [x] Подключение: `TerminalPanel` (ввод, вывод, сессии, быстрые команды), `AiPanel.handleSend`, `WikiPanel.scheduleSave`; `App.tsx` — старт трекера, `setUsageEnabled` после загрузки настроек, `setUsagePaused` под экраном блокировки
- [x] **Окно** `StatsDialog.tsx` (кнопка 📊 в заголовке, `Layout.onOpenStats`): периоды Сегодня / 7 / 30 дней (данные читаются один раз за 30 дней, перед чтением — `flushUsage`); 6 плиток (активное время + окно открыто; сэкономлено быстрыми командами + доля от всего ввода; набрано / вставлено; команд руками; сессии + вывод; AI + wiki); кольцевая диаграмма по проектам (SVG, наведение — подпись в центре, клик по сегменту/легенде — фильтр таблицы консолей), до 7 проектов + «Другие»; столбики активного времени по часам/дням с подсказкой; таблица консолей (время, набрано, быстрые команды). Цвет проекта закреплён по месячному рейтингу — не меняется при смене периода. Палитра — категориальная, отдельные ступени для тёмных тем, проверена валидатором
- [x] **Настройка** `stats.enabled` (по умолчанию вкл.) на вкладке «Интерфейс» + кнопка «Очистить статистику» (и в окне статистики). Выключено — кнопки в заголовке нет, трекер ничего не пишет; уже собранное не удаляется
- [x] Локализация `stats.*`, `settings.statsEnabled` / `statsNote` на 5 языков

**Ограничения:** статистика не попадает в экспорт `.dchub`; при выходе теряется не больше ~30 с несброшенных данных; «активная работа» — эвристика (фокус + ввод за 5 мин), время без открытой консоли в диаграмму проектов не входит.

---

## Этап 22: Диалог консоли — вкладки, хостинг-комбобокс, иконка и цвет — ВЫПОЛНЕНО (2026-10-15)

**Цель:** окно создания/редактирования консоли помещается без прокрутки до «Сохранить»; хостинг выбирается из уже введённых; консоли в дереве различимы.

- [x] **Общая форма** `src/components/dialogs/ConsoleForm.tsx` (`ConsoleFormValues`, `consoleFormValues(con?)`) — `CreateConsoleDialog` / `EditConsoleDialog` стали тонкими обёртками с `onSubmit`. Попутно Create тоже закрывается по Escape; подписи danger-блока унифицированы
- [x] **Вкладки** `src/components/UnderlineTabs.tsx`: равные вкладки во всю ширину, серая базовая линия, полоска `bg-accent` переезжает под активную (transition `left` 300 мс); точка у вкладки, где есть заполненные поля. Раскладка: Основное (имя, тип, SSH + копирование подключения) / Запуск (стартовые команды, доп. аргументы SSH) / Описание (хостинг, заметка) / Оформление (превью строки дерева, иконка, цвет, метка продакшн). Диалог 460×min(600px, 90vh): шапка и кнопки закреплены, прокручивается только содержимое. Ошибка валидации (нет имени / SSH-хоста) переключает на «Основное»
- [x] **Хостинг — комбобокс** `src/components/SuggestInput.tsx`: значения из всех консолей store, без дублей с точностью до регистра (первое написание), по алфавиту, справа — сколько консолей используют. При фокусе — весь список, при наборе — фильтр по подстроке; ↑/↓, Enter подставляет (форму не отправляет), Escape закрывает только список. Своё значение вписывается как раньше
- [x] **Иконка и цвет:** колонки `consoles.icon`, `consoles.color` (`TEXT NOT NULL DEFAULT ''`, миграция `ALTER TABLE`), поля `ConsoleConfig.icon/color` (`#[serde(default)]` — старые `.dchub` импортируются, новые несут оформление), параметры `create_console` / `update_console_config` и обёртки в `tauriCommands.ts`. Набор `src/lib/consoleIcons.tsx` (29 иконок, в БД — ключ, не имя компонента); пусто — авто: SSH → Server, local → Terminal. Цвет — палитра `quickCommandColors.ts`, расширена бирюзовым и розовым (доступны и быстрым командам). Показ: дерево (вместо пустого места перед именем) и вкладки терминала; без цвета иконка приглушённая
- [x] Локализация `dialogs.tab*`, `hostingPickHint`, `lookPreview`, `consoleIcon*`, `consoleColor`, `quickCommands.colors.cyan/pink` на 5 языков

- [x] **Доработка по отзыву:** тип подключения SSH/Local — тем же `UnderlineTabs`; у рамки SSH-полей убран заголовок «SSH параметры» (сама рамка осталась); высота диалога — по содержимому (`max-h-[92vh]`, у области вкладок `min-h-[470px]` — ровно «Основное» с SSH, чтобы окно не прыгало при переключении; поле пароля к ключу увеличивает окно). У локальной консоли на «Основном» только имя и тип — это не поломка: стартовые команды, хостинг и заметка переехали на свои вкладки; добавлена подсказка `dialogs.localHint` со ссылкой на «Запуск»
- [x] **Поля всех вкладок — в рамках, как SSH на «Основном»** (`boxCls`, поля внутри — `boxInputCls` моноширинные / `boxTextCls` обычные): Запуск — одна рамка; Описание — одна рамка; Оформление — превью отдельно, иконка + цвет в одной рамке, «продакшн» в своей
- [x] Подписи полей в форме консоли (и в `CopyConnectionButton`) — `text-text-primary` вместо `text-text-muted` (серый плохо читался на светлых темах); подсказки остались приглушёнными
- [x] **Бейдж `ssh` в дереве заменён плашкой иконки** `ConsoleIconTile` (`consoleIcons.tsx`): квадрат 24px, иконка 16px (во вкладках терминала — 14px), фон/рамка подкрашены цветом консоли (без цвета — нейтральные). Тип подключения различается иконкой «авто» (сервер / терминал) и подсказкой на плашке (`SSH · user@host` / `Local`). Во вкладках терминала — по-прежнему простая иконка
- [x] **Окно приложения запоминает размер и положение:** `tauri-plugin-window-state` (в `main.rs` и `lib.rs`), флаги — все, кроме `VISIBLE` (иначе окно, спрятанное в трей, стартовало бы невидимым). Состояние сохраняется при выходе; первый запуск — 1400×900 из `tauri.conf.json`
- [x] **Обновлён Tauri** (плагин требует новее): `tauri` 2.10.3 → 2.12.4, `tauri-build` 2.7.3, плагины dialog 2.8.3 / shell 2.5.0 / autostart 2.7.0 / single-instance 2.5.4; JS — `@tauri-apps/api` 2.12.4, `cli` 2.12.3, `plugin-dialog` 2.8.3, `plugin-shell` 2.5.0 (версии Rust и JS совпадают)

**Ограничения:** в `CommandPalette` / глобальном поиске иконка консоли пока не показывается; проверено `tsc` + `cargo check` + `npm run build`, в живом приложении — нет.

---

## Этап 23: Редактирование воркспейса и проекта, чистка меню проекта — ВЫПОЛНЕНО (2026-10-15)

**Цель:** иконку и цвет воркспейса (1-й уровень) и проекта (2-й уровень) можно поменять после создания — как у консолей; из меню проекта убраны нерабочие пункты.

- [x] **Пункт «Настройки...»** (⚙) в контекстном меню воркспейса и проекта, рядом с «Переименовать». Открывает те же `CreateWorkspaceDialog` / `CreateProjectDialog` в режиме редактирования (необязательный проп `workspace` / `project`): заголовок «Настройки workspace/проекта», кнопка «Сохранить». Проект — имя, путь, шелл, иконка, цвет, метка опасности; воркспейс — имя, иконка, цвет. Бэкенд не менялся: используются существующие `update_workspace` / `update_project` (раньше вызывались только при переименовании) и `set_node_danger` (только если флаг/метка изменились). Store обновляется через `updateWorkspace` / `updateProject`
- [x] Если текущая иконка не входит в набор (импорт, старые данные) — она показывается первой, чтобы не потерялась при сохранении. Оба диалога (и в режиме создания) теперь закрываются по Escape
- [x] **Удалены «Открыть в VS Code» / «Открыть в Finder»** из меню проекта вместе с обработчиками и импортом `plugin-shell` в `ContextMenu.tsx`; ключи `contextMenu.openInVSCode/openInFinder/toastOpeningVSCode/toastOpenError` убраны из локалей
- [x] **По отзыву:** пункт «Переименовать» у воркспейса и проекта убран из меню — дублировал «Настройки...» (имя меняется там). Затем убран и у консоли (дублировал «Настройки подключения»). Пункт «Переименовать» больше нет ни на одном уровне: проп `onRename` у `ContextMenu` и ключ `contextMenu.rename` удалены. Inline-переименование по F2 / двойному клику осталось
- [x] **Больше иконок:** проект — 12 → 27 (три полных ряда по 9: + 🖥️ 💻 ☁️ 🐳 🐧 🍎 🛒 💳 📦 🚀 🔥 🛡️ 📡 🎮 📝), воркспейс — 12 → 21 (три полных ряда по 7: + 🏢 🏠 🧩 🌍 ⭐ 💎 🧠 🎓 🌱). Число подобрано под ширину диалогов (`w-96` / `w-80`, кнопка 32px + gap 4px), чтобы последний ряд был заполнен
- [x] Локализация `contextMenu.settings`, `dialogs.editWorkspace/editProject`, `dialogs.toastWorkspaceUpdated/toastProjectUpdated` на 5 языков

**Ограничения:** проверено `tsc` + `npm run build`, в живом приложении — нет.

---

## Этап 24: Окно из трея по запуску из «Программ» / Dock (macOS) — ВЫПОЛНЕНО (2026-10-17)

**Проблема:** если окно спрятано в трей, повторный запуск приложения через иконку в «Программах», Launchpad или Dock окно не показывает — приходится открывать через трей.

**Причина:** на macOS повторный запуск уже работающего приложения не создаёт второй процесс — LaunchServices активирует существующий и шлёт ему `applicationShouldHandleReopen` (в Tauri — `RunEvent::Reopen`). Колбэк `tauri-plugin-single-instance` в этом случае не вызывается, а `Reopen` не обрабатывался.

- [x] `main.rs` и `lib.rs`: `.run(ctx)` заменён на `.build(ctx)` + `.run(|app, event| ...)`; на `RunEvent::Reopen` (под `#[cfg(target_os = "macos")]`) окно `main` разворачивается, показывается и получает фокус — так же, как в колбэке single-instance и в меню трея
- [x] `cargo check` — без ошибок и предупреждений

**Ограничения:** в живом приложении не проверено (нужен `npm run tauri dev` / сборка). Срабатывает и на клик по иконке в Dock, если приложение там видно.

---

## Этап 25: Крестик закрытия на всех вкладках терминала — ВЫПОЛНЕНО (2026-10-17)

**Проблема:** при нескольких открытых вкладках крестик «×» виден только у активной.

**Причина:** у кнопки закрытия стоял inline-стиль `opacity: isActive ? 0.6 : 0` — у неактивных вкладок она была полностью прозрачной (но кликабельной). Показ по наведению inline-стилем не сделать.

- [x] `globals.css`: класс `.terminal-tab-close` — у неактивной вкладки `opacity: 0.35`, у активной и при наведении на вкладку `0.7`, при наведении на сам крестик `1`
- [x] `TerminalPanel.tsx`: inline-`opacity` убран у крестика вкладок консолей и подвкладок экземпляров, вместо него класс `terminal-tab-close`
- [x] `tsc --noEmit` — без ошибок

**Ограничения:** в живом приложении не проверено.

---

## Этап 26: Ссылка на сайт, «О программе», фундамент версионирования — ВЫПОЛНЕНО (2026-10-18)

**Задача:** кликабельная ссылка на consoles.work; в «О программе» — сайт и GitHub; перестать жить в вечной 0.1.0.

- [x] `src/lib/appInfo.ts`: `APP_NAME`, `APP_VERSION`, `APP_COMMIT`, `SITE_URL` (https://consoles.work), `GITHUB_URL` (https://github.com/consoles-work/application), `displayUrl`, `openExternal` (plugin-shell, в `npm run dev` — `window.open`)
- [x] `Layout.tsx`: «Consoles.work» в заголовке окна — кнопка-ссылка на сайт
- [x] `AboutDialog.tsx`: иконка, версия + короткий хеш коммита сборки, описание, кнопки «Сайт» и «Исходный код на GitHub», Esc / клик вне закрывают
- [x] Меню приложения macOS: штатный пункт About (`PredefinedMenuItem::about`) заменён на `MenuItem` `app_about` в `install_app_menu` (`commands.rs`); надпись локализована (`about_label`), переключается вместе с языком. `show_about()` показывает окно и шлёт событие `show-about`, `App.tsx` его слушает. Обработчик в `main.rs` и `lib.rs`. Штатная панель оставлена бы без ссылок: muda на macOS отдаёт `credits` простым текстом
- [x] Настройки → Интерфейс: внизу «Consoles.work версия X.Y.Z» и кнопка «О программе»
- [x] Локализация: раздел `about` (title, version, description, site, github) в 5 языках
- [x] Версия в одном месте — `package.json`. `tauri.conf.json`: `"version": "../package.json"`. Vite: `define` → `__APP_VERSION__`, `__APP_COMMIT__` (`git rev-parse --short HEAD`, без git — пусто); типы в `src/vite-env.d.ts`
- [x] `scripts/version.mjs` + `npm run version:check` / `npm run version:bump -- patch|minor|major|X.Y.Z`: синхронизирует `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, переносит «Не выпущено» в `CHANGELOG.md` под новую версию. В git ничего не пишет
- [x] `CHANGELOG.md`: 0.1.0 — всё до введения версий, 0.2.0 — этот этап. Версия поднята до **0.2.0**
- [x] `docs/RULES.md`: раздел «2. Версии» — схема SemVer для 0.x, когда поднимать, запись в CHANGELOG
- [x] `tsc --noEmit`, `cargo check`, `vite build` — без ошибок

**Ограничения:** в живом приложении не проверено. Уведомления macOS «добавлен объект входа» и разрешения TCC привязаны не к версии, а к bundle id (`work.consoles.app`) и подписи кода: без постоянной подписи каждая пересборка для macOS — новое приложение. Решение — подписывать сборки постоянным сертификатом (как `scripts/dev-sign-run.sh` в ultraplan), отдельной задачей.

---

## Этап 27: Постоянная подпись dev-сборки (macOS) — ВЫПОЛНЕНО (2026-10-18)

**Проблема:** macOS (уведомления «добавлен объект входа», разрешения TCC) узнаёт приложение по подписи кода. Dev-бинарник после каждой пересборки подписан заново ad-hoc — для системы это новое приложение.

- [x] Из ultraplan перенесены `scripts/dev-sign-run.sh` и `src-tauri/.cargo/config.toml` (`runner` для `cfg(target_os = "macos")`). `tauri dev` запускает бинарник через `cargo run` → cargo через скрипт → скрипт подписывает `target/debug/consoles-work` и делает `exec`
- [x] Сертификат: `CONSOLES_DEV_SIGN_IDENTITY` (имя или SHA-1) либо первый из `security find-identity -v -p codesigning`; нет сертификата — запуск без подписи с предупреждением. Идентификатор подписи `work.consoles.app.dev` — отдельный от релизного `work.consoles.app`
- [x] Другие бинарники (тесты) проходят через скрипт без подписи
- [x] Проверено: копия бинарника подписана (`Identifier=work.consoles.app.dev`, `TeamIdentifier=48Z969Y7B7`), `cargo test` идёт через runner без ошибок

**Ограничения:** только dev-сборка. Релизная (`npm run tauri build`) по-прежнему без постоянной подписи — это этап 12.3 (`signingIdentity`, hardened runtime, нотаризация). Объекты входа и разрешения, выданные dev-сборке до этого этапа, macOS может спросить ещё один раз — дальше подпись постоянная.

---

## Этап 28: Раздел «SSH-ключи» — инвентаризация и аудит — ВЫПОЛНЕНО (2026-10-19)

**Проблема:** один ключ на все серверы; из интерфейса не видно, какие ключи есть, защищены ли они passphrase, какие консоли каким ключом ходят и где настроены рискованные параметры подключения, исследование — `docs/SSH_KEY_MANAGER_RESEARCH.md`.

**Решение владельца (2026-10-19):** только локальный менеджмент и отображение проблем. На серверы не подключаемся, ничего там не меняем (раскатка и ротация ключей из исследования — не делаем). Поведение подключения консолей не меняем.

- [x] Исследование — `docs/SSH_KEY_MANAGER_RESEARCH.md`

**Источники данных (только чтение, локально):** `~/.ssh/*` (пары ключей), файлы ключей, указанные в консолях и в `IdentityFile` из `~/.ssh/config`, `~/.ssh/config` (+ `Include`), `ssh-add -l`, поля SSH-консолей из БД.

### 28.1 Инвентаризация ключей — ВЫПОЛНЕНО
- [x] `src-tauri/src/ssh_keys.rs`, команда `scan_ssh_keys(extraPaths)` → `SshKeysReport`. Кандидаты: файлы `*.pub` и файлы с заголовком приватного ключа в `~/.ssh` (кроме `config`, `known_hosts*`, `authorized_keys*`, `*-cert.pub`), пути ключей из консолей (передаёт фронт), `IdentityFile` из конфига. Ключ идентифицируется путём к приватному файлу (`x.pub` → `x`)
- [x] Тип, длина, SHA256-отпечаток, комментарий, строка публичного ключа, randomart — свой разбор блоба (`.pub` или публичная часть заголовка `openssh-key-v1`, она не шифруется), SHA-256 через `sha2`. Сверено с `ssh-keygen -l` / `-lv` на ED25519, RSA 3072 с passphrase, ECDSA 384 без `.pub`, RSA 2048 в PEM — совпадает байт в байт
- [x] Passphrase — по заголовку: OpenSSH (шифр в заголовке, `none` = без), PEM (`Proc-Type: 4,ENCRYPTED`), PKCS#8 (`ENCRYPTED PRIVATE KEY`), PuTTY. Без вызова `ssh-keygen` (он падает на ключах с открытыми правами)
- [x] Агент: `ssh-add -l -E sha256` → статус `ok` / `empty` / `unavailable` и отпечатки
- [x] Пара файлов (`privateExists` / `publicExists`), сертификат рядом (`hasCertificate`), права (`mode`), дата изменения, права `~/.ssh`
- [x] Дубликаты по отпечатку; оценка стойкости 0–100 (`keyScore` в `sshAudit.ts`)
- [x] `inspect_ssh_key(path)` — то же для одного файла

### 28.2 Связь ключ ↔ консоли — ВЫПОЛНЕНО
- [x] `src/lib/sshAudit.ts` (`auditSsh(report, workspaces)`, чистые функции). Для консоли: свой ключ (`-i`) + `IdentityFile` всех подходящих `Host` (шаблоны `*` `?` `!`, блок до первого Host — для всех; `Match` не вычисляется); если ни того ни другого — ключи по умолчанию `id_*`, как у ssh
- [x] Для ключа — консоли (свой / config) и отдельно «как ключ по умолчанию», хосты конфига
- [x] Ключ в нескольких воркспейсах; неиспользуемые ключи

### 28.3 Аудит проблем — ВЫПОЛНЕНО
- [x] 24 проверки, у каждой уровень, «почему важно» и «что сделать» (`sshKeys.issue.<code>.title/why/fix`). Критично: файл ключа консоли не найден, прод-консоль (`is_danger` консоли или проекта) на ключе без passphrase или с оценкой < 60, права ключа шире 600, DSA, RSA < 2048, `ForwardAgent` для всех хостов. Внимание: ключ без passphrase, ключ в нескольких воркспейсах, только `.pub` без приватного, вход только по паролю, `-A` / `ForwardAgent`, отключённая проверка ключа хоста (в консоли и в конфиге), `IdentityFile` на несуществующий файл, права `~/.ssh`. К сведению: RSA 2048, дубликаты, неиспользуемый ключ, ключ не указан (идёт по умолчанию), лишняя / несохранённая passphrase, больше 5 ключей в агенте
- [x] Проверено на реальном отчёте `~/.ssh` + синтетических консолях (node, бандл `sshAudit.ts` через esbuild)

### 28.4 Окно «SSH-ключи» — ВЫПОЛНЕНО
- [x] `src/components/SshKeysDialog.tsx`, кнопка с иконкой ключа в заголовке (`Layout.onOpenSshKeys`), красная точка — есть критичные проблемы. Индикатор считается при старте (`quickSshAudit()` в `App.tsx` после загрузки дерева) и обновляется при каждом открытии окна
- [x] Плитки: ключей (+ в агенте, состояние агента), без passphrase, проблем, консолей без своего ключа
- [x] Вкладки (`UnderlineTabs`): Проблемы / Ключи (раскрываемые карточки: поля, randomart, где используется, проблемы ключа) / Консоли (хост, фактический ключ и откуда он, флаги) / `~/.ssh/config` (блоки, директивы, `IdentityFile` с отметкой «нет файла», консоли блока)
- [x] Действия: скопировать публичный ключ / отпечаток; «Исправить права» — `fix_ssh_permissions` (600 для приватного ключа, 700 для `~/.ssh`, другие пути не трогает); «Показать в дереве» (раскрывает воркспейс и проект, показывает панель дерева); «Изменить консоль» — `EditConsoleDialog` поверх окна, после закрытия — повторный скан
- [x] **Создать ключ:** `generate_ssh_key(name, comment, passphrase)` — ED25519 через крейт `ssh-key` 0.6 (шифрование AES-256-CTR + bcrypt-pbkdf, как у OpenSSH), файлы создаются `create_new` сразу с правами 600 / 644, существующие не перезаписываются, имя — `[A-Za-z0-9_.@-]`, без `.pub`. Passphrase можно сгенерировать (24 символа)
- [x] `ConsoleForm.tsx`: под полем ключа (debounce 400 мс, `inspect_ssh_key`) — файл не найден / только `.pub` / права / без passphrase / нужна passphrase

### 28.5 Локализация и документация — ВЫПОЛНЕНО
- [x] `sshKeys.*` (181 ключ) на 5 языков; README («SSH-ключи», структура), CLAUDE.md, CHANGELOG

**Не делаем:** подключение к серверам, раскатку и удаление ключей в `authorized_keys`, запись в `~/.ssh/config`, изменение команды подключения консолей (`IdentitiesOnly=yes` — только как рекомендация в аудите). функции облаков, туннелей, контейнеров, MCP — вне темы.

**Ограничения:** блоки `Match` в `~/.ssh/config` показываются, но к консолям не применяются; `Include` — glob только в последнем компоненте пути; `IdentityFile` с токенами `%h`, `%r` и т. п. не раскрываются; Windows — права не проверяются и не исправляются. Ключи в аппаратных токенах и агентах-менеджерах (1Password, Secretive), у которых нет файла, видны только как число ключей в агенте.

---

## Этап 29: Цвет, «протёкший» из прерванной программы — ВЫПОЛНЕНО (2026-10-20)

**Проблема:** после `docker logs -f` + `^C` приглашение shell и весь дальнейший вывод в консоли серые — «как будто кавычка не закрыта». Бот красит строки (`ESC[90m` и т. п.), а `^C` обрывает поток раньше, чем приходит сброс `ESC[0m`; цвет в терминале — общее состояние, его наследует всё последующее. Так ведёт себя любой эмулятор (iTerm, Terminal.app), xterm.js не виноват; байты доходят целыми — UTF-8 декодер PTY и текст проверены.

- [x] `TerminalPanel.tsx`: `resetLeakedSgr(term)` — пишет `ESC[0m` в xterm (не в PTY) перед отправкой ввода с Enter (`\r`) или Ctrl+C (`\x03`) и перед запуском быстрой команды. Только в обычном буфере: полноэкранные программы (vim, htop, less) живут в альтернативном и цвета ведут сами
- [x] Отброшено: `minimumContrastRatio` у xterm — проблема не в контрасте палитры, правка откачена

**Ограничения:** если нажать Enter, пока программа ещё печатает цветной кусок без новых SGR, остаток этого куска выйдет цветом по умолчанию — до её следующей escape-последовательности. Если цвет протёк, а пользователь ничего не нажимал, вывод остаётся окрашенным до первого Enter.

---

## Этап 30: Недавние консоли в левой панели — ВЫПОЛНЕНО (2026-10-21)

Над деревом — секция «Недавние» с последними 5 использованными консолями для быстрого перехода.

- [x] `appStore.ts`: `touchRecentConsole(consoleId)` поднимает консоль в начало списка; вызывается из `openSession` и `setActiveSession` — то есть при открытии сессии, переключении вкладки, клике по консоли в дереве, CommandPalette, поиске. Список — JSON-массив id в настройке `ui.recentConsoles` (хранится до 20, свежие первыми); если консоль уже первая, в БД не пишем. `parseRecentConsoles()` — разбор с защитой от мусора
- [x] `TreePanel.tsx`: секция (в 30.1 перенесена под дерево), видна, когда список не пуст и не открыт поиск. Строка: иконка консоли, имя, проект (полный путь «воркспейс › проект» — в подсказке), ⚠ у опасных, зелёная точка, если сессия открыта; текущая консоль подсвечена. Клик — как в дереве (`handleClick`: активировать последний экземпляр или открыть новую сессию), ПКМ — обычное меню консоли. Удалённые консоли отсеиваются при показе. Секция сворачивается, состояние — `ui.recentConsolesCollapsed`. Число строк — `RECENT_CONSOLES_SHOWN = 5`
- [x] Локализация: `treePanel.recentHeader`, `treePanel.recentSessionOpen` на 5 языков

### 30.1 Секция внизу, удаление из списка и очистка — ВЫПОЛНЕНО (2026-10-21)
- [x] Секция переехала под дерево — в низ левой панели (`border-t`), дерево над ней прокручивается как раньше
- [x] Крестик на строке (виден всегда) — `removeRecentConsole(id)` убирает консоль из недавних; кнопка-ластик в заголовке секции — `clearRecentConsoles()` очищает список после подтверждения (нативный `ask()`); удаление одной консоли из списка — без подтверждения. После очистки секция скрывается до следующего использования консоли
- [x] Локализация: `treePanel.recentRemove`, `treePanel.recentClear`, `treePanel.recentClearConfirm` на 5 языков

**Ограничения:** число показываемых консолей не настраивается из UI (константа). Список едет в `.dchub` вместе с настройками; после импорта id консолей меняются, и старые записи просто не показываются.

---

## Этап 31: Кликабельные ссылки — ВЫПОЛНЕНО (2026-10-22)

Ссылки открываются в системном браузере (`openExternal`). Только `http`, `https`, `mailto` — `file://`, `javascript:` и прочие схемы не открываем.

- [x] `src/lib/links.ts`: `isSafeExternalUrl`, `openLink`, `findLinks` / `splitLinks` (только URL со схемой — `main.rs` и `config.py` ссылками не считаются; хвостовая пунктуация, `**` и непарная скобка срезаются — `[текст](https://…)`, «(см. https://…)»), `isOpenLinkClick` / `OPEN_LINK_KEY` (Cmd на macOS, Ctrl на остальных)
- [x] `src/components/LinkifiedText.tsx`: текст с кликабельными ссылками, без `href` (чтобы не увести сам webview), всплытие клика гасится
- [x] Терминал (`TerminalPanel.tsx`): `@xterm/addon-web-links` + опция `linkHandler` для гиперссылок OSC 8 (`ls --hyperlink`); открытие по Cmd+клик (Ctrl+клик), обычный клик остаётся за выделением; при наведении подсказка `terminalPanel.openLinkHint` (5 языков). Штатный `window.open` xterm в Tauri не работает — свой обработчик
- [x] Wiki (`WikiPanel.tsx`): `@tiptap/extension-link` 2.x (autolink при наборе, ссылка при вставке, `isAllowedUri` — только безопасные схемы, `openOnClick: false`); клик по ссылке — в браузер через `editorProps.handleDOMEvents.click` (обычным кликом; если клик закончил выделение внутри ссылки — не открываем). Старые страницы: `linkifyPlainUrls` после `setContent` размечает URL-текст ссылками (вне кода), транзакция без истории и без `onUpdate` — в БД попадёт при следующей правке. Стиль `.wiki-editor .ProseMirror a`
- [x] AI-чат (`AiPanel.tsx`): ссылки в сообщениях (и во время стриминга)
- [x] Заметка консоли (полоса над терминалом): ссылки, клик по ссылке не сворачивает заметку

**Ограничения (этап 31):** в wiki нет кнопки «вставить ссылку» с произвольным текстом — ссылка появляется из набранного/вставленного URL или из вставленного HTML. Адреса без схемы (`example.com`) и голые e-mail ссылками не становятся. Текст ссылки в wiki редактируется стрелками или выделением — обычный клик её открывает.


---

## Этап 32: Перестановка вкладок терминала перетаскиванием — ВЫПОЛНЕНО (2026-10-22)

Верхние вкладки (консоли) и подвкладки (экземпляры консоли) можно переставлять мышью. Порядок не сохраняется между запусками (открытые вкладки и так не восстанавливаются).

- [x] `appStore.ts`: `moveConsoleTab(consoleId, beforeConsoleId | null)` — экземпляры консоли переезжают группой, `sessions` остаётся «подряд»; `moveSessionTab(sessionId, beforeSessionId | null)` — экземпляр внутри своей консоли. `null` — в конец (для экземпляра — в конец своей группы). Порядок `sessions` = порядок вкладок, поэтому за перестановкой следует и переключение вкладок по клавишам
- [x] `TerminalPanel.tsx`: хук `useTabReorder` — mouse-события на `window` (HTML5 DnD в Tauri WebKit не работает), порог 6px (`TAB_DRAG_THRESHOLD`), так что клик остаётся кликом; место вставки — перед первой вкладкой, чья середина правее курсора (`data-tab-id` внутри `data-tab-bar`); с крестика перетаскивание не начинается. Перетаскиваемая вкладка полупрозрачна, место вставки — полоска акцентного цвета (`dropMarker` / `DropMarker`, не показывается, если перестановка ничего не меняет); после броска вкладка становится активной. Терминалы рендерятся в порядке id (время открытия), а не вкладок — перестановка не двигает DOM-узлы xterm

**Ограничения:** полоса вкладок не прокручивается сама, если тащить к краю, когда вкладок больше, чем помещается. Перетащить экземпляр в другую консоль или вынести подвкладку наверх нельзя.

---

## Этап 33: Скилл `readable-flow` — линейно читаемый код Rust + TS — ВЫПОЛНЕНО (2026-10-23)

Скилл Claude Code для приведения кода проекта в порядок: по мотивам `ts-readable-flow`, адаптирован под Tauri-проект (Rust-бэкенд + React/TS-фронт). Вызов — `/readable-flow` или автоматически на «приведи код в порядок» / рефакторинг сложного файла.

- [x] `.claude/skills/readable-flow/SKILL.md`: общие правила (шапка файла — процесс по шагам с исходами, сценарий одной функцией из пронумерованных абзацев, когда выделять функцию, плоский поток, пустые строки, решения отдельно от действий, сначала убрать лишнее); раздел Rust (ошибки `Result<T, String>` / `let-else` / `unwrap` только для инвариантов, `let mut` и shadowing, итераторы, область `Mutex`, `cfg` в деталях, >4 параметров у команды — структура); раздел React/TS (эффект = ресурс + очистка, производные данные без эффектов, хуки/подкомпоненты, тернарники, `.catch(() => {})`, стор, локали); граница Rust ↔ TS; порядок в файле; процедура рефакторинга с PLAN/STATUS и проверкой; метрики; чек-лист
- [x] Метрики без правки проекта: `rust-metrics.sh` — clippy только с линтами скилла и порогами из `clippy.toml` скилла (`CLIPPY_CONF_DIR`), можно по отдельным файлам; `ts-metrics.sh` — eslint 9 + `eslint-plugin-sonarjs` + `eslint-plugin-react-hooks` ставятся один раз в `$TMPDIR/readable-flow-eslint`, конфиг `eslint.config.mjs` лежит в скилле

**Ограничения:** метрики старого кода дают много замечаний (на 2026-10-23: Rust — 36, TS — 148), норма скилла — ноль в отрефакторенных функциях и «не хуже» в изменённых. `ts-metrics.sh` при первом запуске нужна сеть. Сам код проекта этим этапом не менялся.

---

## Этап 34: Рефакторинг всего кода по скиллу `readable-flow` — ВЫПОЛНЕНО (2026-10-23)

Rust (`src-tauri/src/*.rs`) и фронт (`src/**/*.ts(x)`) приведены к правилам `.claude/skills/readable-flow`: шапка файла — процесс по шагам с исходами, сценарии сверху вниз пронумерованными абзацами, плоский поток, решения по данным — в чистых функциях и таблицах, без молча проглоченных ошибок.

Метрики: Rust — 36 → 0 замечаний, TS — 148 → 0. `cargo test` — 16 тестов (было 6), `npx tsc --noEmit`, `npm run build` проходят.

- [x] **Rust, структура.** `main.rs` только вызывает `lib::run()`; приложение собирается в одном `lib.rs` (раньше `main.rs` и `lib.rs` были копиями с регистрацией всех команд в обоих). Трей, меню приложения macOS, закрытие окна и подтверждение выхода — новый модуль `app_shell.rs` (из `commands.rs`, `main.rs`, `lib.rs`). `commands.rs` — тонкий фасад; сценарии экспорта/импорта с чтением и записью файла переехали в `export.rs`
- [x] **Rust, контракты IPC — структуры вместо длинных списков аргументов**: `spawn_pty(request: SpawnRequest)`, `create_console/update_console_config(…, fields: ConsoleFields)`, `create_project/update_project(…, fields: ProjectFields)`, `export_data/apply_import(…, sections: Sections, mode: ImportMode)`, `ai_run(request: RunRequest)`; TS-обёртки и типы (`SpawnPtyRequest`, `ConsoleFields`, `ProjectFields`, `ExportSections`) обновлены
- [x] **Rust, модули.** `pty_manager.rs`: общий `write_askpass`, `env_defaults`, поток вывода — `forward_output`. `db.rs`: хелперы `conn` / `execute` / `query_all`, общие `*_COLUMNS` + `*_from_row` для проектов и wiki, схема и миграции — константы. `ssh_keys.rs`, `ai_local.rs` (разбор stream-json — `parse_stream_line`), `security.rs`, `build.rs` — шапки и плоский поток. Новые тесты: `pty_manager` (UTF-8-хвост, окружение, `sh -c`), `export` (шифрование, пароль, обрезанный файл), `ssh_keys` (директивы конфига, имена ключей, `.pub`), `ai_local` (строки потока)
- [x] **TS, общие модули.** `src/lib/tree.ts` — обход дерева, плоский список, поиск по дереву (вместо 10 копий циклов `ws → proj → con`); `src/hooks/useEscape.ts` (8 копий), `src/hooks/useListNavigation.ts` (CommandPalette, GlobalSearch). Стор: `openConsole` (перейти к консоли или открыть), `saveSetting` (в стор сразу, в БД по возможности), чистые функции расстановки вкладок
- [x] **TS, крупные файлы.** `TerminalPanel` (что запускать — `launchRequest` в `connectionString.ts`; создание xterm — `createTerminal`), `TreePanel` (перетаскивание — хук `useConsoleDrag`, строка — `TreeRow`), `ContextMenu` (удаление — таблица по типу узла), `sshAudit` (`auditSsh` разложен на шаги, сложность 156 → ≤ 10), `AiPanel`, `App` (горячие клавиши — таблица, автоблокировка — хук), `SettingsDialog`, `StatsDialog` (расчёты — чистые функции), `WikiPanel`, `usageStats`, диалоги
- [x] Документация: `CLAUDE.md`, `docs/ARCHITECTURE.md`, `README.md` — регистрация команд только в `lib.rs`, `app_shell.rs`, `tree.ts`, `hooks/`

**Найденные и исправленные ошибки** (видны пользователю — в `CHANGELOG.md`):
- TS-типы `Workspace` и `Project` читали snake_case-поля (`is_expanded`, `default_shell`, `env_vars`), а Rust отдаёт camelCase. Следствия: раскрытие дерева не восстанавливалось после перезапуска; шелл и переменные окружения проекта не применялись к терминалу; переименование проекта (F2) падало; диалог настроек проекта всегда показывал и сохранял `zsh`
- `ContextMenu` сам вызывал `set_node_danger`, а затем то же делал `TreePanel`: отмена вопроса о подписи оставляла пометку «опасно» включённой в БД, но не в дереве
- `WikiPanel`: эффект «сохранить при уходе» зависел от объекта страницы и на каждом нажатии отменял отложенное сохранение — debounce не работал, счётчик правок wiki в статистике всегда был 0; ошибки сохранения не показывались
- Настройки → Агенты: кнопка «Проверить подключение» была недоступна для Claude CLI без API-ключа
- `pty_manager::spawn`: сессия регистрировалась после запуска потока вывода — мгновенно завершившийся процесс оставлял запись навсегда
- `db::init`: если отложить старую незашифрованную БД не удавалось, init уходил в бесконечную рекурсию — теперь ошибка запуска

**Поведение, изменённое намеренно:** ошибки загрузки, переименования и очистки AI-чатов показываются тостом (раньше молча); клон консоли без найденного проекта не создаётся (раньше копия появлялась в БД, но не в дереве); в меню трея «Открыть» разворачивает и свёрнутое окно. Остальные ранее молча проглоченные ошибки (сохранение настроек, статистика, буфер обмена) пишутся в консоль разработчика.

**Ограничения:** интерфейс после рефакторинга не прогонялся вручную (`npm run tauri dev`) — проверены компиляция, тесты, сборка фронта и метрики. Палитра Cmd+P по-прежнему ищет только среди видимых (раскрытых) узлов — теперь, когда раскрытие восстанавливается, это заметнее.

---

## Этап 35: Скилл `trivy-scan` — проверка зависимостей на уязвимости — ВЫПОЛНЕНО (2026-10-30)

Скилл из `tron-telegram-api` (там — Docker-образы прод-стека, `composer.lock`, экспорт Harbor) адаптирован под этот проект: пользователю уходит бинарник из `Cargo.lock` и фронт из `package-lock.json`; Docker здесь только сборочный (`docker/Dockerfile.linux`). Вызов — `/trivy-scan` или словами «проверь зависимости на уязвимости».

- [x] `SKILL.md`: цели — fs-скан корня (Rust-крейты, npm `dependencies`, секреты) с исключениями `node_modules`, `src-tauri/target`, `dist`, `dist-linux`, `.git`; config `docker/`; образ `devconsole-hub-linux-builder` — только если собран. Таблица «что попадает к пользователю», зона атаки (PTY/SSH, импорт `.dchub`, AI-ответы, wiki, файлы ключей), разбор `.env` с `DB_ENCRYPTION_KEY`, крейты чужих платформ в `Cargo.lock`. Исправления — `cargo update -p`, `npm update` / `overrides` (без `npm audit fix --force`); проверка — `cargo test`, `tsc --noEmit`, `npm run build`; записи в PLAN/STATUS/CHANGELOG; журнал `docs/SECURITY_FIXES.md` (создаётся при первом прогоне)
- [x] `report.py`: колонка «Файл» (lock-файл — Rust или npm) в таблице находок, тексты под проект; режим Harbor (`harbor_csv.py`) убран — реестра нет
- [x] `README.md` — для человека

- [x] **Trivy через `docker compose`** — `.claude/skills/trivy-scan/docker-compose.yml`: сервис `trivy` с закреплённой версией (`aquasec/trivy:0.76.1`, `TRIVY_VERSION`), проект в `/scan` только на чтение, результаты в `/out`, `docker.sock`, общий external volume `trivy-cache`; `scan.sh` запускает `docker compose run --rm -T`, после прогона убирает сеть. Локальный режим без Docker убран — один способ запуска
- [x] Первый прогон 2026-10-30 — `docs/security/trivy-2026-10-30/report.md`, журнал `docs/SECURITY_FIXES.md` (сводка, «Принято», план П1–П4). Крит.+выс. с фиксом: npm — 3 (`prosemirror-view` XSS при вставке, `markdown-it` DoS), Rust — 0, секретов нет, сборщик — 24 (npm внутри Node 20, `libbrotli`)
- [x] `.gitignore`: `docs/security/*/raw/` (JSON образа — 19 МБ)

**Ограничения:** найденное не исправлено — объём согласовать с владельцем (П1–П3 в `SECURITY_FIXES.md`). `cargo audit` скилл только предлагает, сам не ставит.

---

## Этап 36: Исправление уязвимостей по первому прогону Trivy — ВЫПОЛНЕНО (2026-10-30)

По `docs/security/trivy-2026-10-30/report-before.md`; результат — `report.md` там же, подробности по каждой находке — `docs/SECURITY_FIXES.md`. Критичных и высоких с фиксом: приложение 3 → 0, сборщик 24 → 3, misconfig 4 → 2.

- [x] npm: `prosemirror-view` 1.42.8 (XSS при вставке в wiki); `markdown-it` 14.3.3, затем ушёл из дерева вместе с TipTap 2; `npm audit fix` без `--force` для dev (`vite` 6.4.5, `browserslist`, `source-map-js` и др.) — `npm audit` 0
- [x] Rust: `rand` 0.8.6, `serde_with` 3.24 (`cargo update`, `Cargo.toml` не менялся). `glib` 0.18 не закрыть — свежий Tauri 2.12.x на gtk-rs 0.18, принято
- [x] Wiki на TipTap 3.32.2: зависимости `@tiptap/{core,pm,react,starter-kit,extensions,extension-list,extension-code-block-lowlight}` (убраны отдельные `extension-link`, `-placeholder`, `-task-list`, `-task-item`); `WikiPanel.tsx` — Link в `StarterKit.configure({ link })`, `underline: false`, `setContent(…, { emitUpdate: false })` / `clearContent(false)` (в v3 по умолчанию `true`); `WikiToolbar.tsx` — подсветка через `useEditorState` (v3 не перерисовывает компонент на транзакцию). Формат TipTap JSON прежний
- [x] `docker/Dockerfile.linux`: `apt-get upgrade`, `--no-install-recommends` + `ca-certificates`, Node 24 LTS, `npm install -g npm@11`; образ пересобран, в нём проверены node/npm/rustc и `pkg-config` для webkit2gtk-4.1, appindicator, librsvg, openssl
- [x] Повторный скан, `SECURITY_FIXES.md`, `CHANGELOG.md`

Проверки: `cargo test` — 16 тестов, `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по изменённым файлам — 0.

**Ограничения:** wiki на TipTap 3 не проверялась вручную в `npm run tauri dev` (открытие/сохранение страниц, тулбар, ссылки, списки задач, блок кода). Полная Linux-сборка на новом образе не прогонялась (`build-linux.sh` долгий и пересоздаёт `dist-linux/`). Остаток в сборщике — `undici` в npm 11 (фикса в npm ещё нет) и пакеты Ubuntu без фикса.

---

## Этап 37: Группы быстрых команд, крупнее кнопки — ВЫПОЛНЕНО (2026-11-02)

- [x] Панель под терминалом (`QuickCommandsBar` в `TerminalPanel.tsx`): кнопки `text-xs` вместо `text-2xs`, больше отступы и иконки (`QuickCommandButton`); кнопки переносятся на новые строки, панель не выше 40% высоты терминала, дальше — прокрутка; шестерёнка управления — справа, вне переноса
- [x] Поле «Группа» в форме команды (`QuickCommandsDialog.tsx`): `SuggestInput`, как «Хостинг» у консоли — вписать новую или выбрать из уже использованных во всех консолях (со счётчиком команд)
- [x] Панель: сначала кнопки без группы, затем каждая группа — бокс (`fieldset` + `legend`) с названием на рамке
- [x] Диалог: список по группам (заголовок группы, число команд, «+» — добавить команду сразу в эту группу; заголовок «Без группы» — только если есть именованные группы); «Выше»/«Ниже» меняют местами с соседом по своей группе (`CommandRow`)
- [x] `src/lib/quickCommandGroups.ts`: `groupQuickCommands`, `quickCommandGroupSuggestions`, `moveWithinGroup`. Группа — без учёта регистра и пробелов по краям, показывается написание первой команды; порядок групп — по первой команде группы в общем списке
- [x] Поле `group` в `QuickCommand` (`commands.rs`, `types/index.ts`), `#[serde(default)]` — колонка БД не менялась (JSON в `consoles.quick_commands`), старые БД и `.dchub` читаются, группы едут в экспорте автоматически
- [x] Переводы (`quickCommands.group*`, `noGroup`, `addToGroup`) на 5 языков

Проверки: `npx tsc --noEmit`, `cargo check`, `cargo test` — 16 тестов, `npm run build`, `ts-metrics.sh` по изменённым файлам — 0.

- [x] Доработка по скриншоту: отступы внутри бокса группы (`px-2.5 pt-1 pb-2.5`, между кнопками `gap-1.5`); высота панели меняется перетаскиванием верхней границы (хук `useBarResize`, от 36 px до 70% высоты терминала), общая для всех консолей, хранится в настройке `ui.quickBarHeight`; двойной клик по границе — снова высота по содержимому (до 40%)

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Порядок самих групп отдельно не настраивается — он следует из порядка команд (группу можно поднять, только переставив её первую команду через смену группы).

---

## Этап 38: Дерево после рефакторинга открывается полностью раскрытым — ВЫПОЛНЕНО (2026-11-02)

Причина: до этапа 34 фронт читал `is_expanded`, а Rust отдаёт `isExpanded` — флаг всегда был `undefined`, дерево при запуске показывалось свёрнутым, а `toggleNodeExpanded` писал в БД `!undefined = true` при каждом раскрытии. Свернуть «уже свёрнутое» было нельзя, новые узлы создаются с `is_expanded = 1` — в БД почти всё `1`. Этап 34 исправил имя поля, и накопленные единицы стали видны.

- [x] Разовые правки данных в `db::init`: список `DATA_MIGRATIONS` + `apply_data_migrations` — каждая в своей транзакции вместе с `PRAGMA user_version = N`, применяется один раз; новые — только в конец списка. Правка №1 — все воркспейсы и проекты один раз свёрнуты; дальше раскрытие запоминается как есть (код фронта и `set_node_expanded` верные, не менялись)
- [x] Тест `db::tests::data_migrations_collapse_tree_once`: сворачивает, повторный запуск не трогает то, что пользователь раскрыл, `user_version` = числу правок

Проверки: `cargo test` — 17 тестов, `rust-metrics.sh` — без замечаний по `db.rs`.

**Ограничения:** после обновления дерево один раз откроется полностью свёрнутым. Новые воркспейсы и проекты по-прежнему создаются раскрытыми — чтобы сразу было видно добавленное.

---

## Этап 39: Чёрный экран при запуске — падение wiki на TipTap 3 — ВЫПОЛНЕНО (2026-11-02)

Причина: после перехода на TipTap 3 (этап 36) в dev-режиме (React StrictMode) `useEditor` пересоздаёт редактор, а эффект загрузки страницы в `WikiPanel.tsx` успевал вызваться со старым, уже уничтоженным: в TipTap 3 `destroy()` обнуляет `commandManager`, и `editor.commands.clearContent` бросал `TypeError: null is not an object (evaluating 'this.commandManager.commands')`. Исключение в эффекте размонтировало всё React-дерево — оставался пустой фон без сообщений.

- [x] `WikiPanel.tsx`: эффект загрузки страницы пропускает уничтоженный редактор (`editor.isDestroyed`), с новым редактором он повторяется сам
- [x] `src/components/ErrorBoundary.tsx` + обёртка в `main.tsx`: ошибка отрисовки показывается на экране (текст, стек, стек компонентов, «Перезагрузить») вместо чёрного экрана; стили инлайн — не зависят от темы

Проверки: `npx tsc --noEmit`, `ts-metrics.sh` по изменённым файлам; пользователь прислал ошибку с экрана `ErrorBoundary`.

---

## Этап 40: Клики мышью в терминале (htop, mc) не доходят до программы — ВЫПОЛНЕНО (2026-11-03)

Причина: xterm.js отдаёт отчёты мыши двумя путями. В кодировке SGR (`ESC[<b;x;yM`, включается `?1006h`) — через `onData`, а в старой X10-кодировке по умолчанию (`ESC[M` + три байта, только `?1000h`) — через `onBinary`. Мы подписывались только на `onData`, поэтому программы, которые включают мышь без SGR, клики не получали. Так делает ncurses, если в terminfo `xterm-256color` на сервере `kmous=\E[M` — например htop по SSH на Linux: клики по заголовкам столбцов (сортировка), по F-кнопкам внизу и колёсико не работали.

- [x] `pty_manager::write` принимает байты (`&[u8]`), а не строку
- [x] Новая команда `write_binary_to_pty(pty_id, data: Vec<u8>)` — сырые байты без UTF-8-перекодирования: в X10 координата больше 95 даёт байт ≥ 128, и как строка он ушёл бы двумя байтами UTF-8
- [x] `TerminalPanel.tsx`: `term.onBinary` → `writeBinaryToPty` (символы строки — байты 0–255)

Проверки: `cargo check`, `npx tsc --noEmit`, `ts-metrics.sh` / `rust-metrics.sh` по изменённым файлам.

---

## Этап 41: Сайт consoles.work — новые возможности и новый дизайн — ВЫПОЛНЕНО (2026-11-11)

- [x] `site/index.html` переписан целиком. Секции: hero с макетом приложения (дерево с плашками иконок и «Недавними», вкладка прод-консоли с баннером, красной рамкой и водяным знаком, боксы быстрых команд, wiki и AI) → «Четыре панели» → «Что нового» (быстрые команды с группами и счётчиком, SSH-ключи, статистика, защита прода — у каждой свой макет) → сетка «И ещё» из 12 карточек (недавние консоли, экземпляры, перетаскивание вкладок, ссылки, мышь в htop/mc, копирование подключения, серверы в .md, `.dchub`, заметки/иконки/хостинг, поиск, темы и языки, трей) → «Приватность» → «Проблема → решение» → горячие клавиши → шуточная секция «никто не пользуется» → стек → скачивание → подвал
- [x] Без Tailwind CDN и Alpine.js: свой CSS на переменных + ~80 строк JS. Шрифты Inter / Inter Tight / JetBrains Mono (кириллица с казахскими буквами)
- [x] 5 языков: английский текст — прямо в разметке (виден без JS), ru/zh/fr/kk — в объекте `I18N`; язык выбирается из `?lang=` → сохранённого в `localStorage` → языка браузера → en. Переключатель — `<select>`, работает и на телефоне
- [x] Кнопка скачивания подписана под ОС посетителя; все ссылки на загрузку ведут на GitHub Releases (`releases/latest`), подвал — исходники, CHANGELOG, релизы
- [x] Цифры только проверяемые: ~10 MB установщик (`.dmg` 0.2.0 — 9,9 МБ), 18 тем, 5 языков, AES-256. Убраны непроверенные «~80 MB RAM» и «<2s», заявления про split-вид и вставку сниппетов в терминал (не реализованы), «MIT License» (файла лицензии в репозитории нет)
- [x] README — ссылка на сайт и GitHub
- Проверено локально в Chrome (1440 px, ~600 px; ru/en/kk): нет ошибок в консоли, нет горизонтальной прокрутки, все ключи переводов есть во всех языках
- [x] Удалены `site/index.php` и `site/lang/*.php` — старая серверная версия страницы; на сайте остаётся один `index.html`
- [x] Светлая тема: палитра на `:root[data-theme="light"]` (акценты темнее — для контраста на белом), все цвета страницы и SVG-макетов — через CSS-переменные. Кнопка солнце/луна в шапке; тему до первой отрисовки ставит скрипт в `<head>`: выбор посетителя (`localStorage` `site_theme`) → тема системы, пока посетитель не выбрал сам — страница следует за сменой темы системы. `meta theme-color` меняется вместе с темой. Без JS — тёмная

---

## Этап 42: Новая иконка приложения — ВЫПОЛНЕНО (2026-11-12)

- [x] Все иконки в `src-tauri/icons/` (desktop PNG, `icon.icns`, `icon.ico`, Windows Store, iOS, Android) перегенерированы из `icon2.png` (логотип Consoles.work, 1254×1254): `./scripts/gen-icons.sh icon2.png --crop 0` — без кропа, т.к. логотип занимает весь кадр и кроп по умолчанию (800 px) срезал бы края
- [x] `scripts/gen-icons.sh`: исходник перед нарезкой приводится к RGBA (`magick -alpha set PNG32:`) — `tauri::generate_context!` падал с «icon … is not RGBA», т.к. `icon2.png` без альфа-канала (исправление взято из `ultraplan/desktop-app`). `cargo check` проходит
- Иконку трея код не задаёт отдельно — берётся иконка приложения

---

## Этап 43: Предпросмотр темы при наведении — ВЫПОЛНЕНО (2026-11-16)

Перенос решения из Koval Mentor (`koval-mentor/docs/theme_preview.md`) в «Настройки → Интерфейс».

- [x] Курсор держится на кнопке темы 1 с — тема показывается на всём окне (включая терминал и водяной знак), в настройки не пишется; дальше соседние темы показываются сразу
- [x] Ушёл с кнопки — через 150 мс откат к выбранной (переход на соседнюю кнопку откат отменяет); нажатие — обычный выбор; закрытие настроек или уход с вкладки «Интерфейс» посреди предпросмотра — откат
- [x] Отличие от Koval Mentor: цвета xterm и водяного знака берутся не из CSS, а из стора, поэтому примеряемая тема хранится в сторе (`previewTheme` / `setPreviewTheme` в `appStore.ts`, не сохраняется в БД), а не только на `<html>`
- Файлы: `src/hooks/useThemePreview.ts` (новый: таймеры и состояние, отдаёт `hover / leave / pick`); `src/lib/themes.ts` — `showTheme(id)` (только `data-theme`, «случайную» не трогает), `visibleThemeId(настройка, previewTheme)`, `applyTheme` теперь через `showTheme`; `src/App.tsx` — эффект темы учитывает `previewTheme`; `TerminalPanel.tsx` — тема терминала и водяной знак через `visibleThemeId`, эффект внешнего вида зависит и от `previewTheme`; `SettingsDialog.tsx` — один хук на обе группы (`ThemeGroup` получает `preview`)
- Нажатие: примерка снимается только после сохранения выбора, иначе на время записи в БД мелькнула бы прежняя тема; не сохранилось — откат к прежней
- Кнопка «Случайная» предпросмотра не имеет (это не одна тема); клавиатура предпросмотр не вызывает

---

## Этап 44: Глобальные быстрые команды — ВЫПОЛНЕНО (2026-11-17)

Быстрые команды, общие для всех консолей: отдельная панель под терминалом (рядом с командами консоли), включается кнопкой в заголовке окна; список правится в «Настройки → Быстрые команды» таблицей по группам.

- [x] Хранение — настройка `quickCommands.global` (JSON-массив `QuickCommand`), без новых Rust-команд и полей БД; едет в `.dchub`, если при экспорте выбраны настройки. Нет настройки (или битая) — стандартный набор из 27 команд в 6 группах (SSH, Система, Диск, Сеть, Сервисы и логи, Docker), id вида `std.<key>`, подписи/описания/группы — на языке интерфейса (`globalQuick.defaults.*`, `globalQuick.groups.*`). Первое сохранение (правка или запуск со счётчиком) фиксирует список — дальше смена языка его не переводит. Опасные (`apt upgrade`, `reboot`, `journalctl --vacuum`) — цветные и с подтверждением
- [x] `src/lib/globalQuickCommands.ts`: `GLOBAL_QUICK_KEY`, `GLOBAL_QUICK_VISIBLE_KEY`, `globalQuickCommands(raw, t)`, `missingDefaults`, `countRun` (та же формула символов, что `record_quick_command_run`)
- [x] Кнопка ⚡ в заголовке (`Layout.tsx`) — показать/скрыть панель, видимость в `ui.showGlobalQuick` (по умолчанию скрыта)
- [x] `TerminalPanel.tsx`: `QuickCommandsBar` получила `kind` (`local` / `global`, таблица `QUICK_BAR_KINDS`: значок Zap/Globe, ключ высоты, подсказки); у глобальной панели своя высота `ui.globalQuickBarHeight`; открыты обе — две панели (команды консоли выше, глобальные ниже). `runQuickCommand(cmd, scope)` — счётчик глобальной пишется в настройку через `saveSetting` («по возможности»)
- [x] Вкладка «Быстрые команды» в настройках (`src/components/GlobalQuickCommandsTab.tsx`): переключатель видимости панели; таблица по группам — строка-заголовок группы (название, число, «+»), колонки «Название» (цвет, ⚠, описание), «Команда», «Запуски», ↑↓ / правка / удаление; «Вернуть стандартные» — дописывает недостающие команды набора по id; итог запусков и сэкономленного времени
- [x] ПКМ по глобальной кнопке — настройки на этой вкладке сразу с формой этой команды, шестерёнка панели — на вкладке. Окно настроек открывается через стор: `settingsDialog` / `openSettings(tab, editId)` / `closeSettings` в `appStore.ts`, тип `SettingsTab` в `types/index.ts`; `App.tsx` больше не держит `showSettings`
- [x] Общий редактор списка команд `src/components/dialogs/QuickCommandEditor.tsx`: хук `useQuickCommandEditor` (черновик, сохранение целиком, удаление с подтверждением, перестановка в группе), `QuickCommandForm`, `IconButton`; черновик — `src/lib/quickCommandDraft.ts` (`Draft`, `EMPTY_DRAFT`, `toDraft`, `applyDraft`). `QuickCommandsDialog.tsx` переведён на них, поведение не менялось. `groupSuggestions(commands)` выделена из `quickCommandGroupSuggestions` в `quickCommandGroups.ts`
- [x] `Toggle` вынесен из `SettingsDialog.tsx` в `src/components/Toggle.tsx`; окно настроек шире (640 px, на вкладке быстрых команд — 780 px), полоса вкладок не переносится и прокручивается — шесть вкладок не помещались в 560 px
- [x] Переводы (`settings.tabQuick`, `globalQuick.*`) на 5 языков, CHANGELOG, STATUS

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по всем изменённым файлам — 0 замечаний.

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Панель глобальных команд — внутри вкладки терминала, поэтому без открытых консолей её не видно (запускать команду некуда). Стандартные команды рассчитаны на Linux-сервер (Debian/Ubuntu: `apt`, `ufw`, `systemctl`); для локальной macOS-консоли часть из них не сработает. При двух открытых панелях каждая по умолчанию не выше 40% высоты терминала.

---

## Этап 45: Глобальные быстрые команды в экспорте и импорте — ВЫПОЛНЕНО (2026-11-18)

- [x] Отдельный раздел `.dchub` (`export.rs`): поле `global_quick_commands` в `ExportPayload` (`#[serde(default)]` — старые файлы читаются, тест `old_files_without_global_quick_still_parse`), флаг `global_quick` в `Sections` (`#[serde(default)]`), `global_quick_count` в `ImportPreview`. Ключ `quickCommands.global` вычищается из раздела «Настройки» при экспорте и пропускается при импорте настроек — список живёт только в своём разделе. Формат файла (`MAGIC`) не менялся
- [x] Импорт, шаг 7 (`import_global_quick`, `merge_global_quick`, `command_key`): «Добавить» — к текущим только новые; дубль — та же команда со схлопнутыми пробелами и переводами строк (и повтор внутри самого файла); id, уже занятый, заменяется новым; счётчики запусков едут с командой. «Заменить» — список из файла. Тест `merge_global_quick_skips_duplicates_and_renames_taken_ids`
- [x] `apply_import` возвращает `ImportResult { globalQuickAdded, globalQuickSkipped }` (было `()`); тост «Глобальных команд добавлено: N, дублей пропущено: M»
- [x] Стандартный набор существует только на фронте — `saveGlobalQuickIfUnsaved(t)` в `appStore.ts` (+ `isSavedGlobalQuick` в `globalQuickCommands.ts`) сохраняет видимый список перед экспортом раздела и перед импортом в режиме «Добавить»; иначе бэкенд экспортировал бы пустой список, а импорт затёр бы стандартный набор
- [x] `ExportDialog`: пункт «Глобальные быстрые команды» (по умолчанию включён). `ImportDialog`: строка в превью и пункт импорта, если в файле есть команды; подсказка под пунктом зависит от режима; в файле команд нет — раздел не трогается и в режиме «Заменить»
- [x] После импорта настройки перечитываются из БД (`getSettings` → `setSettings`) — раньше импортированные настройки появлялись в интерфейсе только после перезапуска
- [x] Переводы (`export.includeGlobalQuick`, `import.statsGlobalQuick`, `includeGlobalQuick`, `globalQuickMergeHint`, `globalQuickReplaceHint`, `toastSuccessQuick`) на 5 языков

Проверки: `cargo test` — 19 тестов, `npx tsc --noEmit`, `npm run build`, `rust-metrics.sh src/export.rs` и `ts-metrics.sh` по изменённым файлам — 0 замечаний.

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Дубль определяется только по тексту команды: та же команда с другой подписью или группой считается дублем и пропускается (подпись из файла не подхватывается). Язык интерфейса после импорта настроек по-прежнему меняется только после перезапуска.

---

## Этап 46: Порядок узлов дерева перетаскиванием — ВЫПОЛНЕНО (2026-11-19)

Раньше перетаскивать можно было только консоль на проект (в конец), а `sort_order` у всех узлов был 0 — порядок задавался только временем создания.

- [x] Перетаскивание воркспейсов, проектов и консолей (`TreePanel.tsx`, хук `useTreeDrag` вместо `useConsoleDrag`): над строкой своего уровня — выше/ниже по половине строки (линия с отступом уровня цели); проект на воркспейс и консоль на проект — внутрь, в конец (рамка); над детьми соседа — после соседа целиком; консоль над воркспейсом — некуда. Бросок, который ничего не меняет, линию не рисует. Нажатие на стрелку раскрытия перетаскивание не начинает
- [x] Проект переносится в другой воркспейс, консоль — в другой проект: с подтверждением (`treePanel.projectMoveConfirm*` — новое, у консоли прежний текст) и тостом; перестановка внутри родителя — без вопросов. У призрака — «→ новый родитель»
- [x] Чистые функции `src/lib/treeOrder.ts`: `dropTarget` (цель по строке), `dropLine` (где линия), `placement` (родитель + новый порядок детей), `applyPlacement` (дерево после броска — стор `placeTreeNode` вместо `moveConsoleToProject`)
- [x] Rust: команда `reorder_nodes(nodeType, parentId, orderedIds)` (`commands.rs`, `db::reorder_nodes` / `write_order`, тип `db::TreeLevel`) — одной транзакцией пишет `sort_order` = позиция и родителя; узел не найден — ошибка и откат. Команда `move_console` удалена (заменена)
- [x] Новые (`create_workspace/project/console`), дублированные (`clone_project/console`) и импортированные воркспейсы встают в конец: `db::next_sort_order` = max + 1. Чтение дерева — `ORDER BY sort_order, rowid`, поэтому старые данные с одинаковым `sort_order` = 0 сохраняют прежний порядок
- [x] Автопрокрутка дерева у верхнего/нижнего края при перетаскивании (каждый кадр, цель пересчитывается)
- [x] Переводы на 5 языков

Проверки: `cargo test` — 20 тестов (новый `reorder_moves_project_to_other_workspace_and_new_nodes_go_last`), `npx tsc --noEmit`, `npm run build`, `rust-metrics.sh` и `ts-metrics.sh` по изменённым файлам — 0 замечаний; логика `treeOrder.ts` проверена разовым скриптом на синтетическом дереве (перестановка, перенос между родителями, no-op, недопустимая цель).

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Свёрнутый узел при наведении не раскрывается — чтобы поставить проект в начало свёрнутого воркспейса, его надо раскрыть. В поиске и «Недавних» перетаскивания нет.

---

## Этап 47: Цвет текста в wiki — ВЫПОЛНЕНО (2026-11-23)

- [x] Кнопка «Цвет текста» в тулбаре wiki (`WikiToolbar.tsx`, `TextColorPicker`) — после «Inline-код»: буква с полоской текущего цвета, по клику палитра из 7 цветов (красный, оранжевый, жёлтый, зелёный, синий, фиолетовый, серый) + «По умолчанию» (снять цвет). Закрывается по Escape и клику мимо; текущий цвет выделения обведён
- [x] Расширение `WikiColor` (`src/lib/wikiTextColor.ts`) — `Color` из нового пакета `@tiptap/extension-text-style` (3.32.2) с атрибутом-id из палитры: в TipTap JSON хранится `{"type":"textStyle","attrs":{"color":"red"}}`, на экран выводится `style="color: var(--wiki-color-red)"` + `data-color`. В `WikiPanel.tsx` подключены `TextStyle` и `WikiColor`
- [x] Значения цветов — CSS-переменные `--wiki-color-*` в `globals.css`, отдельно для тёмных и светлых тем. Для этого `showTheme()` (`themes.ts`) ставит на `<html>` ещё `data-theme-mode="dark|light"` по флагу `dark` темы — новые темы подхватываются без правки CSS
- [x] При вставке HTML (из браузера и т.п.) цвет берётся только из `data-color` с id палитры: чужие `color: #333` отбрасываются, чтобы текст не пропадал на тёмной теме
- [x] Переводы на 5 языков (`wikiToolbar.textColor`, `colorDefault`, `colors.*`)

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по изменённым файлам — 0 замечаний; расширение прогнано разовым скриптом в jsdom на настоящем редакторе TipTap (установка и снятие цвета, JSON с id, вставка HTML с чужим цветом и цветом палитры).

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Цвет фона (выделение маркером) не добавлялся. Старые страницы не меняются: цвет есть только там, где его поставили.

---

## Этап 48: Выделение текста в ответах AI-чата — ВЫПОЛНЕНО (2026-11-25)

- [x] Причина: во всём окне выделение запрещено (`user-select: none` у `html/body/#root` в `globals.css` и `select-none` у корня `Layout.tsx`), исключение было только для wiki-редактора — текст сообщений AI-чата выделить и скопировать было нельзя
- [x] Пузыри сообщений в `AiPanel.tsx` получили класс `ai-message` (+ `cursor-text`); в `globals.css` правило `user-select: text` / `-webkit-user-select: text` распространено на `.ai-message` и вложенные элементы. Копирование — штатным Cmd+C (меню Edit macOS не тронуто)

Проверки: `npx tsc --noEmit`.

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Пока ответ стримится, автопрокрутка вниз на каждом куске может мешать выделению — выделять удобнее после окончания ответа.

---

## Этап 49: Markdown в ответах AI-чата — ВЫПОЛНЕНО (2026-11-25)

- [x] Ответы ассистента рендерятся как Markdown — новый компонент `src/components/MarkdownMessage.tsx` на `react-markdown` 10 + `remark-gfm` 4 (новые зависимости): заголовки, жирный/курсив, списки, цитаты, таблицы (с горизонтальной прокруткой), инлайн-код, блоки кода, голые ссылки. Свои вопросы пользователя показываются как набраны (`LinkifiedText`, `whitespace-pre-wrap`) — выбор в `MessageBody` (`AiPanel.tsx`)
- [x] Блок кода — плашка с языком из ```` ```lang ```` и кнопкой «Копировать» (исходный текст блока, `navigator.clipboard`), на 1,5 с — «Скопировано». Без подсветки синтаксиса: у тем нет под неё цветов (как и в wiki)
- [x] Ссылки и картинки — через `openLink` в системном браузере (только http(s)/mailto), `href` не ставится; картинки не загружаются, вместо них ссылка с подписью. Сырой HTML из ответа не исполняется — выводится текстом
- [x] Оформление — `.ai-markdown`, `.ai-code-*` в `globals.css` (цвета из CSS-переменных тем); шапка блока кода не выделяется, сам код и текст — выделяются (этап 48)
- [x] Перевод `common.copied` на 5 языков

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по `MarkdownMessage.tsx` и `AiPanel.tsx` — 0 замечаний; рендер прогнан разовым скриптом (`renderToStaticMarkup`) на ответе со скриншота владельца плюс заголовок, список, таблица, `<script>` и картинка.

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Пока ответ стримится, незакрытый ```` ``` ```` показывается блоком кода до конца ответа. Бандл фронта вырос (react-markdown + remark-gfm, порядка 100 КБ без сжатия).

---

## Этап 50: Меню вкладок терминала по ПКМ — ВЫПОЛНЕНО (2026-11-25)

- [x] ПКМ по вкладке консоли или подвкладке экземпляра — меню (`TerminalPanel.tsx`, состояние `tabMenu`): «Закрыть вкладку» (как крестик: вкладка консоли — со всеми экземплярами), «Закрыть другие вкладки» (остальные вкладки той же полосы: у верхней — все другие консоли, у подвкладок — другие экземпляры этой консоли; неактивно, если закрывать нечего), «Закрыть все вкладки» (все сессии терминала)
- [x] Закрытие нескольких вкладок — одно подтверждение со счётчиком (`terminalPanel.closeOthersConfirm` / `closeAllConfirm`), общий путь с крестиком — `closeConfirmed`
- [x] Отрисовка меню вынесена в общий `PopupMenu` (тот же вид, что у меню терминала; клик мимо и Esc закрывают); `TerminalContextMenu` теперь только собирает пункты
- [x] Переводы `terminalTabMenu.*` и два новых подтверждения на 5 языков

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по `TerminalPanel.tsx` — 0 замечаний.

**Ограничения:** вручную в `npm run tauri dev` не проверялось.

---

## Этап 51: Масштаб интерфейса S / M / L / XL — ВЫПОЛНЕНО (2026-12-01)

- [x] Настройка `ui.scale` (`s` / `m` / `l` / `xl`, по умолчанию `m` — прежний размер). Переключатель — первым блоком в «Настройки → Интерфейс» (`SettingsDialog.tsx`, `InterfaceTab`), как в indicators-desk; сохраняется сразу, как остальные настройки; едет в экспорте `.dchub` вместе с разделом настроек
- [x] `applyUiScale` и `UI_SCALES` в `src/lib/themes.ts`: root `font-size` 14 / 16 / 18 / 20 px + атрибут `data-ui-scale` на `<html>`. Весь UI на rem-классах Tailwind, поэтому шрифты, отступы и высоты элементов масштабируются вместе; неизвестное значение — «m»
- [x] `App.tsx`: применяется вместе с темой ещё до экрана блокировки и сразу при смене настройки (эффект на `settings["ui.scale"]`)
- [x] Переводы `settings.uiScale`, `uiScale_s/m/l/xl`, `uiScaleNote` на 5 языков

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по `SettingsDialog.tsx`, `App.tsx`, `themes.ts` — 0 замечаний.

**Ограничения:** вручную в `npm run tauri dev` не проверялось. Не масштабируются: шрифт терминала (своя настройка `terminal.fontSize`), иконки lucide (размер в px), ширины панелей и диалогов, заданные в px (`w-[640px]` и т. п.).

---

## Этап 52: SSH-консоль входит не тем ключом — IdentitiesOnly — ВЫПОЛНЕНО (2026-12-02)

**Проблема:** консоль с ключом в настройках подключалась, хотя этот ключ на сервере уже закомментирован. Команда `ssh … -i <ключ>` без `IdentitiesOnly` сначала предлагает серверу все ключи из ssh-agent; в агенте лежал другой (новый) ключ этого сервера — вход шёл по нему, а ключ консоли не использовался. В обычном терминале с `-o IdentitiesOnly=yes` тот же вход отказывал — выглядело как «кеширование» подключений.

- [x] `buildSshCommand` (`src/lib/connectionString.ts`): если у консоли указан ключ — `-o IdentitiesOnly=yes` (ssh предлагает только ключ из `-i`; passphrase через агент работает — агент отдаёт тот же ключ). Если в «доп. аргументах» уже есть `IdentitiesOnly` — не добавлять, решает пользователь. Консоли без ключа — без изменений
- [x] Та же строка уходит в «Копировать» — копируемая команда совпадает с выполняемой

Проверки: `npx tsc --noEmit`, `ts-metrics.sh src/lib/connectionString.ts` — без замечаний; вывод `buildSshCommand` проверен для консоли с ключом, без ключа и с `IdentitiesOnly` в доп. аргументах.

**Ограничения:** консоль, у которой в настройках указан не тот ключ, теперь перестанет подключаться — раньше это маскировал агент; путь ключа надо поправить. Вручную в `npm run tauri dev` не проверялось. Отдельно замечено, не исправлено: askpass-файл пароля `/tmp/.consoleswork_pw_<pid>` один на все консоли (последняя консоль с паролем перезаписывает его) и не удаляется после выхода из приложения.

---

## Этап 53: Пароль SSH не пишется в файл — askpass через env — ВЫПОЛНЕНО (2026-12-02)

**Проблема:** пароль сервера писался в askpass-скрипт `/tmp/.consoleswork_pw_<pid>` — один файл на всё приложение: каждая консоль с паролем перезаписывала его, и консоль, открытая раньше, могла отправить пароль от другого сервера. Файл не удалялся и жил до перезагрузки; права `0700` выставлялись уже после записи. Passphrase-скрипт `/tmp/.consoleswork_askpass_<pid>` тоже один на процесс — две консоли, открытые одновременно, могли перетереть друг другу passphrase.

- [x] Один постоянный askpass-скрипт без секрета в папке приложения (`<data_dir>/consoles-work/askpass.sh`): `pty_manager::init` → `write_askpass_script` — старый файл удаляется, новый создаётся `create_new` сразу с правами `0700`, подменённый файл не используется; печатает переменную `CONSOLESWORK_ASKPASS_SECRET`. Не записался — ssh спрашивает секрет в терминале, как раньше. Папка — новая `db::app_dir()` (её же использует `db_path`)
- [x] Пароль сервера — в env процесса ssh своей консоли, passphrase — в env `ssh-add`; на диск секреты не попадают, у каждой консоли — свой
- [x] При старте (`remove_legacy_secrets`) удалить остатки старых версий: `/tmp/.consoleswork_pw_*`, `/tmp/.consoleswork_askpass_*`, `/tmp/.devconsole_pw_*`, `/tmp/.devconsole_askpass_*`
- [x] README (ограничение 9), CLAUDE.md — описание


Проверки: `cargo test --lib pty_manager` (6 тестов, новые: скрипт печатает секрет из env как есть — кавычки, `$`, обратные кавычки — и создаётся с правами 700; удаляются только старые файлы с секретами), `cargo clippy --lib` и `rust-metrics.sh` по `pty_manager.rs`, `db.rs` — без замечаний.

**Ограничения:** пока сессия жива, пароль лежит в окружении процесса ssh — его видит тот же пользователь ОС (`ps eww`) и наследуют `ProxyCommand` / `LocalCommand`. Вход по паролю вручную в `npm run tauri dev` не проверялся.

---

## Этап 54: SSH-ключи в зашифрованной базе приложения — ВЫПОЛНЕНО (2026-12-03)

**Зачем:** ключ консоли был только путём к файлу на диске. Теперь ключ можно импортировать «к себе»: он хранится в SQLCipher-базе, едет в шифрованном `.dchub` (по галочке) и при подключении попадает в ssh, не появляясь на диске в открытом виде.

**Как ключ попадает в ssh (решение):** ни аргументом (ssh так не умеет, аргументы видны в `ps`), ни временным файлом (расшифрованный ключ на диске всё время сессии, ssh может перечитать его при переподключении/ProxyJump, после падения файл остаётся), ни переменной окружения (окружение процесса на момент запуска видно в `ps eww` всю сессию — проверено, от этого варианта отказались по ходу работы). Сделано так: **отдельный ssh-agent на сессию** — команда консоли запускается как `ssh-agent sh -c '<загрузка>; exec ssh …'`; ключ передаётся в `ssh-add -` через **одноразовый именованный канал** (FIFO, права 600, папка `<app_dir>/run` с правами 700): бэкенд в фоне ждёт, пока обёртка откроет канал (до 30 с), пишет ключ и удаляет канал. Содержимое канала живёт только в памяти ядра. На диск пишется только публичный ключ (`<app_dir>/ssh-keys/<id>.pub`, `-i <pub> -o IdentitiesOnly=yes` — ssh берёт приватную часть из агента). Агент сам завершается в течение ~10 с после выхода ssh (закрыли вкладку / приложение упало). С `-A` на сервер уходит агент только с ключом этой консоли; системный агент пользователя не трогается. Проверено на OpenSSH 10.5: `ssh-add -` читает ключ из stdin, `IdentityFile` может указывать на `.pub` при ключе в агенте; ключа нет в `ps eww`; агент уходит через 8 с после сессии.

- [x] БД (`db.rs`): таблица `ssh_keys` (id, name, private_key, public_key, created_at), колонка `consoles.ssh_key_id` (миграция); `load_ssh_keys`, `get_ssh_key`, `insert_ssh_key`, `rename_ssh_key`, `delete_ssh_key` — удаление и отвязка консолей одной транзакцией
- [x] `ssh_vault.rs` (новый): `import_file` — приватный ключ (выбран `.pub` — берётся пара), PuTTY — отказ с подсказкой; публичная часть из заголовка OpenSSH (`.pub` той же пары — ради комментария), иначе `.pub` рядом, иначе `ssh-keygen -y -P ""` (PEM без passphrase); тот же отпечаток — возвращается уже сохранённый ключ. `list`, `rename`, `delete`, `save_to_file` (600 + `.pub`), `launch_key`, `records` / `import_records` для `.dchub`. Ошибки — коды (`notPrivateKey`, `puttyKey`, `noPublicKey`, `keyNotFound`, …), фронт переводит. Приватный ключ на фронт не отдаётся. Разбор ключей — функции `ssh_keys.rs` (стали `pub(crate)`)
- [x] Команды: `list_stored_ssh_keys`, `import_ssh_key`, `rename_stored_ssh_key`, `delete_stored_ssh_key`, `save_stored_ssh_key`; `ConsoleConfig` / `ConsoleFields` / `SpawnRequest` — поле `ssh_key_id`
- [x] `pty_manager::spawn`: `VaultKey` (ключ + канал, канал удаляется в `Drop`), `vault_agent_command`, `VAULT_LOADER`; passphrase задана — через askpass, нет — `ssh-add` спрашивает её в терминале (`SSH_ASKPASS_REQUIRE=never`, askpass с паролем сервера не мешает). Не загрузился ключ — строка в терминале, ssh всё равно запускается. Windows — ошибка `vaultUnsupported`. При старте папка каналов очищается. `Cargo.toml`: `libc` (unix) для `mkfifo` / `O_NONBLOCK`
- [x] Askpass не отвечает на повтор «Bad passphrase» — `ssh-add` с неверной passphrase раньше переспрашивал бесконечно (и для ключей-файлов: открытие вкладки зависало)
- [x] Процесс закрытой сессии забирается (`child.wait()` в `forward_output`): раньше `portable-pty` оставлял его зомби до выхода из приложения, а агент сессии не завершался бы, пока жив зомби-родитель
- [x] Форма консоли: подкомпонент `SshKeyField` — переключатель «Файл / Хранилище», «В хранилище» (импорт файла из поля или выбранного в диалоге, ключ сразу выбирается), выбор из хранилища, подсказки (отпечаток, без passphrase, passphrase спросят в терминале, ключ удалён). Сохраняется ключ только из выбранного источника (`withKeySource`)
- [x] Терминал: `launchRequest(con, project, storedKeys)` → `sshKeyId` и `-i <publicKeyPath>`; «Копировать» ключ хранилища не включает (вне приложения агента с ним нет), в списке параметров — `Key: consoles.work vault`
- [x] Окно «SSH-ключи»: ключи хранилища в общем списке и аудите (`auditSsh(report, workspaces, stored)`, путь `vault:<id>`), метка «в приложении», «Сохранить в файл», «Удалить из хранилища» (с подтверждением и числом консолей); у ключа-файла — «В хранилище приложения». Стор: `storedSshKeys`, загрузка при старте вместе с деревом
- [x] Экспорт/импорт `.dchub`: `Sections.ssh_keys`, `payload.ssh_keys`; в экспорте — галочка «SSH-ключи из хранилища (N)», выключена по умолчанию, без пароля — предупреждение; импорт — до дерева, дубль по отпечатку не записывается, id сохраняется, если свободен и это UUID (чужой id в путь `.pub` не попадёт); консоли перепривязываются; в «Заменить» ключи не удаляются. Превью — счётчик, тост — сколько добавлено и сколько уже было. Шаги импорта wiki и AI вынесены в `import_wiki` / `import_ai` (сложность `import_file` ≤ 10)
- [x] Локали ×5 (`sshVault.*`, `export.includeSshKeys`, `import.*SshKeys`), CLAUDE.md, README, STATUS, CHANGELOG

Проверки: `cargo test --lib` — 27 тестов (новые: публичная часть зашифрованного ключа без `.pub` и с чужим `.pub`; `describe`; слияние записей `.dchub` — дубли, занятые и не-UUID id, битые записи; обёртка `ssh-agent` с реальным агентом — ключ загружается с верной passphrase, с неверной — сообщение без зависания, канал удалён; канал без читателя — таймаут и удаление; askpass отказывает на «Bad passphrase»), `cargo clippy --lib --tests` — без замечаний, `rust-metrics.sh` по изменённым файлам — без замечаний; `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по изменённым файлам — без замечаний. Вручную (python + pty): passphrase не сохранена — `ssh-add` спрашивает её в терминале; ключа нет в `ps eww`; агент завершается через ~8 с после выхода.

**Ограничения:** в `npm run tauri dev` и с реальным сервером сценарий целиком не проверялся. Passphrase ключа хранилища (если сохранена) лежит в окружении агента сессии — как пароль и passphrase в этапе 53. Хранилище защищено тем же встроенным ключом SQLCipher (README, ограничение 1 и 10). Консоль с ключом хранилища не видит ключи системного агента пользователя (свой `SSH_AUTH_SOCK`) — для ProxyJump через хост с ключом из агента это заметно. Windows не поддерживается.

### 54.1 Переименование ключа хранилища — ВЫПОЛНЕНО (2026-12-03)

- [x] Окно «SSH-ключи», карточка ключа хранилища: кнопка «Переименовать» — подкомпонент `RenameKeyForm` с полем прямо в карточке; Enter / «Сохранить» — сохранить (`renameStoredSshKey`, в сторе — `addStoredSshKey` с новым именем, тост), Escape / «Отмена» — выйти без изменений; Escape не всплывает до окна, поэтому окно не закрывается. Ошибка — тост, поле остаётся
- [x] Пустое имя не сохраняется: кнопка неактивна на фронте, `ssh_vault::rename` возвращает `emptyName`
- [x] Локали ×5: `sshVault.rename`, `renamePlaceholder`, `renamed`, `err.emptyName`

Проверки: `npx tsc --noEmit`, `ts-metrics.sh src/components/SshKeysDialog.tsx`, `cargo clippy --lib`, `cargo test --lib` — без замечаний. В `npm run tauri dev` вручную не проверялось.

---

## Этап 55: Сайт consoles.work — статьи, каталог страниц, CMS — В РАБОТЕ

**Цель:** вместо одностраничного `site/index.html` — сайт с лендингом, статьями и каталогом страниц (документация, FAQ), с веб-админкой. ТЗ, варианты и открытые вопросы — `docs/SITE_CMS.md`.

**Решено (2026-12-06):** делаем сейчас на **Grav 2**; через ~3 месяца (март 2027) — пересмотреть, не переделать ли на Laravel for Rust / Go (рекомендация Claude — своя CMS на Laravel for Rust после стабильной версии, `SITE_CMS.md` §4). Отдельный приватный репозиторий `devconsole-hub-site` в `/Volumes/work/devconsole-hub-site/` (git заводит владелец); веб-админка; лендинг — 5 языков как сейчас, статьи и страницы — en и ru, нет перевода — en; комментарии нужны; сначала локально в Docker; сервер — тот же VPS, что у my-kairos, деплой в его стиле. План и статус самого сайта — `devconsole-hub-site/docs/PLAN.md`, `STATUS.md`.

- [x] 55.0 Стек — Grav 2 (2.2.40), решение владельца (2026-12-06)
- [x] 55.1 Локальный стенд: `compose.yaml` (127.0.0.1:8180), образ `php:8.4-apache` + Grav + плагины; тема `consoles`, лендинг перенесён 1:1 на 5 языков, у каждого языка свой адрес (`/`, `/ru`, `/zh`, `/fr`, `/kk`)
- [x] 55.2 Статьи и каталог: шаблоны блога, статьи, документации (дерево разделов, крошки, соседние страницы), теги, пагинация, RSS, sitemap, hreflang и canonical, fallback на en с пометкой, 404, поиск
- [x] 55.3 Админка Admin2: формы статьи (описание, дата, теги, обложка), блога, документации; администратор — `scripts/new-admin.sh`
- [x] 55.4 Комментарии — плагин Comments с капчей Grav (без сторонних сервисов); поиск — simplesearch. Без модерации и почтовых уведомлений; Open Graph-картинок нет
- [x] 55.5 Первые материалы: 2 статьи (хранилище SSH-ключей, глобальные быстрые команды) и 7 страниц документации на en и ru — по README и CHANGELOG. Состав каталога владелец ещё не решил
- [ ] 55.6 Сервер: скрипты `deploy/` готовы (`01_deploy.sh`, `02_configure.sh`, `update.sh`, `restart.sh`, `backup.sh`, `content-sync.sh`, nginx, systemd) — **не запускались**; перевод домена; после переезда — удалить `site/` из репозитория приложения
- [ ] 55.7 (по желанию) пост в Telegram о новой статье через `autopost`
- [ ] 55.8 Март 2027 — пересмотр стека

Проверки (в `devconsole-hub-site`): `make check` — Pint чисто, PHPStan уровня 6 + когнитивная сложность без ошибок, смоук-тест 36/0; в Chrome — лендинг, блог, статья, документация, светлая тема, Admin2. Мобильная вёрстка внутренних страниц не проверялась.

---

## Этап 56: Параметры в быстрых командах — ВЫПОЛНЕНО (2026-12-08)

**Зачем:** команда вроде `git checkout <ветка>` не годилась для кнопки — каждый раз нужна своя ветка. Теперь в тексте команды можно оставить поля: кнопка перед запуском открывает окно со всеми полями сразу и предпросмотром итоговой команды.

**Синтаксис (решение владельца 2026-12-08):** только `??` — каждое `??` в команде становится отдельным полем («Параметр 1», «Параметр 2»…); `\??` — буквальное `??`. Сначала обсуждали именованные поля `{{?name}}` со значениями по умолчанию, списками и скрытым вводом — владелец выбрал «просто `??`». Значение вставляется как есть: кавычки, если нужны, пишутся в шаблоне. Все поля обязательные: пустое значение в `rm -rf /var/www/??` удалило бы всю папку. Последние значения запоминаются.

- [x] `src/lib/quickCommandParams.ts` (новый, чистые функции): `parseTemplate` (куски текста и полей), `hasParams`, `fillTemplate`, `missingFields`, `savedChars`, `initialValues` / `rememberValues`. Запомненные значения — настройка `quickCommands.paramValues` (JSON, ключи `<consoleId>/<commandId>` и `<commandId>`): при открытии сначала значения этой консоли, иначе последние для команды в любой консоли (глобальная команда в новой консоли), иначе пусто
- [x] Окно `dialogs/QuickCommandParamsDialog.tsx`: поля в одном окне, курсор в первом, Tab между полями; в пустом поле — текст команды перед ним (имён у полей нет); предпросмотр обновляется на каждое нажатие — значения подсвечены, пустое поле `‹N›` красным, поле под курсором в рамке. «Выполнить» (Enter) — с Enter, «В терминал» — без Enter, чтобы поправить руками; пока есть пустое поле, обе недоступны. У команды с «Показывать предупреждение» кнопка «Выполнить» красная, отдельного вопроса `ask()` нет. Esc / клик мимо — закрыть, фокус возвращается в терминал
- [x] `TerminalPanel.tsx`: `runQuickCommand` — шаги «сессия → поля (окно) → подтверждение → отправка», отправка и статистика вынесены в `sendQuickCommand`, результат окна — `submitParams`. Кнопка команды с `??` — `…` после подписи
- [x] Статистика: сэкономленные символы считает только фронт (`savedChars`: итоговая команда минус набранное в полях, +1 за Enter); `record_quick_command_run` получил аргумент `saved_chars`, `countRun` — `saved`. Без полей число то же, что раньше (длина команды + 1)
- [x] Форма команды (общая для команд консоли и глобальных): под полем «Команда» — совет про `??`, если полей нет, и «Перед запуском спросит N параметров», если есть
- [x] Локали ×5 (`quickParams.*`, плюралы `willAsk_*`), `.claude/readable-flow.md` (граница Rust ↔ TS для формулы символов), CLAUDE.md, STATUS, CHANGELOG

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по изменённым файлам — без замечаний; `cargo check`, `cargo clippy --lib`, `cargo test --lib` (27) — без замечаний; разбор шаблона — 16 сценариев (повтор, `\??`, `???`, многострочная команда, сэкономленные символы, запоминание по консоли и команде, битая настройка) прогнаны через esbuild + node. В `npm run tauri dev` вручную не проверялось.

**Ограничения:** команда, в которой `??` уже встречалось как обычный текст (глоб `ls ??`), теперь откроет окно — такое `??` нужно записать как `\??`. Многострочная команда через «В терминал» отправляет все строки, кроме последней, с Enter. Запомненные значения едут в `.dchub` вместе с разделом настроек; после импорта на другой машине ключи по id консолей не совпадут, сработают только значения по id команды.

---

## Этап 57: Тренажёр слепой печати (порт TapType) — ВЫПОЛНЕНО (2026-12-08)

**Зачем:** владелец хочет встроить терминальный тренажёр [TapType](https://github.com/rhymezip/TapType) (MIT, Python/curses) прямо в программу: кнопка с клавиатурой в заголовке окна открывает отдельное окно с тренажёром, результаты идут в общую статистику.

**Решения владельца (2026-12-08):** главное — упрощённый тест скорости («тут уже все умеют печатать»); уроки — «если не сложно, потом уберём, если что» → сделаны отдельной вкладкой LEARN в отдельных файлах. Тексты — гиковские, технические → свой режим `terminal` с настоящими командами, он же режим по умолчанию.

- [x] PRACTICE — `src/lib/typing/practice.ts` (порт `engine.py`): 300 слов + подкладка по 80, 30/50 с, первая буква запускает таймер, пробел — следующее слово, Backspace возвращает к слову с ошибкой, Alt/Ctrl+Backspace — слово целиком, до 8 лишних символов; WPM/raw/точность и разбор символов — формулы оригинала. Экран `src/components/typing/PracticeView.tsx`: три строки текста (текущая — вторая), живой WPM, итог с графиком WPM/raw по секундам, рекорд по «режим:подрежим:секунды» (настройка `typing.best`, засчитывается при точности ≥ 75%)
- [x] Режимы PRACTICE: `terminal` (новый, `src/lib/typing/terminalCommands.ts`: 161 настоящая команда — shell, git, docker, k8s, net, sys, и `mix` из всех; строки берутся целиком и делятся на слова по пробелам — флаги, пайпы, кавычки и пути набираются как есть), `code` (15 языков TapType + `all`), `english` (standard 200, 5k). Выбор — настройка `typing.practice`
- [x] LEARN (необязательная часть, убирается удалением `src/lib/typing/dojo.ts`, `src/components/typing/DojoView.tsx` и вкладки в `TypingWindow.tsx`) — порт `dojo.py`: разминка 00 (4 фазы по 15 с) + 12 уроков, подсказка masked/full/blind, режимы drill/timed/endless, раздельная клавиатура с клавишей и пальцем, вспышка ошибки, звёзды, ритм (мс ± разброс), баланс рук, тепловая карта, full flow подмешивает слабые клавиши ×4. Рекорды уроков — настройка `typing.progress` (вместо `~/.config/taptype/progress.json`), выбор — `typing.dojo`
- [x] Данные: JSON-паки TapType как есть в `src/lib/typing/data/` (+ `LICENSE` MIT), загрузка и чистка — `src/lib/typing/packs.ts`; пулы уроков совпадают с оригиналом один в один (проверено на Python). Звуки свитчей NK Cream (MIT, `src/assets/typing-sounds/` + `LICENSE`) — `src/lib/typing/sound.ts` (Web Audio, 5 вариантов щелчка, пробел/Backspace/Enter свои), вкл/выкл — `typing.muted`
- [x] Ввод при любой раскладке ОС — `src/lib/typing/keyboard.ts`, `typedChar`: раскладка определяется по буквенной клавише; не латинская — все символы (буквы, знаки, Shift+цифры) по физическим клавишам QWERTY
- [x] Окно Tauri `typing`: `app_shell::open_typing_window` (одно окно, повторно — показать), команда `open_typing_window` (async — создание окна из синхронной команды на Windows зависает), своя capability `capabilities/typing.json` (только `core:default`). `main.tsx` по `?window=typing` монтирует `TypingWindow` отдельным чанком (~120 КБ, главному окну словари не грузятся). Тема, масштаб, язык — из настроек, перечитываются при фокусе окна. **Исправлено попутно:** `on_window_event` перехватывал закрытие любого окна (прятал в трей / спрашивал выход) — теперь только главного
- [x] Кнопка ⌨ в заголовке главного окна (`Layout.tsx`)
- [x] Статистика: метрики `typing_sec`, `typing_chars`, `typing_errors`, `typing_tests` (`usageStats.ts`), запись из окна тренажёра — `src/lib/typing/typingStats.ts` (сброс раз в 30 с, при уходе в фон и закрытии; время — только пока идёт тест). В `StatsDialog.tsx` — блок «Тренажёр печати»: время, тесты и уроки, средняя скорость (верные нажатия / 5 за минуту), точность; показывается, если тренажёром пользовались за период
- [x] Локали ×5 (`typing.*`, `stats.typing*`, `settings.statsNote`), CLAUDE.md, STATUS, CHANGELOG

Проверки: `npx tsc --noEmit`, `npm run build`, `ts-metrics.sh` по новым и изменённым файлам — без замечаний; `cargo check`, `cargo clippy --lib`, `cargo test --lib` (27) — без замечаний; 80 сценариев движков (паки, PRACTICE, LEARN, рекорды, раскладки) прогнаны через vite + node; окно `?window=typing` проверено в браузере на dev-сервере: печать, ошибки, итог с графиком, LEARN с клавиатурой. В `npm run tauri dev` (настоящее окно Tauri, кнопка, запись в БД и статистику) вручную не проверялось.

**Ограничения:** тренажёр английский/латинский — русских текстов нет. Окно тренажёра не закрывается при блокировке приложения (данных из базы, кроме настроек, оно не показывает). Рекорды и выбор режимов едут в `.dchub` вместе с разделом настроек.

---

## Этап 58: Автотесты — ВЫПОЛНЕНО (2026-12-09)

**Зачем:** проект публичный, а автотестов почти нет: 27 юнит-тестов в Rust (все проходят), на фронте ни одного, CI тесты не запускает. Полный список тестов, инструменты и порядок — `docs/TESTING.md`.

### 58.1 План покрытия — ВЫПОЛНЕНО (2026-12-09)
- [x] `docs/TESTING.md`: что есть сейчас; инструменты (cargo test + tempfile/serial_test, `tauri::test`, Vitest + Testing Library + `mockIPC`, Playwright, `tauri-driver` на Linux); подготовка кода PREP-01…10 (папка данных из `CONSOLES_DATA_DIR`, in-memory база со схемой, `*_in(&Connection)`, приёмник событий вместо `AppHandle`); список тестов с id и приоритетами P0/P1/P2 — Rust по модулям (`db`, `export`, `pty_manager`, `ssh_keys`, `ssh_vault`, `security`, `ai_local`, IPC, `app_shell`), фронт (чистые функции `src/lib`, стор, компоненты, статические проверки локалей/IPC/версий), E2E, ручной чек-лист перед релизом; CI `test.yml`; порядок A–E
- [x] Попутно найдено: поиск wiki передаёт строку в `wiki_fts MATCH` без экранирования (кавычка или `-` дают ошибку FTS5) — тест R-DB-21; строка SSH-команды не экранирует поля консоли — F-CS-09

### 58.2 Инфраструктура (этап A в `docs/TESTING.md`) — ВЫПОЛНЕНО (2026-12-09)
- Фронт: Vitest 4 + jsdom + Testing Library (`vitest.config.ts` поверх `vite.config.ts`), `src/test/setup.ts` (ru, очистка, подмена IPC), фабрики `src/test/fixtures.ts`, подмена бэкенда `src/test/ipc.ts` (таблица ответов поверх `mockIPC` + журнал вызовов). Типы тестов — `tsconfig.test.json` с `@types/node`; в `tsconfig.json` тесты исключены и `types: []` — Node-типы не попадают в код приложения. Vitest 3 не взят: тянул `tinypool` с критической уязвимостью; npm 10.9 падал на разрешении peer-зависимостей (`edgesOut`) — пакеты поставлены с `--legacy-peer-deps`, `npm ci` по lock-файлу работает
- npm-скрипты: `test` (Vitest + `tsc -p tsconfig.test.json`), `test:watch`, `test:coverage`, `test:rust`, `test:all`
- Rust: `db::app_dir()` берёт папку из env `CONSOLES_DATA_DIR`; из `db::init` вынесены `open_or_replace` (шаги 1–2) и `prepare` (3–5); `#[cfg(test)] db::testing` — `fresh_db()` (зашифрованная база во временной папке, тесты с ней по одному, пустые таблицы), `memory_db()`, фабрики дерева, `key_pair`, `temp_dir`. `pty_manager`: события сессий — через приёмник (`EventSink`), `init(AppHandle)` подставляет emit, тесты — список; `ssh_keys::home_dir` в тестах подменяется в потоке теста. Крипто-крейты (pbkdf2, sha2, hmac, argon2, blake2) в dev-профиле с `opt-level = 3`: Argon2 в тестах 1,9 с → 0,1 с
- CI: `.github/workflows/test.yml` — фронт (version:check, tsc ×2, Vitest с покрытием) и `cargo test` на Linux/macOS/Windows; `build.yml` по тегу — `needs: tests`. `.gitattributes`: `*.dchub binary`; `coverage/` в `.gitignore`

### 58.3 P0 — безопасность и данные (этап B) — ВЫПОЛНЕНО (2026-12-09)
- Rust (27 → 72): `db.rs` — схема и миграции старой базы, шифрование файла, перенос незашифрованной базы, каскады, отвязка ключей, `security.*` не наружу, поиск wiki; `export.rs` — неверный/лишний пароль, порча каждой части файла, свежие соль и nonce, нет открытого текста, «Объединить»/«Заменить», повторный импорт, чужой пароль и команды из настроек не применяются, ключи и ссылки консолей, **золотые файлы v0.2.0** (`src-tauri/tests/fixtures/`, генератор — `cargo test write_golden_files -- --ignored`); `security.rs` — весь цикл пароля, испорченный хеш, запрет записи с фронта; `ssh_vault.rs` — импорт и коды отказов, PEM через ssh-keygen, дубли, приватная часть не на фронт и не на диск, права при сохранении; `ssh_keys.rs` — права только у ключей, безопасное создание ключа; `pty_manager.rs` — запуск и вывод, пароль только в env своего процесса, не в `ps`, ключ хранилища не в аргументах и env, нет ключа — нет канала, права канала; `commands.rs` — поля Rust-структур = поля TS-интерфейсов
- Фронт (0 → 65): `connectionString` (разбор строки настоящим `sh`), `links`, `serversMarkdown`, `tree` (поиск без секретов), `LockScreen`, `ExportDialog`, `ImportDialog`, `MarkdownMessage`/`LinkifiedText`, `src/test/contracts.test.ts` — команды и аргументы фронт ↔ Rust, переводы ×5 (ключи с учётом форм множественного числа, подстановки, ключи из кода, коды ошибок хранилища), `invoke` только в `tauriCommands.ts`
- Тесты-контракты проверены порчей: переименованный аргумент `resize_pty` и поле `sshHost` в TS — тест падает

### 58.3а Исправить найденное — ВЫПОЛНЕНО (2026-12-09)
- Поиск wiki: строка пользователя → набор слов по началу (`fts_query` в `db.rs`), спецсимволы FTS5 не дают ошибку
- Индекс поиска wiki отставал от таблицы (найдено тестом R-DB-19/22): триггеры `wiki_fts_*` в схеме, `upsert_wiki_page` — `ON CONFLICT DO UPDATE` вместо `INSERT OR REPLACE`, правка данных №2 — разовая перестройка индекса
- SSH-команда: хост, пользователь, путь к ключу экранируются для `sh -c` (`shellQuote` в `connectionString.ts`), перед адресом `--`; доп. аргументы — как есть

### 58.3б Правило про тесты — ВЫПОЛНЕНО (2026-12-09)
- `docs/RULES.md`, п. 4 (решение владельца): фича или исправление — вместе с тестом, баг — сначала воспроизводящий тест; задача не завершена, пока `npm test` и `npm run test:rust` не проходят
- `docs/TESTING.md`, раздел 0 «Где продолжить»: какие тесты в каких файлах готовы и порядок этапа C для следующей сессии

### 58.4 P1 — ежедневная логика (этап C) — ВЫПОЛНЕНО (2026-12-09)
- Rust 72 → 112: `db.rs` (каскад AI, порядок дерева, правка полей без потерь, JSON-колонки с мусором, копии консоли и проекта, счётчик быстрых команд в т. ч. из 4 потоков, флаги, перенос консолей, страницы wiki узла, статистика с отсевом мусора и устареванием, порядок сообщений AI), `export.rs` (выбор воркспейсов, выключенные разделы, порядок, чаты, «Заменить» для глобальных команд, 1000 консолей + 500 страниц), `pty_manager.rs` (ввод и размер окна, закрытие без зомби, папка и переменные, мгновенный выход, UTF-8 на любых границах), `ssh_keys.rs` (отпечаток и randomart против `ssh-keygen -lv`, форматы ключей, строки конфига, `Include` с glob и циклом, скан временного HOME), `ai_local.rs` (поддельный `claude`: стриминг, ошибка со stderr, отмена, `check`), `commands.rs` (значения по умолчанию, `save_text_file`)
- Подготовка: `ai_local::run` → `start(bin, req, emit)` с приёмником событий (PREP-06); `ssh_keys::home_dir` подменяется в потоке теста
- Фронт 65 → 226: `quickCommandParams`, быстрые команды (черновик, группы, глобальный набор, статистика, цвета), `treeOrder` (+1000 случайных бросков), `sshAudit` (каждая проблема), `sshVault`, `aiProviders` (запросы, SSE, стриминг на подменённом `fetch`), стор целиком, компоненты: ErrorBoundary, окно параметров, форма консоли, диалоги воркспейса/проекта, окно быстрых команд, `TerminalPanel` (xterm и события подменены), `TreePanel` (клик, поиск, F2, перетаскивание мышью), «SSH-ключи», `WikiPanel` (TipTap в jsdom)
- **Исправлено по тестам** (сначала падающий тест, затем правка): закрытие вкладки не завершало программу, не читающую ввод (`pty_manager::hang_up` — SIGHUP группе на переднем плане и шеллу консоли); одинаковые id вкладок и тостов, созданных в одну миллисекунду (`crypto.randomUUID()` в `appStore.ts`)
- Не сделано: R-SK-18 (нужна подмена окружения `ssh-add`)

### 58.5 E2E (этап D) — ВЫПОЛНЕНО (2026-12-09)
- Интерфейс в браузере: Playwright (`playwright.config.ts`, `npm run test:e2e`), Chromium + WebKit; поддельный бэкенд Tauri `e2e/ui/fake-backend.js` (данные в `localStorage`, PTY-эхо, журнал вызовов); 12 сценариев `e2e/ui/app.spec.ts` (E2E-UI-01…08) — 72 прогона подряд без падений
- Настоящее приложение: `scripts/e2e-app.sh` (`npm run test:e2e:app`) — `docker/Dockerfile.e2e` поверх сборщика Linux (Xvfb, WebKitWebDriver, `tauri-driver`, sshd), отладочная сборка со своими `node_modules`/`target` в томах Docker; свой клиент WebDriver без зависимостей `e2e/app/webdriver.mjs` (WebdriverIO отклонён: +14 уязвимостей), сценарии `e2e/app/app.test.mjs` на `node:test`: зашифрованная база, локальная консоль (TERM, UTF-8, папка проекта), SSH по паролю / ключу с passphrase / ключом хранилища, перезапуск без остатков ssh и ssh-agent, окно тренажёра
- CI: задания `e2e-ui` (каждый push/PR) и `e2e-app` (main и теги), `cargo clippy -D warnings` на Linux
- Не автоматизировано: E2E-APP-06 (нативный диалог выбора файла), E2E-UI-09 (снимки зависят от ОС), R-APP-02 (только настоящий runtime) — в ручном чек-листе `docs/TESTING.md`, 6.3

### 58.6 P2 (этап E) — ВЫПОЛНЕНО (2026-12-09)
- Rust 112 → 116: подписи трея и диалога выхода на 5 языках (`app_shell.rs`), скан без ssh-agent (подмена окружения `ssh-add` в потоке теста), импорт wiki без дерева
- Фронт 226 → 297: тренажёр (движки, рекорды, раскладка, паки, лицензии), статистика использования (fake timers), темы/масштаб/цвета wiki/иконки, версии и `version:bump` на копии файлов, CSP и права окна тренажёра, корень приложения (вход с паролем, горячие клавиши), настройки (язык, предпросмотр темы, пароль, глобальные команды), AI-панель (HTTP и Claude CLI), статистика, палитра и поиск по wiki, окно тренажёра
- Ручной чек-лист перед релизом — списком в `docs/TESTING.md`, 6.3

---

## Этап 59: Английский язык по умолчанию — ВЫПОЛНЕНО (2026-12-10)

**Зачем:** при первом запуске (в настройках нет `ui.language`) интерфейс должен быть на английском, а не на русском. Выбранный в настройках язык остаётся как есть.

- [x] Фронт: одно умолчание `DEFAULT_LANGUAGE = "en"` в `src/lib/i18n.ts` (`lng`, `fallbackLng`), им пользуются `App.tsx` (экран блокировки и главное окно), `TypingWindow.tsx`, подсветка кнопки языка в `SettingsDialog.tsx`
- [x] Rust: `app_shell.rs` — константа `DEFAULT_LANGUAGE = "en"`; трей, меню «О программе» и диалог выхода без настройки и для неизвестного языка — на английском (русский — отдельной веткой `"ru"`)
- [x] Тесты: F-UI-21 (`src/App.test.tsx`) — без `ui.language` экран входа на английском, выбранный язык остаётся; R-APP-01 — запасной язык английский; E2E-APP-08 — настоящее приложение стартует на английском, язык переключается на русский в настройках. Общие тесты фронта (`src/test/setup.ts`) и E2E интерфейса (`openApp`) идут на русском — язык им задаётся явно

**Решение владельца:** особого случая для старых баз нет — у тех, кто язык в настройках не выбирал (ключа `ui.language` нет), после обновления интерфейс тоже станет английским. БД не меняется, миграций нет.

---

## Этап 60: Порог на размер файлов — ВЫПОЛНЕНО (2026-12-14)

**Зачем:** самые большие файлы растут там, где идёт работа (`db.rs`, `TerminalPanel.tsx`), и ничто этого не останавливает.

- [x] Тест F-STAT-10 (`src/test/project.test.ts`, идёт в `npm test` и CI): файл кода — до 800 строк; шесть уже больших не растут выше потолка из `CEILINGS`. Тесты внутри `.rs` не считаются. Разрезали файл — потолок снизить
- [ ] Сами большие файлы не разрезаны — по одному, когда в них идёт работа

---

## Этап 61: Сведения с сайта в «О программе», основа уведомлений — ВЫПОЛНЕНО (2026-12-22)

**Зачем:** показать в «О программе» новую версию и кошелёк для поддержки проекта из `https://consoles.work/app/v1/info`; подготовить всплывающие уведомления, которые позже начнёт отдавать сайт.

- [x] `src/lib/serverInfo.ts`: `fetchServerInfo` (без cookie, обрыв через 10 с), разбор ответа по частям, `isNewerVersion`, `visibleNotices`
- [x] `AboutDialog.tsx`: последняя версия или доступна новая («Скачать», «Что нового»), кошелёк с сетью и копированием адреса; сайт недоступен — «Повторить»
- [x] `ServerNotices.tsx` (в `MainApp`): запрос при запуске и раз в 6 часов, карточка справа сверху, по одной; закрытые — настройка `notices.dismissed` (последние 100); выключатель — «Настройки → Интерфейс», `notices.enabled`, по умолчанию включено
- [x] CSP: `https://consoles.work` в `connect-src`; тексты на 5 языках; тесты F-SI-01…07, F-UI-22…24, E2E-UI-10; формат — `docs/SERVER_API.md`
- [x] 61.1 QR-код кошелька в «О программе» отдельной кнопкой рядом с копированием (2026-12-22): `AddressQr` в `AboutDialog.tsx`, библиотека `uqr` 0.1.3 (MIT, без зависимостей), рисуется локально, в коде только адрес — как на сайте. Чёрным по белому в любой теме; в низком окне диалог прокручивается к коду
- [x] Сайт отдаёт поле `notices` (2026-12-22); доработки приложения — этап 62

---

## Этап 62: Уведомления с сайта — доработки — ВЫПОЛНЕНО (2026-12-22)

ТЗ — `docs/SERVER_NOTICES_TZ.md`; сайт — `docs/NOTICES.md` в `devconsole-hub-site`; формат — `docs/SERVER_API.md`.

- [x] Первый запуск (настройки `notices.dismissed` нет): после первого удачного ответа непрочитано только самое новое подходящее сообщение — `readOnFirstRun` в `serverInfo.ts`; запрос не удался — ничего не сохраняется
- [x] Заголовок и текст — всегда на одном языке: `noticeContent` вместо `localized`
- [x] Поле `date` в карточке и списке, на языке интерфейса; нет или испорчено — без даты
- [x] «Колокольчик» в заголовке окна (`NoticesBell` в `ServerNotices.tsx`): число непрочитанных, список; открыли — всё прочитано, выделение остаётся до закрытия; Escape, клик снаружи
- [x] Состояние одно на карточку и список — `src/hooks/useNotices.ts`: последний ответ (`notices.cache`, как пришёл) и прочитанные id лежат в настройках, поэтому список и непрочитанная карточка доступны и без сети
- [x] 62.1 Карточка — в правом нижнем углу (2026-12-22, было справа сверху); пока она открыта, тосты встают слева от неё (`Toast.tsx`)
- [x] Тесты F-SI-08…10, F-UI-25, F-UI-26, E2E-UI-11; обновлены F-SI-01, 02, 04…06, F-UI-23, 24
- Ограничение: обе настройки едут в `.dchub` вместе с разделом «Настройки» — на новом компьютере прочитанное остаётся прочитанным

---

## Этап 63: Кнопки заголовка окна слева — ВЫПОЛНЕНО (2026-12-22)

- [x] `Layout.tsx`: Tree, AI, Wiki, ⚡, SSH-ключи и тренажёр печати — слева; справа остались статистика, «колокольчик» и Settings
- [x] 63.1 Ссылка на сайт «Consoles.work» из заголовка убрана (этап 26): она есть в «О программе»
- [x] Тест E2E-UI-12

---

## Этап 64: Звук клавиш в терминале — ВЫПОЛНЕНО (2026-12-22)

Набор в консоли звучит как в тренажёре печати (те же записи, `src/lib/typing/sound.ts`).

- [x] `TerminalPanel.tsx`: щелчок на физическое нажатие клавиши, а не на ввод в сессию — вставка, быстрые и стартовые команды, отчёты мыши молчат; молчат и модификаторы, сочетания с Cmd, автоповтор (`keyPressChar` в `sound.ts`)
- [x] Настройка `terminal.keySound` — «Настройки → Терминал», по умолчанию включено; звук тренажёра (`typing.muted`) от неё не зависит
- [x] `sound.ts`: после паузы в наборе аудиовыход засыпает — главное окно открыто весь день, незачем держать звуковое устройство занятым
- [x] Тесты F-TY-13, F-TY-14; дополнены F-UI-08, F-UI-12

---

## Этап 65: Частый опрос уведомлений — ВЫПОЛНЕНО (2026-12-22)

**Зачем:** запрос раз в 6 часов на деле означал «только при запуске».

- [x] `useNoticesRefresh` (`src/hooks/useNotices.ts`): при запуске и каждые 30 минут; срок сверяется с часами раз в минуту и при возврате в окно (сон, трей); неудачный запрос повторяется через 5 минут
- [x] Подсказка настройки на 5 языках, `docs/SERVER_API.md`; тест F-UI-27

---

## Этап 66: Звук в AppImage — ВЫПОЛНЕНО (2026-12-22)

**Зачем:** AppImage молчит у всех: внутри библиотеки GStreamer без плагинов, а системные плагины он не видит. `.deb` звук воспроизводит (проверено в чистых Ubuntu 22.04, 24.04 и Debian 13 записью с виртуальной звуковой карты).

- [x] `tauri.conf.json`: `bundle.linux.appimage.bundleMediaFramework` — плагины GStreamer внутри, файл 94,7 МБ вместо 85,6
- [x] Пересобрано; в контейнере Ubuntu 22.04 звук тренажёра дошёл до виртуальной звуковой карты и без системных плагинов, но тише, чем у `.deb` (пик 2300 против 6980) — причина не выяснена; тест F-STAT-11
- [ ] `.deb`: у одного пользователя звука нет, в чистых системах не воспроизводится — ждём его диагностику

---

## Этап 67: Вкладки настроек на одном месте — ВЫПОЛНЕНО (2026-12-22)

Окно настроек стояло по центру экрана, а высота у вкладок разная, поэтому при переключении прыгали заголовок и сами вкладки. «Быстрые команды» были ещё и шире (780px против 640px) — вкладки сдвигались вбок.

- `SettingsDialog.tsx`: верх окна закреплён (10% высоты экрана), по высоте меняется только низ (не выше 80% экрана, дальше прокрутка); ширина у всех вкладок одна — 780px
- Тест E2E-UI-13: положение вкладок одинаково, какую ни открой

## Этап 68: Звук клавиш во всём приложении — ВЫПОЛНЕНО (2026-12-22)

- [x] `src/hooks/useKeySounds.ts` (в `MainApp`): один слушатель нажатий на окно вместо обработчика в `TerminalPanel.tsx` — консоль, wiki, AI-чат, поиск, поля диалогов; вставка, кнопки и поля только для чтения молчат
- [x] Переключатель переехал из «Настройки → Терминал» в «Интерфейс»; имя настройки прежнее (`terminal.keySound`), чтобы выбор не потерялся; у тренажёра печати свой (`typing.muted`)
- [x] Тесты F-TY-15, E2E-UI-14
- Тишину в `.deb` у одного пользователя это не исправляет: тренажёр играет звук той же функцией (этап 66)

---

## Этап 69: Громкость щелчков клавиш — ВЫПОЛНЕНО (2026-12-22)

- [x] Ползунок в «Настройки → Интерфейс» под переключателем (`src/components/KeySoundSetting.tsx`), 10–300 %, шаг 10; настройка `terminal.keySoundVolume`, по умолчанию 100 % — прежнее усиление 0,6
- [x] `setKeyVolume` в `src/lib/typing/sound.ts`; тренажёр печати берёт ту же громкость при загрузке настроек (и при возврате фокуса)
- [x] Потолок 300 % — по самой громкой записи (Backspace, пик 0,55); при наложении щелчков на максимуме возможно лёгкое обрезание
- [x] Тесты F-TY-16, F-TY-15, F-UI-12
- Полную тишину (`.deb`) это не исправляет

---

## Этап 19: Ключ БД из пароля пользователя — TODO

**Цель:** без пароля база не расшифровывается в принципе (сейчас пароль — только UI-гейт, а ключ SQLCipher зашит в бинарник). Попутно закрыть остальные пункты из списка ограничений README.

### 19.1 Схема ключей (envelope encryption)

Не выводить ключ SQLCipher напрямую из пароля, а использовать обёртку — тогда смена пароля не требует перешифровки всей БД:

- **DEK** (data encryption key) — случайные 32 байта, ими открывается SQLCipher: `PRAGMA key = "x'<hex DEK>'"` (raw key, без внутреннего PBKDF2 SQLCipher).
- **KEK** = Argon2id(пароль, соль), параметры ~ m=64 MiB, t=3, p=1 (≈0.5 с на проверку).
- DEK хранится только в обёрнутом виде: AES-256-GCM(KEK, DEK).
- **Ключ восстановления** (опционально, но рекомендуется): случайная строка, показывается один раз при включении пароля; второй экземпляр DEK, обёрнутый KEK из ключа восстановления. Без него забытый пароль = потеря всех данных.
- Обёртки и соли — в незашифрованном файле рядом с БД `security.json` (секретов не содержит):
  ```json
  { "version": 1, "kdf": "argon2id", "m": 65536, "t": 3, "p": 1,
    "password": { "salt": "...", "nonce": "...", "wrapped": "..." },
    "recovery": { "salt": "...", "nonce": "...", "wrapped": "..." } }
  ```
- Нет `security.json` → режим как сейчас (ключ из бинарника, без пароля).

### 19.2 Отложенное открытие БД

Сейчас `db::init()` вызывается в `setup()` до показа окна, а `get_db()` паникует, если БД не открыта.

- `main.rs` / `lib.rs`: если есть `security.json` — БД в `setup()` не открывать.
- `get_db()` → возвращать `Result` (`"Database is locked"`) вместо `expect`; все вызовы уже работают через `?` / `map_err`.
- До разблокировки DB-зависимые места должны иметь дефолты: язык трея (`ui.language` в `setup()`), `ui.closeToTray` в `CloseRequested` (`get_setting_bool` уже возвращает дефолт при ошибке — проверить).
- Тема и язык экрана блокировки: продублировать `ui.theme` / `ui.language` в `security.json` (не секрет) или использовать дефолты.
- Новая команда `unlock(password)` → Argon2id → развернуть DEK (ошибка GCM = неверный пароль) → `db::init_with_key(DEK)`. `unlock_with_recovery(code)` — аналогично.
- Новая команда `security_status()` → `{ mode: "none" | "password", unlocked: bool }` для гейта в `App.tsx` (заменяет `is_password_set`, который требует открытой БД).

### 19.3 Включение / смена / снятие

- **Включить:** сгенерировать DEK → `PRAGMA wal_checkpoint(TRUNCATE)` → `PRAGMA rekey = "x'<DEK>'"` → записать `security.json` (атомарно: tmp + rename). Перед rekey — копия `data.db.bak-<timestamp>`, удалить после успешной проверки.
- **Сменить:** проверить текущий пароль → перевернуть только обёртку `password` в `security.json` (без rekey).
- **Снять:** проверить пароль → rekey обратно на ключ из бинарника → удалить `security.json`.
- Хеш `security.passwordHash` из этапа 18 больше не нужен: при миграции — включить новый режим тем же паролем (пользователь его вводит на экране входа) и удалить старый ключ.

### 19.4 Исправить остальные ограничения из README

- [ ] `db::init()`: убрать молчаливое переименование в `data.db.plaintext_backup` при неверном ключе — показывать ошибку («БД не расшифровывается этим ключом»), а не создавать пустую базу. Старую plaintext-миграцию оставить только для файлов с заголовком `SQLite format 3`.
- [ ] `build.rs`: в release-сборке без `DB_ENCRYPTION_KEY` — падать с ошибкой вместо ключа-заглушки; добавить `cargo:rerun-if-changed=../.env` и `cargo:rerun-if-env-changed=DB_ENCRYPTION_KEY`.
- [ ] `pty_manager.rs`: askpass-скрипт с SSH-паролем — вынесено в этап 53.
- [x] Автоблокировка по бездействию — сделана в этапе 18 (визуальная, UI-оверлей).
- [ ] Автоблокировка «настоящая»: при блокировке закрывать соединение с БД (`DB` → `Mutex<Option<Connection>>`) и забывать DEK; решить, что делать с открытыми PTY-сессиями и AI-стримингом. Опция «блокировать при сворачивании в трей».
- [ ] Ограничение попыток: задержка, растущая после каждой ошибки (1 → 2 → 4 → … с), счётчик — в памяти процесса.
- [ ] Горячая клавиша «Заблокировать сейчас» (например, `Cmd+L`) и пункт в меню трея.

### 19.5 Проверка

- Unit-тесты: wrap/unwrap DEK, неверный пароль, ключ восстановления, смена пароля без rekey.
- Интеграционно на копии реальной БД: включить → перезапуск → разблокировать → данные на месте; сменить пароль; снять; неверный пароль не портит и не переименовывает файл.
- `strings data.db` и `strings <бинарник>` — ключ БД в бинарнике не помогает открыть базу в режиме пароля.
- Экспорт/импорт `.dchub` работает в обоих режимах.

### Файлы, которые нужно изменить

| Файл | Изменение |
|------|-----------|
| `src-tauri/src/security.rs` | DEK/KEK, `security.json`, unlock / enable / change / disable, recovery |
| `src-tauri/src/db.rs` | `get_db() -> Result`, `init_with_key`, rekey, убрать молчаливый backup |
| `src-tauri/src/main.rs`, `lib.rs` | отложенный `db::init`, новые команды, дефолты до разблокировки |
| `src-tauri/src/commands.rs` | `security_status`, `unlock`, `unlock_with_recovery`, `lock` |
| `src-tauri/src/pty_manager.rs` | удаление askpass-файла с паролем |
| `src-tauri/build.rs` | ошибка без ключа в release, rerun-if-* |
| `src/App.tsx`, `LockScreen.tsx` | гейт через `security_status`, ввод ключа восстановления |
| `src/components/SettingsDialog.tsx` | показ ключа восстановления, автоблокировка |
| `README.md` | обновить раздел ограничений |
