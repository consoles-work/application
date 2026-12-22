import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bell, Info, TriangleAlert } from "lucide-react";
import { useEscape } from "../hooks/useEscape";
import { markNoticesRead, useNotices, useNoticesRefresh } from "../hooks/useNotices";
import { isSafeExternalUrl, openLink } from "../lib/links";
import { noticeContent, type Notice } from "../lib/serverInfo";

// ══════════════════════════════════════
// ServerNotices — уведомления с сайта: карточка и «колокольчик»
// ══════════════════════════════════════
// Оба смонтированы, пока уведомления включены в настройках. Откуда берутся
// сообщения и что считается прочитанным — hooks/useNotices.ts.
//
// Карточка (ServerNotices) — она же запрашивает сайт:
//  1. Показываем непрочитанные по одному; следующее — когда закрыли предыдущее.
//  2. Закрыли или перешли по ссылке — прочитано: больше не всплывёт, в том
//     числе после перезапуска, но останется в списке.
//
// Колокольчик в заголовке окна (NoticesBell) — число непрочитанных и список:
//  1. Открыли список — всё показанное в нём прочитано: число пропадает,
//     карточка закрывается. То же с сообщением, пришедшим при открытом списке.
//  2. Что было непрочитанным, остаётся выделенным, пока список открыт.
//  3. Закрывается по Escape, клику снаружи и повторному нажатию.

const LEVELS: Record<Notice["level"], { icon: typeof Info; border: string; color: string }> = {
  info: { icon: Info, border: "border-accent", color: "text-accent" },
  warning: { icon: TriangleAlert, border: "border-warning", color: "text-warning" },
};

export function ServerNotices() {
  const { t } = useTranslation();
  const { unread } = useNotices();

  useNoticesRefresh();

  // 1. Одно за раз.
  const notice = unread[0];

  if (!notice) return null;

  // 2. Закрытие.
  const dismiss = () => markNoticesRead([notice.id]);

  return (
    // В углу тостов: пока карточка открыта, они встают слева от неё (peer в Toast.tsx).
    // Ниже диалогов (z-50), чтобы не мешать им
    <div role="status" className={`peer fixed bottom-4 right-4 z-40 w-80 flex gap-2.5 p-3 rounded-lg border bg-surface-2 shadow-lg animate-fade-in ${LEVELS[notice.level].border}`}>
      <NoticeBody notice={notice} onFollowed={dismiss} />
      <button className="self-start text-text-muted hover:text-text-primary leading-none" title={t("notices.close")} onClick={dismiss}>
        ×
      </button>
    </div>
  );
}

export function NoticesBell() {
  const { t } = useTranslation();
  const { unread } = useNotices();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const label = unread.length > 0 ? t("notices.unread", { count: unread.length }) : t("notices.title");

  // 3. Закрытие: Escape возвращает фокус на кнопку, клик снаружи его не трогает.
  useEscape(() => {
    setOpen(false);

    buttonRef.current?.focus();
  }, open);

  useEffect(() => {
    if (!open) return;

    const onMouseDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };

    document.addEventListener("mousedown", onMouseDown);

    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  return (
    <div ref={rootRef} className="flex">
      <button
        ref={buttonRef}
        onClick={() => setOpen(!open)}
        className={`relative px-2 py-1 rounded text-2xs flex items-center ${open ? "bg-accent-subtle text-accent" : "text-text-muted hover:text-text-secondary"}`}
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="w-3 h-3" />
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[0.875rem] h-3.5 px-0.5 rounded-full bg-accent text-surface-0 text-[0.5625rem] font-semibold leading-none flex items-center justify-center">
            {unread.length}
          </span>
        )}
      </button>
      {open && <NoticesList />}
    </div>
  );
}

function NoticesList() {
  const { t } = useTranslation();
  const { notices, unread } = useNotices();
  // Были непрочитанными, когда появились в открытом списке
  const [highlighted, setHighlighted] = useState<string[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  // Фокус — в список: иначе Escape и стрелки забирал бы терминал
  useEffect(() => panelRef.current?.focus(), []);

  // 1–2. Показанное — прочитано, но выделено до закрытия списка.
  const unreadIds = unread.map((n) => n.id).join("\n");

  useEffect(() => {
    if (!unreadIds) return;

    const ids = unreadIds.split("\n");

    setHighlighted((prev) => [...prev, ...ids]);

    markNoticesRead(ids);
  }, [unreadIds]);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t("notices.title")}
      tabIndex={-1}
      className="fixed top-11 right-4 z-40 w-96 max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-surface-2 shadow-lg outline-none animate-fade-in"
    >
      <div className="px-3 py-2 text-xs font-semibold text-text-primary border-b border-border">{t("notices.title")}</div>
      {notices.length === 0 && <div className="px-3 py-6 text-xs text-text-muted text-center">{t("notices.empty")}</div>}
      <ul>
        {notices.map((n) => {
          const isNew = highlighted.includes(n.id);

          return (
            <li key={n.id} data-unread={isNew || undefined} className={`flex gap-2.5 p-3 border-b border-border last:border-b-0 ${isNew ? "bg-accent-subtle" : ""}`}>
              <NoticeBody notice={n} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Содержимое уведомления, одинаковое в карточке и в списке: вид, дата, заголовок, текст, ссылка */
function NoticeBody({ notice, onFollowed }: { notice: Notice; onFollowed?: () => void }) {
  const { t, i18n } = useTranslation();

  const { icon: Icon, color } = LEVELS[notice.level];
  const { title, text } = noticeContent(notice, i18n.language);
  const level = t(`notices.level.${notice.level}`);

  return (
    <>
      <span role="img" aria-label={level} title={level} className={`mt-0.5 shrink-0 self-start ${color}`}>
        <Icon className="w-4 h-4" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-text-primary break-words">{title}</div>
        {notice.date && (
          <time dateTime={notice.date} className="block text-2xs text-text-secondary mt-0.5">
            {new Date(notice.date).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric" })}
          </time>
        )}
        {text && <div className="text-xs text-text-secondary mt-1 whitespace-pre-line break-words">{text}</div>}
        {isSafeExternalUrl(notice.url) && (
          <button
            className="mt-2 text-xs text-accent hover:underline"
            onClick={() => {
              openLink(notice.url);

              onFollowed?.();
            }}
          >
            {t("notices.more")}
          </button>
        )}
      </div>
    </>
  );
}
