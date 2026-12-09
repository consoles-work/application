// Быстрые команды: черновик, группы, глобальный набор, счётчики (docs/TESTING.md, F-QC-*)
import { describe, expect, it } from "vitest";
import { quickCommand, sshConsole, treeWith } from "../test/fixtures";
import i18n from "./i18n";
import { countRun, globalQuickCommands, isSavedGlobalQuick, missingDefaults } from "./globalQuickCommands";
import { QUICK_COMMAND_COLORS, quickCommandHex } from "./quickCommandColors";
import { applyDraft, EMPTY_DRAFT, toDraft } from "./quickCommandDraft";
import { groupQuickCommands, groupSuggestions, moveWithinGroup, quickCommandGroupSuggestions } from "./quickCommandGroups";
import { formatSavedTime, sumQuickCommandStats } from "./quickCommandStats";

const t = i18n.t.bind(i18n);

const q = (id: string, group?: string) => quickCommand({ id, label: id, command: `echo ${id}`, group });

describe("applyDraft", () => {
  // F-QC-01
  it("пустая команда — null; хвостовые пробелы срезаются; пустая подпись — первая строка команды", () => {
    expect(applyDraft([], { ...EMPTY_DRAFT, command: "  \n " })).toBeNull();

    const [added] = applyDraft([], { ...EMPTY_DRAFT, command: "cd /app\ngit pull  \n\n", group: "  deploy " }) ?? [];

    expect(added).toMatchObject({ label: "cd /app", command: "cd /app\ngit pull", group: "deploy" });
    expect(added.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(added.description).toBeUndefined();
  });

  it("правка существующей — на месте, счётчики сохраняются", () => {
    const list = [quickCommand({ id: "a", runCount: 5, savedChars: 40 }), quickCommand({ id: "b" })];

    const next = applyDraft(list, { ...toDraft(list[0]), label: "new" }) ?? [];

    expect(next.map((c) => c.id)).toEqual(["a", "b"]);
    expect(next[0]).toMatchObject({ label: "new", runCount: 5, savedChars: 40 });
  });

  // F-QC-02
  it("неизменённый черновик не меняет команду", () => {
    const cmd = quickCommand({ id: "a", description: "d", color: "red", group: "g", confirm: true });

    expect((applyDraft([cmd], toDraft(cmd)) ?? [])[0]).toEqual(cmd);
  });
});

describe("группы", () => {
  // F-QC-03
  it("без группы — первыми, порядок групп — по первой команде, регистр и пробелы не различаются", () => {
    const groups = groupQuickCommands([q("1", "Docker"), q("2"), q("3", "git"), q("4", " docker "), q("5", "")]);

    expect(groups.map((g) => [g.name, g.commands.map((c) => c.id)])).toEqual([
      ["", ["2", "5"]],
      ["Docker", ["1", "4"]],
      ["git", ["3"]],
    ]);

    expect(groupQuickCommands([])).toEqual([]);
  });

  // F-QC-04
  it("перестановка — только внутри своей группы; на краю — null", () => {
    const list = [q("a", "x"), q("b", "y"), q("c", "x"), q("d", "y")];

    expect(moveWithinGroup(list, "a", 1)?.map((c) => c.id)).toEqual(["c", "b", "a", "d"]);
    expect(moveWithinGroup(list, "d", -1)?.map((c) => c.id)).toEqual(["a", "d", "c", "b"]);
    expect(moveWithinGroup(list, "a", -1)).toBeNull();
    expect(moveWithinGroup(list, "d", 1)).toBeNull();
    expect(moveWithinGroup(list, "nope", 1)).toBeNull();
  });

  // F-QC-05
  it("подсказки групп: без пустых и дублей, по алфавиту, со счётчиком", () => {
    expect(groupSuggestions([q("1", "git"), q("2", "Docker"), q("3", "GIT"), q("4")])).toEqual([
      { value: "Docker", count: 1 },
      { value: "git", count: 2 },
    ]);

    const tree = treeWith(sshConsole({ quickCommands: [q("1", "deploy")] }), sshConsole({ id: "c2", quickCommands: [q("2", "Deploy")] }));

    expect(quickCommandGroupSuggestions(tree)).toEqual([{ value: "deploy", count: 2 }]);
  });
});

describe("глобальные команды", () => {
  // F-QC-06
  it.each([undefined, "", "broken", '{"a":1}'])("настройки нет или она испорчена (%s) — стандартный набор", (raw) => {
    const list = globalQuickCommands(raw, t);

    expect(list).toHaveLength(27);
    expect(list.every((c) => c.id.startsWith("std.") && c.label && c.command && c.group)).toBe(true);
    expect(new Set(list.map((c) => c.id)).size).toBe(27);
    expect(isSavedGlobalQuick(raw)).toBe(false);
  });

  it("сохранённый список — как есть, даже пустой", () => {
    expect(globalQuickCommands("[]", t)).toEqual([]);
    expect(isSavedGlobalQuick("[]")).toBe(true);
  });

  it("опасные стандартные команды спрашивают подтверждение", () => {
    const reboot = globalQuickCommands(undefined, t).find((c) => c.command === "sudo reboot");

    expect(reboot).toMatchObject({ confirm: true, color: "red" });
  });

  // F-QC-07
  it("«Вернуть стандартные» — только отсутствующие по id", () => {
    const all = globalQuickCommands(undefined, t);

    const missing = missingDefaults([all[0], quickCommand({ id: "mine" })], t);

    expect(missing).toHaveLength(26);
    expect(missing.map((c) => c.id)).not.toContain(all[0].id);
  });

  // F-QC-08
  it("+1 запуск только у своей команды; старые без счётчиков — с нуля", () => {
    const next = countRun([quickCommand({ id: "a" }), quickCommand({ id: "b", runCount: 2, savedChars: 10 })], "b", 7);

    expect(next.map((c) => [c.runCount, c.savedChars])).toEqual([
      [undefined, undefined],
      [3, 17],
    ]);

    expect(countRun([quickCommand({ id: "a" })], "a", 4)[0]).toMatchObject({ runCount: 1, savedChars: 4 });
  });
});

describe("статистика", () => {
  // F-QC-09
  it("сумма по кнопкам и сэкономленное время при 200 символах в минуту", () => {
    expect(sumQuickCommandStats([quickCommand({ runCount: 2, savedChars: 30 }), quickCommand()])).toEqual({ runs: 2, chars: 30 });

    expect(formatSavedTime(100, t)).toBe("≈ 30 сек");
    expect(formatSavedTime(2000, t)).toBe("≈ 10 мин");
    expect(formatSavedTime(200 * 125, t)).toBe("≈ 2 ч 5 мин");
  });

  // F-QC-10
  it("цвет кнопки: известный — hex, неизвестный и пустой — без цвета", () => {
    expect(quickCommandHex("red")).toBe("#ef4444");
    expect(quickCommandHex("magenta")).toBe("");
    expect(quickCommandHex(undefined)).toBe("");
    expect(QUICK_COMMAND_COLORS.every((c) => c.id === "" || /^#[0-9a-f]{6}$/.test(c.hex))).toBe(true);
  });
});
