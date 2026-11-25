import { useState, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { openLink } from "../lib/links";

// ══════════════════════════════════════
// MarkdownMessage — ответ AI-ассистента как Markdown
// ══════════════════════════════════════
// Рендер:
//  1. Текст разбирается react-markdown + remark-gfm (таблицы, зачёркивание,
//     голые http(s)-ссылки). Сырой HTML из ответа не исполняется.
//  2. Блок кода — плашка: язык из ```lang и кнопка «Копировать» с исходным
//     текстом блока (без подсветки — у тем нет цветов под неё).
//  3. Ссылки открываются в системном браузере через openLink (только http(s)
//     и mailto); картинки не загружаются — вместо них ссылка с подписью.
// Ответ стримится кусками: незакрытый ``` до конца ответа — блок кода, это норма.
// Оформление — `.ai-markdown` в globals.css.

export function MarkdownMessage({ text }: { text: string }) {
  return (
    <div className="ai-markdown">
      <Markdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {text}
      </Markdown>
    </div>
  );
}

const COMPONENTS: Components = {
  // Шаг 2
  pre: ({ node, children }) => {
    const code = node?.children[0];
    const isCode = code?.type === "element" && code.tagName === "code";

    return (
      <CodeBlock language={isCode ? codeLanguage(code.properties.className) : ""} source={isCode ? hastText(code) : ""}>
        {children}
      </CodeBlock>
    );
  },

  // Шаг 3
  a: ({ href, children }) => <ExternalLink url={href}>{children}</ExternalLink>,
  img: ({ src, alt }) => <ExternalLink url={typeof src === "string" ? src : undefined}>{alt || src}</ExternalLink>,

  // Широкая таблица прокручивается внутри пузыря, а не растягивает его
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

// ══════════════════════════════════════
// Детали
// ══════════════════════════════════════

/** Шаг 2 */
function CodeBlock({ language, source, children }: { language: string; source: string; children: ReactNode }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source.replace(/\n$/, ""));
    } catch (e) {
      console.warn("clipboard", e);

      return;
    }

    setCopied(true);

    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="ai-code-block">
      <div className="ai-code-header">
        <span>{language}</span>
        <button onClick={copy} className="ai-code-copy" title={t("common.copy")}>
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          {copied ? t("common.copied") : t("common.copy")}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

/** Шаг 3. `href` не ставим: переход по настоящей ссылке может увести сам webview */
function ExternalLink({ url, children }: { url: string | undefined; children: ReactNode }) {
  return (
    <a
      role="link"
      title={url}
      onClick={(e) => {
        e.preventDefault();
        openLink(url);
      }}
    >
      {children}
    </a>
  );
}

/** "language-bash" → "bash" */
function codeLanguage(className: unknown): string {
  const classes = Array.isArray(className) ? className : [];

  const lang = classes.find((c) => typeof c === "string" && c.startsWith("language-"));

  return typeof lang === "string" ? lang.slice("language-".length) : "";
}

type HastNode = { type: string; value?: string; children?: HastNode[] };

/** Исходный текст блока кода — для копирования */
function hastText(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";

  return (node.children ?? []).map(hastText).join("");
}
