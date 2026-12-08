import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { QuickCommand } from "../../types";
import { useEscape } from "../../hooks/useEscape";
import { missingFields, type ParamValues, type QuickTemplate } from "../../lib/quickCommandParams";

// ══════════════════════════════════════
// Окно параметров быстрой команды
// ══════════════════════════════════════
// Открывается кнопкой команды, в тексте которой есть `??` (quickCommandParams.ts).
//  1. Все поля сразу, курсор в первом; Tab / Shift+Tab — между полями. Имён у
//     полей нет, поэтому в пустом поле — текст команды перед ним, а поле
//     под курсором подсвечено в предпросмотре.
//  2. Под полями — итоговая команда, обновляется на каждое нажатие: значения
//     подсвечены, пустое поле — ‹N› красным.
//  3. «Выполнить» (Enter) — команда уходит с Enter; «В терминал» — без Enter,
//     чтобы поправить руками. Пока есть пустое поле, обе недоступны.
//     У команды с предупреждением кнопка «Выполнить» красная, отдельного
//     вопроса нет: команда и так видна целиком. Esc и клик мимо — закрыть.

export interface ParamsSubmit {
  values: ParamValues;
  /** false — «В терминал»: без Enter */
  enter: boolean;
}

interface Props {
  cmd: QuickCommand;
  template: QuickTemplate;
  initial: ParamValues;
  onSubmit: (result: ParamsSubmit) => void;
  onClose: () => void;
}

/** Сколько символов команды перед полем показать в пустом поле */
const CONTEXT_CHARS = 32;

export function QuickCommandParamsDialog({ cmd, template, initial, onSubmit, onClose }: Props) {
  const { t } = useTranslation();
  const [values, setValues] = useState<ParamValues>(initial);
  const [focused, setFocused] = useState(template.fields[0]?.key ?? "");

  useEscape(onClose);

  const missing = useMemo(() => missingFields(template, values), [template, values]);
  const ready = missing.length === 0;
  const contexts = useMemo(() => textBeforeFields(template), [template]);

  const submit = (enter: boolean) => {
    if (ready) onSubmit({ values, enter });
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onMouseDown={onClose}>
      <form
        className="bg-surface-2 border border-border rounded-xl shadow-2xl w-[520px] p-5 max-h-[90vh] overflow-y-auto flex flex-col gap-3"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          submit(true);
        }}
      >
        <div>
          <h2 className="text-sm font-semibold text-text-primary">{cmd.label}</h2>
          {cmd.description && <div className="text-2xs text-text-muted mt-0.5 whitespace-pre-wrap">{cmd.description}</div>}
        </div>

        {/* 1. Поля */}
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
          {template.fields.map((field, i) => (
            <label key={field.key} className="contents">
              <span className="text-xs text-text-secondary whitespace-nowrap">
                {t("quickParams.field", { n: field.index })}
              </span>
              <input
                autoFocus={i === 0}
                value={values[field.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                onFocus={() => setFocused(field.key)}
                placeholder={contexts[field.key] ? `${contexts[field.key]} …` : ""}
                // Автоподстановки WebKit ломают команды: «git checkout Main»
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                className="w-full px-3 py-2 rounded-lg bg-surface-0 border border-border text-xs font-mono text-text-primary outline-none focus:border-accent placeholder:text-text-muted/60"
              />
            </label>
          ))}
        </div>

        {/* 2. Предпросмотр */}
        <div>
          <div className="text-2xs text-text-muted mb-1">{t("quickParams.preview")}</div>
          <pre className="text-xs font-mono text-text-primary bg-surface-0 border border-border rounded-lg px-3 py-2 whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
            <CommandPreview template={template} values={values} focused={focused} />
          </pre>
          {!ready && (
            <div className="text-2xs text-red-400 mt-1">
              {t("quickParams.missing", { fields: missing.map((f) => f.index).join(", ") })}
            </div>
          )}
          {cmd.confirm && <div className="text-2xs text-red-400 mt-1">⚠ {t("quickParams.confirmHint")}</div>}
        </div>

        {/* 3. Кнопки */}
        <div className="flex items-center justify-end gap-2 mt-1">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs rounded-lg text-text-secondary hover:bg-surface-3">
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => submit(false)}
            title={t("quickParams.insertHint")}
            className="px-3 py-1.5 text-xs rounded-lg border border-border text-text-primary hover:bg-surface-3 disabled:opacity-40"
          >
            {t("quickParams.insert")}
          </button>
          <button
            type="submit"
            disabled={!ready}
            className={`px-3 py-1.5 text-xs rounded-lg text-white hover:opacity-90 disabled:opacity-40 ${
              cmd.confirm ? "bg-red-600" : "bg-accent"
            }`}
          >
            {t("quickParams.run")} ⏎
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

/** Ключ поля → конец текста перед ним в той же строке команды (для подсказки в пустом поле) */
function textBeforeFields(template: QuickTemplate): Record<string, string> {
  const result: Record<string, string> = {};

  const index = new Map(template.fields.map((f) => [f.key, f.index]));

  let before = "";

  for (const segment of template.segments) {
    if (segment.kind === "text") {
      before += segment.text;

      continue;
    }

    const line = [...(before.split("\n").pop() ?? "")];

    const tail = line.length > CONTEXT_CHARS ? `…${line.slice(-CONTEXT_CHARS).join("")}` : line.join("");

    result[segment.key] = tail.trim();

    // Предыдущее поле в подсказке следующего — так же, как в предпросмотре
    before += `‹${index.get(segment.key)}›`;
  }

  return result;
}

/** Итоговая команда: значения подсвечены, пустое поле — ‹N› красным, поле под курсором — рамкой */
function CommandPreview({ template, values, focused }: { template: QuickTemplate; values: ParamValues; focused: string }) {
  const byKey = new Map(template.fields.map((f) => [f.key, f]));

  return (
    <>
      {template.segments.map((segment, i) => {
        if (segment.kind === "text") return <span key={i}>{segment.text}</span>;

        const value = values[segment.key] ?? "";
        const ring = segment.key === focused ? "ring-1 ring-accent" : "";

        if (!value) {
          return (
            <span key={i} className={`text-red-400 rounded-sm ${ring}`}>
              ‹{byKey.get(segment.key)?.index}›
            </span>
          );
        }

        return (
          <span key={i} className={`text-accent bg-accent/15 rounded-sm ${ring}`}>
            {value}
          </span>
        );
      })}
    </>
  );
}
