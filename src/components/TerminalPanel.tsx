import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { listen } from "@tauri-apps/api/event";
import { StickyNote, ChevronDown, ChevronRight, Zap, Globe, Settings2, Play } from "lucide-react";
import { ask } from "@tauri-apps/plugin-dialog";
import { useTranslation } from "react-i18next";
import { launchRequest, startupLines } from "../lib/connectionString";
import { vaultErrorText } from "../lib/sshVault";
import { quickCommandHex } from "../lib/quickCommandColors";
import { ConsoleIcon } from "../lib/consoleIcons";
import { useAppStore } from "../stores/appStore";
import { spawnPty, writeToPty, writeBinaryToPty, resizePty, killPty, recordQuickCommandRun } from "../lib/tauriCommands";
import { formatSavedTime } from "../lib/quickCommandStats";
import { groupQuickCommands } from "../lib/quickCommandGroups";
import {
  PARAM_VALUES_KEY,
  fillTemplate,
  hasParams,
  initialValues,
  parseTemplate,
  rememberValues,
  savedChars,
  type QuickTemplate,
} from "../lib/quickCommandParams";
import { GLOBAL_QUICK_KEY, GLOBAL_QUICK_VISIBLE_KEY, countRun, globalQuickCommands } from "../lib/globalQuickCommands";
import { trackUsage, trackTerminalInput, METRICS } from "../lib/usageStats";
import { keyPressChar, playKey } from "../lib/typing/sound";
import { getThemeById, visibleThemeId, type AppTheme } from "../lib/themes";
import { findConsole } from "../lib/tree";
import { isOpenLinkClick, openLink, OPEN_LINK_KEY } from "../lib/links";
import { useEscape } from "../hooks/useEscape";
import i18n from "../lib/i18n";
import type { TerminalSession, QuickCommand } from "../types";
import { QuickCommandsDialog } from "./dialogs/QuickCommandsDialog";
import { QuickCommandParamsDialog, type ParamsSubmit } from "./dialogs/QuickCommandParamsDialog";
import { LinkifiedText } from "./LinkifiedText";

// ══════════════════════════════════════
// TerminalPanel — вкладки и терминалы консолей
// ══════════════════════════════════════
// Верхние вкладки — консоли, нижние (если их больше одного) — экземпляры
// активной консоли. Вкладки переставляются перетаскиванием; перетащенная
// становится активной. Крестик на вкладке консоли закрывает все её экземпляры,
// на подвкладке — один; оба — после подтверждения. ПКМ по вкладке —
// меню: закрыть её, остальные вкладки той же полосы или все вкладки сразу.
//
// Под терминалом — до двух панелей быстрых команд: команды консоли и, если
// включены кнопкой в заголовке окна, глобальные (общие для всех консолей).
//
// Набор звучит как в тренажёре печати, если звук не выключен в настройках.
// Звучит только нажатая клавиша: вставка, быстрые команды и мышь — молча.
//
// Терминалы всех вкладок живут одновременно, виден только активный: при
// переключении вкладки сессия не перезапускается. Порядок их DOM-узлов — по
// времени открытия, а не как у вкладок: перестановка вкладок не должна
// пересоздавать xterm.

/** Шаг 3 TerminalView: пауза перед первой стартовой командой и между командами — шелл должен успеть подняться */
const STARTUP_FIRST_DELAY_MS = 500;
const STARTUP_STEP_MS = 400;

const TAB_DRAG_THRESHOLD = 6;

/** Прозрачность водяного знака: на тёмном фоне та же читается бледнее */
const WATERMARK_OPACITY = {
  danger: { dark: 0.26, light: 0.18 },
  plain: { dark: 0.14, light: 0.08 },
};

/** Чья быстрая команда: консоли или глобальная */
type QuickScope = "local" | "global";

interface QuickSend {
  text: string;
  enter: boolean;
  saved: number;
}

interface TabDrag {
  id: string;
  /** Место вставки: перед этой вкладкой, null — в конец */
  beforeId: string | null;
}

interface SessionGroup {
  consoleId: string;
  items: TerminalSession[];
}

/** Меню вкладки: items — сессии самой вкладки, others — остальных вкладок той же полосы */
interface TabMenuState {
  x: number;
  y: number;
  items: TerminalSession[];
  others: TerminalSession[];
}

export function TerminalPanel() {
  const {
    workspaces,
    sessions,
    activeSessionId,
    setActiveSession,
    activateConsole,
    closeSession,
    moveConsoleTab,
    moveSessionTab,
    terminalSelection,
    showAiPanel,
    settings,
    openSettings,
  } = useAppStore();
  const { t } = useTranslation();
  const [quickDialog, setQuickDialog] = useState<{ consoleId: string; editId?: string } | null>(null);
  const [tabMenu, setTabMenu] = useState<TabMenuState | null>(null);

  // Глобальные команды: панель скрыта — null
  const showGlobalQuick = settings[GLOBAL_QUICK_VISIBLE_KEY] === "true";
  const globalRaw = settings[GLOBAL_QUICK_KEY];

  const globalCommands = useMemo(
    () => (showGlobalQuick ? globalQuickCommands(globalRaw, t) : null),
    [showGlobalQuick, globalRaw, t]
  );

  const groups = groupSessions(sessions);
  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const activeGroup = groups.find((g) => g.consoleId === activeSession?.console_id);

  const consoleOf = (consoleId: string) => findConsole(workspaces, consoleId)?.console;

  const consoleDrag = useTabReorder((consoleId, beforeId) => {
    moveConsoleTab(consoleId, beforeId);
    activateConsole(consoleId);
  });

  const sessionDrag = useTabReorder((sessionId, beforeId) => {
    moveSessionTab(sessionId, beforeId);
    setActiveSession(sessionId);
  });

  const consoleMarker = dropMarker(groups.map((g) => g.consoleId), consoleDrag.drag);
  const sessionMarker = dropMarker(activeGroup?.items.map((s) => s.id) ?? [], sessionDrag.drag);

  const closeConfirmed = async (items: TerminalSession[], message: string) => {
    if (items.length === 0) return;

    const confirmed = await ask(message, { title: t("terminalPanel.closeTabTitle"), kind: "warning" });

    if (confirmed) items.forEach((s) => closeSession(s.id));
  };

  // Вкладка консоли закрывается целиком — со всеми её экземплярами
  const closeTab = (items: TerminalSession[]) =>
    closeConfirmed(
      items,
      items.length === 1
        ? t("terminalPanel.closeTabConfirm", { title: tabTitle(items[0]) })
        : t("terminalPanel.closeGroupConfirm", { title: items[0].title, count: items.length })
    );

  const handleClose = (e: React.MouseEvent, items: TerminalSession[]) => {
    e.stopPropagation();

    closeTab(items);
  };

  // ПКМ по вкладке: others — остальные вкладки той же полосы
  const openTabMenu = (e: React.MouseEvent, items: TerminalSession[], others: TerminalSession[]) => {
    e.preventDefault();

    setTabMenu({ x: e.clientX, y: e.clientY, items, others });
  };

  return (
    <div className="h-full flex flex-col bg-surface-0">
      {/* ── Вкладки (консоли) ── */}
      <div data-tab-bar className="h-9 flex items-center bg-surface-1 border-b border-border shrink-0 overflow-x-auto">
        {groups.map(({ consoleId, items }) => {
          const con = consoleOf(consoleId);
          const isDanger = con?.isDanger ?? false;
          const isActive = consoleId === activeSession?.console_id;

          return (
            <div
              key={consoleId}
              data-tab-id={consoleId}
              className={`terminal-tab relative ${isActive ? "active" : ""} ${isDanger ? "border-b-red-500/60" : ""} ${
                consoleDrag.drag?.id === consoleId ? "opacity-40" : ""
              }`}
              onMouseDown={(e) => consoleDrag.onMouseDown(e, consoleId)}
              onClick={() => activateConsole(consoleId)}
              onContextMenu={(e) => openTabMenu(e, items, sessions.filter((s) => s.console_id !== consoleId))}
            >
              {consoleMarker?.id === consoleId && <DropMarker side={consoleMarker.side} />}
              {isDanger && <span className="text-red-400 text-xs mr-1">⚠</span>}
              {con && <ConsoleIcon con={con} size={14} />}
              <span className="truncate max-w-[120px]">{items[0].title}</span>
              {items.length > 1 && (
                <span className="text-2xs px-1 rounded bg-surface-3 text-text-muted font-mono shrink-0">{items.length}</span>
              )}
              {isDanger && (
                <span className="ml-1 text-2xs px-1 rounded bg-red-500/20 text-red-400 font-mono shrink-0">
                  {con?.dangerLabel ?? "DANGER"}
                </span>
              )}
              <button
                className="terminal-tab-close ml-1.5 text-text-muted hover:text-danger text-xs shrink-0"
                onClick={(e) => handleClose(e, items)}
              >
                ×
              </button>
            </div>
          );
        })}

        {sessions.length === 0 && <span className="px-3 text-xs text-text-muted">{t("terminalPanel.selectConsole")}</span>}

        {/* Индикатор выделения текста — точка в правом углу таббара */}
        {terminalSelection && !showAiPanel && (
          <div className="ml-auto px-3 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-accent block" title="Текст выделен — Cmd+I для AI" />
          </div>
        )}
      </div>

      {/* ── Подвкладки (экземпляры активной консоли), только если их больше одного ── */}
      {activeGroup && activeGroup.items.length > 1 && (
        <div data-tab-bar className="h-7 flex items-center bg-surface-0 border-b border-border shrink-0 overflow-x-auto">
          {activeGroup.items.map((session) => (
            <div
              key={session.id}
              data-tab-id={session.id}
              className={`terminal-tab relative py-1 ${session.id === activeSessionId ? "active" : ""} ${
                sessionDrag.drag?.id === session.id ? "opacity-40" : ""
              }`}
              onMouseDown={(e) => sessionDrag.onMouseDown(e, session.id)}
              onClick={() => setActiveSession(session.id)}
              onContextMenu={(e) => openTabMenu(e, [session], activeGroup.items.filter((s) => s.id !== session.id))}
            >
              {sessionMarker?.id === session.id && <DropMarker side={sessionMarker.side} />}
              <span className="truncate max-w-[140px]">{tabTitle(session)}</span>
              <button
                className="terminal-tab-close ml-1.5 text-text-muted hover:text-danger text-xs shrink-0"
                onClick={(e) => handleClose(e, [session])}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ── Терминалы: живут все, виден активный; порядок — по времени открытия ── */}
      <div className="flex-1 overflow-hidden relative">
        {[...sessions]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((session) => {
            const con = consoleOf(session.console_id);

            return (
              <TerminalView
                key={`${session.id}-${session.reconnectKey ?? 0}`}
                session={session}
                isActive={session.id === activeSessionId}
                isDanger={con?.isDanger ?? false}
                dangerLabel={con?.dangerLabel ?? "DANGER"}
                consoleName={con?.name ?? ""}
                note={con?.note?.trim() ?? ""}
                quickCommands={con?.quickCommands ?? []}
                onManageQuickCommands={(editId) => setQuickDialog({ consoleId: session.console_id, editId })}
                globalCommands={globalCommands}
                onManageGlobal={(editId) => openSettings("quick", editId)}
              />
            );
          })}
        {sessions.length === 0 && <EmptyState />}
      </div>

      {tabMenu && (
        <PopupMenu
          x={tabMenu.x}
          y={tabMenu.y}
          onClose={() => setTabMenu(null)}
          items={[
            { label: t("terminalTabMenu.close"), icon: "×", action: () => closeTab(tabMenu.items) },
            {
              label: t("terminalTabMenu.closeOthers"),
              icon: "⊟",
              disabled: tabMenu.others.length === 0,
              action: () =>
                closeConfirmed(tabMenu.others, t("terminalPanel.closeOthersConfirm", { count: tabMenu.others.length })),
            },
            "separator",
            {
              label: t("terminalTabMenu.closeAll"),
              icon: "⊠",
              action: () => closeConfirmed(sessions, t("terminalPanel.closeAllConfirm", { count: sessions.length })),
            },
          ]}
        />
      )}

      {quickDialog && (
        <QuickCommandsDialog
          consoleId={quickDialog.consoleId}
          initialEditId={quickDialog.editId}
          onClose={() => setQuickDialog(null)}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════
// TerminalView — один терминал консоли во вкладке
// ══════════════════════════════════════
// Открытие вкладки:
//  1. Создаём xterm с настройками и темой пользователя. Ссылки открываются по
//     Cmd+клик (Ctrl+клик не на macOS) в системном браузере: обычный клик
//     остаётся за выделением, а штатный window.open в Tauri ничего не открывает.
//  2. Решаем, что запускать: локальный шелл в папке проекта или SSH-команду —
//     ту же, что копирует кнопка «Копировать» в диалоге консоли.
//  3. Запускаем сессию в бэкенде. Исходы: а) запустилась — вывод идёт в xterm,
//     ввод — в сессию, затем стартовые команды консоли по строке с паузой;
//     б) не запустилась — ошибка красным в самом терминале; в) вкладку закрыли
//     раньше, чем сессия поднялась, — сразу убиваем её.
// Закрытие вкладки — сессия убивается, xterm освобождается.
// Смена настроек и темы применяется к живому терминалу без перезапуска.

interface TerminalViewProps {
  session: TerminalSession;
  isActive: boolean;
  isDanger: boolean;
  dangerLabel: string;
  consoleName: string;
  note: string;
  quickCommands: QuickCommand[];
  onManageQuickCommands: (editId?: string) => void;
  /** Глобальные быстрые команды; null — их панель скрыта */
  globalCommands: QuickCommand[] | null;
  onManageGlobal: (editId?: string) => void;
}

function TerminalView({
  session,
  isActive,
  isDanger,
  dangerLabel,
  consoleName,
  note,
  quickCommands,
  onManageQuickCommands,
  globalCommands,
  onManageGlobal,
}: TerminalViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const ptyIdRef = useRef<number | null>(null);

  const { settings, previewTheme, workspaces, updateConsole } = useAppStore();
  const { t } = useTranslation();
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [noteExpanded, setNoteExpanded] = useState(false);
  // Команда с полями, для которой открыто окно параметров
  const [paramsRun, setParamsRun] = useState<{ cmd: QuickCommand; scope: QuickScope; template: QuickTemplate } | null>(null);

  const theme = getThemeById(visibleThemeId(settings["ui.theme"] ?? "dark", previewTheme));
  const mark = watermark(theme, isDanger, dangerLabel, consoleName);

  // ── Смена настроек и темы — к живому терминалу ──
  useEffect(() => {
    const term = termRef.current;
    const container = containerRef.current;

    if (!term || !container) return;

    applyAppearance(term, container);

    fitAddonRef.current?.fit();
  }, [settings, previewTheme]);

  // ── Жизнь терминала: от открытия вкладки до закрытия ──
  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    // 1. xterm.
    const { term, fitAddon } = createTerminal(container);

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    term.onSelectionChange(() => useAppStore.getState().setTerminalSelection(term.getSelection()));

    // Cmd+C (при наличии выделения) — копировать.
    // Вставку (Cmd/Ctrl+V) НЕ перехватываем: xterm обрабатывает системное
    // событие `paste` сам (через скрытый textarea), с поддержкой bracketed-paste.
    // Дублировать её ручным readText→writeToPty нельзя — будет двойная вставка.
    // Только metaKey, чтобы не перехватывать Ctrl+C (SIGINT) в шелле.
    // Здесь же звук клавиш: в onData приходят ещё вставка и отчёты мыши.
    term.attachCustomKeyEventHandler((e) => {
      playKeySound(e);

      const copy = e.type === "keydown" && e.metaKey && e.key === "c" && term.hasSelection();

      if (copy) copyToClipboard(term.getSelection());

      return !copy;
    });

    // 2. Что запускать.
    const ref = findConsole(useAppStore.getState().workspaces, session.console_id);

    const request = launchRequest(ref?.console, ref?.project, useAppStore.getState().storedSshKeys);

    // 3. Сессия.
    let disposed = false;
    let unlisten: (() => void) | undefined;

    const connect = async () => {
      const ptyId = await spawnPty(request);

      // в) Вкладку закрыли, пока сессия поднималась. Ошибку убийства не показываем:
      // сессия могла уже завершиться сама.
      if (disposed) {
        killPty(ptyId).catch(ignoreClosedSession);

        return;
      }

      ptyIdRef.current = ptyId;

      // а) Вывод → xterm.
      unlisten = await listen<{ pty_id: number; data: string }>("pty-output", (event) => {
        if (event.payload.pty_id !== ptyId) return;

        term.write(event.payload.data);

        trackUsage(METRICS.output, event.payload.data.length, session.console_id);
      });

      if (disposed) unlisten();

      // Ввод → сессия. Enter и Ctrl+C сбрасывают «протёкший» цвет прерванной программы.
      term.onData((data) => {
        if (/[\r\x03]/.test(data)) resetLeakedSgr(term);

        writeToPty(ptyId, data);

        trackTerminalInput(session.console_id, data);
      });

      // Мышь в X10-кодировке (`ESC[M` + 3 байта) xterm шлёт не в onData, а сюда —
      // так её включает ncurses на серверах со старым terminfo (htop: клики, колёсико)
      term.onBinary((data) => writeBinaryToPty(ptyId, data).catch(ignoreClosedSession));

      trackUsage(METRICS.sessions, 1, session.console_id);

      // Размер: сразу по реальному xterm (fit уже был до запуска), дальше — по событиям
      resizePty(ptyId, term.cols, term.rows).catch(ignoreClosedSession);

      term.onResize(({ cols, rows }) => resizePty(ptyId, cols, rows));

      // Стартовые команды
      startupLines(ref?.console.startupCmd).forEach((line, i) => {
        setTimeout(() => writeToPty(ptyId, line + "\n"), STARTUP_FIRST_DELAY_MS + i * STARTUP_STEP_MS);
      });
    };

    // б) Не запустилась.
    connect().catch((e) => term.write(`\x1b[31m${i18n.t("terminalPanel.ptyError", { error: vaultErrorText(e, i18n.t) })}\x1b[0m\r\n`));

    // Закрытие вкладки.
    return () => {
      disposed = true;

      unlisten?.();

      if (ptyIdRef.current !== null) killPty(ptyIdRef.current).catch(ignoreClosedSession);

      term.dispose();
    };
    // Терминал создаётся один раз на вкладку; новые настройки применяет эффект выше,
    // перезапуск сессии — через смену key (reconnectKey)
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Fit при переключении на вкладку: display:none → flex требует кадр на пересчёт layout ──
  useEffect(() => {
    if (isActive) requestAnimationFrame(() => fitAddonRef.current?.fit());
  }, [isActive]);

  // ── Fit при изменении размера панели ──
  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    let timer: ReturnType<typeof setTimeout>;

    // Немедленный fit + отложенный, чтобы поймать финальный размер после анимаций сплиттера
    const observer = new ResizeObserver(() => {
      fitAddonRef.current?.fit();

      clearTimeout(timer);

      timer = setTimeout(() => fitAddonRef.current?.fit(), 100);
    });

    observer.observe(container);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const writeToSession = (data: string) => {
    if (ptyIdRef.current !== null) writeToPty(ptyIdRef.current, data);
  };

  // ── Контекстное меню ──
  const menuCopy = () => copyToClipboard(termRef.current?.getSelection() ?? "");

  const menuPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();

      if (text) termRef.current?.paste(text);
    } catch {
      // Буфер недоступен (нет разрешения) — вставлять нечего
    }
  };

  // Ctrl+E (в конец строки) + Ctrl+U (удалить до начала) — очищает всю строку ввода
  const menuClearLine = () => writeToSession("\x05\x15");

  // Полный сброс xterm (включая «залипшие» SGR-цвета) + перерисовка приглашения шелла
  const menuReset = () => {
    termRef.current?.reset();

    writeToSession("\x0c");

    requestAnimationFrame(() => fitAddonRef.current?.fit());
  };

  // ── Быстрая команда ──
  // Строки уходят в сессию как набранные с Enter. Команда с `??`
  // (quickCommandParams.ts) сначала открывает окно ввода — дальше по его кнопке;
  // предупреждение у такой команды — само окно, отдельного вопроса нет.
  // Без полей подтверждение — только если у команды включено «Показывать
  // предупреждение». Счётчик запусков команды консоли считает бэкенд,
  // глобальной — пишется в её настройку.
  const runQuickCommand = async (cmd: QuickCommand, scope: QuickScope) => {
    // 1. Сессии нет — запускать некуда.
    if (ptyIdRef.current === null) return;

    // 2. Поля — окно ввода.
    const template = parseTemplate(cmd.command);

    if (template.fields.length > 0) {
      setParamsRun({ cmd, scope, template });

      return;
    }

    // 3. Подтверждение.
    if (cmd.confirm) {
      const confirmed = await ask(i18n.t("quickCommands.runConfirm", { label: cmd.label, command: cmd.command }), {
        title: i18n.t("quickCommands.runConfirmTitle"),
        kind: "warning",
      });

      if (!confirmed) return;
    }

    // 4. В терминал.
    sendQuickCommand(cmd, scope, { text: cmd.command, enter: true, saved: savedChars(template, {}, true) });
  };

  // Окно параметров: значения запоминаются, команда — в терминал
  const submitParams = ({ values, enter }: ParamsSubmit) => {
    if (!paramsRun) return;

    const { cmd, scope, template } = paramsRun;

    setParamsRun(null);

    const { settings: current, saveSetting } = useAppStore.getState();

    saveSetting(PARAM_VALUES_KEY, rememberValues(current[PARAM_VALUES_KEY], session.console_id, cmd.id, values));

    sendQuickCommand(cmd, scope, { text: fillTemplate(template, values), enter, saved: savedChars(template, values, enter) });
  };

  /** text — что отправить; enter — с Enter в конце; saved — сэкономленные символы (savedChars в quickCommandParams.ts) */
  const sendQuickCommand = async (cmd: QuickCommand, scope: QuickScope, { text, enter, saved }: QuickSend) => {
    // 1. В терминал. Сессия могла закрыться, пока было открыто окно.
    const ptyId = ptyIdRef.current;

    if (ptyId === null) return;

    if (termRef.current) resetLeakedSgr(termRef.current);

    writeToPty(ptyId, text.replace(/\r?\n/g, "\r") + (enter ? "\r" : "")).catch(ignoreClosedSession);

    termRef.current?.focus();

    // 2. Статистика: символы, которые не пришлось набирать (savedChars в quickCommandParams.ts).
    trackUsage(METRICS.qcRuns, 1, session.console_id);
    trackUsage(METRICS.qcChars, saved, session.console_id);

    // Глобальная: список целиком в настройку, «по возможности» — как любая настройка из стора
    if (scope === "global") {
      const { settings: current, saveSetting } = useAppStore.getState();

      const next = countRun(globalQuickCommands(current[GLOBAL_QUICK_KEY], i18n.t), cmd.id, saved);

      saveSetting(GLOBAL_QUICK_KEY, JSON.stringify(next));

      return;
    }

    try {
      const updated = await recordQuickCommandRun(session.console_id, cmd.id, saved);

      const commands = findConsole(workspaces, session.console_id)?.console.quickCommands ?? [];

      updateConsole(session.console_id, { quickCommands: commands.map((c) => (c.id === updated.id ? updated : c)) });
    } catch (e) {
      // Команда уже выполнена — не сохранился только счётчик
      console.warn("recordQuickCommandRun failed", e);
    }
  };

  return (
    <div
      className="absolute inset-0 flex flex-col"
      style={{ display: isActive ? "flex" : "none" }}
      onContextMenu={(e) => {
        e.preventDefault();
        setCtxMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      {ctxMenu && (
        <TerminalContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          hasSelection={termRef.current?.hasSelection() ?? false}
          onClose={() => setCtxMenu(null)}
          onCopy={menuCopy}
          onPaste={menuPaste}
          onSelectAll={() => termRef.current?.selectAll()}
          onClearLine={menuClearLine}
          // term.clear() оставляет текущую строку приглашения, убирает историю выше
          onClearScreen={() => termRef.current?.clear()}
          onReset={menuReset}
        />
      )}
      {isDanger && (
        <div
          className="shrink-0 flex items-center gap-2 px-3 py-1.5 border-b-2 border-red-500/70"
          style={{ background: "rgba(220,38,38,0.18)" }}
        >
          <span className="text-red-400 text-sm leading-none">⚠</span>
          <span className="text-red-300 font-bold text-xs tracking-widest uppercase">{dangerLabel}</span>
          <span className="text-red-400/50 text-xs">—</span>
          <span className="text-red-400/60 text-2xs">{t("terminalPanel.dangerWarning", { label: dangerLabel })}</span>
        </div>
      )}
      {/* Заметка — клик разворачивает многострочную целиком */}
      {note && (
        <div
          className="shrink-0 flex items-start gap-2 px-3 py-1 bg-surface-1 border-b border-border cursor-pointer hover:bg-surface-2"
          onClick={() => setNoteExpanded((v) => !v)}
          title={noteExpanded ? undefined : note}
        >
          <StickyNote size={12} className="text-text-muted shrink-0 mt-0.5" />
          <span
            className={`flex-1 text-2xs text-text-secondary min-w-0 ${
              noteExpanded ? "whitespace-pre-wrap max-h-24 overflow-y-auto" : "truncate"
            }`}
          >
            <LinkifiedText text={note} />
          </span>
          {noteExpanded ? (
            <ChevronDown size={12} className="text-text-muted shrink-0 mt-0.5" />
          ) : (
            <ChevronRight size={12} className="text-text-muted shrink-0 mt-0.5" />
          )}
        </div>
      )}
      {/* Терминал; у опасных — красноватый фон */}
      <div className="relative flex-1 overflow-hidden p-1" style={isDanger ? { backgroundColor: "rgba(220,38,38,0.045)" } : undefined}>
        <div ref={containerRef} className="h-full w-full" />
        {/* Фон xterm непрозрачный, поэтому водяной знак — полупрозрачный слой поверх,
            не перехватывающий мышь. У опасных консолей ещё красная рамка по периметру. */}
        {(isDanger || mark.text) && (
          <div
            className="pointer-events-none select-none absolute inset-0 flex items-end justify-end p-4"
            style={isDanger ? { boxShadow: "inset 0 0 0 2px rgba(220,38,38,0.55), inset 0 0 40px rgba(220,38,38,0.12)" } : undefined}
          >
            {mark.text && (
              <span
                className={`leading-none truncate max-w-full ${
                  mark.isLabel ? "font-black uppercase tracking-widest" : "font-bold tracking-wide"
                }`}
                style={{
                  fontSize: mark.isLabel ? "clamp(28px, 6vw, 72px)" : "clamp(20px, 3.5vw, 44px)",
                  color: mark.color,
                  opacity: mark.opacity,
                }}
              >
                {mark.text}
              </span>
            )}
          </div>
        )}
      </div>
      {quickCommands.length > 0 && (
        <QuickCommandsBar
          kind="local"
          commands={quickCommands}
          onRun={(cmd) => runQuickCommand(cmd, "local")}
          onEdit={(cmd) => onManageQuickCommands(cmd.id)}
          onManage={() => onManageQuickCommands()}
        />
      )}
      {globalCommands && (
        <QuickCommandsBar
          kind="global"
          commands={globalCommands}
          onRun={(cmd) => runQuickCommand(cmd, "global")}
          onEdit={(cmd) => onManageGlobal(cmd.id)}
          onManage={() => onManageGlobal()}
        />
      )}
      {paramsRun && (
        <QuickCommandParamsDialog
          cmd={paramsRun.cmd}
          template={paramsRun.template}
          initial={initialValues(
            paramsRun.template.fields,
            settings[PARAM_VALUES_KEY],
            session.console_id,
            paramsRun.cmd.id
          )}
          onSubmit={submitParams}
          onClose={() => {
            setParamsRun(null);
            termRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════
// Панель быстрых команд под терминалом
// ══════════════════════════════════════
// Одна и та же панель для команд консоли и для глобальных; отличаются значком
// слева, ключом высоты и тем, что открывают шестерёнка и ПКМ (окно команд
// консоли / настройки → «Быстрые команды»).
// Кнопки без группы идут первыми, затем каждая группа — бокс с названием на
// рамке. Не влезают в строку — переносятся, дальше прокрутка.
// Высота: по умолчанию по содержимому (не выше 40% терминала); верхнюю
// границу можно тянуть — высота общая для всех консолей (у глобальной панели
// своя) и переживает перезапуск, двойной клик по границе — снова по содержимому.
// Клик — выполнить, ПКМ — редактировать кнопку. Подсказка своя, с задержкой:
// нативные tooltip в WebKit у Tauri показываются ненадёжно.

/** Пределы высоты панели быстрых команд: минимум — px, максимум — доля высоты терминала */
const QUICK_BAR_MIN_HEIGHT = 36;
const QUICK_BAR_MAX_SHARE = 0.7;

/** Чем панель команд консоли отличается от панели глобальных */
const QUICK_BAR_KINDS = {
  local: { Icon: Zap, heightKey: "ui.quickBarHeight", title: "quickCommands.title", manage: "quickCommands.manage" },
  global: { Icon: Globe, heightKey: "ui.globalQuickBarHeight", title: "globalQuick.title", manage: "globalQuick.manage" },
} as const;

function QuickCommandsBar({
  kind,
  commands,
  onRun,
  onEdit,
  onManage,
}: {
  kind: keyof typeof QUICK_BAR_KINDS;
  commands: QuickCommand[];
  onRun: (cmd: QuickCommand) => void;
  onEdit: (cmd: QuickCommand) => void;
  onManage: () => void;
}) {
  const { t } = useTranslation();
  const [hover, setHover] = useState<{ cmd: QuickCommand; rect: DOMRect } | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const barRef = useRef<HTMLDivElement>(null);
  const { Icon, heightKey, title, manage } = QUICK_BAR_KINDS[kind];
  const resize = useBarResize(barRef, heightKey);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const showHint = (cmd: QuickCommand, el: HTMLElement) => {
    clearTimeout(hoverTimer.current);

    hoverTimer.current = setTimeout(() => setHover({ cmd, rect: el.getBoundingClientRect() }), 300);
  };

  const hideHint = () => {
    clearTimeout(hoverTimer.current);

    setHover(null);
  };

  const button = (cmd: QuickCommand) => (
    <QuickCommandButton
      key={cmd.id}
      cmd={cmd}
      onMouseEnter={(el) => showHint(cmd, el)}
      onMouseLeave={hideHint}
      onClick={() => {
        hideHint();
        onRun(cmd);
      }}
      onContextMenu={() => {
        hideHint();
        onEdit(cmd);
      }}
    />
  );

  return (
    <div
      ref={barRef}
      className={`relative shrink-0 flex items-start gap-1.5 px-2 py-1.5 bg-surface-1 border-t border-border ${
        resize.height ? "" : "max-h-[40%]"
      }`}
      style={resize.height ? { height: resize.height, maxHeight: `${QUICK_BAR_MAX_SHARE * 100}%` } : undefined}
      // Своё ПКМ-поведение (редактирование кнопки) вместо меню терминала
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* Верхняя граница — тянуть, чтобы поменять высоту; двойной клик — по содержимому */}
      <div
        className={`absolute -top-[3px] left-0 right-0 h-[5px] z-10 cursor-row-resize transition-colors ${
          resize.dragging ? "bg-accent" : "hover:bg-accent/70"
        }`}
        title={t("quickCommands.resizeHint")}
        onMouseDown={resize.start}
        onDoubleClick={resize.reset}
      />
      <span className="shrink-0 mt-2 text-text-muted" title={t(title)}>
        <Icon size={14} />
      </span>
      <div className="flex-1 min-w-0 self-stretch overflow-y-auto flex flex-wrap items-center gap-1.5" onScroll={hideHint}>
        {groupQuickCommands(commands).map((group) =>
          group.name ? (
            <fieldset
              key={group.name}
              className="min-w-0 flex flex-wrap items-center gap-1.5 px-2.5 pt-1 pb-2.5 rounded-lg border border-border bg-surface-0/40"
            >
              <legend className="px-1.5 max-w-[200px] truncate text-2xs font-semibold uppercase tracking-wide text-text-secondary">
                {group.name}
              </legend>
              {group.commands.map(button)}
            </fieldset>
          ) : (
            group.commands.map(button)
          )
        )}
      </div>
      {hover && (
        <QuickCommandHint
          // Берём актуальную версию команды: счётчик мог обновиться, пока подсказка открыта
          cmd={commands.find((c) => c.id === hover.cmd.id) ?? hover.cmd}
          rect={hover.rect}
        />
      )}
      <button
        className="shrink-0 p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-3"
        title={t(manage)}
        onClick={onManage}
      >
        <Settings2 size={15} />
      </button>
    </div>
  );
}

/**
 * Высота панели быстрых команд перетаскиванием верхней границы.
 * Пока тянут — локальное состояние, отпустили — в настройку heightKey.
 * height 0 — по содержимому.
 */
function useBarResize(barRef: React.RefObject<HTMLDivElement | null>, heightKey: string) {
  const saved = parseInt(useAppStore((s) => s.settings[heightKey] ?? "")) || 0;
  const saveSetting = useAppStore((s) => s.saveSetting);
  const [dragHeight, setDragHeight] = useState<number | null>(null);

  const start = (e: React.MouseEvent) => {
    const bar = barRef.current;
    const parent = bar?.parentElement;

    if (!bar || !parent) return;

    e.preventDefault();

    const bottom = bar.getBoundingClientRect().bottom;
    const max = parent.getBoundingClientRect().height * QUICK_BAR_MAX_SHARE;

    let height = bar.getBoundingClientRect().height;

    setDragHeight(height);

    document.body.style.cursor = "row-resize";

    const onMove = (ev: MouseEvent) => {
      height = Math.round(Math.min(max, Math.max(QUICK_BAR_MIN_HEIGHT, bottom - ev.clientY)));

      setDragHeight(height);
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);

      document.body.style.cursor = "";

      saveSetting(heightKey, String(height));

      setDragHeight(null);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  return {
    height: dragHeight ?? saved,
    dragging: dragHeight !== null,
    start,
    reset: () => saveSetting(heightKey, ""),
  };
}

/** Кнопка быстрой команды; цветная — полупрозрачный фон (~15%) и рамка (~60%) цвета палитры */
function QuickCommandButton({
  cmd,
  onClick,
  onContextMenu,
  onMouseEnter,
  onMouseLeave,
}: {
  cmd: QuickCommand;
  onClick: () => void;
  onContextMenu: () => void;
  onMouseEnter: (el: HTMLElement) => void;
  onMouseLeave: () => void;
}) {
  const hex = quickCommandHex(cmd.color);

  return (
    <button
      className={`shrink-0 max-w-[240px] flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-text-primary border ${
        hex ? "hover:brightness-125" : "bg-surface-2 border-border hover:border-accent/60 hover:bg-surface-3"
      }`}
      style={hex ? { backgroundColor: `${hex}26`, borderColor: `${hex}99` } : undefined}
      onMouseEnter={(e) => onMouseEnter(e.currentTarget)}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <Play size={11} className={`shrink-0 fill-current ${hex ? "" : "text-accent"}`} style={hex ? { color: hex } : undefined} />
      <span className="truncate">{cmd.label}</span>
      {/* Перед запуском спросит параметры */}
      {hasParams(cmd.command) && <span className="shrink-0 -ml-1 text-text-muted">…</span>}
    </button>
  );
}

/** Подсказка над кнопкой быстрой команды: подпись, описание, сама команда, статистика */
function QuickCommandHint({ cmd, rect }: { cmd: QuickCommand; rect: DOMRect }) {
  const { t } = useTranslation();

  const width = 340;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  const bottom = window.innerHeight - rect.top + 6;

  return createPortal(
    <div
      className="fixed z-50 pointer-events-none bg-surface-2 border border-border rounded-lg shadow-xl px-3 py-2 flex flex-col gap-1.5"
      style={{ left, bottom, maxWidth: width }}
    >
      <div className="text-xs font-semibold text-text-primary break-words">{cmd.label}</div>
      {cmd.description && <div className="text-2xs text-text-secondary whitespace-pre-wrap break-words">{cmd.description}</div>}
      <pre className="text-2xs font-mono text-text-primary bg-surface-0 border border-border rounded px-2 py-1 whitespace-pre-wrap break-all max-h-40 overflow-hidden">
        {cmd.command}
      </pre>
      {cmd.confirm && <div className="text-2xs text-red-400">⚠ {t("quickCommands.confirmHint")}</div>}
      <div className="text-2xs text-text-secondary">
        {cmd.runCount
          ? t("quickCommands.stats", { runs: cmd.runCount, saved: formatSavedTime(cmd.savedChars ?? 0, t) })
          : t("quickCommands.statsNever")}
      </div>
      <div className="text-2xs text-text-muted">{t("quickCommands.barHint")}</div>
    </div>,
    document.body
  );
}

// ══════════════════════════════════════
// Контекстное меню терминала (ПКМ)
// ══════════════════════════════════════

interface TerminalContextMenuProps {
  x: number;
  y: number;
  hasSelection: boolean;
  onClose: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onClearLine: () => void;
  onClearScreen: () => void;
  onReset: () => void;
}

function TerminalContextMenu({ x, y, hasSelection, onClose, ...actions }: TerminalContextMenuProps) {
  const { t } = useTranslation();

  const items: MenuItem[] = [
    { label: t("terminalContextMenu.copy"), icon: "⧉", action: actions.onCopy, disabled: !hasSelection },
    { label: t("terminalContextMenu.paste"), icon: "⇪", action: actions.onPaste },
    { label: t("terminalContextMenu.selectAll"), icon: "▦", action: actions.onSelectAll },
    "separator",
    { label: t("terminalContextMenu.clearLine"), icon: "⌫", action: actions.onClearLine },
    { label: t("terminalContextMenu.clearScreen"), icon: "▢", action: actions.onClearScreen },
    { label: t("terminalContextMenu.reset"), icon: "↺", action: actions.onReset },
  ];

  return <PopupMenu x={x} y={y} items={items} onClose={onClose} />;
}

// ══════════════════════════════════════
// Всплывающее меню (ПКМ терминала и вкладок)
// ══════════════════════════════════════
// Клик по пункту — действие, затем меню закрывается; клик мимо и Esc — закрыть.

type MenuItem = { label: string; icon: string; action: () => void; disabled?: boolean } | "separator";

const MENU_WIDTH = 200;
const MENU_ITEM_HEIGHT = 28;

function PopupMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };

    document.addEventListener("mousedown", onMouseDown);

    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [onClose]);

  useEscape(onClose);

  const height = items.length * MENU_ITEM_HEIGHT + 16;

  return createPortal(
    <div
      ref={ref}
      className="fixed z-50 bg-surface-2 border border-border rounded-lg shadow-xl py-1 min-w-[180px]"
      style={{
        top: Math.max(8, Math.min(y, window.innerHeight - height)),
        left: Math.min(x, window.innerWidth - MENU_WIDTH - 8),
        width: MENU_WIDTH,
      }}
    >
      {items.map((it, i) =>
        it === "separator" ? (
          <div key={i} className="my-1 border-t border-border" />
        ) : (
          <button
            key={i}
            disabled={it.disabled}
            className="w-full text-left px-3 py-1.5 text-xs hover:bg-surface-3 flex items-center gap-2 text-text-primary disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-default"
            onClick={() => {
              it.action();
              onClose();
            }}
          >
            <span className="w-4 text-center opacity-60">{it.icon}</span>
            {it.label}
          </button>
        )
      )}
    </div>,
    document.body
  );
}

function EmptyState() {
  const { t } = useTranslation();

  return (
    <div className="h-full flex flex-col items-center justify-center text-text-muted">
      <div className="text-4xl mb-4">💻</div>
      <div className="text-sm font-medium mb-1">{t("terminalPanel.noTerminals")}</div>
      <div className="text-xs">{t("terminalPanel.clickConsole")}</div>
    </div>
  );
}

// ══════════════════════════════════════
// Перестановка вкладок перетаскиванием
// ══════════════════════════════════════
// HTML5 DnD в Tauri WebKit не работает — как в дереве, слушаем mousemove/mouseup
// на window. Перетаскивание начинается после сдвига на порог, иначе это клик.
// Вкладки размечены data-tab-id, полоса — data-tab-bar.

function useTabReorder(onDrop: (id: string, beforeId: string | null) => void) {
  const [drag, setDrag] = useState<TabDrag | null>(null);

  const onMouseDown = (e: React.MouseEvent<HTMLElement>, id: string) => {
    // С крестика не тащим: отпускание над ним закрыло бы вкладку
    if (e.button !== 0 || (e.target as HTMLElement).closest(".terminal-tab-close")) return;

    const bar = e.currentTarget.closest<HTMLElement>("[data-tab-bar]");

    if (!bar) return;

    const startX = e.clientX;

    let active = false;
    let beforeId: string | null = null;

    const onMove = (ev: MouseEvent) => {
      active ||= Math.abs(ev.clientX - startX) >= TAB_DRAG_THRESHOLD;

      if (!active) return;

      document.body.style.cursor = "grabbing";

      beforeId = tabBefore(bar, ev.clientX);

      setDrag({ id, beforeId });
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);

      if (!active) return;

      document.body.style.cursor = "";

      setDrag(null);

      onDrop(id, beforeId);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return { drag, onMouseDown };
}

/** Встаём перед первой вкладкой, чья середина правее курсора; null — в конец */
function tabBefore(bar: HTMLElement, x: number): string | null {
  const target = Array.from(bar.querySelectorAll<HTMLElement>("[data-tab-id]")).find((el) => {
    const r = el.getBoundingClientRect();

    return x < r.left + r.width / 2;
  });

  return target?.dataset.tabId ?? null;
}

/** Где рисовать полоску места вставки; null — перестановка ничего не меняет */
function dropMarker(ids: string[], drag: TabDrag | null): { id: string; side: "left" | "right" } | null {
  if (!drag) return null;

  const from = ids.indexOf(drag.id);
  const to = drag.beforeId ? ids.indexOf(drag.beforeId) : ids.length;

  if (from === -1 || to === from || to === from + 1) return null;

  return to < ids.length ? { id: ids[to], side: "left" } : { id: ids[ids.length - 1], side: "right" };
}

function DropMarker({ side }: { side: "left" | "right" }) {
  return (
    <span
      className={`absolute top-1 bottom-1 w-0.5 rounded bg-accent pointer-events-none ${
        side === "left" ? "-left-px" : "-right-px"
      }`}
    />
  );
}

// ══════════════════════════════════════
// Детали
// ══════════════════════════════════════

/** Верхние вкладки: экземпляры одной консоли в `sessions` идут подряд, порядок групп — как в массиве */
function groupSessions(sessions: TerminalSession[]): SessionGroup[] {
  const groups: SessionGroup[] = [];

  for (const s of sessions) {
    const group = groups.find((g) => g.consoleId === s.console_id);

    if (group) group.items.push(s);
    else groups.push({ consoleId: s.console_id, items: [s] });
  }

  return groups;
}

/** Подпись экземпляра: первый — просто имя консоли, следующие — «имя #N» */
function tabTitle(session: TerminalSession): string {
  const n = session.instance ?? 1;

  return n > 1 ? `${session.title} #${n}` : session.title;
}

/** Шаг 1: xterm с аддонами, открытый в контейнере и подогнанный по размеру */
function createTerminal(container: HTMLDivElement): { term: Terminal; fitAddon: FitAddon } {
  const { fontSize, fontFamily, scrollback, cursorStyle } = terminalSettings();

  const links = {
    activate: (e: MouseEvent, uri: string) => {
      if (isOpenLinkClick(e)) openLink(uri);
    },
    hover: () => {
      container.title = i18n.t("terminalPanel.openLinkHint", { key: OPEN_LINK_KEY });
    },
    leave: () => {
      container.title = "";
    },
  };

  const term = new Terminal({
    fontFamily,
    fontSize,
    lineHeight: 1.2,
    cursorBlink: true,
    cursorStyle,
    scrollback,
    theme: currentTheme().xterm,
    // Unicode-API (term.unicode) в xterm 6 помечен как proposed: без этого флага
    // обращение к нему бросает исключение и терминал не успевает открыться.
    allowProposedApi: true,
    // Гиперссылки OSC 8 (`ls --hyperlink`, вывод компиляторов) — только http(s)
    linkHandler: links,
  });

  const fitAddon = new FitAddon();

  term.loadAddon(fitAddon);
  // Unicode 11: корректная ширина emoji и CJK. Без него xterm считает их
  // по таблицам Unicode 6 → рамки, таблицы и псевдографика съезжают на строку.
  term.loadAddon(new Unicode11Addon());
  // URL в обычном выводе
  term.loadAddon(new WebLinksAddon(links.activate, { hover: links.hover, leave: links.leave }));

  term.unicode.activeVersion = "11";

  applyAppearance(term, container);

  term.open(container);

  fitAddon.fit();

  return { term, fitAddon };
}

/** Шрифт, прокрутка, курсор и тема из настроек — на создании и при каждой их смене */
function applyAppearance(term: Terminal, container: HTMLDivElement) {
  const { fontSize, fontFamily, scrollback, cursorStyle } = terminalSettings();

  const xtermTheme = currentTheme().xterm;

  term.options.fontSize = fontSize;
  term.options.fontFamily = fontFamily;
  term.options.scrollback = scrollback;
  term.options.cursorStyle = cursorStyle;
  term.options.theme = xtermTheme;

  // Фон темы xterm 6 кладёт на .xterm-scrollable-element — тот не покрывает ни
  // padding, ни остаток высоты от деления на строку, а .xterm-viewport под ним
  // чёрный из штатного CSS (там мы его гасим). Красим контейнер сами.
  container.style.backgroundColor = xtermTheme.background;
}

function terminalSettings() {
  const { settings } = useAppStore.getState();

  return {
    fontSize: parseInt(settings["terminal.fontSize"] ?? "14"),
    fontFamily: `${settings["terminal.fontFamily"] ?? "Menlo"}, monospace`,
    scrollback: parseInt(settings["terminal.scrollback"] ?? "5000"),
    cursorStyle: (settings["terminal.cursorStyle"] ?? "block") as "block" | "underline" | "bar",
    keySound: settings["terminal.keySound"] !== "false",
  };
}

/** Щелчок нажатой клавиши; настройка читается на каждом нажатии — действует сразу */
function playKeySound(e: KeyboardEvent) {
  const ch = keyPressChar(e);

  if (ch !== null && terminalSettings().keySound) playKey(ch);
}

/** Видимая тема: примеряемая в настройках или выбранная */
function currentTheme(): AppTheme {
  const { settings, previewTheme } = useAppStore.getState();

  return getThemeById(visibleThemeId(settings["ui.theme"] ?? "dark", previewTheme));
}

/**
 * Водяной знак: у опасной консоли с меткой — крупная метка, иначе — имя консоли
 * помельче. Цвет из темы (prod/plain), чтобы на тёмных темах не было тёмных надписей.
 */
function watermark(theme: AppTheme, isDanger: boolean, dangerLabel: string, consoleName: string) {
  const label = dangerLabel.trim();

  const isLabel = isDanger && label !== "";

  const opacity = WATERMARK_OPACITY[isDanger ? "danger" : "plain"][theme.dark ? "dark" : "light"];

  return {
    text: isLabel ? label : consoleName.trim(),
    isLabel,
    color: isDanger ? theme.watermark.prod : theme.watermark.plain,
    opacity,
  };
}

/**
 * Сбрасывает «протёкший» цвет перед Enter / Ctrl+C.
 *
 * Цвет в терминале — общее состояние: программа включает серый (`ESC[90m`),
 * а если её прервать (`^C` у `docker logs -f`) до `ESC[0m`, серыми станут
 * приглашение shell и всё, что после. Сброс пишем только в xterm (не в PTY),
 * и только в обычном буфере — полноэкранные программы (vim, htop, less)
 * работают в альтернативном и сами управляют цветами.
 */
function resetLeakedSgr(term: Terminal) {
  if (term.buffer.active.type === "normal") term.write("\x1b[0m");
}

/** Пустое выделение не копируем */
function copyToClipboard(text: string) {
  if (text) navigator.clipboard.writeText(text).catch((e) => console.warn("clipboard", e));
}

/** Сессия могла завершиться сама (exit в шелле) — команды к ней не доходят, и это не ошибка */
function ignoreClosedSession() {}
