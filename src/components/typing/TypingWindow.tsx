import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Volume2, VolumeX } from "lucide-react";
import { getSettings, setSetting } from "../../lib/tauriCommands";
import { applyTheme, applyUiScale } from "../../lib/themes";
import { setUsageEnabled } from "../../lib/usageStats";
import { startTypingStats } from "../../lib/typing/typingStats";
import { setKeyVolume } from "../../lib/typing/sound";
import { KEY_VOLUME_KEY } from "../../hooks/useKeySounds";
import i18n, { DEFAULT_LANGUAGE } from "../../lib/i18n";
import { PracticeView } from "./PracticeView";
import { DojoView } from "./DojoView";

// ══════════════════════════════════════
// TypingWindow — окно тренажёра печати (порт TapType)
// ══════════════════════════════════════
// Отдельное окно Tauri `typing` (main.tsx монтирует его по ?window=typing вместо
// App; открывает кнопка ⌨ в заголовке главного окна, команда open_typing_window).
// 1. Настройки из БД: тема, масштаб, язык, звук, выбор режимов, рекорды. Окно
//    снова в фокусе — перечитываем (тему могли сменить в главном окне).
// 2. Статистика (stats.enabled, по умолчанию включена) — typingStats.ts.
// 3. Вкладки: PRACTICE — тест скорости, LEARN — уроки (необязательная часть).
//    Звук вкл/выкл — typing.muted; громкость — общая с главным окном.
// Данных из дерева, wiki и чатов окно не читает — пароль на вход его не касается.

type Tab = "practice" | "learn";

const TAB_KEY = "typing.tab";
const MUTED_KEY = "typing.muted";

export function TypingWindow() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Record<string, string> | null>(null);

  // 1. Настройки.
  useEffect(() => {
    const load = () =>
      getSettings()
        .then((s) => {
          applyTheme(s["ui.theme"] ?? "dark");
          applyUiScale(s["ui.scale"]);
          i18n.changeLanguage(s["ui.language"] ?? DEFAULT_LANGUAGE);
          setUsageEnabled(s["stats.enabled"] !== "false");
          setKeyVolume(s[KEY_VOLUME_KEY]);
          setSettings(s);
        })
        .catch((e) => {
          console.warn("typing settings", e);
          setSettings((cur) => cur ?? {});
        });

    load();

    window.addEventListener("focus", load);

    return () => window.removeEventListener("focus", load);
  }, []);

  // 2. Статистика — после загрузки настроек.
  const loaded = settings !== null;

  useEffect(() => {
    if (!loaded) return;

    return startTypingStats(settings["stats.enabled"] !== "false");
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Нативное меню WebKit по ПКМ не нужно
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    document.addEventListener("contextmenu", onContextMenu);

    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  if (!settings) return <div className="h-screen w-screen bg-surface-0" />;

  const save = (key: string, value: string) => {
    setSettings((cur) => ({ ...(cur ?? {}), [key]: value }));

    setSetting(key, value).catch((e) => console.warn("typing setting", key, e));
  };

  // 3. Вкладки и звук.
  const tab: Tab = settings[TAB_KEY] === "learn" ? "learn" : "practice";
  const muted = settings[MUTED_KEY] === "true";

  const viewProps = { settings, save, muted };

  return (
    <div className="h-screen flex flex-col bg-surface-0 text-text-primary select-none">
      <div className="h-10 flex items-center gap-3 px-4 bg-surface-1 border-b border-border shrink-0">
        <span className="text-xs font-semibold text-text-secondary">{t("typing.title")}</span>
        <div className="flex rounded-lg border border-border overflow-hidden">
          {(["practice", "learn"] as Tab[]).map((id) => (
            <button
              key={id}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => save(TAB_KEY, id)}
              title={t(`typing.tab.${id}Tooltip`)}
              className={`px-3 py-1 text-2xs font-mono uppercase tracking-wide transition-colors ${
                tab === id ? "bg-accent/15 text-accent" : "text-text-secondary hover:bg-surface-2"
              }`}
            >
              {t(`typing.tab.${id}`)}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <button
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => save(MUTED_KEY, String(!muted))}
          className="p-1 rounded text-text-muted hover:text-text-secondary"
          title={muted ? t("typing.soundOn") : t("typing.soundOff")}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* key — смена вкладки начинает экран с чистого листа */}
      {tab === "practice" ? <PracticeView key="practice" {...viewProps} /> : <DojoView key="learn" {...viewProps} />}

      <div className="text-center text-[10px] text-text-muted/70 pb-1.5 shrink-0">
        {t("typing.credits")}
      </div>
    </div>
  );
}
