# DevConsole Hub — план покрытия автотестами

> Последнее обновление: 2026-12-09 (все этапы A–E выполнены: тесты P0–P2 — 116 Rust + 297 фронт, E2E интерфейса в Chromium и WebKit, E2E настоящего приложения в Linux-контейнере, CI; исправлены поиск wiki, экранирование SSH-команды, закрытие вкладки терминала, одинаковые id вкладок и тостов)

Документ — рабочий список: какие автотесты нужны проекту, на чём они пишутся
и в каком порядке их добавлять. Каждый тест имеет id (`R-DB-07`, `F-QP-03`…):
по нему тест ищется в коде (id стоит в комментарии над тестом) и отмечается здесь.

Статусы в таблицах: `✅` — тест уже есть, пусто — нужно написать.
Приоритеты: **P0** — безопасность и сохранность данных пользователя (секреты,
шифрование, экспорт/импорт, удаление); **P1** — основная логика, на которой
держится работа каждый день (дерево, консоли, быстрые команды, SSH-команда);
**P2** — всё остальное (интерфейс, тренажёр, темы, статистика).

---

## 0. Где продолжить (передача между сессиями)

**Сделано (2026-12-09): все этапы A–E раздела 8.** Rust 116 тестов, фронт 297, E2E
интерфейса 12 сценариев × 2 браузера, E2E настоящего приложения 5 сценариев. Не
автоматизировано и почему: R-APP-02 (окно в трей — только настоящий runtime Tauri),
E2E-APP-06 (нативный диалог выбора файла), E2E-UI-09 (снимки зависят от ОС) — эти
случаи в ручном чек-листе 6.3 или покрыты другими тестами.

Запуск: `npm test` (фронт + типы), `npm run test:rust`, `npm run test:e2e` (Playwright),
`npm run test:e2e:app` (Docker, Linux).

Где лежат готовые тесты:

| Файл | Тесты (id) |
|---|---|
| `src-tauri/src/db.rs` → `mod tests` | R-DB-01…28; правка данных №2 (перестройка индекса wiki) |
| `src-tauri/src/db.rs` → `mod testing` | не тесты — общая тестовая база и фабрики (`fresh_db`, `memory_db`, `seed_tree`, `key_pair`, `temp_dir`) |
| `src-tauri/src/export.rs` | R-EX-01…25; золотые файлы — `src-tauri/tests/fixtures/` |
| `src-tauri/src/security.rs` | R-SEC-01…07 |
| `src-tauri/src/ssh_vault.rs` | R-SV-01…09 |
| `src-tauri/src/ssh_keys.rs` | R-SK-01…18 |
| `src-tauri/src/pty_manager.rs` | R-PTY-01…21 |
| `src-tauri/src/ai_local.rs` | R-AI-01…06 (поддельный `claude` — shell-скрипт) |
| `src-tauri/src/commands.rs` | R-IPC-03…05 |
| `src/lib/*.test.ts` | F-CS, F-LN, F-SM, F-TR, F-QP, F-QC, F-SA, F-SV, F-AI |
| `src/stores/appStore.test.ts` | F-ST-01…16 |
| `src/components/*.test.tsx`, `src/components/dialogs/*.test.tsx` | F-UI-01…06, 08…11, 13, 14, 16; F-UI-07 — окно команд консоли |
| `src/test/contracts.test.ts` | R-IPC-01, 02; F-STAT-01…04 |

Подмена тяжёлого в тестах компонентов: xterm и события Tauri — `TerminalPanel.test.tsx`
(`vi.mock`), размеры строк дерева — `layoutRows()` в `TreePanel.test.tsx`, ответы на
`ask()` — `dialogAnswer` из `src/test/ipc.ts`. TipTap в jsdom работает без подмен.

Ещё готово (этап E): `src/lib/typing/typing.test.ts` (F-TY), `src/lib/usageStats.test.ts`
(F-US, fake timers), `src/lib/look.test.ts` (F-TH, F-WC, F-CI, F-AP), `src/test/project.test.ts`
(F-STAT-05, 06, 08, 09, 10), `src/App.test.tsx` (F-UI-18), `SettingsDialog`, `AiPanel`, `StatsDialog`,
`Search` (палитра и поиск по wiki), `typing/TypingWindow` — F-UI-07, 12, 15, 17, 19, 20;
`app_shell.rs` — R-APP-01.

E2E: `e2e/ui/` (Playwright, поддельный бэкенд `fake-backend.js`), `e2e/app/` (свой
клиент WebDriver + `node:test`), `scripts/e2e-app.sh`, `docker/Dockerfile.e2e`.

**Дальше** — по правилу `docs/RULES.md`, п. 4: каждая новая фича и исправление — с тестом
и id в этом документе.

Как писать новый тест: id из этого документа — в комментарий над тестом (`/// R-DB-08`,
`// F-QP-01`), строку здесь — отметить `✅`; правило — `docs/RULES.md`, п. 4. Фабрики и
подмена бэкенда — `src/test/fixtures.ts`, `src/test/ipc.ts` (фронт), `db::testing` (Rust).

---

## 1. Что есть сейчас

На 2026-12-09, после всех этапов (раздел 8):

- **Rust**: 116 тестов (`cargo test`, ~30 с) + генератор золотых файлов (`#[ignore]`) —
  все модули бэкенда; было 27.
- **Фронтенд**: 297 тестов в 34 файлах (Vitest + jsdom + Testing Library, ~10 с) — все
  чистые функции `src/lib`, стор, компоненты (с подменой xterm и событий Tauri),
  контракты фронт ↔ Rust и переводов, версии, CSP и права окон; было 0.
- **E2E интерфейса**: 12 сценариев в Chromium и WebKit (Playwright, поддельный бэкенд).
- **E2E настоящего приложения**: 5 сценариев в Linux-контейнере (`tauri-driver`, sshd).
- **CI**: `.github/workflows/test.yml` — раздел 7; релиз по тегу — только после тестов.

Как устроено (подробно — `CLAUDE.md`, раздел про тесты):

- Папку данных приложения подменяет env `CONSOLES_DATA_DIR` — тесты и E2E не трогают
  базу пользователя.
- Rust: общая тестовая база `db::testing::fresh_db()` — зашифрованный файл во временной
  папке, тесты с базой идут по одному, каждый с пустыми таблицами; `memory_db()` —
  in-memory со схемой; фабрики дерева и `key_pair`. Терминал отправляет события через
  подменяемый приёмник — тесты запускают настоящие процессы без Tauri. Домашнюю папку для
  `ssh_keys` тест подменяет в своём потоке — настоящий `~/.ssh` не трогается.
- Фронт: `src/test/setup.ts` (русский интерфейс, очистка после теста), `fixtures.ts`,
  `ipc.ts` — ответы бэкенда таблицей поверх `mockIPC` и журнал вызовов.

## 2. Инструменты

| Уровень | Чем | Где лежат тесты | Запуск |
|---|---|---|---|
| Rust, юнит | встроенный `cargo test` | `#[cfg(test)] mod tests` в конце модуля | `npm run test:rust` (= `cargo test --manifest-path src-tauri/Cargo.toml`) |
| Rust, с базой и файлами | `cargo test` + `db::testing` (база во временной папке, тесты с ней — по одному); внешних крейтов не нужно | `mod tests` в модуле | то же |
| Rust, с Tauri | `tauri::test` (feature `test`: `mock_builder`, `mock_context`, `get_ipc_response`) | `src-tauri/tests/ipc.rs` | то же |
| TS, чистые функции | **Vitest 4** (`vitest.config.ts` поверх Vite-конфига — `__APP_VERSION__` и плагины те же); типы тестов — `tsconfig.test.json` с Node-типами, основной `tsconfig.json` тесты исключает | `src/**/*.test.ts` рядом с модулем | `npm test` |
| TS, стор и компоненты | Vitest + `jsdom` + `@testing-library/react` + `@testing-library/user-event`; IPC — `mockIPC` из `@tauri-apps/api/mocks` | `src/**/*.test.tsx` | `npm test` |
| E2E, интерфейс | **Playwright** против `npm run dev` с подменой IPC (`window.__TAURI_INTERNALS__` через `addInitScript`) | `e2e/ui/*.spec.ts` | `npm run test:e2e` |
| E2E, настоящее приложение | `tauri-driver` + WebdriverIO, **только Linux/Windows** (у WKWebView на macOS нет WebDriver) | `e2e/app/*.spec.ts` | в CI на Ubuntu под `xvfb-run` |
| Покрытие | `cargo llvm-cov`, `vitest --coverage` (provider `v8`) | — | `npm run test:coverage` |

Новые npm-скрипты: `test` (`vitest run`), `test:watch`, `test:coverage`,
`test:rust`, `test:e2e`, `test:all` (всё, кроме E2E на настоящем приложении).

Ключ БД для тестов не нужен: `build.rs` без `DB_ENCRYPTION_KEY` подставляет
dev-ключ. В CI ключ **не задавать** — тесты не должны зависеть от боевого ключа.

---

## 3. Подготовка кода (до тестов)

Без этих правок часть тестов либо невозможна, либо опасна. Каждая правка —
маленькая и поведение приложения не меняет.

| id | Что сделать | Зачем | |
|---|---|---|---|
| PREP-01 | `db::app_dir()` берёт папку из env `CONSOLES_DATA_DIR`, если она задана (иначе как сейчас) | тесты и E2E работают со своей временной папкой, а не с базой разработчика; askpass-скрипт и FIFO хранилища тоже уходят туда | ✅ |
| PREP-02 | Вынести из `init()` функцию `prepare(conn: &Connection)` — PRAGMA, `SCHEMA`, `MIGRATIONS`, `apply_data_migrations`, чистка статистики; `#[cfg(test)] fn test_conn() -> Connection` — in-memory база с полной схемой | логику SQL тестировать на изолированной базе в каждом тесте, без глобального состояния | ✅ |
| PREP-03 | Публичные функции `db.rs` — тонкая обёртка над `*_in(&Connection, …)` (как уже сделано у `write_order` / `next_sort_order_in`). Переводить по мере написания тестов, начиная с P0 | тест каждой функции на своей in-memory базе, тесты идут параллельно | не понадобилось: `fresh_db()` хватает, все тесты базы — ~0,5 с |
| PREP-04 | Для того, что всё же идёт через глобальную базу (`export::import_file`, `ssh_vault::import_file`, `security::*`) — тестовый `db::init_at(path)` + `#[serial]` | интеграционные тесты экспорта/импорта целиком | ✅ иначе: `db::testing::fresh_db()` |
| PREP-05 | `pty_manager`: отправку событий (`pty-output`, `pty-exit`) спрятать за функцию-приёмник, которую тест подменяет (канал `mpsc`) | тест «запустили `echo` → получили вывод → получили выход» без Tauri | ✅ |
| PREP-06 | `ai_local::stream_answer` — то же: приёмник событий вместо `AppHandle`; путь к бинарнику в `run` — параметром | тест на фейковом `claude` (shell-скрипт, печатающий stream-json) | ✅ `ai_local::start` |
| PREP-07 | `vitest.config.ts` (или секция `test` в `vite.config.ts`): `environment: "jsdom"`, `setupFiles: src/test/setup.ts` — i18n на `ru` перед каждым тестом (у приложения по умолчанию `en`), `mockIPC`, `@testing-library/jest-dom`, `crypto.randomUUID` | общая база фронтовых тестов | ✅ |
| PREP-08 | `src/test/fixtures.ts` — фабрики `workspace()`, `project()`, `console()`, `quickCommand()`, `storedKey()`, `sshKeyFile()` с разумными значениями по умолчанию | короткие и читаемые тесты | ✅ (+ Rust — `db::testing`) |
| PREP-09 | `src/test/ipc.ts` — фейковый бэкенд в памяти для `mockIPC`: дерево, настройки, wiki, AI-сессии; журнал вызовов `invoke` | тесты стора и компонентов без Rust | частично: таблица ответов, без состояния |
| PREP-10 | Workflow `.github/workflows/test.yml` (раздел 6) | тесты гоняются на каждый push и PR | ✅ |

---

## 4. Список тестов — Rust (`src-tauri/src`)

### 4.1 `db.rs` — база, схема, миграции

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-DB-01 | `data_migrations_collapse_tree_once`: правка данных применяется один раз, `user_version` = число правок | юнит | P1 | ✅ |
| R-DB-02 | `reorder_moves_project_to_other_workspace_and_new_nodes_go_last` | юнит | P1 | ✅ |
| R-DB-03 | Новая база: `prepare` создаёт все таблицы и `wiki_fts`; повторный `prepare` на той же базе не падает и данные не трогает | юнит | P0 | ✅ |
| R-DB-04 | Миграции `MIGRATIONS` на базе старой схемы (до `ssh_key_id`, `quick_commands`, `hosting`, `icon`): колонки добавлены, старые строки читаются с дефолтами | юнит | P0 | ✅ |
| R-DB-05 | Шифрование: файл, созданный через `open_encrypted`, не открывается без ключа и не содержит открытого текста (поиск известной строки в байтах файла) | интегр. | P0 | ✅ |
| R-DB-06 | `open_encrypted` на незашифрованной базе → `None`; `init_at` переносит её в `*.db.plaintext_backup` и создаёт новую зашифрованную | интегр. | P0 | ✅ |
| R-DB-07 | `PRAGMA foreign_keys=ON`: удаление воркспейса каскадом удаляет проекты и консоли; удаление проекта — его консоли | юнит | P0 | ✅ |
| R-DB-08 | Каскад AI: удаление сессии удаляет её сообщения; `clear_ai_session_messages` чистит только свою сессию | юнит | P1 | ✅ |
| R-DB-09 | Воркспейс: создать → `load_all_workspaces` вернул его с проектами и консолями в порядке `sort_order` | юнит | P1 | ✅ |
| R-DB-10 | `update_workspace_fields`, `update_project_fields`, `update_console_config_fields` меняют только свои поля, остальные (sort_order, is_expanded, quick_commands) не теряются | юнит | P1 | ✅ |
| R-DB-11 | `env_vars`, `tags`, `quick_commands` пишутся JSON-строкой и читаются обратно; битый JSON в колонке не роняет загрузку всего дерева (ожидаемое поведение зафиксировать) | юнит | P1 | ✅ |
| R-DB-12 | `clone_console_by_id`: новый id, имя «… (copy)», sort_order — последний в проекте, остальные поля (SSH, быстрые команды, ключ хранилища) скопированы | юнит | P1 | ✅ |
| R-DB-13 | `clone_project_by_id`: проект и все консоли с новыми id, ссылки консолей на новый проект | юнит | P1 | ✅ |
| R-DB-14 | `record_quick_command_run`: +1 к `runCount`, `savedChars` += переданное; чужие команды не меняются; нет консоли / нет команды — ошибка, данные целы | юнит | P1 | ✅ |
| R-DB-15 | `set_node_expanded`: воркспейс и проект — пишется; консоль — молча ничего | юнит | P2 | ✅ |
| R-DB-16 | `update_node_danger`: проект и консоль — пишется; другой тип — `Err` | юнит | P1 | ✅ |
| R-DB-17 | `reorder_nodes` для консолей: перенос в другой проект, порядок в обоих проектах корректный; пустой список — без изменений | юнит | P1 | ✅ |
| R-DB-18 | `next_sort_order`: пустой родитель → 0, иначе max+1; у воркспейсов — без родителя | юнит | P2 | ✅ |
| R-DB-19 | Wiki: `upsert_wiki_page` создаёт и обновляет страницу, индекс поиска — вместе с ней (по новому заголовку находит, по старому — нет). **Было сломано**, исправлено 2026-12-09 — триггеры индекса, обновление на месте, разовая перестройка индекса старых баз | юнит | P1 | ✅ |
| R-DB-20 | `load_wiki_pages`: закреплённые первыми, затем по `updated_at` убыв.; только свой `parent_type`+`parent_id` | юнит | P1 | ✅ |
| R-DB-21 | `search_wiki_fts`: строка пользователя — слова по началу, все обязательны; спецсимволы FTS5 (`"`, `*`, `-`, `NEAR`, скобки) не дают ошибку (**исправлено** 2026-12-09) | юнит | P0 | ✅ |
| R-DB-22 | Удалённая страница не находится поиском и не «отдаёт» свои слова новой странице с тем же rowid (было — исправлено вместе с R-DB-19) | юнит | P1 | ✅ |
| R-DB-23 | SSH-ключи: `insert`/`get`/`rename`/`load`; `delete_ssh_key` отвязывает консоли (`ssh_key_id` = ''), другие консоли не трогает | юнит | P0 | ✅ |
| R-DB-24 | Настройки: `set_setting_value` перезаписывает; `get_setting_bool` — `"true"`/`"1"`/`"false"`/мусор/нет ключа; `get_all_settings` **не отдаёт** ключи `security.*` (защита есть — тест её закрепляет) | юнит | P0 | ✅ |
| R-DB-25 | `record_usage_stats`: одна строка на (день, час, консоль, метрика), повторная запись суммирует; невалидные строки (`day` не 10 символов, `hour` 24 или −1, `value` ≤ 0, пустая метрика) пропускаются, остальные пакета пишутся | юнит | P2 | ✅ |
| R-DB-26 | `prune_usage_stats`: старше 31 дня удаляется, свежее остаётся; `get_usage_stats(since)` — только с `since` | юнит | P2 | ✅ |
| R-DB-27 | AI: `create_ai_session` → `load_ai_sessions` по `updated_at` убыв.; `save_ai_message` двигает `updated_at` сессии; `update_ai_message_content` | юнит | P2 | ✅ |
| R-DB-28 | Параллельная запись из нескольких потоков (`record_quick_command_run` ×100 из 4 потоков) — счётчик ровно +400 | интегр. | P1 | ✅ |

### 4.2 `export.rs` — `.dchub`

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-EX-01 | `roundtrip_with_and_without_password` | юнит | P0 | ✅ |
| R-EX-02 | `password_protected_file_asks_for_password` | юнит | P0 | ✅ |
| R-EX-03 | `merge_global_quick_skips_duplicates_and_renames_taken_ids` | юнит | P1 | ✅ |
| R-EX-04 | `old_files_without_global_quick_still_parse` | юнит | P0 | ✅ |
| R-EX-05 | `truncated_file_is_rejected` | юнит | P0 | ✅ |
| R-EX-06 | Неверный пароль → понятная ошибка (не «расшифровано мусором»); пустой пароль = без пароля (`non_empty`) | юнит | P0 | ✅ |
| R-EX-07 | Файл без пароля + пароль при импорте → ошибка расшифровки, а не успех | юнит | P0 | ✅ |
| R-EX-08 | Испорченные байты: magic, флаг, соль, nonce, длина больше файла, один бит шифротекста — каждый случай даёт ошибку, без паники | юнит | P0 | ✅ |
| R-EX-09 | **Золотой файл**: `tests/fixtures/v0.2.0.dchub` (с паролем и без), выпущенный текущей версией, читается всеми будущими версиями — защита формата | интегр. | P0 | ✅ |
| R-EX-10 | Каждое шифрование — новые соль и nonce (два экспорта одних данных дают разные байты) | юнит | P0 | ✅ |
| R-EX-11 | В файле нет открытого текста: имя хоста, пароль консоли, приватный ключ не находятся в байтах файла | юнит | P0 | ✅ |
| R-EX-12 | `preview_file`: счётчики воркспейсов, проектов, консолей, wiki, чатов и сообщений, настроек, глобальных команд, ключей совпадают с содержимым | интегр. | P1 | ✅ |
| R-EX-13 | Экспорт выбранных воркспейсов (`workspace_ids`) — только они; пустой список = все | интегр. | P1 | ✅ |
| R-EX-14 | Экспорт без раздела — раздел в payload пуст; `settings` без `quickCommands.global` | интегр. | P1 | ✅ |
| R-EX-15 | Импорт «Добавить» в базу с одноимённым воркспейсом → суффикс « (import)»; все id новые; старые данные целы | интегр. | P0 | ✅ |
| R-EX-16 | Импорт «Заменить»: дерево, wiki, AI удалены и заменены; **SSH-ключи не удалены**; настройки перезаписаны поверх | интегр. | P0 | ✅ |
| R-EX-17 | Импорт в ту же базу, из которой экспортировали (дважды подряд), — дублей id нет, ничего не падает | интегр. | P0 | ✅ |
| R-EX-18 | Wiki-перепривязка: страницы воркспейса/проекта/консоли привязаны к новым id; глобальные — как есть; страница узла, которого нет в файле, пропущена | юнит (`wiki_parent`) + интегр. | P1 | ✅ |
| R-EX-19 | Импорт wiki без дерева — страницы на старых id | юнит | P1 | ✅ |
| R-EX-20 | Настройки из файла: `security.passwordHash` **не** импортируется (чужой пароль не подхватывается); `quickCommands.global` из раздела настроек не применяется | интегр. | P0 | ✅ |
| R-EX-21 | SSH-ключи: импорт до дерева; ключ с тем же отпечатком не дублируется; консоли из файла получают id ключа в базе по карте; ссылка на ключ, которого нет нигде, остаётся как есть | интегр. | P0 | ✅ |
| R-EX-22 | AI-чаты импортируются новыми сессиями с теми же сообщениями в том же порядке | интегр. | P2 | ✅ |
| R-EX-23 | Глобальные команды «Заменить» — список ровно из файла; «Добавить» — дубли по тексту без учёта пробелов, итог `(added, skipped)` | юнит | P1 | ✅ |
| R-EX-24 | Порядок импортированных воркспейсов — после имеющихся, в порядке файла | интегр. | P2 | ✅ |
| R-EX-25 | Большой экспорт (1000 консолей, 500 страниц wiki) — укладывается в разумное время, `u32` длины не переполняется | интегр. | P2 | ✅ |

### 4.3 `pty_manager.rs` — терминал, askpass, хранилище ключей

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-PTY-01 | `drain_utf8_keeps_cut_char_for_next_read` | юнит | P1 | ✅ |
| R-PTY-02 | `drain_utf8_replaces_broken_bytes` | юнит | P1 | ✅ |
| R-PTY-03 | `env_defaults_skip_console_overrides` | юнит | P1 | ✅ |
| R-PTY-04 | `askpass_script_prints_secret_from_env_as_is` | юнит | P0 | ✅ |
| R-PTY-05 | `vault_loader_adds_key_to_session_agent_and_gives_up_on_wrong_passphrase` | интегр. | P0 | ✅ |
| R-PTY-06 | `fifo_without_reader_times_out_and_is_removed` | юнит | P0 | ✅ |
| R-PTY-07 | `legacy_secrets_removed_others_kept` | юнит | P0 | ✅ |
| R-PTY-08 | `shell_with_args_goes_through_sh` | юнит | P1 | ✅ |
| R-PTY-09 | Askpass-скрипт создаётся с правами `0700`, FIFO — `0600`; в тексте скрипта нет секрета | юнит | P0 | ✅ |
| R-PTY-10 | Askpass на «Bad passphrase…» выходит с кодом 1 и ничего не печатает (иначе бесконечный цикл ssh-add) | юнит | P0 | ✅ |
| R-PTY-11 | `env_defaults`: `LANG` без UTF-8 в системе → `en_US.UTF-8`; с UTF-8 — системный; `TERM` всегда `xterm-256color`, если консоль не задала свой | юнит | P1 | ✅ |
| R-PTY-12 | `spawn` с `ssh_password`: в окружении процесса есть `SSH_ASKPASS`, `SSH_ASKPASS_REQUIRE=force`, секрет; `DISPLAY=dummy` только если консоль его не задала; без пароля этих переменных нет | интегр. (PREP-05, команда `env` вместо ssh) | P0 | ✅ |
| R-PTY-13 | Секрет не попадает в argv: при `spawn` с паролем и ключом хранилища `ps` процесса не содержит ни пароля, ни ключа | интегр. | P0 | ✅ |
| R-PTY-14 | `spawn("echo hello")` → событие вывода с `hello`, затем событие выхода; сессия удалена из карты | интегр. | P1 | ✅ |
| R-PTY-15 | `write` в `cat` → эхо в выводе; `resize` меняет размер (`stty size` показывает новые строки/столбцы) | интегр. | P1 | ✅ |
| R-PTY-16 | `kill` завершает и забирает процесс (без зомби) — и шелл, и программу, которая не читает ввод (`exec sleep`, шелл с программой на переднем плане); повторный `kill`/`write`/`resize` → ошибка «не найдена». **Было сломано** — исправлено 2026-12-09 | интегр. | P1 | ✅ |
| R-PTY-17 | `cwd` и переменные консоли доходят до процесса (`pwd`, `echo $FOO`); переменная консоли перекрывает `LANG` | интегр. | P1 | ✅ |
| R-PTY-18 | Процесс, завершившийся мгновенно (`true`), не оставляет сессию в карте | интегр. | P1 | ✅ |
| R-PTY-19 | Ключ хранилища: `VaultKey::prepare` с несуществующим id → ошибка, FIFO не создан; после неудачного `spawn` FIFO удалён (`Drop`) | интегр. | P0 | ✅ |
| R-PTY-20 | `default_shell` — `$SHELL`, без него — `/bin/sh` (unix) / `cmd`/`powershell` (windows) | юнит | P2 | ✅ |
| R-PTY-21 | Поток UTF-8 из нескольких кусков: эмодзи и кириллица, разрезанные на границе 4096 байт, приходят целыми | юнит | P1 | ✅ |

### 4.4 `ssh_keys.rs` — скан, разбор, создание ключей

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-SK-01 | `randomart_layout_matches_openssh` | юнит | P1 | ✅ |
| R-SK-02 | `private_header_detection` | юнит | P1 | ✅ |
| R-SK-03 | `generated_key_roundtrip` | юнит | P1 | ✅ |
| R-SK-04 | `config_directives` | юнит | P1 | ✅ |
| R-SK-05 | `first_value_wins_and_tokens_are_not_expanded` | юнит | P1 | ✅ |
| R-SK-06 | `key_names` | юнит | P1 | ✅ |
| R-SK-07 | `bits_and_base64` | юнит | P2 | ✅ |
| R-SK-08 | Отпечаток SHA256 и randomart совпадают с `ssh-keygen -lf` / `-lvf` для ED25519, RSA 2048/4096, ECDSA 256/384/521 (фикстуры с ожидаемым выводом, сам `ssh-keygen` в тесте не нужен) | юнит | P1 | ✅ |
| R-SK-09 | `private_info`: OpenSSH (шифрованный/нет), PEM RSA/EC/DSA (`Proc-Type: 4,ENCRYPTED`), PKCS#8, PuTTY `.ppk`, мусор | юнит | P1 | ✅ |
| R-SK-10 | `parse_public`: строка с комментарием и без, пропуск комментариев и пустых строк; строка `authorized_keys` с опциями — не `.pub` (None); битый base64 и мусор — None | юнит | P1 | ✅ |
| R-SK-11 | `split_directive`: `Key value`, `Key=value`, `Key = "value with spaces"`, комментарии, табы | юнит | P1 | ✅ |
| R-SK-12 | `Include`: относительный путь от `~/.ssh`, glob `config.d/*`, цикл (файл включает сам себя) — без зацикливания, глубина ≤ 8 | юнит (temp HOME) | P1 | ✅ |
| R-SK-13 | `wildcard`: `*`, `?`, `!negation`, несколько шаблонов в `Host` | юнит | P1 | ✅ |
| R-SK-14 | `scan` на временном `HOME`: ключи в `~/.ssh` найдены, `known_hosts`/`config`/`authorized_keys` не считаются ключами; `.pub` без приватного; файл > 64 КБ не читается | интегр. | P1 | ✅ |
| R-SK-15 | `fix_permissions`: приватный ключ (в том числе по пути к `.pub`) → `0600`, `~/.ssh` → `0700`; не ключ или нет файла — ошибка, права не меняются. Ограничения «только в домашней папке» нет и не нужно: ключи консолей лежат где угодно, меняются права только у файлов-ключей | интегр. | P0 | ✅ |
| R-SK-16 | `generate`: имя с `/`, `..`, пустое — отказ; существующий файл не перезаписывается; права `0600`/`0644`; с passphrase ключ шифрованный и открывается этой passphrase | интегр. | P0 | ✅ |
| R-SK-17 | `expand_path`: `~`, `~/x`, `%d/x`, абсолютный, относительный; `$HOME/x` не раскрывается (зафиксировано) | юнит | P2 | ✅ |
| R-SK-18 | Агент недоступен — скан работает, список агента пуст (`ssh-add` этого потока теста — без `SSH_AUTH_SOCK`) | интегр. | P2 | ✅ |

### 4.5 `ssh_vault.rs` — хранилище ключей в БД

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-SV-01 | `public_part_from_encrypted_openssh_key_without_pub` | юнит | P0 | ✅ |
| R-SV-02 | `describe_reports_type_fingerprint_and_encryption` | юнит | P1 | ✅ |
| R-SV-03 | `merge_records_dedupes_by_fingerprint_and_keeps_free_uuid` | юнит | P0 | ✅ |
| R-SV-04 | `import_file`: ключ OpenSSH без `.pub`; PEM с `.pub` рядом; PEM без `.pub` → `ssh-keygen -y` (тест пропускается, если `ssh-keygen` нет); коды ошибок `keyUnreadable`, `notPrivateKey`, `puttyKey`, `noPublicKey` | интегр. | P0 | ✅ |
| R-SV-05 | Повторный импорт того же ключа — дубль не создаётся, возвращается существующий | интегр. | P0 | ✅ |
| R-SV-06 | `describe` (то, что уходит на фронт) **не содержит приватной части** — проверка сериализованного JSON | юнит | P0 | ✅ |
| R-SV-07 | `save_to_file`: права `0600`, перевод строки в конце, существующий файл — ожидаемое поведение (отказ или перезапись — зафиксировать) | интегр. | P0 | ✅ |
| R-SV-08 | `launch_key`: пишет только `.pub` в `<data_dir>/ssh-keys/`, приватная часть на диск не попадает; нет ключа → `keyNotFound` | интегр. | P0 | ✅ |
| R-SV-09 | `rename`: пустое имя → `emptyName`; `delete` отвязывает консоли (через R-DB-23) | интегр. | P1 | ✅ |

### 4.6 `security.rs` — пароль на вход

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-SEC-01 | `hash_roundtrip` | юнит | P0 | ✅ |
| R-SEC-02 | Пароль не задан: `is_set` = false, `verify("что угодно")` = false | интегр. | P0 | ✅ |
| R-SEC-03 | Установить → `verify(верный)` = true, `verify(неверный)` = false; хеш — Argon2id PHC-строка, пароля в базе нет | интегр. | P0 | ✅ |
| R-SEC-04 | Сменить: без текущего / с неверным текущим — ошибка, старый пароль работает; с верным — новый работает, старый нет | интегр. | P0 | ✅ |
| R-SEC-05 | Снять: пустой новый пароль при верном текущем → `is_set` = false | интегр. | P0 | ✅ |
| R-SEC-06 | Испорченный хеш в базе → `verify` возвращает `Err`, а не `true` | интегр. | P0 | ✅ |
| R-SEC-07 | Команда `set_setting` отказывает для любого ключа `security.*` (защита есть в `commands.rs` — тест её закрепляет) | юнит | P0 | ✅ |

### 4.7 `ai_local.rs` — Claude Code CLI

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-AI-01 | `stream_lines` | юнит | P2 | ✅ |
| R-AI-02 | `parse_stream_line`: `text_delta`, `result` с `is_error` true/false, другие типы, битый JSON, пустая строка | юнит | P2 | ✅ |
| R-AI-03 | `run` на фейковом бинарнике (PREP-06): куски текста → события `chunk`, затем `done`; промпт пришёл в stdin; аргументы содержат `--strict-mcp-config` и пустой `--tools` | интегр. | P1 | ✅ |
| R-AI-04 | Фейковый бинарник с кодом ошибки и stderr → событие `error` с текстом stderr | интегр. | P2 | ✅ |
| R-AI-05 | `cancel` убивает процесс; `cancel` несуществующей сессии — без ошибки | интегр. | P2 | ✅ |
| R-AI-06 | `check`: нет бинарника → понятная ошибка; есть → «путь — версия» | интегр. | P2 | ✅ |

### 4.8 `commands.rs`, `lib.rs` — IPC-слой

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-IPC-01 | Аргументы каждого `invoke()` — ровно параметры Rust-команды в camelCase (без `AppHandle`); сделано статически — разбором исходников (`src/test/contracts.test.ts`), без запуска Tauri | статич. | P0 | ✅ |
| R-IPC-02 | **Сверка с фронтом**: список имён в `invoke("…")` из `src/lib/tauriCommands.ts` совпадает со списком зарегистрированных команд (скрипт или тест, читающий оба файла) | статич. | P0 | ✅ |
| R-IPC-03 | Сериализация структур в camelCase: `ConsoleConfig`, `Project`, `WikiPage`, `QuickCommand`, `SshKeyFile`, `ImportPreview` — снимок JSON-ключей сверяется с полями TS-типов из `src/types/index.ts` | юнит + статич. | P0 | ✅ |
| R-IPC-04 | `create_console` / `create_project` с минимальными полями — дефолты (`ConsoleFields::default`) | юнит | P1 | ✅ |
| R-IPC-05 | `save_text_file` пишет текст как есть (UTF-8) | интегр. | P2 | ✅ |

### 4.9 `app_shell.rs`

| id | Тест | Тип | P | |
|---|---|---|---|---|
| R-APP-01 | `tray_labels`, `about_label`, `quit_dialog_labels` — для всех 5 языков непустые и разные; язык не выбран или неизвестен → английский (`DEFAULT_LANGUAGE`, как у интерфейса) | юнит | P2 | ✅ |
| R-APP-02 | Закрытие главного окна: `ui.closeToTray=true` → окно скрыто, приложение живо; окно тренажёра закрывается обычным образом (mock-runtime) — обработчик окна принимает только настоящий `Window` (mock-runtime Tauri не подходит), поэтому — ручной чек-лист 6.3 | интегр. | P2 | |

---

## 5. Список тестов — фронтенд (`src/`)

### 5.1 Чистые функции `src/lib`

**`quickCommandParams.ts`** — P1

| id | Тест | |
|---|---|---|
| F-QP-01 | `parseTemplate`: без полей; одно поле; два поля (`#1`, `#2`); поле в начале и в конце; `\??` → буквальное `??`; `???` (поле + `?`); пустая строка | ✅ |
| F-QP-02 | `hasParams` совпадает с `parseTemplate(...).fields.length > 0` | ✅ |
| F-QP-03 | `fillTemplate`: значения как есть (кавычки, пробелы, `$`, переводы строк не трогаются); недостающее значение → пусто | ✅ |
| F-QP-04 | `missingFields`: пустое и из пробелов — не заполнено | ✅ |
| F-QP-05 | `savedChars`: без полей = длина + 1; с полями — минус набранное; эмодзи/кириллица считаются по символам, не по UTF-16 | ✅ |
| F-QP-06 | `initialValues`: своё для консоли важнее общего для команды; нет ничего — пусто; битый JSON / массив в настройке → пусто | ✅ |
| F-QP-07 | `rememberValues` пишет и `<consoleId>/<commandId>`, и `<commandId>`; чужие записи сохраняются | ✅ |

**`connectionString.ts`** — P0 (строка, которая реально выполняется)

| id | Тест | |
|---|---|---|
| F-CS-01 | `buildSshCommand`: порт 22 без `-p`, другой — с `-p`; без пользователя — просто хост | ✅ |
| F-CS-02 | Ключ-файл → `-o IdentitiesOnly=yes -i "path"`; путь с пробелами в кавычках; `IdentitiesOnly` в доп. аргументах (любой регистр) → своё не добавляется | ✅ |
| F-CS-03 | Ключ хранилища: `-i` на `publicKeyPath`; без `storedKey` (кнопка «Копировать») — ни `-i`, ни `IdentitiesOnly` | ✅ |
| F-CS-04 | Всегда `StrictHostKeyChecking=accept-new` | ✅ |
| F-CS-05 | `buildSshParamList` **не содержит** пароля и passphrase; ключ хранилища — «consoles.work vault», а не путь | ✅ |
| F-CS-06 | `buildConnectionString`: `target` с портом `user@host:2222`; `params`; `command` по умолчанию | ✅ |
| F-CS-07 | `launchRequest`: SSH — пароль/passphrase/ключ переданы, `sshKeyPath` пуст при ключе хранилища; локальная — шелл и папка консоли важнее проекта; env консоли перекрывает env проекта | ✅ |
| F-CS-08 | `startupLines`: пустые строки и пробелы отброшены, `\r\n` | ✅ |
| F-CS-09 | Хост, пользователь, путь к ключу экранируются для `sh -c`, перед адресом `--` (хост `-oProxyCommand=…` — не опция); проверяется разбором строки настоящим `sh` (**исправлено** 2026-12-09). Доп. аргументы — как написал пользователь | ✅ |

**`tree.ts`, `treeOrder.ts`** — P1

| id | Тест | |
|---|---|---|
| F-TR-01 | `flattenTree`: свёрнутые воркспейс/проект скрывают детей; `depth` 0/1/2; `hasChildren` | ✅ |
| F-TR-02 | `findConsole`, `findProject`, `allConsoles`, `allProjects` — по всему дереву; нет — `undefined` | ✅ |
| F-TR-03 | `searchIndex` **не содержит** пароли, passphrase, путь к ключу, значения переменных окружения (только имена) | ✅ |
| F-TR-04 | `searchTree`: регистр не важен; совпадения по имени первыми; по полю — со строкой, где нашлось (многострочная заметка); пустой запрос → `[]` | ✅ |
| F-TR-05 | `dropTarget`: сосед того же уровня (до/после по половине); проект на воркспейс → внутрь; проект над консолью соседа → после соседа; консоль над воркспейсом → `null` | ✅ |
| F-TR-06 | `dropLine`: под последней видимой строкой раскрытого узла; рамка при `inside` | ✅ |
| F-TR-07 | `placement`: тот же родитель и тот же порядок → `null`; другой родитель → `parentChanged`; `orderedIds` без дублей и с узлом на новом месте | ✅ |
| F-TR-08 | `applyPlacement` даёт то же дерево, что вернёт бэкенд после `reorder_nodes` (свойство: применить placement → перечитать порядок → совпадает) | ✅ |
| F-TR-09 | Перестановки на случайных деревьях (property-based, `fast-check`): число узлов не меняется, ни один узел не теряется и не дублируется | ✅ |

**SSH: `sshAudit.ts`, `sshVault.ts`** — P0/P1

| id | Тест | |
|---|---|---|
| F-SA-01 | Каждая проблема ключа выдаётся в своём случае и только в нём: `keyPermsOpen` (0644, 0640, но не 0600/0400), `keyNoPassphrase`, `keyDsa`, `keyRsaShort` (<2048), `keyRsa2048`, `keyDuplicate`, `keyMultiWorkspace`, `keyUnused`, `keyPrivateMissing`, `keyUnreadable` | ✅ |
| F-SA-02 | Проблемы консоли: `consolePasswordOnly`, `consoleDefaultKeys`, `consoleDangerWeakKey` (только у «опасной» консоли), `consoleForwardAgent` (`-A`, `-o ForwardAgent=yes`), `consoleNoHostCheck`, `consoleKeyMissing`, `consoleKeyNoPrivate`, `consolePassphraseUnused`, `consolePassphraseMissing` | ✅ |
| F-SA-03 | Проблемы конфига: `configForwardAgent` vs `configForwardAgentAll` (`Host *`), `configNoHostCheck`, `configIdentityMissing` | ✅ |
| F-SA-04 | Общие: `sshDirPerms`, `agentManyKeys` | ✅ |
| F-SA-05 | Какими ключами пойдёт консоль: свой → `IdentityFile` подходящих блоков (`hostMatches` с шаблонами) → ключи по умолчанию | ✅ |
| F-SA-06 | Ключ хранилища аудируется как файл (`vault:<id>`), без проблем прав и агента | ✅ |
| F-SA-07 | Сортировка: проблемы по серьёзности; проблемные ключи и консоли сверху (`worst`) | ✅ |
| F-SA-08 | `keyScore`/`scoreLevel` по алгоритму и passphrase; `permsTooOpen`/`formatMode`; `expandKeyPath` с `~` | ✅ |
| F-SV-01 | `consoleStoredKey`, `vaultKeyPath`/`vaultKeyId` (обратимы), `storedKeyAsFile` (поля, `modified` из `createdAt`), `vaultErrorText` (известный код переведён, неизвестный — как есть) | ✅ |

**Быстрые команды** — P1

| id | Тест | |
|---|---|---|
| F-QC-01 | `applyDraft`: пустая команда → `null`; хвостовые пробелы срезаны; пустая подпись → первая строка команды; новый черновик добавляется с новым id; существующий — заменяется, счётчики сохраняются | ✅ |
| F-QC-02 | `toDraft` ↔ `applyDraft` — без изменений для неизменённого черновика | ✅ |
| F-QC-03 | `groupQuickCommands`: порядок групп по первому появлению, команды без группы — отдельно | ✅ |
| F-QC-04 | `moveWithinGroup`: вверх/вниз внутри группы, на краю → `null`, команды других групп не двигаются | ✅ |
| F-QC-05 | `groupSuggestions` / `quickCommandGroupSuggestions` — уникальные, без пустых | ✅ |
| F-QC-06 | `globalQuickCommands`: нет настройки / битый JSON / не массив → стандартный набор (27 команд, id `std.*`); `isSavedGlobalQuick` | ✅ |
| F-QC-07 | `missingDefaults`: только отсутствующие по id | ✅ |
| F-QC-08 | `countRun`: +1 и `savedChars` только у своей команды; без счётчиков (старые данные) — с нуля | ✅ |
| F-QC-09 | `sumQuickCommandStats`, `formatSavedTime` (секунды, минуты, часы; 200 символов/мин) | ✅ |
| F-QC-10 | `quickCommandHex`: известный цвет, неизвестный → дефолт | ✅ |

**Прочие модули** — P1/P2

| id | Модуль | Тест | P |
|---|---|---|---|
| F-LN-01 ✅ | `links.ts` | `isSafeExternalUrl`: http/https/mailto — да; `javascript:`, `file:`, `data:`, `vbscript:`, без хоста — нет | P0 |
| F-LN-02 ✅ | `links.ts` | `findLinks`/`splitLinks`: пунктуация в конце, `**` из Markdown, скобки `(см. https://x.ru)` и `[t](https://x.ru)`, ссылка со скобками внутри (Википедия), несколько ссылок, кириллический домен; склейка кусков = исходный текст | P1 |
| F-LN-03 ✅ | `links.ts` | `openLink` с опасной схемой не вызывает `openExternal` | P0 |
| F-SM-01 ✅ | `serversMarkdown.ts` | Только SSH-консоли с хостом; нет серверов → `null`; колонка «Хостинг» только если заполнена хоть у одного; `\|` и переводы строк в ячейках экранированы; **нет паролей, passphrase, путей к ключам** | P0 |
| F-SM-02 ✅ | `serversMarkdown.ts` | Воркспейс — раздел на проект; проект — одна таблица | P2 |
| F-TH-01 ✅ | `themes.ts` | 18 тем, id уникальны, у каждой полная xterm-палитра (16 цветов + фон/курсор/выделение) и цвета водяного знака; 9 тёмных + 9 светлых | P2 |
| F-TH-02 ✅ | `themes.ts` | `resolveThemeId("random")` стабилен в пределах запуска, сбрасывается при выборе другой темы; `getThemeById` неизвестного → первая; `visibleThemeId` с предпросмотром | P2 |
| F-TH-03 ✅ | `themes.ts` | `applyUiScale`: s/m/l/xl → 14/16/18/20 px; мусор → m | P2 |
| F-TH-04 ✅ | `globals.css` × `themes.ts` | Для каждого id темы есть блок `[data-theme="…"]` в CSS (статич.) | P2 |
| F-US-01 ✅ | `usageStats.ts` | `trackUsage` выключен/на паузе → ничего; `NaN`/`Infinity`/≤0 игнорируются; одна строка на (день, час, консоль, метрика) | P2 |
| F-US-02 ✅ | `usageStats.ts` | `flushUsage`: целые части уходят в `recordUsageStats`, дробные остатки остаются; ошибка IPC → строки вернулись в очередь | P2 |
| F-US-03 ✅ | `usageStats.ts` | `trackTerminalInput`: классификация ввода (символы, Enter, вставка, escape-последовательности стрелок не считаются символами) | P2 |
| F-US-04 ✅ | `usageStats.ts` | Простой > 5 мин и разрыв таймера > 30 с не засчитываются во время работы (fake timers) | P2 |
| F-AI-01 ✅ | `aiProviders.ts` | `buildFetchParams` OpenAI/Anthropic/Ollama: URL, заголовки (ключ только в своём заголовке), `stream: true`, system-сообщение у Anthropic отдельно | P1 |
| F-AI-02 ✅ | `aiProviders.ts` | `parseChunk`: OpenAI `delta.content`, Anthropic `content_block_delta`, `[DONE]`, битый JSON, строки не `data:` | P1 |
| F-AI-03 ✅ | `aiProviders.ts` | `streamCompletion` на `ReadableStream` с кусками, разрезанными посреди строки и посреди UTF-8; HTTP 401 → ошибка с телом; `AbortSignal` прерывает | P1 |
| F-AI-04 ✅ | `aiProviders.ts` | `getProvider` неизвестного id → OpenAI; у `claude-cli` нет HTTP → понятная ошибка | P2 |
| F-WC-01 ✅ | `wikiTextColor.ts` | 7 цветов, `wikiColorCss` даёт CSS-переменную; чужой цвет при вставке отбрасывается (расширение TipTap в headless-редакторе) | P2 |
| F-CI-01 ✅ | `consoleIcons.tsx` | `consoleIcon`: заданная иконка, неизвестная → по типу подключения | P2 |
| F-AP-01 ✅ | `appInfo.ts` | `displayUrl` срезает схему и `/` в конце | P2 |
| F-SI-01 ✅ | `serverInfo.ts` | Разбор настоящего ответа `/app/v1/info` | P1 |
| F-SI-02 ✅ | `serverInfo.ts` | `donate: null`, чужие типы, уведомление без id или заголовка — пропускаются, остальное остаётся | P1 |
| F-SI-03 ✅ | `serverInfo.ts` | `isNewerVersion`: сравнение числами (`0.10.0` > `0.9.9`), неразборчивая версия — не новее | P1 |
| F-SI-04 ✅ | `serverInfo.ts` | `suitableNotices`: просроченные и для других версий не подходят | P1 |
| F-SI-05 ✅ | `serverInfo.ts` | `noticeContent`: заголовок и текст на одном языке — интерфейса → `en` → какой есть; нет текста на нём — без текста | P2 |
| F-SI-06 ✅ | `serverInfo.ts` | Прочитанные: без повторов, до 100, битая настройка — пустой список | P2 |
| F-SI-07 ✅ | `serverInfo.ts` | Запрос без cookie, HTTP-ошибка, обрыв через 10 с | P1 |
| F-SI-08 ✅ | `serverInfo.ts` | `date`: ISO 8601; нет или испорчена — пусто | P2 |
| F-SI-09 ✅ | `serverInfo.ts` | `readOnFirstRun`: прочитаны все, кроме самого нового подходящего | P1 |
| F-SI-10 ✅ | `serverInfo.ts` | Сохранённый ответ разбирается как ответ сайта; испорчен — пусто | P1 |

**Тренажёр печати `src/lib/typing`** — P2

| id | Тест |
|---|---|
| F-TY-01 ✅ | `computeResult`: всё верно → acc 100; пустой ввод → нули и acc 100; лишние и пропущенные символы; текущее слово не начато — пропущенные не считаются; `elapsed` 0 не делит на ноль |
| F-TY-02 ✅ | `generateSequence`: длина n; нет повторов среди 4 последних; пул из одного слова; пустой пул; `n ≤ 0` |
| F-TY-03 ✅ | `PracticeSession`: ввод символа, пробел переходит к слову, Backspace в предыдущее слово только если оно с ошибкой, конец по времени (fake timers) |
| F-TY-04 ✅ | `DojoSession`: режимы `drill`/`timed`/`endless`, задержка по клавишам, `Heat` good/slow/bad |
| F-TY-05 ✅ | `computeStars`: границы 96/30 и 90/18; `correct ≤ 0` → 0 |
| F-TY-06 ✅ | `findStage`/`stepStage` на краях списка; `runModesOf` |
| F-TY-07 ✅ | `mergeStageRecord`: первое прохождение — рекорд; лучшее по любому показателю — рекорд; задержка 0 не затирает прежнюю |
| F-TY-08 ✅ | `parseJson` (битый, массив, `undefined`), `bestKey` |
| F-TY-09 ✅ | `typedChar`: латиница как есть; русская раскладка → по `e.code` (`KeyJ` → `j`, Shift → `J`); Cmd/Ctrl/Alt, `isComposing`, служебные клавиши → `null` |
| F-TY-10 ✅ | `keyFinger`/`keyHand` — для каждого печатного ASCII-символа есть палец и рука |
| F-TY-11 ✅ | Паки: `cleanTokens` (пробелы, дубли, пустые); `TERMINAL_COMMANDS` — непустые, без табов и переводов строк, только печатный ASCII (иначе их нельзя набрать); `getSubmode` неизвестного → первый; `getDojo` — у каждого этапа непустой пул |
| F-TY-12 ✅ | Лицензия: `src/lib/typing/data/LICENSE` на месте (порт MIT) — статич. |
| F-TY-13 ✅ | `keyPressChar`: буквы любой раскладки, стрелки, Ctrl+C звучат; пробел, Backspace, Enter — своими звуками; модификаторы, Cmd-сочетания, автоповтор, отпускание — молча |
| F-TY-14 ✅ | `playKey`: после паузы аудиовыход засыпает, следующее нажатие будит его и звучит (fake timers, `AudioContext` подменён) |
| F-TY-15 ✅ | `useKeySounds`: поля ввода и редактор звучат по разу на нажатие; вставка, кнопки, галочки, поля только для чтения — молча; настройка действует сразу; громкость из настройки передаётся перед щелчком |
| F-TY-16 ✅ | `keyVolume`/`setKeyVolume`: пусто и мусор — 100 %, границы 10 и 300; значение до первого нажатия и смена на ходу меняют усиление |

### 5.2 Стор `src/stores/appStore.ts` — P1

| id | Тест |
|---|---|
| F-ST-01 ✅ | CRUD дерева: `addWorkspace`/`addProject`/`addConsole`, `update*` меняют только свой узел, `remove*` удаляют поддерево; несуществующий id — без изменений |
| F-ST-02 ✅ | `toggleNodeExpanded` меняет флаг и вызывает `set_node_expanded` (журнал mockIPC) |
| F-ST-03 ✅ | `placeTreeNode` = `applyPlacement` |
| F-ST-04 ✅ | Сессии терминала: `openConsole` новой консоли создаёт вкладку и делает активной; повторный — активирует существующую; `newInstance` — вторая сессия той же консоли; две вкладки в одну миллисекунду — разные id (**было сломано**, исправлено) |
| F-ST-05 ✅ | `closeSession`: активной становится соседняя вкладка; последняя закрыта → активной нет |
| F-ST-06 ✅ | `reconnectSession` меняет `reconnectKey`, id сессии тот же |
| F-ST-07 ✅ | `moveConsoleTab`/`moveSessionTab`: перестановка, `before = null` → в конец |
| F-ST-08 ✅ | Недавние консоли: `touchRecentConsole` поднимает наверх без дублей, лимит длины, сохраняется в `ui.recentConsoles`; `parseRecentConsoles` на битом JSON |
| F-ST-09 ✅ | Удаление консоли меняет только дерево: недавние отсеиваются при показе, вкладка удалённой консоли живёт до закрытия (зафиксировано; см. раздел 9) |
| F-ST-10 ✅ | Wiki: `setWikiPages` выбирает первую; `removeWikiPage` активной — выбирает следующую |
| F-ST-11 ✅ | AI: `addAiSession` в начало; `removeAiSession` активной — сбрасывает активную; `setAiMessages` с функцией-апдейтером |
| F-ST-12 ✅ | Настройки: `saveSetting` меняет стор и вызывает `set_setting`; ошибка IPC → тост (проверить, что не проглатывается молча) |
| F-ST-13 ✅ | `saveGlobalQuickIfUnsaved`: не сохранён → пишет стандартный набор; сохранён → ничего |
| F-ST-14 ✅ | Панели: `toggleTreePanel`/`toggleWikiPanel`/`toggleAiPanel` сохраняют состояние в настройках; `setAiPanelPosition` |
| F-ST-15 ✅ | Тосты: `showToast` даёт уникальный id даже в одну миллисекунду (**было сломано**, исправлено), `removeToast` убирает только свой |
| F-ST-16 ✅ | Ключи хранилища: `addStoredSshKey` без дублей по id, `removeStoredSshKey` |

### 5.3 Компоненты (Testing Library + mockIPC) — P1/P2

| id | Компонент | Тест | P |
|---|---|---|---|
| F-UI-01 ✅ | `ErrorBoundary` | Падение дочернего компонента → экран ошибки с текстом, остальное приложение не чёрное | P1 |
| F-UI-02 ✅ | `LockScreen` | Пароль задан → экран блокировки; неверный — ошибка, верный — приложение; Enter отправляет; пароль не задан — экрана нет | P0 |
| F-UI-03 ✅ | `ConsoleForm` | Обязательные поля (имя, хост у SSH); порт вне 1–65535 — ошибка; переключатель «Файл / Хранилище» очищает другой источник ключа; поля пароля — `type=password`; «Копировать» — строка из `buildConnectionString` | P1 |
| F-UI-04 ✅ | `CreateWorkspaceDialog`, `CreateProjectDialog`, `CreateConsoleDialog`, `EditConsoleDialog` | Создание вызывает нужную команду с camelCase-полями; Esc закрывает без сохранения | P1 |
| F-UI-05 ✅ | `QuickCommandEditor` | Пустая команда не сохраняется; группа из подсказок; цвет; «подтверждать запуск» | P1 |
| F-UI-06 ✅ | `QuickCommandParamsDialog` | Поля «Параметр N» по числу `??`; запомненные значения подставлены; пустое поле — кнопка неактивна; предпросмотр = `fillTemplate`; Enter запускает | P1 |
| F-UI-07 ✅ | `QuickCommandsDialog`, `GlobalQuickCommandsTab` | Добавить/изменить/удалить (с подтверждением)/переставить, ошибка сохранения; «Вернуть стандартные» добавляет только недостающие | P2 |
| F-UI-08 ✅ | `TerminalPanel` (xterm замокан) | Быстрая команда с `confirm` спрашивает подтверждение; у «опасной» консоли — баннер; клик по быстрой команде → `write_to_pty` с текстом + `\r` и `record_quick_command_run` с `savedChars`; ПКМ по вкладке → «закрыть другие/все» с одним подтверждением | P1 |
| F-UI-09 ✅ | `TreePanel` | Рендер дерева; раскрытие; поиск; контекстное меню по типу узла; F2 — переименование; перетаскивание мышью (mousedown → mousemove ≥ 6 px → mouseup) вызывает `reorder_nodes`; перенос в другой родитель спрашивает подтверждение | P1 |
| F-UI-10 ✅ | `ExportDialog` | Галочки разделов → `export_data` с нужными `Sections`; все воркспейсы — без списка, снятый — список выбранных; SSH-ключи выключены по умолчанию, без пароля — предупреждение; отмена выбора файла — ничего; несохранённые глобальные команды сохраняются до экспорта; ошибка — тост (поля «повторите пароль» в диалоге нет) | P0 |
| F-UI-11 ✅ | `ImportDialog` | Превью из `preview_import`; ошибка «Файл защищён паролем» → поле пароля, неверный — сообщение; «Заменить» — предупреждение (отдельного подтверждения нет); разделов, которых нет в файле, импорт не касается; итог в тосте (`added`/`skipped`) | P0 |
| F-UI-12 ✅ | `SettingsDialog` | Вкладки; смена темы/языка/масштаба сохраняется; `openSettings(tab, editId)` открывает нужную вкладку; предпросмотр темы через 1 с и откат (fake timers, `useThemePreview`); переключатель звука клавиш и ползунок громкости | P2 |
| F-UI-13 ✅ | `SshKeysDialog` | Вкладки ключей/консолей/конфига/проблем из фейкового `scan_ssh_keys`; «Исправить права» → `fix_ssh_permissions`; импорт/переименование/удаление ключа хранилища; создание ключа — валидация имени | P1 |
| F-UI-14 ✅ | `WikiPanel` | Создать страницу; автосохранение через 1000 мс (fake timers) один раз на серию правок; смена узла сохраняет несохранённое; поиск; теги | P1 |
| F-UI-15 ✅ | `AiPanel` | Отправка → стриминг кусков в сообщение (замоканный `fetch`); отмена; ошибка API видна; история из `load_ai_messages` | P2 |
| F-UI-16 ✅ | `MarkdownMessage`, `LinkifiedText` | Сырой HTML и `<img>` не рендерятся; ссылки через `openLink`; кнопка «Копировать» у блока кода | P0 |
| F-UI-17 ✅ | `CommandPalette`, `GlobalSearch` | Cmd+P открывает; стрелки и Enter выбирают; Esc закрывает (`useListNavigation`, `useEscape`) | P2 |
| F-UI-18 ✅ | `App` | Вход с паролем (данные не грузятся до ввода), загрузка и раскладка из настроек; горячие клавиши B, \\, I, P, «,», Shift+K, T, Tab, 1…9, W; Ctrl и Cmd | P2 |
| F-UI-19 ✅ | `StatsDialog` | Агрегация `get_usage_stats` по проектам/дням; пусто — заглушка; «Очистить» | P2 |
| F-UI-20 ✅ | `typing/*` | `TypingWindow` монтируется по `?window=typing`; тест скорости до конца → результат и рекорд в `typing.best` | P2 |
| F-UI-21 ✅ | `App` | Язык по умолчанию: в настройках нет `ui.language` → экран входа и интерфейс на английском; выбранный язык (`fr`) остаётся | P1 |
| F-UI-22 ✅ | `AboutDialog` | Новая версия → ссылки; последняя; кошелёк копируется, QR-код по кнопке; сайт недоступен → «Повторить» | P1 |
| F-UI-23 ✅ | `ServerNotices` | По одному; закрытое сохраняется в `notices.dismissed`; небезопасная ссылка не показывается; смена языка меняет открытую карточку | P1 |
| F-UI-24 ✅ | `App` | Сайт спрашивается при запуске; `notices.enabled = false` — ни запросов, ни колокольчика | P1 |
| F-UI-25 ✅ | `ServerNotices` | Первый запуск: 10 сообщений → одна карточка, 11-е показано; нет сети — молча, ничего не сохранено; пустой ответ | P1 |
| F-UI-26 ✅ | `NoticesBell` | Число непрочитанных; открыли → прочитано, выделение до закрытия; Escape и фокус; без сети; удалённое на сайте исчезает | P1 |
| F-UI-27 ✅ | `useNotices` | Опрос во время работы: каждые 30 минут, новое показывается; возврат в окно после сна; неудача → через 5 минут; выключили → запросов нет | P1 |

### 5.4 Статические проверки — P0/P1

| id | Проверка |
|---|---|
| F-STAT-01 ✅ | **Локали**: ключи `ru/en/zh/fr/kk` совпадают с учётом форм множественного числа i18next (`_one`/`_few`/`_many`/`_other` сравниваются по базовому ключу: сейчас у `quickParams.willAsk` в `ru` 4 формы, в `en`/`fr` 2, в `kk`/`zh` 1 — это норма); плейсхолдеры `{{name}}` одинаковые во всех языках |
| F-STAT-02 ✅ | Каждый ключ `t("…")` в коде есть в `ru.json` (динамические ключи вроде `sshVault.err.${code}` — по списку кодов из Rust) |
| F-STAT-03 ✅ | Коды ошибок `ssh_vault.rs` (`ERR_*`) все переведены в `sshVault.err.*` во всех языках |
| F-STAT-04 ✅ | `invoke()` вызывается только в `src/lib/tauriCommands.ts` (правило архитектуры) |
| F-STAT-05 ✅ | `npm run version:check` — версии в `package.json`, `package-lock.json`, `Cargo.toml`, `Cargo.lock` совпадают |
| F-STAT-06 ✅ | `scripts/version.mjs bump` на копии репозитория: patch/minor/major/X.Y.Z, раздел «Не выпущено» в `CHANGELOG.md` стал версией с датой |
| F-STAT-07 ✅ | `tsc --noEmit` (приложение и тесты), `cargo clippy --all-targets -- -D warnings` — в CI. `cargo fmt --check` — не вводится: `rustfmt.toml` нет, код выровнен вручную |
| F-STAT-08 ✅ | CSP в `tauri.conf.json` разрешает только нужные хосты (`api.openai.com`, `api.anthropic.com`, `consoles.work`, localhost для Ollama) — снимок |
| F-STAT-09 ✅ | Capabilities: у окна `typing` только `core:default` (не получило прав главного окна) |
| F-STAT-10 ✅ | Размер файлов: код от 800 строк (без тестов внутри `.rs`) не растёт — потолки в `CEILINGS`, `src/test/project.test.ts` |
| F-STAT-11 ✅ | AppImage собирается с плагинами GStreamer (`bundleMediaFramework`), `src/test/project.test.ts` |

---

## 6. E2E

### 6.1 Интерфейс в браузере с подменой IPC (Playwright) — P1

Фронт из `npm run dev`, бэкенд Tauri подменён `e2e/ui/fake-backend.js` (подключается
через `page.addInitScript`): данные в памяти и в `localStorage` — переживают
перезагрузку страницы, PTY отвечает эхом, журнал вызовов — `window.__E2E__.calls`.
Сценарии — `e2e/ui/app.spec.ts`, помощники — `e2e/ui/fixtures.ts`. Chromium и WebKit
(ближе всего к WKWebView). Запуск — `npm run test:e2e` (~35 с). В dev-режиме React
StrictMode монтирует терминал дважды — первая сессия сразу убивается, это не ошибка.

| id | Сценарий | |
|---|---|---|
| E2E-UI-01 | Пустое дерево → воркспейс → проект → локальная консоль (всё через интерфейс) → терминал: ввод уходит в PTY и возвращается, шелл — из проекта | ✅ |
| E2E-UI-02 | SSH-консоль с паролем и портом: бэкенду уходит `ssh … -p 2222 -- deploy@example.com` и пароль отдельно, в команде пароля нет | ✅ |
| E2E-UI-03 | Быстрая команда `git checkout ??` → окно ввода → в PTY `git checkout main\r` → при следующем запуске `main` подставлен | ✅ |
| E2E-UI-04 | Консоль мышью в другой проект (с подтверждением) → тост → после перезагрузки консоль там же | ✅ |
| E2E-UI-05 | Новая страница wiki → заголовок → автосохранение → перезагрузка → на месте; поиск находит | ✅ |
| E2E-UI-06 | Экспорт → импорт «Объединить» → появился «Work (import)» | ✅ |
| E2E-UI-07 | Пароль на вход: включить в настройках → перезагрузка → дерево не загружено → неверный / верный пароль | ✅ |
| E2E-UI-08 | 5 языков: главный экран и все вкладки настроек без непереведённых ключей | ✅ |
| E2E-UI-09 | Визуальные снимки (тёмная/светлая тема, масштаб S/XL) — не сделано: эталоны зависят от ОС и шрифтов, CI на Linux не совпадёт с macOS; заводить, если понадобится, только для одной платформы | |
| E2E-UI-10 | Сведения с сайта: уведомление закрывается и не возвращается после перезагрузки; «О программе» — новая версия, кошелёк и QR-код | ✅ |
| E2E-UI-11 | Уведомления: чистая база → одна карточка в правом нижнем углу, тост её не перекрывает; новое показано; «колокольчик» — число, выделение, Escape; перезагрузка без сети → список на месте | ✅ |
| E2E-UI-12 | Заголовок окна: кнопки от Tree до тренажёра — слева, статистика, «колокольчик» и Settings — справа; в самом узком окне ничего не вылезает | ✅ |
| E2E-UI-13 | Настройки: при переключении вкладок сами вкладки остаются на месте | ✅ |
| E2E-UI-14 | Звук клавиш: один щелчок на нажатие в wiki, терминале и поиске; выключили в настройках — тишина | ✅ |

### 6.2 Настоящее приложение (`tauri-driver`, Linux-контейнер) — P1

`scripts/e2e-app.sh` (`npm run test:e2e:app`): образ `docker/Dockerfile.e2e` поверх
сборщика Linux (Xvfb, WebKitWebDriver, `tauri-driver`, sshd с пользователем `e2e`),
отладочная сборка приложения (свои `node_modules` и `target` в томах Docker — папки
macOS не трогаются), чистая папка данных через `CONSOLES_DATA_DIR`. Клиент WebDriver —
свой, без зависимостей (`e2e/app/webdriver.mjs`: WebdriverIO тянул 14 уязвимостей),
сценарии — `e2e/app/app.test.mjs` на `node:test`, по порядку на одной базе. Нативные
диалоги GTK WebDriver не нажимает — сценарии их обходят. Первый прогон ~5 мин (сборка),
повторный ~1,5 мин. На macOS так не проверить: у WKWebView нет WebDriver.

| id | Сценарий | |
|---|---|---|
| E2E-APP-01 | Приложение стартует, `data.db` создаётся и не начинается с `SQLite format 3` (зашифрована) | ✅ |
| E2E-APP-02 | Локальная консоль: `$TERM` = `xterm-256color`, `$LANG` с UTF-8, кириллица в выводе | ✅ |
| E2E-APP-03 | Папка проекта — рабочая папка шелла (`pwd`). Переменных окружения проекта в интерфейсе нет — их проверяет R-PTY-17 | ✅ |
| E2E-APP-04 | SSH к локальному sshd: по паролю (askpass), по ключу с passphrase (ssh-agent), ключом из хранилища (импорт по пути, свой агент на сессию); приватной части ключа нет в папке данных | ✅ |
| E2E-APP-05 | Данные переживают перезапуск; после выхода из приложения не остаётся ssh и ssh-agent сессий (агенту хранилища нужно до ~10 с) | ✅ |
| E2E-APP-06 | Экспорт с паролем → чистая папка → импорт — не сделано: выбор файла — нативный диалог GTK; покрыто R-EX-* и E2E-UI-06 | |
| E2E-APP-07 | Окно тренажёра открывается вторым окном, главное живо | ✅ |
| E2E-APP-08 | Первый запуск — интерфейс на английском; русский, выбранный в «Настройки → Интерфейс», включается сразу (дальше сценарии идут на нём) | ✅ |

### 6.3 Ручной чек-лист перед релизом (то, что не автоматизировать)

Проходить перед `npm run tauri build`, который уходит пользователям:

- [ ] Трей: «Открыть» и «Выход»; меню приложения macOS, «О программе».
- [ ] Закрытие главного окна: «сворачивать в трей» включено — окно прячется, сессии живы;
      выключено — вопрос о выходе (R-APP-02). Окно тренажёра закрывается как обычное.
- [ ] Cmd+Q — с подтверждением; запуск второго экземпляра фокусирует первый.
- [ ] Dock / «Программы» показывают спрятанное в трей окно.
- [ ] Автозапуск (LaunchAgent) включается и выключается в настройках.
- [ ] Звук клавиш: слышен при наборе в консоли, wiki и полях, в том числе после паузы больше 10 с;
      выключается в «Настройки → Терминал».
- [ ] Подпись и нотаризация релизной сборки.
- [ ] Клики мышью в `htop` / `mc` на сервере; закрытие вкладки с `htop` завершает его
      (`ps` на машине не показывает процесс).
- [ ] `window.confirm` (удаление страницы wiki) и `window.prompt` (метка «опасно» в дереве)
      работают в WKWebView релизной сборки.
- [ ] SSH-консоль подключается: по паролю, по ключу с passphrase, ключом из хранилища
      (после правки экранирования SSH-команды).

---

## 7. CI (`.github/workflows/test.yml`)

На `push` в любую ветку и на `pull_request`, а также из `build.yml` по тегу:

1. **frontend** (ubuntu-22.04, Node 22): `npm ci`, `version:check`, `tsc` приложения и
   тестов (вместе с `e2e/`), `vitest run --coverage`, отчёт покрытия артефактом.
2. **rust** (ubuntu-22.04, macos-latest, windows-latest): `cargo test`; на Linux ещё
   `cargo clippy --all-targets -- -D warnings`. Ключ БД не задаётся — dev-ключ из
   `build.rs`. Фронт для `generate_context!` — заглушка `dist/index.html`. Тесты на
   unix-особенностях (FIFO, права, `sh`, `ps`) — `#[cfg(unix)]`.
3. **e2e-ui** (ubuntu-22.04): Playwright, Chromium + WebKit; при падении — отчёт и трейсы
   артефактом.
4. **e2e-app** (ubuntu-22.04, только `main` и теги): `scripts/e2e-app.sh` — Docker,
   Xvfb, `tauri-driver`, sshd.

`build.yml` по тегу сначала вызывает `test.yml` (`needs: tests`) — релиз не собирается с
красными тестами. `cargo fmt --check` не вводится: `rustfmt.toml` нет, код выровнен
вручную (`.claude/readable-flow.md`). Порог покрытия не задан: фронт сейчас покрыт
неравномерно (логика — плотно, разметка компонентов — выборочно).

---

## 8. Порядок внедрения

| Этап | Что | Тесты | |
|---|---|---|---|
| A | Инфраструктура: PREP-01, 02, 04, 05, 07, 08, 10; npm-скрипты; CI | существующие 27 Rust + F-STAT-01…05 | ✅ 2026-12-09 |
| B | **P0 — безопасность и данные** | R-DB-03…07, 21, 23, 24; R-EX-06…11, 15…18, 20, 21; R-PTY-09, 10, 12, 13, 14, 19; R-SK-15, 16; R-SV-04…09; R-SEC-02…07; R-IPC-01…03; F-CS-*; F-LN-*; F-SM-*; F-TR-03, 04; F-UI-02, 10, 11, 16 | ✅ 2026-12-09 |
| C | **P1 — ежедневная логика**: PREP-06 | остальные R-DB, R-EX, R-PTY, R-SK, R-AI, R-IPC; F-QP, F-QC, F-TR, F-SA, F-SV, F-AI; стор F-ST; F-UI P1 | ✅ 2026-12-09 |
| D | E2E: Playwright (6.1), `tauri-driver` + sshd в Docker (6.2) | E2E-UI-01…08, E2E-APP-01…05, 07 | ✅ 2026-12-09 |
| E | P2 | тренажёр, темы, статистика, F-UI P2, статические; снимки E2E-UI-09 — с этапом D | ✅ 2026-12-09 |

Правило (принято владельцем 2026-12-09, `docs/RULES.md`, п. 4): новая фича или
исправление бага приходят вместе с тестом; баг — сначала тест, который его воспроизводит.

---

## 9. Найденное тестами

Исправлено 2026-12-09:

- **R-DB-21** — строка из поля поиска wiki (`WikiPanel`, `GlobalSearch`) уходила в
  `wiki_fts MATCH` как есть: кавычка, `-`, `*`, скобки или `NEAR` давали ошибку FTS5.
  Теперь бэкенд превращает её в набор слов (`fts_query` в `db.rs`), каждое ищется по
  началу.
- **R-DB-19, R-DB-22** — индекс поиска wiki с внешним содержимым не следил за таблицей:
  сохранение (`INSERT OR REPLACE` менял rowid) и удаление оставляли старые записи, и
  после удаления страницы её слова находили новую страницу с тем же rowid. Теперь индекс
  ведут триггеры, страница обновляется на месте, старые базы один раз перестраивают индекс
  (правка данных №2).
- **F-CS-09** — хост, пользователь и путь к ключу вставлялись в строку для `sh -c` без
  экранирования, хост с `-` в начале ssh принял бы за опцию. Поля могут прийти из чужого
  `.dchub`. Теперь — экранирование для шелла и `--` перед адресом (`connectionString.ts`).

- **R-PTY-16** — закрытие вкладки не завершало программу, которая не читает ввод
  (`tail -f`, `htop`, `vim`, шелл, ждущий такую программу): portable-pty при закрытии
  шлёт только EOF, а SIGHUP не приходил — копию дескриптора master держал поток вывода.
  Процесс жил до конца приложения. Теперь `kill` шлёт SIGHUP группе на переднем плане
  терминала и шеллу консоли — как ядро при обрыве терминала (`pty_manager::hang_up`).
- **F-ST-04, F-ST-15** — id вкладки терминала и тоста собирались из `Date.now()`: две
  вкладки (быстрый «Новый экземпляр») или два тоста в одну миллисекунду получали один
  id — закрытие одной закрывало обе. Теперь `crypto.randomUUID()`.

Проверено, защита есть — тесты её закрепляют:

- **R-SEC-07, R-DB-24, R-EX-20** — `set_setting` отказывает для `security.*`,
  `get_all_settings` их не отдаёт, импорт не подхватывает чужой хеш пароля.
- **R-SV-08** — ссылка на ключ из чужого файла (`../../x`) не превращается в путь: сначала
  поиск ключа в базе.

Осталось решить:

- `save_workspace` / `save_project` / `save_console` пишут `INSERT OR REPLACE`: при
  включённых внешних ключах REPLACE существующей строки удалил бы её детей каскадом.
  Сейчас все вызовы пишут только новые записи (создание, копия, импорт с новыми id) —
  ловушка на будущее, не ошибка.
- Удаление консоли из дерева оставляет открытую вкладку её терминала (F-ST-09) — живёт
  до закрытия. Нужно ли закрывать — решение владельца.
- Удаление страницы wiki и метка «опасно» в дереве используют `window.confirm` /
  `window.prompt`, остальное — диалоги Tauri. Работают ли они в WKWebView релизной
  сборки — проверить вручную (раздел 6.3).

- **R-EX-*** — импорт не в транзакции: ошибка на середине оставляет половину данных
  (зафиксировано в шапке `export.rs`); исправление — отдельная задача.
- Флаг пароля в заголовке `.dchub` — только подсказка диалогу: файл с паролем, у
  которого флаг снят, открывается верным паролем (и не открывается без него). Это
  нормально — тест R-EX-08 проверяет именно второе.
- `npm audit`: 1 умеренная уязвимость в `i18next` (< 26.3.4, DoS через `deepExtend`) —
  была до тестов, исправляется мажорным обновлением до 27.x; отдельная задача.
