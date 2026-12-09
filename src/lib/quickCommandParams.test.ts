// Параметры `??` в быстрых командах (docs/TESTING.md, F-QP-*)
import { describe, expect, it } from "vitest";
import { fillTemplate, hasParams, initialValues, missingFields, parseTemplate, rememberValues, savedChars } from "./quickCommandParams";

describe("parseTemplate", () => {
  // F-QP-01
  it("без полей — один кусок текста", () => {
    expect(parseTemplate("ls -la")).toEqual({ segments: [{ kind: "text", text: "ls -la" }], fields: [] });

    expect(parseTemplate("")).toEqual({ segments: [], fields: [] });
  });

  it("поля по порядку, в начале, в середине и в конце", () => {
    const t = parseTemplate("??cmd ?? --test --??");

    expect(t.fields).toEqual([
      { key: "#1", index: 1 },
      { key: "#2", index: 2 },
      { key: "#3", index: 3 },
    ]);

    expect(t.segments).toEqual([
      { kind: "field", key: "#1" },
      { kind: "text", text: "cmd " },
      { kind: "field", key: "#2" },
      { kind: "text", text: " --test --" },
      { kind: "field", key: "#3" },
    ]);
  });

  it("\\?? — буквальное ??, ??? — поле и знак вопроса", () => {
    expect(parseTemplate("ls \\??").fields).toEqual([]);
    expect(fillTemplate(parseTemplate("ls \\??"), {})).toBe("ls ??");

    const triple = parseTemplate("echo ???");

    expect(triple.fields).toHaveLength(1);
    expect(fillTemplate(triple, { "#1": "x" })).toBe("echo x?");
  });

  // F-QP-02
  it.each(["git checkout ??", "ls", "ls \\??", "a ?? b ??"])("hasParams(%s) = есть ли поля", (cmd) => {
    expect(hasParams(cmd)).toBe(parseTemplate(cmd).fields.length > 0);
  });
});

describe("подстановка", () => {
  // F-QP-03
  it("значение вставляется как есть — кавычки, $, переводы строк", () => {
    const t = parseTemplate('git commit -m "??"');

    expect(fillTemplate(t, { "#1": "fix $HOME `x`\nnext" })).toBe('git commit -m "fix $HOME `x`\nnext"');

    expect(fillTemplate(parseTemplate("a ?? b"), {})).toBe("a  b");
  });

  // F-QP-04
  it("пустое и из пробелов — не заполнено", () => {
    const t = parseTemplate("rm -rf /var/www/?? ??");

    expect(missingFields(t, { "#1": "  ", "#2": "x" }).map((f) => f.key)).toEqual(["#1"]);
    expect(missingFields(t, { "#1": "site", "#2": "x" })).toEqual([]);
  });

  // F-QP-05
  it("сэкономленные символы: без набранного в полях, +1 за Enter, по символам, а не UTF-16", () => {
    expect(savedChars(parseTemplate("ls -la"), {}, true)).toBe(7);
    expect(savedChars(parseTemplate("ls -la"), {}, false)).toBe(6);

    expect(savedChars(parseTemplate("git checkout ??"), { "#1": "main" }, true)).toBe("git checkout ".length + 1);

    expect(savedChars(parseTemplate("echo 🚀 ??"), { "#1": "привет" }, false)).toBe([..."echo 🚀 "].length);
  });
});

describe("запомненные значения", () => {
  // F-QP-06
  it("своё для консоли важнее общего для команды; нет ничего — пусто", () => {
    const fields = parseTemplate("?? ??").fields;

    const raw = JSON.stringify({ "con-1/cmd": { "#1": "own" }, cmd: { "#1": "shared", "#2": "shared2" } });

    expect(initialValues(fields, raw, "con-1", "cmd")).toEqual({ "#1": "own", "#2": "shared2" });
    expect(initialValues(fields, raw, "con-2", "cmd")).toEqual({ "#1": "shared", "#2": "shared2" });
    expect(initialValues(fields, raw, "con-1", "other")).toEqual({ "#1": "", "#2": "" });
  });

  it.each([undefined, "", "not json", "[1,2]", "null", "42"])("испорченная настройка %s — пусто", (raw) => {
    expect(initialValues(parseTemplate("??").fields, raw, "c", "q")).toEqual({ "#1": "" });
  });

  // F-QP-07
  it("запоминается и для консоли, и для команды; чужие записи сохраняются", () => {
    const before = JSON.stringify({ "other/x": { "#1": "keep" } });

    const after = JSON.parse(rememberValues(before, "con-1", "cmd", { "#1": "main" }));

    expect(after).toEqual({ "other/x": { "#1": "keep" }, "con-1/cmd": { "#1": "main" }, cmd: { "#1": "main" } });

    expect(JSON.parse(rememberValues("broken", "c", "q", { "#1": "v" }))).toEqual({ "c/q": { "#1": "v" }, q: { "#1": "v" } });
  });
});
