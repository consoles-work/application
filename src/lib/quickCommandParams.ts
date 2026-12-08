// ══════════════════════════════════════
// Параметры быстрых команд
// ══════════════════════════════════════
// В тексте команды `??` — поле, которое спрашивается перед запуском:
//
//   git checkout ??          одно поле
//   command1 ?? --test --??  два поля, в окне — «Параметр 1», «Параметр 2»
//   ls \??                   буквальное «??»
//
// Каждое `??` — своё поле. Все поля обязательные: пустое значение в команде
// вроде `rm -rf /var/www/??` удалило бы всю папку. Значение вставляется как
// есть: кавычки, если нужны, пишутся в самом шаблоне (`git commit -m "??"`).
//
// Путь команды с полями:
//  1. parseTemplate — куски текста и полей + список полей для окна ввода.
//  2. initialValues — что стоит в полях при открытии: запомненное для этой
//     консоли, иначе запомненное для команды в любой консоли, иначе пусто.
//  3. fillTemplate — итоговая строка; missingFields — какие поля пусты.
//  4. savedChars — сколько символов не пришлось набирать (для статистики).
//  5. rememberValues — значения в настройку PARAM_VALUES_KEY.

/** Настройка с последними значениями: { "<consoleId>/<commandId>" | "<commandId>": { "#N": значение } } */
export const PARAM_VALUES_KEY = "quickCommands.paramValues";

const FIELD = "??";
const ESCAPED_FIELD = "\\??";

export interface ParamField {
  /** Ключ значения: `#N` */
  key: string;
  /** Номер поля по порядку в команде, с 1 — для подписи «Параметр N» */
  index: number;
}

export type TemplateSegment = { kind: "text"; text: string } | { kind: "field"; key: string };

export interface QuickTemplate {
  segments: TemplateSegment[];
  fields: ParamField[];
}

export type ParamValues = Record<string, string>;

/** Есть ли в команде поля — нужно ли окно ввода */
export function hasParams(command: string): boolean {
  return parseTemplate(command).fields.length > 0;
}

/** Шаг 1. Шаблон → куски текста и полей + поля по порядку */
export function parseTemplate(command: string): QuickTemplate {
  const segments: TemplateSegment[] = [];
  const fields: ParamField[] = [];

  let text = "";
  let i = 0;

  // Накопленный текст — отдельным куском перед полем и в конце
  const flushText = () => {
    if (text) segments.push({ kind: "text", text });

    text = "";
  };

  while (i < command.length) {
    if (command.startsWith(ESCAPED_FIELD, i)) {
      text += FIELD;
      i += ESCAPED_FIELD.length;

      continue;
    }

    if (!command.startsWith(FIELD, i)) {
      text += command[i];
      i += 1;

      continue;
    }

    flushText();

    const field = { key: `#${fields.length + 1}`, index: fields.length + 1 };

    fields.push(field);
    segments.push({ kind: "field", key: field.key });

    i += FIELD.length;
  }

  flushText();

  return { segments, fields };
}

/** Шаг 2. Значения при открытии окна: своё для консоли → для команды → пусто */
export function initialValues(fields: ParamField[], rememberedRaw: string | undefined, consoleId: string, commandId: string): ParamValues {
  const all = parseRemembered(rememberedRaw);
  const own = all[`${consoleId}/${commandId}`] ?? {};
  const shared = all[commandId] ?? {};

  return Object.fromEntries(fields.map((f) => [f.key, own[f.key] ?? shared[f.key] ?? ""]));
}

/** Шаг 3. Итоговая команда: поля заменены значениями как есть */
export function fillTemplate(template: QuickTemplate, values: ParamValues): string {
  return template.segments.map((s) => (s.kind === "text" ? s.text : (values[s.key] ?? ""))).join("");
}

/** Шаг 3. Поля без значения (пробелы не считаются значением) */
export function missingFields(template: QuickTemplate, values: ParamValues): ParamField[] {
  return template.fields.filter((f) => !(values[f.key] ?? "").trim());
}

/**
 * Шаг 4. Сэкономленные символы: итоговая команда минус набранное в полях, +1 за Enter.
 * Без полей — длина команды + 1. Бэкенд (record_quick_command_run в db.rs) и
 * countRun (globalQuickCommands.ts) получают готовое число отсюда.
 */
export function savedChars(template: QuickTemplate, values: ParamValues, withEnter: boolean): number {
  const typed = template.fields.reduce((sum, f) => sum + [...(values[f.key] ?? "")].length, 0);

  return [...fillTemplate(template, values)].length - typed + (withEnter ? 1 : 0);
}

/** Шаг 5. Настройка с запомненными значениями после запуска: для консоли и для команды вообще */
export function rememberValues(rememberedRaw: string | undefined, consoleId: string, commandId: string, values: ParamValues): string {
  const all = parseRemembered(rememberedRaw);

  all[`${consoleId}/${commandId}`] = values;
  all[commandId] = values;

  return JSON.stringify(all);
}

function parseRemembered(raw: string | undefined): Record<string, ParamValues> {
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw);

    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
