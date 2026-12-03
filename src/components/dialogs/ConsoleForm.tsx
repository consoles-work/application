import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Ban } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../stores/appStore";
import type { ConsoleConfig, ConsoleFields, QuickCommandColor, SshKeyFile, StoredSshKey, Workspace } from "../../types";
import { CopyConnectionButton } from "../CopyConnectionButton";
import { UnderlineTabs } from "../UnderlineTabs";
import { SuggestInput, type SuggestOption } from "../SuggestInput";
import { QUICK_COMMAND_COLORS } from "../../lib/quickCommandColors";
import { CONSOLE_ICONS, ConsoleIconTile } from "../../lib/consoleIcons";
import { importSshKey, inspectSshKey } from "../../lib/tauriCommands";
import { consoleStoredKey, vaultErrorText } from "../../lib/sshVault";
import { permsTooOpen, formatMode } from "../../lib/sshAudit";
import { allConsoles } from "../../lib/tree";
import { useEscape } from "../../hooks/useEscape";
import type { TFunction } from "i18next";

/** Значения формы консоли — общие для создания и редактирования */
export interface ConsoleFormValues {
  name: string;
  connectionType: "local" | "ssh";
  startupCmd: string;
  note: string;
  hosting: string;
  sshHost: string;
  sshPort: string;
  sshUser: string;
  sshKeyPath: string;
  /** Ключ из хранилища приложения; задан — путь к файлу не используется */
  sshKeyId: string;
  sshExtraArgs: string;
  sshPassphrase: string;
  sshPassword: string;
  isDanger: boolean;
  dangerLabel: string;
  icon: string;
  color: QuickCommandColor;
}

export function consoleFormValues(con?: ConsoleConfig): ConsoleFormValues {
  return {
    name: con?.name ?? "",
    connectionType: con ? ((con.connectionType as "local" | "ssh") || "local") : "ssh",
    startupCmd: con?.startupCmd ?? "",
    note: con?.note ?? "",
    hosting: con?.hosting ?? "",
    sshHost: con?.sshHost ?? "",
    sshPort: String(con?.sshPort || 22),
    sshUser: con?.sshUser ?? "",
    sshKeyPath: con?.sshKeyPath ?? "",
    sshKeyId: con?.sshKeyId ?? "",
    sshExtraArgs: con?.sshExtraArgs ?? "",
    sshPassphrase: con?.sshPassphrase ?? "",
    sshPassword: con?.sshPassword ?? "",
    isDanger: con?.isDanger ?? false,
    dangerLabel: con?.dangerLabel || "PRODUCTION",
    icon: con?.icon ?? "",
    color: con?.color ?? "",
  };
}

/** Значения формы → поля для create_console / update_console_config: обрезанные строки, порт по умолчанию 22 */
export function consoleFields(v: ConsoleFormValues): ConsoleFields {
  return {
    name: v.name.trim(),
    startupCmd: v.startupCmd.trim() || undefined,
    connectionType: v.connectionType,
    sshHost: v.sshHost.trim(),
    sshPort: parseInt(v.sshPort) || 22,
    sshUser: v.sshUser.trim(),
    sshKeyPath: v.sshKeyId ? "" : v.sshKeyPath.trim(),
    sshKeyId: v.sshKeyId,
    sshExtraArgs: v.sshExtraArgs.trim(),
    sshPassphrase: v.sshPassphrase,
    sshPassword: v.sshPassword,
    note: v.note,
    hosting: v.hosting.trim(),
    icon: v.icon,
    color: v.color,
  };
}

type Tab = "main" | "startup" | "info" | "look";

/** Откуда ключ консоли: файл на диске или хранилище приложения */
type KeySource = "file" | "vault";

interface Props {
  title: string;
  initial: ConsoleFormValues;
  submitLabel: string;
  submittingLabel: string;
  /** Редактируемая консоль — для кнопки копирования параметров подключения */
  existing?: ConsoleConfig;
  autoFocusName?: boolean;
  onSubmit: (values: ConsoleFormValues) => Promise<void>;
  onClose: () => void;
}

const inputCls = "w-full px-3 py-2 rounded-lg bg-surface-0 border border-border text-xs text-text-primary outline-none focus:border-accent";
// Рамка-группа полей и поля внутри неё (фон контрастнее, чем у рамки)
const boxCls = "flex flex-col gap-2 rounded-lg border border-border bg-surface-0 p-3";
const boxInputCls = "w-full px-2.5 py-1.5 rounded-md bg-surface-2 border border-border text-xs text-text-primary outline-none focus:border-accent font-mono";
const boxTextCls = "w-full px-2.5 py-1.5 rounded-md bg-surface-2 border border-border text-xs text-text-primary outline-none focus:border-accent";
const sideBtnCls = "px-2.5 py-1.5 text-xs bg-surface-3 hover:bg-surface-1 text-text-secondary rounded-md border border-border shrink-0";

type HintTone = "red" | "amber" | "muted";

const HINT_TONE_CLS: Record<HintTone, string> = {
  red: "text-red-500",
  amber: "text-amber-500",
  muted: "text-text-muted",
};

/** Подсказка под полем ключа: ждём паузы в наборе, чтобы не дёргать диск на каждую букву */
const KEY_INSPECT_DELAY_MS = 400;

/**
 * Диалог консоли с вкладками — общий для создания и настроек. Шапка и кнопки
 * закреплены, прокручивается только содержимое вкладки — «Сохранить» всегда на виду.
 *
 * Сохранение:
 *  1. Без имени — на вкладку «Основное», ничего не сохраняем.
 *  2. SSH без хоста — туда же, с тостом.
 *  3. Сохраняет владелец формы (onSubmit) — с ключом из выбранного источника:
 *     другой источник очищается. Успех — форма закрывается; ошибка — тост,
 *     форма остаётся с введёнными значениями.
 * Ключ: файл на диске или хранилище приложения (переключатель у поля). «В
 * хранилище» импортирует файл из поля (пустое поле — выбор файла) и выбирает
 * его для консоли; тот же ключ уже там — выбирается он. Переключение
 * источников ничего не стирает, пока форма не сохранена.
 * Под полем ключа — что видно о файле ключа локально (есть ли, права, passphrase).
 * В поле хостинга — подсказки из уже введённых у других консолей.
 */
export function ConsoleForm({ title, initial, submitLabel, submittingLabel, existing, autoFocusName, onSubmit, onClose }: Props) {
  const [v, setV] = useState<ConsoleFormValues>(initial);
  const set = <K extends keyof ConsoleFormValues>(key: K, value: ConsoleFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const [tab, setTab] = useState<Tab>("main");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showSshPassword, setShowSshPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const { workspaces, showToast } = useAppStore();
  const { t } = useTranslation();

  const [keySource, setKeySource] = useState<KeySource>(initial.sshKeyId ? "vault" : "file");

  // Ключ из выбранного источника — его сохраняем и копируем
  const chosen = withKeySource(v, keySource);

  const hasKey = chosen.sshKeyPath.trim() !== "" || chosen.sshKeyId !== "";

  useEffect(() => {
    if (autoFocusName) nameRef.current?.focus();
  }, [autoFocusName]);

  useEscape(onClose);

  const hostingOptions = useMemo(() => hostingSuggestions(workspaces), [workspaces]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 1–2. Обязательные поля.
    if (!v.name.trim()) {
      setTab("main");

      return;
    }

    if (v.connectionType === "ssh" && !v.sshHost.trim()) {
      setTab("main");

      showToast("error", t("dialogs.toastSshHostRequired"));

      return;
    }

    // 3. Сохранение: ключ — только из выбранного источника.
    setLoading(true);

    try {
      await onSubmit(chosen);

      onClose();
    } catch (err) {
      showToast("error", t("dialogs.toastError", { error: err }));
    } finally {
      setLoading(false);
    }
  };

  const isSsh = v.connectionType === "ssh";
  const tabs = [
    { id: "main" as const, label: t("dialogs.tabMain") },
    { id: "startup" as const, label: t("dialogs.tabStartup"), marked: !!v.startupCmd.trim() || (isSsh && !!v.sshExtraArgs.trim()) },
    { id: "info" as const, label: t("dialogs.tabInfo"), marked: !!v.hosting.trim() || !!v.note.trim() },
    { id: "look" as const, label: t("dialogs.tabLook"), marked: !!v.icon || !!v.color || v.isDanger },
  ];

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onMouseDown={onClose}>
      <form
        onSubmit={handleSubmit}
        onMouseDown={(e) => e.stopPropagation()}
        className="bg-surface-2 border border-border rounded-xl shadow-2xl w-[480px] max-h-[92vh] flex flex-col"
      >
        {/* Шапка: заголовок + вкладки */}
        <div className="px-5 pt-5 shrink-0">
          <h2 className="text-sm font-semibold text-text-primary mb-3">{title}</h2>
          <UnderlineTabs tabs={tabs} active={tab} onChange={setTab} />
        </div>

        {/* Содержимое вкладки */}
        <div className="flex-1 min-h-[470px] overflow-y-auto px-5 py-4 flex flex-col gap-3">
          {tab === "main" && (
            <>
              <div>
                <div className="text-2xs text-text-primary mb-1">{t("dialogs.fieldName")}</div>
                <input
                  ref={nameRef}
                  value={v.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder={t("dialogs.consoleNamePlaceholder")}
                  className={`${inputCls} text-sm`}
                />
              </div>

              <div>
                <div className="text-2xs text-text-primary mb-1.5">{t("dialogs.connectionType")}</div>
                <div className="w-52">
                  <UnderlineTabs
                    tabs={[
                      { id: "ssh" as const, label: "🔗 SSH" },
                      { id: "local" as const, label: "💻 Local" },
                    ]}
                    active={v.connectionType}
                    onChange={(type) => set("connectionType", type)}
                  />
                </div>
              </div>

              {/* У локальной консоли своих полей нет — всё остальное на других вкладках */}
              {!isSsh && (
                <div className="text-2xs text-text-muted leading-relaxed">
                  {t("dialogs.localHint")}{" "}
                  <button type="button" onClick={() => setTab("startup")} className="text-accent hover:underline">
                    {t("dialogs.localHintStartup")}
                  </button>
                </div>
              )}

              {isSsh && (
                <div className={boxCls}>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <div className="text-2xs text-text-primary mb-1">{t("dialogs.host")}</div>
                      <input value={v.sshHost} onChange={(e) => set("sshHost", e.target.value)}
                        placeholder="192.168.1.10" className={boxInputCls} />
                    </div>
                    <div className="w-20">
                      <div className="text-2xs text-text-primary mb-1">{t("dialogs.port")}</div>
                      <input value={v.sshPort} onChange={(e) => set("sshPort", e.target.value)}
                        placeholder="22" type="number" min="1" max="65535" className={boxInputCls} />
                    </div>
                  </div>

                  <div>
                    <div className="text-2xs text-text-primary mb-1">{t("dialogs.user")}</div>
                    <input value={v.sshUser} onChange={(e) => set("sshUser", e.target.value)}
                      placeholder="root" className={boxInputCls} />
                  </div>

                  <div>
                    <div className="text-2xs text-text-primary mb-1">{t("dialogs.sshPassword")} <span className="opacity-50">{t("dialogs.sshPasswordNote")}</span></div>
                    <div className="flex gap-2">
                      <input
                        type={showSshPassword ? "text" : "password"}
                        value={v.sshPassword}
                        onChange={(e) => set("sshPassword", e.target.value)}
                        placeholder={t("dialogs.sshPasswordPlaceholder")}
                        className={`${boxInputCls} flex-1`}
                      />
                      <button type="button" onClick={() => setShowSshPassword((s) => !s)} className={sideBtnCls}>
                        {showSshPassword ? t("settings.agentsHideKey") : t("settings.agentsShowKey")}
                      </button>
                    </div>
                  </div>

                  <SshKeyField v={v} set={set} source={keySource} onSourceChange={setKeySource} />

                  {/* Passphrase — только когда выбран ключ */}
                  {hasKey && (
                    <div>
                      <div className="text-2xs text-text-primary mb-1">{t("dialogs.sshPassphrase")} <span className="opacity-50">{t("dialogs.sshPassphraseNote")}</span></div>
                      <div className="flex gap-2">
                        <input
                          type={showPassphrase ? "text" : "password"}
                          value={v.sshPassphrase}
                          onChange={(e) => set("sshPassphrase", e.target.value)}
                          placeholder={t("dialogs.sshPassphrasePlaceholder")}
                          className={`${boxInputCls} flex-1`}
                        />
                        <button type="button" onClick={() => setShowPassphrase((s) => !s)} className={sideBtnCls}>
                          {showPassphrase ? t("settings.agentsHideKey") : t("settings.agentsShowKey")}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Копирование параметров подключения — по текущим значениям формы */}
                  {existing && (
                    <CopyConnectionButton
                      config={{
                        ...existing,
                        name: v.name,
                        connectionType: v.connectionType,
                        sshHost: v.sshHost,
                        sshPort: parseInt(v.sshPort) || 22,
                        sshUser: v.sshUser,
                        sshKeyPath: chosen.sshKeyPath,
                        sshKeyId: chosen.sshKeyId,
                        sshExtraArgs: v.sshExtraArgs,
                      }}
                    />
                  )}
                </div>
              )}
            </>
          )}

          {tab === "startup" && (
            <div className={boxCls}>
              <div>
                <div className="text-2xs text-text-primary mb-1">
                  {t("dialogs.startupCommands")} <span className="opacity-60">{t("dialogs.startupCommandsNote")}</span>
                </div>
                <textarea
                  value={v.startupCmd}
                  onChange={(e) => set("startupCmd", e.target.value)}
                  placeholder={isSsh ? t("dialogs.startupPlaceholderSsh") : t("dialogs.startupPlaceholderLocal")}
                  rows={6}
                  className={`${boxInputCls} resize-y`}
                />
              </div>
              {isSsh && (
                <div>
                  <div className="text-2xs text-text-primary mb-1">{t("dialogs.extraArgs")}</div>
                  <input value={v.sshExtraArgs} onChange={(e) => set("sshExtraArgs", e.target.value)}
                    placeholder="-A -C -L 8080:localhost:8080" className={boxInputCls} />
                </div>
              )}
            </div>
          )}

          {tab === "info" && (
            <div className={boxCls}>
              <div>
                <div className="text-2xs text-text-primary mb-1">
                  {t("dialogs.hosting")} <span className="opacity-60">{t("dialogs.hostingHint")}</span>
                </div>
                <SuggestInput
                  value={v.hosting}
                  onChange={(h) => set("hosting", h)}
                  options={hostingOptions}
                  placeholder={t("dialogs.hostingPlaceholder")}
                  className={boxTextCls}
                />
                {hostingOptions.length > 0 && (
                  <div className="text-2xs text-text-muted mt-1">{t("dialogs.hostingPickHint")}</div>
                )}
              </div>
              <div>
                <div className="text-2xs text-text-primary mb-1">
                  {t("dialogs.note")} <span className="opacity-60">{t("dialogs.noteHint")}</span>
                </div>
                <textarea
                  value={v.note}
                  onChange={(e) => set("note", e.target.value)}
                  placeholder={t("dialogs.notePlaceholder")}
                  rows={6}
                  className={`${boxTextCls} resize-y`}
                />
              </div>
            </div>
          )}

          {tab === "look" && (
            <>
              {/* Превью строки дерева */}
              <div>
                <div className="text-2xs text-text-primary mb-1">{t("dialogs.lookPreview")}</div>
                <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-0 border border-border text-xs text-text-primary">
                  <ConsoleIconTile con={v} />
                  <span className="truncate flex-1">{v.name.trim() || t("dialogs.consoleNamePlaceholder")}</span>
                  {v.isDanger && (
                    <span className="shrink-0 text-2xs px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30 font-medium">
                      ⚠ {v.dangerLabel.trim() || "PRODUCTION"}
                    </span>
                  )}
                </div>
              </div>

              <div className={boxCls}>
                <div>
                  <div className="text-2xs text-text-primary mb-1.5">{t("dialogs.consoleIcon")}</div>
                  <div className="grid grid-cols-10 gap-1">
                    <button
                      type="button"
                      title={t("dialogs.consoleIconAuto")}
                      onClick={() => set("icon", "")}
                      className={`h-8 rounded-md flex items-center justify-center border text-2xs ${
                        v.icon === "" ? "border-accent bg-accent/15 text-accent" : "border-border bg-surface-2 text-text-muted hover:border-accent/40"
                      }`}
                    >
                      {t("dialogs.consoleIconAutoShort")}
                    </button>
                    {CONSOLE_ICONS.map(({ id, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => set("icon", id)}
                        className={`h-8 rounded-md flex items-center justify-center border ${
                          v.icon === id ? "border-accent bg-accent/15 text-accent" : "border-border bg-surface-2 text-text-secondary hover:border-accent/40"
                        }`}
                      >
                        <Icon size={14} />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-2xs text-text-primary mb-1.5">{t("dialogs.consoleColor")}</div>
                  <div className="flex items-center gap-1.5">
                    {QUICK_COMMAND_COLORS.map(({ id, hex }) => (
                      <button
                        key={id || "none"}
                        type="button"
                        title={t(`quickCommands.colors.${id || "none"}`)}
                        onClick={() => set("color", id)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                          v.color === id ? "ring-2 ring-accent ring-offset-1 ring-offset-surface-0" : ""
                        } ${hex ? "border-transparent" : "border-border bg-surface-2 text-text-muted"}`}
                        style={hex ? { backgroundColor: hex } : undefined}
                      >
                        {!hex && <Ban size={12} />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className={boxCls}>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input type="checkbox" checked={v.isDanger} onChange={(e) => set("isDanger", e.target.checked)}
                    className="accent-red-500 w-3.5 h-3.5" />
                  <span className="text-xs text-text-primary">{t("dialogs.markAsDanger")}</span>
                </label>
                {v.isDanger && (
                  <div>
                    <div className="text-2xs text-text-primary mb-1">{t("dialogs.dangerLabel")}</div>
                    <input
                      value={v.dangerLabel}
                      onChange={(e) => set("dangerLabel", e.target.value)}
                      placeholder={t("dialogs.dangerLabelPlaceholder2")}
                      className="w-full px-2.5 py-1.5 rounded-md bg-surface-2 border border-red-500/40 text-xs text-text-primary outline-none focus:border-red-400 font-mono"
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Кнопки — всегда видны */}
        <div className="flex gap-2 justify-end px-5 py-3 border-t border-border shrink-0">
          <button type="button" onClick={onClose}
            className="px-3 py-1.5 text-xs text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface-3">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={!v.name.trim() || loading}
            className="px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent/80 disabled:opacity-40">
            {loading ? submittingLabel : submitLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

/**
 * Поле ключа SSH-консоли: источник (файл на диске / хранилище приложения),
 * сам ключ и подсказки под ним. Для файла — что видно о нём локально (после
 * паузы в наборе; ответ на старый путь отбрасывается). «В хранилище» —
 * импорт файла из поля или выбранного в диалоге, ключ сразу выбирается.
 */
function SshKeyField({
  v,
  set,
  source,
  onSourceChange,
}: {
  v: ConsoleFormValues;
  set: <K extends keyof ConsoleFormValues>(key: K, value: ConsoleFormValues[K]) => void;
  source: KeySource;
  onSourceChange: (source: KeySource) => void;
}) {
  const { storedSshKeys, addStoredSshKey, showToast } = useAppStore();
  const { t } = useTranslation();
  const [keyInfo, setKeyInfo] = useState<SshKeyFile | null>(null);
  const [importing, setImporting] = useState(false);

  const storedKey = consoleStoredKey(v, storedSshKeys);

  // Сведения о файле ключа — после паузы в наборе; ответ на старый путь отбрасываем
  useEffect(() => {
    const path = v.sshKeyPath.trim();

    if (source !== "file" || !path) {
      setKeyInfo(null);

      return;
    }

    let cancelled = false;

    const timer = setTimeout(() => {
      inspectSshKey(path)
        .then((k) => {
          if (!cancelled) setKeyInfo(k);
        })
        // Подсказка необязательна: не прочитали — её просто нет
        .catch((e) => console.warn("inspect ssh key", e));
    }, KEY_INSPECT_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [v.sshKeyPath, source]);

  const fileHints = keyInfo ? keyHints(keyInfo, v.sshPassphrase, t) : [];

  const hints = source === "file" ? fileHints : storedKeyHints(v, storedKey, t);

  const handleBrowseKey = async () => {
    try {
      const selected = await chooseFile();

      if (selected) set("sshKeyPath", selected);
    } catch (e) {
      showToast("error", t("dialogs.toastFileSelectError", { error: e }));
    }
  };

  // Ключ — в хранилище приложения и сразу консоли
  const handleImportKey = async () => {
    const typed = source === "file" ? v.sshKeyPath.trim() : "";

    const known = new Set(storedSshKeys.map((k) => k.id));

    setImporting(true);

    try {
      const path = typed || (await chooseFile());

      if (!path) return;

      const key = await importSshKey(path);

      addStoredSshKey(key);

      set("sshKeyId", key.id);

      onSourceChange("vault");

      showToast("success", t(known.has(key.id) ? "sshVault.alreadyStored" : "sshVault.importedForConsole", { name: key.name }));
    } catch (e) {
      showToast("error", vaultErrorText(e, t));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <div className="flex items-end justify-between gap-3 mb-1.5">
        <div className="text-2xs text-text-primary">{t("dialogs.sshKey")}</div>
        <div className="w-48">
          <UnderlineTabs
            tabs={[
              { id: "file" as const, label: t("sshVault.sourceFile") },
              { id: "vault" as const, label: t("sshVault.sourceVault"), marked: v.sshKeyId !== "" },
            ]}
            active={source}
            onChange={onSourceChange}
          />
        </div>
      </div>
      {source === "file" && (
        <div className="flex gap-2">
          <input value={v.sshKeyPath} onChange={(e) => set("sshKeyPath", e.target.value)}
            placeholder="~/.ssh/id_rsa" className={`${boxInputCls} flex-1`} />
          <button type="button" onClick={handleBrowseKey} className={sideBtnCls}>
            {t("common.browse")}
          </button>
          <button type="button" onClick={handleImportKey} disabled={importing} className={sideBtnCls}
            title={t("sshVault.importHint")}>
            {t("sshVault.toVault")}
          </button>
        </div>
      )}
      {source === "vault" && (
        <div className="flex gap-2">
          <select value={v.sshKeyId} onChange={(e) => set("sshKeyId", e.target.value)}
            className={`${boxInputCls} flex-1 min-w-0`}>
            <option value="">
              {storedSshKeys.length > 0 ? t("sshVault.pickPlaceholder") : t("sshVault.emptyPlaceholder")}
            </option>
            {/* Ключ удалён из хранилища, а консоль ещё на него ссылается */}
            {v.sshKeyId && !storedKey && <option value={v.sshKeyId}>{t("sshVault.missingOption")}</option>}
            {storedSshKeys.map((k) => (
              <option key={k.id} value={k.id}>{storedKeyLabel(k)}</option>
            ))}
          </select>
          <button type="button" onClick={handleImportKey} disabled={importing} className={sideBtnCls}
            title={t("sshVault.importHint")}>
            {t("sshVault.importFile")}
          </button>
        </div>
      )}
      {hints.map((h) => (
        <div key={h.text} className={`text-2xs mt-1 ${HINT_TONE_CLS[h.tone]}`}>
          {h.text}
        </div>
      ))}
    </div>
  );
}

/**
 * Что видно о ключе локально: файла нет / есть только .pub / права шире 600 /
 * ключ без passphrase / passphrase нужна, а не задана (и ключа нет в агенте).
 */
function keyHints(key: SshKeyFile, passphrase: string, t: TFunction): { text: string; tone: HintTone }[] {
  const missing = !key.privateExists && !key.publicExists;

  const hints: ({ text: string; tone: HintTone } | false)[] = [
    missing && { text: t("sshKeys.hintMissing"), tone: "red" },
    !missing && !key.privateExists && { text: t("sshKeys.hintNoPrivate"), tone: "amber" },
    key.privateExists && permsTooOpen(key.mode) && { text: t("sshKeys.hintPerms", { mode: formatMode(key.mode) }), tone: "red" },
    key.privateExists && key.encrypted === false && { text: t("sshKeys.hintNoPassphrase"), tone: "amber" },
    key.encrypted === true && !passphrase && !key.agentLoaded && { text: t("sshKeys.hintNeedPassphrase"), tone: "muted" },
  ];

  return hints.filter((h): h is { text: string; tone: HintTone } => !!h);
}

/**
 * Подсказки к ключу из хранилища: ключ удалён / без passphrase / passphrase
 * не задана — её спросят в терминале при подключении.
 */
function storedKeyHints(v: ConsoleFormValues, key: StoredSshKey | undefined, t: TFunction): { text: string; tone: HintTone }[] {
  if (!v.sshKeyId) return [{ text: t("sshVault.hintVault"), tone: "muted" }];

  if (!key) return [{ text: t("sshVault.hintMissing"), tone: "red" }];

  const hints: ({ text: string; tone: HintTone } | false)[] = [
    { text: `${key.fingerprint}${key.comment ? ` · ${key.comment}` : ""}`, tone: "muted" },
    key.encrypted === false && { text: t("sshKeys.hintNoPassphrase"), tone: "amber" },
    key.encrypted === true && !v.sshPassphrase && { text: t("sshVault.hintAskPassphrase"), tone: "muted" },
  ];

  return hints.filter((h): h is { text: string; tone: HintTone } => !!h);
}

/** Значения формы с ключом только из выбранного источника — другой очищается */
function withKeySource(v: ConsoleFormValues, source: KeySource): ConsoleFormValues {
  return source === "file" ? { ...v, sshKeyId: "" } : { ...v, sshKeyPath: "" };
}

/** Строка ключа в списке выбора: имя, тип и длина */
function storedKeyLabel(k: StoredSshKey): string {
  const type = [k.keyType, k.bits && k.keyType !== "ED25519" ? k.bits : ""].filter(Boolean).join(" ");

  return type ? `${k.name} · ${type}` : k.name;
}

/** Выбор файла ключа; отменили — пустая строка */
async function chooseFile(): Promise<string> {
  const selected = await openDialog({ multiple: false, directory: false });

  return typeof selected === "string" ? selected : "";
}

/** Уже использованные хостинги: без дублей с точностью до регистра, по алфавиту, со счётчиком */
function hostingSuggestions(workspaces: Workspace[]): SuggestOption[] {
  const byKey = new Map<string, SuggestOption>();

  for (const { console: con } of allConsoles(workspaces)) {
    const hosting = con.hosting?.trim();

    if (!hosting) continue;

    const entry = byKey.get(hosting.toLowerCase());

    if (entry) entry.count = (entry.count ?? 0) + 1;
    else byKey.set(hosting.toLowerCase(), { value: hosting, count: 1 });
  }

  return [...byKey.values()].sort((a, b) => a.value.localeCompare(b.value));
}
