# readable-flow: проектный слой — devconsole-hub

Дополняет общую базу — глобальный скилл `rust-readable-flow` (источник —
`/Volumes/work/koval-projects/skills/rust-readable-flow/`). Здесь только то, чем этот
проект отличается от базы. При расхождении прав этот файл.

Собран 2026-12-08: база когда-то была копией отсюда и при переносе обезличена; полная
прежняя копия — `git show 9c570ae:.claude/skills/readable-flow/SKILL.md`.

## Соглашения проекта

- Стек: Tauri, бэкенд на Rust (`src-tauri/src/*.rs`), фронт на React + TS (`src/lib`,
  `src/stores`, `src/components`). Тесты TS — Vitest: `src/**/*.test.ts(x)` рядом с модулем,
  общее — `src/test/`; в Rust — `#[cfg(test)] mod tests` в модуле, общая тестовая база и
  фабрики — `db::testing`. Нетривиальная чистая функция фронта тоже получает тест.
  Список тестов и приоритеты — `docs/TESTING.md`.
- План и статус — `docs/PLAN.md` и `docs/STATUS.md` (`docs/RULES.md`, п. 1): перед
  рефакторингом — строка в план, после — отметка в статусе. `CHANGELOG.md` — только если
  изменилось поведение, видимое пользователю.
- `cargo fmt` по крейту **не запускать**: `rustfmt.toml` нет, код отформатирован вручную
  (выровненные рукава `match`), форматирование утопит рефакторинг в диффе. Prettier нет.

## Проверка после работы

- `cd src-tauri && cargo check && cargo test` (или `npm run test:rust`);
- `npm test` — тесты фронта и проверка их типов;
- `npx tsc --noEmit`;
- метрики «после» по тем же файлам (команды — в базе);
- правка задела интерфейс — пройти сценарий в `npm run tauri dev` или попросить владельца.

## Граница Rust ↔ TS

Логика, повторённая с двух сторон, — комментарий в обоих местах со ссылкой на второе:

- разбор путей `expand_path` / `private_of` — `src-tauri/src/ssh_keys.rs` ↔ `src/lib/sshAudit.ts`;
- сэкономленные символы быстрой команды считает только фронт (`savedChars` в
  `src/lib/quickCommandParams.ts`); `record_quick_command_run` (`src-tauri/src/db.rs`) и
  `countRun` (`src/lib/globalQuickCommands.ts`) прибавляют готовое число.

Ценные «почему», которые едут вместе с кодом при переносе: HTML5 DnD не работает в WebKit;
xterm сам обрабатывает paste; `PRAGMA key` должен идти первым.

## Образцы из кода проекта

- `src-tauri/src/pty_manager.rs` — шапка процесса «терминальные сессии» (пример базы)
- `src-tauri/src/ssh_keys.rs`, `src-tauri/src/security.rs` — чистые функции с тестами
- `src/lib/sshAudit.ts`, `src/lib/quickCommandStats.ts`, `src/lib/links.ts` — чистые функции фронта
