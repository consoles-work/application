import { useRef, useState } from "react";
import { useAppStore } from "../stores/appStore";
import { TreePanel } from "./TreePanel";
import { TerminalPanel } from "./TerminalPanel";
import { WikiPanel } from "./WikiPanel";
import { AiPanel } from "./AiPanel";
import { NoticesBell } from "./ServerNotices";
import { useTranslation } from "react-i18next";
import { Bot, BarChart3, Keyboard, KeyRound, Zap } from "lucide-react";
import { GLOBAL_QUICK_VISIBLE_KEY } from "../lib/globalQuickCommands";
import { openTypingWindow } from "../lib/tauriCommands";

// ══════════════════════════════════════
// Layout — заголовок окна и четыре панели
// ══════════════════════════════════════
// Дерево | терминал (+ AI снизу) | AI справа | wiki. Панели скрываются кнопками
// в заголовке и горячими клавишами; там же — тренажёр печати (отдельное окно) и панель глобальных быстрых команд
// под терминалом (видимость переживает перезапуск); границы между ними тянутся мышью в
// пределах MIN–MAX. Ширина дерева запоминается между запусками, остальные
// размеры — только до перезапуска.
// Терминал всегда в одном и том же месте дерева React: иначе смена позиции
// AI-панели пересоздала бы его вместе с PTY-сессиями.

type Resizable = "tree" | "wiki" | "ai";

/** Пределы размеров панелей, px */
const LIMITS = {
  tree: [180, 500],
  wiki: [250, 600],
  aiWidth: [250, 600],
  aiHeight: [150, 600],
} as const;

interface LayoutProps {
  onOpenSettings: () => void;
  /** Нет — статистика выключена в настройках, кнопку не показываем */
  onOpenStats?: () => void;
  onOpenSshKeys?: () => void;
  /** Критичных проблем SSH-ключей — точка у кнопки */
  sshKeysAlert?: number;
  /** Уведомления с сайта включены — в заголовке колокольчик с их историей */
  showNotices?: boolean;
}

export function Layout({ onOpenSettings, onOpenStats, onOpenSshKeys, sshKeysAlert = 0, showNotices = false }: LayoutProps) {
  const {
    showTreePanel,
    showWikiPanel,
    showAiPanel,
    treePanelWidth,
    wikiPanelWidth,
    aiPanelWidth,
    aiPanelHeight,
    aiPanelPosition,
    terminalSelection,
    setTreePanelWidth,
    setWikiPanelWidth,
    setAiPanelWidth,
    setAiPanelHeight,
    toggleAiPanel,
    toggleTreePanel,
    toggleWikiPanel,
    saveSetting,
    settings,
  } = useAppStore();
  const { t } = useTranslation();

  const [dragging, setDragging] = useState<Resizable | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Новый размер панели по положению курсора
  const resize = (panel: Resizable, e: MouseEvent, rect: DOMRect) => {
    if (panel === "tree") return setTreePanelWidth(clamp(e.clientX - rect.left, LIMITS.tree));

    if (panel === "wiki") return setWikiPanelWidth(clamp(rect.right - e.clientX, LIMITS.wiki));

    if (aiPanelPosition === "bottom") return setAiPanelHeight(clamp(rect.bottom - e.clientY, LIMITS.aiHeight));

    // Справа AI-панель стоит перед wiki: её ширина — от левого края wiki (+ сплиттер)
    const rightBound = rect.right - (showWikiPanel ? wikiPanelWidth + 4 : 0);

    setAiPanelWidth(clamp(rightBound - e.clientX, LIMITS.aiWidth));
  };

  const startResize = (panel: Resizable) => (e: React.MouseEvent) => {
    e.preventDefault();

    setDragging(panel);

    const onMove = (ev: MouseEvent) => {
      if (containerRef.current) resize(panel, ev, containerRef.current.getBoundingClientRect());
    };

    const onUp = () => {
      setDragging(null);

      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);

      // Ширина дерева переживает перезапуск
      if (panel === "tree") saveSetting("ui.treePanelWidth", String(useAppStore.getState().treePanelWidth));
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  const showGlobalQuick = settings[GLOBAL_QUICK_VISIBLE_KEY] === "true";

  const cursor = dragging && (dragging === "ai" && aiPanelPosition === "bottom" ? "row-resize" : "col-resize");

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-surface-0 select-none" style={{ cursor: cursor || undefined }}>
      {/* ── Title bar ── */}
      <div className="h-10 flex items-center px-4 bg-surface-1 border-b border-border drag-region shrink-0">
        {/* Слева — панели и инструменты */}
        <div className="flex gap-1 no-drag">
          <button
            onClick={toggleTreePanel}
            className={`px-2 py-1 rounded text-2xs ${panelToggleCls(showTreePanel)}`}
            title="Toggle Tree (Ctrl+B)"
          >
            Tree
          </button>
          <button
            onClick={toggleAiPanel}
            className={`px-2 py-1 rounded text-2xs flex items-center gap-1 ${panelToggleCls(showAiPanel)}`}
            title="AI Ассистент (Cmd+I)"
          >
            <Bot className="w-3 h-3" />
            {terminalSelection && !showAiPanel && (
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
            )}
          </button>
          <button
            onClick={toggleWikiPanel}
            className={`px-2 py-1 rounded text-2xs ${panelToggleCls(showWikiPanel)}`}
            title="Toggle Wiki (Ctrl+\)"
          >
            Wiki
          </button>
          <button
            onClick={() => saveSetting(GLOBAL_QUICK_VISIBLE_KEY, String(!showGlobalQuick))}
            className={`px-2 py-1 rounded text-2xs flex items-center ${panelToggleCls(showGlobalQuick)}`}
            title={t("globalQuick.toggle")}
          >
            <Zap className="w-3 h-3" />
          </button>
          {onOpenSshKeys && (
            <button
              onClick={onOpenSshKeys}
              className="relative px-2 py-1 rounded text-2xs text-text-muted hover:text-text-secondary flex items-center"
              title={sshKeysAlert > 0 ? t("sshKeys.alertTooltip", { count: sshKeysAlert }) : t("sshKeys.title")}
            >
              <KeyRound className="w-3 h-3" />
              {sshKeysAlert > 0 && <span className="absolute top-0.5 right-1 w-1.5 h-1.5 rounded-full bg-red-500" />}
            </button>
          )}
          <button
            onClick={() => openTypingWindow(t("typing.title")).catch((e) => console.warn("typing window", e))}
            className="px-2 py-1 rounded text-2xs text-text-muted hover:text-text-secondary flex items-center"
            title={t("typing.openTooltip")}
          >
            <Keyboard className="w-3 h-3" />
          </button>
        </div>
        <div className="flex-1" />
        {/* Справа — статистика, уведомления, настройки */}
        <div className="flex gap-1 no-drag">
          {onOpenStats && (
            <button
              onClick={onOpenStats}
              className="px-2 py-1 rounded text-2xs text-text-muted hover:text-text-secondary flex items-center"
              title={t("stats.title")}
            >
              <BarChart3 className="w-3 h-3" />
            </button>
          )}
          {showNotices && <NoticesBell />}
          <button
            onClick={onOpenSettings}
            className="px-2 py-1 rounded text-2xs text-text-muted hover:text-text-secondary"
            title={t("layout.settingsTooltip")}
          >
            Settings
          </button>
        </div>
      </div>

      {/* ── Main content ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Tree Panel */}
        {showTreePanel && (
          <>
            <div
              className="shrink-0 overflow-hidden"
              style={{ width: treePanelWidth }}
            >
              <TreePanel />
            </div>
            <div
              className={`panel-resizer ${dragging === "tree" ? "dragging" : ""}`}
              onMouseDown={startResize("tree")}
            />
          </>
        )}

        {/* AI-панель «снизу» — внутри этой обёртки, «справа» — снаружи: обёртка терминала не меняется */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <div className="flex-1 overflow-hidden min-h-0">
            <TerminalPanel />
          </div>

          {/* AI Panel — bottom position */}
          {showAiPanel && aiPanelPosition === "bottom" && (
            <>
              <div
                className={`panel-resizer-horizontal ${dragging === "ai" ? "dragging" : ""}`}
                onMouseDown={startResize("ai")}
              />
              <div className="shrink-0 overflow-hidden" style={{ height: aiPanelHeight }}>
                <AiPanel />
              </div>
            </>
          )}
        </div>

        {/* AI Panel — right position */}
        {showAiPanel && aiPanelPosition === "right" && (
          <>
            <div
              className={`panel-resizer ${dragging === "ai" ? "dragging" : ""}`}
              onMouseDown={startResize("ai")}
            />
            <div
              className="shrink-0 overflow-hidden"
              style={{ width: aiPanelWidth }}
            >
              <AiPanel />
            </div>
          </>
        )}

        {/* Wiki Panel */}
        {showWikiPanel && (
          <>
            <div
              className={`panel-resizer ${dragging === "wiki" ? "dragging" : ""}`}
              onMouseDown={startResize("wiki")}
            />
            <div
              className="shrink-0 overflow-hidden"
              style={{ width: wikiPanelWidth }}
            >
              <WikiPanel />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function clamp(value: number, [min, max]: readonly [number, number]): number {
  return Math.max(min, Math.min(max, value));
}

/** Кнопка панели в заголовке: панель видна / скрыта */
function panelToggleCls(on: boolean): string {
  return on ? "bg-accent-subtle text-accent" : "text-text-muted hover:text-text-secondary";
}
