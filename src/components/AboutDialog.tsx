import { useCallback, useEffect, useState } from "react";
import { encode } from "uqr";
import { Check, Copy, Globe, Github, ExternalLink, QrCode } from "lucide-react";
import { useTranslation } from "react-i18next";
import appIcon from "../../src-tauri/icons/128x128.png";
import { APP_NAME, APP_VERSION, APP_COMMIT, SITE_URL, GITHUB_URL, displayUrl, openExternal } from "../lib/appInfo";
import { openLink } from "../lib/links";
import { fetchServerInfo, isNewerVersion, type ServerInfo } from "../lib/serverInfo";
import { useAppStore } from "../stores/appStore";
import { useEscape } from "../hooks/useEscape";

// ══════════════════════════════════════
// AboutDialog — «О программе»: версия и обновление, сайт, GitHub, кошелёк
// ══════════════════════════════════════
// Открывается из меню приложения macOS (событие "show-about" из Rust)
// и из Настроек → Интерфейс. Штатная панель macOS ссылки не умеет.
// При открытии спрашиваем сайт:
//  а) вышла версия новее — ссылки «Скачать» и «Что нового»; иначе — «последняя»;
//  б) сайт дал кошелёк — блок «Поддержать разработку» с копированием адреса
//     и QR-кодом по кнопке;
//  в) сайт недоступен — строка об этом и «Повторить», остальное окно работает.

type CheckState = "loading" | "failed" | ServerInfo;

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [check, setCheck] = useState<CheckState>("loading");

  useEscape(onClose);

  const load = useCallback(() => {
    setCheck("loading");

    fetchServerInfo()
      .then(setCheck)
      .catch((e) => {
        console.warn("server info", e);

        setCheck("failed");
      });
  }, []);

  useEffect(load, [load]);

  const donate = typeof check === "object" ? check.donate : null;

  const links = [
    { url: SITE_URL, label: t("about.site"), icon: Globe },
    { url: GITHUB_URL, label: t("about.github"), icon: Github },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative bg-surface-1 border border-border rounded-xl shadow-2xl w-[380px] max-h-[calc(100vh-2rem)] overflow-y-auto px-6 pt-7 pb-5 flex flex-col items-center text-center">
        <button
          className="absolute top-3 right-4 text-text-muted hover:text-text-primary text-base leading-none"
          onClick={onClose}
        >
          ✕
        </button>

        <img src={appIcon} alt="" className="w-16 h-16 mb-3" draggable={false} />
        <div className="text-base font-semibold text-text-primary">{APP_NAME}</div>
        <div className="text-xs text-text-secondary mt-1 select-text">
          {t("about.version", { version: APP_VERSION })}
          {APP_COMMIT && <span className="text-text-muted"> · {APP_COMMIT}</span>}
        </div>
        <UpdateStatus check={check} onRetry={load} />
        <div className="text-xs text-text-muted mt-3 leading-relaxed">{t("about.description")}</div>

        <div className="w-full mt-5 flex flex-col gap-1.5">
          {links.map(({ url, label, icon: Icon }) => (
            <button
              key={url}
              onClick={() => openExternal(url)}
              className="group w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-border bg-surface-0 hover:bg-surface-2 transition-colors text-left"
            >
              <Icon className="w-4 h-4 text-text-secondary shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-2xs text-text-muted">{label}</span>
                <span className="block text-xs text-accent truncate">{displayUrl(url)}</span>
              </span>
              <ExternalLink className="w-3 h-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </button>
          ))}
          {donate && <DonateRow donate={donate} />}
        </div>

        <div className="text-2xs text-text-muted mt-5">© {new Date().getFullYear()} {APP_NAME}</div>
      </div>
    </div>
  );
}

/** Строка под версией: проверяем, не вышло, есть новая, последняя */
function UpdateStatus({ check, onRetry }: { check: CheckState; onRetry: () => void }) {
  const { t } = useTranslation();

  if (check === "loading") return <div className="text-2xs text-text-muted mt-1.5">{t("about.checking")}</div>;

  if (check === "failed" || !check.app) {
    return (
      <div className="text-2xs text-text-muted mt-1.5">
        {t("about.checkFailed")} · <LinkButton label={t("about.retry")} onClick={onRetry} />
      </div>
    );
  }

  const { version, downloadUrl, changelogUrl } = check.app;

  if (!isNewerVersion(version, APP_VERSION)) return <div className="text-2xs text-success mt-1.5">{t("about.upToDate")}</div>;

  return (
    <div className="text-2xs mt-1.5">
      <div className="font-medium text-text-primary">{t("about.update", { version })}</div>
      <div className="mt-1 flex justify-center gap-3">
        <LinkButton label={t("about.download")} onClick={() => openLink(downloadUrl)} />
        <LinkButton label={t("about.changelog")} onClick={() => openLink(changelogUrl)} />
      </div>
    </div>
  );
}

function LinkButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="text-accent hover:underline" onClick={onClick}>
      {label}
    </button>
  );
}

/** Кошелёк: сеть видна рядом с адресом — перевод в другой сети потеряется */
function DonateRow({ donate }: { donate: NonNullable<ServerInfo["donate"]> }) {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(donate.address);

      // Галочка на кнопке — на полторы секунды
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);

      showToast("success", t("about.addressCopied"));
    } catch (e) {
      showToast("error", t("about.copyFailed", { error: e }));
    }
  };

  const Icon = copied ? Check : Copy;

  return (
    <div className="mt-2 px-3 py-2 rounded-lg border border-border bg-surface-0 text-left">
      <div className="flex items-baseline justify-between gap-2 text-2xs text-text-muted">
        <span>{t("about.donate")}</span>
        <span>{[donate.currencies.join(" / "), donate.network].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <span className="flex-1 min-w-0 text-2xs font-mono text-text-primary break-all select-text">{donate.address}</span>
        <button className="shrink-0 p-1 text-text-muted hover:text-text-primary" title={t("about.copyAddress")} onClick={handleCopy}>
          <Icon className="w-3.5 h-3.5" />
        </button>
        <button
          className={`shrink-0 p-1 hover:text-text-primary ${showQr ? "text-accent" : "text-text-muted"}`}
          title={t("about.qrCode")}
          aria-expanded={showQr}
          onClick={() => setShowQr(!showQr)}
        >
          <QrCode className="w-3.5 h-3.5" />
        </button>
      </div>
      {showQr && <AddressQr address={donate.address} />}
    </div>
  );
}

/** QR с одним адресом, без суммы и схемы — так его понимает любой кошелёк */
function AddressQr({ address }: { address: string }) {
  const { t } = useTranslation();
  const { data, size } = encode(address, { ecc: "M", border: 4 });

  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");

  return (
    // Чёрным по белому в любой теме: инвертированный код читают не все камеры.
    // Прокрутка — к обёртке: к самому svg WebKit не прокручивает
    <div ref={scrollIntoSight} className="mt-2 mb-1">
      <svg
        role="img"
        aria-label={t("about.qrCode")}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
        className="block mx-auto w-44 h-44 rounded"
      >
        <rect width={size} height={size} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
    </div>
  );
}

/** В низком окне открытый QR оказался бы под нижним краем диалога */
function scrollIntoSight(el: Element | null) {
  el?.scrollIntoView({ block: "nearest" });
}
