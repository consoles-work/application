import { Color } from "@tiptap/extension-text-style";

// Цвет текста в wiki — только из палитры.
//
// 1. В документе хранится id цвета («red»), а не значение: страница
//    сохраняется как TipTap JSON и переживает смену темы.
// 2. На экран id выводится как var(--wiki-color-<id>) — сами цвета заданы
//    в globals.css отдельно для тёмных и светлых тем, поэтому текст
//    читается на любом фоне.
// 3. Из вставленного HTML берётся только data-color из палитры: цвета со
//    страниц браузера (тёмно-серый с белого сайта) на тёмной теме пропали бы.

export const WIKI_TEXT_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "gray"] as const;

export type WikiTextColor = (typeof WIKI_TEXT_COLORS)[number];

/** CSS-значение цвета палитры для текущей темы */
export function wikiColorCss(id: WikiTextColor): string {
  return `var(--wiki-color-${id})`;
}

function isWikiTextColor(value: unknown): value is WikiTextColor {
  return WIKI_TEXT_COLORS.includes(value as WikiTextColor);
}

/** Расширение Color с командами setColor/unsetColor, но атрибутом — id из палитры */
export const WikiColor = Color.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element) => {
              const id = element.getAttribute("data-color");
              return isWikiTextColor(id) ? id : null;
            },
            renderHTML: (attributes) => {
              if (!isWikiTextColor(attributes.color)) return {};
              return { "data-color": attributes.color, style: `color: ${wikiColorCss(attributes.color)}` };
            },
          },
        },
      },
    ];
  },
});
