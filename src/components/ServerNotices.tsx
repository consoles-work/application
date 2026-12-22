import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Info, TriangleAlert } from "lucide-react";
import { useAppStore } from "../stores/appStore";
import { APP_VERSION } from "../lib/appInfo";
import { isSafeExternalUrl, openLink } from "../lib/links";
import { NOTICES_DISMISSED_KEY, addDismissed, fetchServerInfo, localized, parseDismissed, visibleNotices, type Notice } from "../lib/serverInfo";

// ══════════════════════════════════════
// ServerNotices — всплывающие уведомления с сайта
// ══════════════════════════════════════
// Смонтирован, пока уведомления включены в настройках.
//  1. При запуске и дальше раз в несколько часов спрашиваем сайт. Нет сети —
//     молча: уведомления не повод отвлекать ошибкой, остаются прежние.
//  2. Показываем по одному; следующее — когда закрыли предыдущее.
//  3. Закрыли или перешли по ссылке — это уведомление больше не появится,
//     в том числе после перезапуска.

/** Шаг 1: как часто спрашивать сайт (срок назван в подсказке настройки, settings.noticesNote) */
const REFRESH_MS = 6 * 60 * 60 * 1000;

const LEVELS: Record<Notice["level"], { icon: typeof Info; border: string; color: string }> = {
  info: { icon: Info, border: "border-accent", color: "text-accent" },
  warning: { icon: TriangleAlert, border: "border-warning", color: "text-warning" },
};

export function ServerNotices() {
  const { t, i18n } = useTranslation();
  const [notices, setNotices] = useState<Notice[]>([]);
  const dismissedRaw = useAppStore((s) => s.settings[NOTICES_DISMISSED_KEY]);
  const saveSetting = useAppStore((s) => s.saveSetting);

  // 1. Запрос при запуске и по таймеру.
  useEffect(() => {
    const refresh = () => {
      fetchServerInfo()
        .then((info) => setNotices(info.notices))
        .catch((e) => console.warn("server notices", e));
    };

    refresh();

    const timer = setInterval(refresh, REFRESH_MS);

    return () => clearInterval(timer);
  }, []);

  // 2. Одно уведомление за раз.
  const notice = visibleNotices(notices, parseDismissed(dismissedRaw), APP_VERSION, Date.now())[0];

  if (!notice) return null;

  const { icon: Icon, border, color } = LEVELS[notice.level];
  const text = localized(notice.text, i18n.language);

  // 3. Закрытие.
  const dismiss = () => saveSetting(NOTICES_DISMISSED_KEY, addDismissed(dismissedRaw, notice.id));

  return (
    // Сверху справа: внизу справа — тосты. Ниже диалогов (z-50), чтобы не мешать им
    <div role="status" className={`fixed top-12 right-4 z-40 w-80 flex gap-2.5 p-3 rounded-lg border bg-surface-2 shadow-lg animate-fade-in ${border}`}>
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${color}`} />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-text-primary break-words">{localized(notice.title, i18n.language)}</div>
        {text && <div className="text-xs text-text-secondary mt-1 whitespace-pre-line break-words">{text}</div>}
        {isSafeExternalUrl(notice.url) && (
          <button
            className="mt-2 text-xs text-accent hover:underline"
            onClick={() => {
              openLink(notice.url);

              dismiss();
            }}
          >
            {t("notices.more")}
          </button>
        )}
      </div>
      <button className="self-start text-text-muted hover:text-text-primary leading-none" title={t("notices.close")} onClick={dismiss}>
        ×
      </button>
    </div>
  );
}
