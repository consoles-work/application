// Тренажёр печати: движки PRACTICE и LEARN, рекорды, раскладка, паки (docs/TESTING.md, F-TY-*)
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeStars, DojoSession, findStage, runModesOf, stepStage, TIMED_DURATION_S, type DojoResult } from "./dojo";
import { keyFinger, LEFT_ROWS, RIGHT_ROWS, typedChar } from "./keyboard";
import { cleanTokens, getDojo, getPracticeModes, getSubmode, keyHand } from "./packs";
import { computeResult, generateSequence, PracticeSession } from "./practice";
import { bestKey, EMPTY_RECORD, mergeStageRecord, parseJson } from "./progress";
import { TERMINAL_COMMANDS } from "./terminalCommands";

describe("computeResult", () => {
  // F-TY-01
  it("всё верно — точность 100, WPM по верным символам и пробелам", () => {
    const r = computeResult(["hello", "world"], ["hello", "world"], 2, 60);

    expect(r).toMatchObject({ acc: 100, correct: 10, incorrect: 0, correctSpaces: 2, wpm: Math.round(12 / 5) });
  });

  it("ошибки, лишние и пропущенные; неначатое текущее слово не штрафует", () => {
    const r = computeResult(["abc", "def", "ghi"], ["abx", "defgh", ""], 2, 30);

    expect(r).toMatchObject({ correct: 5, incorrect: 1, extra: 2, missed: 0, correctSpaces: 0 });

    // Завершённое слово без одной буквы, текущее начатое — без двух
    const started = computeResult(["abc", "def"], ["ab", "d"], 1, 30);

    expect(started).toMatchObject({ correct: 3, missed: 3 });
  });

  it("ничего не набрано — нули и точность 100; нулевое время не делит на ноль", () => {
    expect(computeResult(["a"], [""], 0, 0)).toMatchObject({ wpm: 0, raw: 0, acc: 100 });

    expect(Number.isFinite(computeResult(["a"], ["a"], 1, 0).wpm)).toBe(true);
  });
});

describe("generateSequence", () => {
  // F-TY-02
  it("нужная длина, без повтора среди 4 последних", () => {
    const seq = generateSequence(500, ["a", "b", "c", "d", "e", "f"]);

    expect(seq).toHaveLength(500);

    seq.forEach((w, i) => expect(seq.slice(Math.max(0, i - 4), i)).not.toContain(w));
  });

  it("крайние случаи: один уникальный, пустой пул, n ≤ 0, пул меньше окна", () => {
    expect(generateSequence(3, ["x", "x"])).toEqual(["x", "x", "x"]);
    expect(generateSequence(3, [])).toEqual([]);
    expect(generateSequence(0, ["a"])).toEqual([]);

    const two = generateSequence(50, ["a", "b"]);

    two.forEach((w, i) => i > 0 && expect(w).not.toBe(two[i - 1]));
  });
});

describe("PracticeSession", () => {
  // F-TY-03
  it("первая буква запускает таймер; пробел — следующее слово; время вышло — итог", () => {
    const s = new PracticeSession("english", "standard", 30);

    s.words = ["ab", "cd", ...s.words.slice(2)];

    expect(s.started).toBe(false);
    expect(s.advanceWord(0)).toBe(false);

    s.typeChar("a", 1000);

    expect(s.started).toBe(true);

    s.typeChar("b", 1100);
    s.advanceWord(1200);
    s.typeChar("x", 1300);

    expect(s.curWord).toBe(1);
    expect(s.typeChar(" ", 1300)).toEqual([false, false]);
    expect(s.typeChar("é", 1300)).toEqual([false, false]);

    expect(s.tick(31_000)).toBe(true);
    expect(s.finished).toBe(true);
    expect(s.typeChar("c", 32_000)).toEqual([false, false]);
    expect(s.result()).toMatchObject({ correct: 2, incorrect: 1, correctSpaces: 1 });
  });

  it("Backspace в начале слова возвращает только к слову с ошибкой; лишних — не больше 8", () => {
    const s = new PracticeSession("english", "standard", 30);

    s.words = ["ab", "cd", "ef", ...s.words.slice(3)];

    "ab".split("").forEach((c) => s.typeChar(c, 0));
    s.advanceWord(0);

    expect(s.backspace()).toBe(false);

    "cx".split("").forEach((c) => s.typeChar(c, 0));
    s.advanceWord(0);

    expect(s.backspace()).toBe(true);
    expect(s.curWord).toBe(1);

    for (let i = 0; i < 20; i++) s.typeChar("z", 0);

    expect(s.inputs[1]).toHaveLength(2 + 8);

    expect(s.clearWord()).toBe(true);
    expect(s.inputs[1]).toBe("");
  });

  it("режим terminal — настоящие команды целиком; пул подкладывается", () => {
    const s = new PracticeSession("terminal", "git", 30);

    const lines = TERMINAL_COMMANDS.git.map((l) => l.split(" "));

    expect(lines.some((parts) => parts.join(" ") === s.words.slice(0, parts.length).join(" "))).toBe(true);

    const before = s.words.length;

    for (let i = 0; i < before - 30; i++) {
      s.typeChar("q", i);
      s.advanceWord(i);
    }

    expect(s.words.length).toBeGreaterThan(before);
  });
});

describe("LEARN", () => {
  // F-TY-04
  it("drill: урок до конца текста, ошибка не двигает курсор, руки и тепловая карта", () => {
    const stage = getDojo().stages.find((st) => !st.isWarmup)!;

    const s = new DojoSession(stage.id, "drill");

    s.text = "fj";

    s.pos = 0;

    expect(s.typeChar("x", 0)).toEqual([true, false]);
    expect(s.pos).toBe(0);
    expect(s.typeChar("f", 100)).toEqual([true, true]);
    expect(s.typeChar("j", 300)).toEqual([true, true]);
    expect(s.finished).toBe(true);

    const r = s.result();

    expect(r).toMatchObject({ correct: 2, errors: 1, leftPct: 50, rightPct: 50, avgLatency: 200 });
    expect(r.accuracy).toBeCloseTo(66.7, 1);
  });

  it("timed: через 60 с — конец; endless — только по кнопке", () => {
    const stage = getDojo().stages.find((st) => !st.isWarmup)!;

    const timed = new DojoSession(stage.id, "timed");

    timed.typeChar(timed.currentChar!, 0);

    expect(timed.tick(TIMED_DURATION_S * 1000 - 1)).toBe(false);
    expect(timed.tick(TIMED_DURATION_S * 1000)).toBe(true);

    const endless = new DojoSession(stage.id, "endless");

    endless.typeChar(endless.currentChar!, 0);

    expect(endless.tick(600_000)).toBe(false);
    expect(endless.finishNow(600_000)).toBe(true);
  });

  // F-TY-05
  it.each([
    [96, 30, 1, 3],
    [95.9, 30, 1, 2],
    [96, 29, 1, 2],
    [90, 18, 1, 2],
    [89.9, 18, 1, 1],
    [100, 100, 0, 0],
  ])("звёзды: точность %f, WPM %i, верных %i → %i", (acc, wpm, correct, stars) => {
    expect(computeStars(acc, wpm, correct)).toBe(stars);
  });

  // F-TY-06
  it("уроки по кругу; разминка — без drill; неизвестный урок — первый", () => {
    const { stages } = getDojo();

    expect(stepStage(stages[0].id, -1).id).toBe(stages[stages.length - 1].id);
    expect(stepStage(stages[stages.length - 1].id, 1).id).toBe(stages[0].id);
    expect(findStage("nope").id).toBe(stages[0].id);

    const warmup = stages.find((st) => st.isWarmup)!;

    expect(runModesOf(warmup)).toEqual(["timed", "endless"]);
    expect(new DojoSession(warmup.id, "drill").runMode).toBe("timed");
  });
});

describe("рекорды", () => {
  const result = (over: Partial<DojoResult>): DojoResult => ({
    stageId: "s",
    accuracy: 90,
    wpm: 30,
    avgLatency: 0,
    jitter: 0,
    leftPct: 50,
    rightPct: 50,
    stars: 2,
    correct: 10,
    errors: 1,
    elapsed: 10,
    heatmap: {},
    ...over,
  });

  // F-TY-07
  it("первое прохождение — рекорд; лучше по любому показателю — рекорд; задержка 0 не затирает прежнюю", () => {
    const first = mergeStageRecord(EMPTY_RECORD, result({ avgLatency: 150 }));

    expect(first.isNewBest).toBe(true);

    const worse = mergeStageRecord(first.record, result({ accuracy: 80, wpm: 20, stars: 1, avgLatency: 0 }));

    expect(worse.isNewBest).toBe(false);
    expect(worse.record).toMatchObject({ bestAcc: 90, bestWpm: 30, bestStars: 2, bestLatency: 150, completions: 2 });

    expect(mergeStageRecord(worse.record, result({ wpm: 31, avgLatency: 120 })).record).toMatchObject({ bestWpm: 31, bestLatency: 120 });
  });

  // F-TY-08
  it("разбор настройки и ключ рекорда", () => {
    expect(parseJson("[1]")).toEqual({});
    expect(parseJson("oops")).toEqual({});
    expect(parseJson(undefined)).toEqual({});
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
    expect(bestKey("terminal", "git", 30)).toBe("terminal:git:30");
  });
});

describe("клавиатура", () => {
  const key = (key: string, code: string, extra: KeyboardEventInit = {}) => new KeyboardEvent("keydown", { key, code, ...extra });

  // F-TY-09
  it("латиница — как есть; русская раскладка — по физической клавише; служебные — null", () => {
    expect(typedChar(key("f", "KeyF"))).toBe("f");

    expect(typedChar(key("о", "KeyJ"))).toBe("j");
    expect(typedChar(key("О", "KeyJ", { shiftKey: true }))).toBe("J");
    expect(typedChar(key("ж", "Semicolon"))).toBe(";");
    expect(typedChar(key("\"", "Digit2", { shiftKey: true }))).toBe("@");

    expect(typedChar(key("c", "KeyC", { metaKey: true }))).toBeNull();
    expect(typedChar(key("c", "KeyC", { ctrlKey: true }))).toBeNull();
    expect(typedChar(key("Enter", "Enter"))).toBeNull();
    expect(typedChar(key("ы", "KeyS", { isComposing: true }))).toBeNull();

    // Снова латиница
    expect(typedChar(key("s", "KeyS"))).toBe("s");
  });

  // F-TY-10
  it("у каждой клавиши рядов есть палец и рука", () => {
    for (const ch of [...LEFT_ROWS.flat(), ...RIGHT_ROWS.flat()]) {
      expect(keyFinger(ch), ch).not.toBeNull();
      expect(keyHand(ch), ch).not.toBeNull();
    }

    expect(keyHand(" ")).toBe("thumb");
    expect(keyFinger(null)).toBeNull();
  });
});

describe("паки", () => {
  // F-TY-11
  it("чистка слов: нижний регистр, только латиница, без дублей", () => {
    expect(cleanTokens([" Hello ", "hello", "it's", "x1", "", "world"])).toEqual(["hello", "world"]);
  });

  it("команды terminal можно набрать: печатный ASCII, без табов и переводов строк, без двойных пробелов", () => {
    for (const [group, lines] of Object.entries(TERMINAL_COMMANDS)) {
      expect(lines.length, group).toBeGreaterThan(0);

      for (const line of lines) {
        expect(line, `${group}: ${line}`).toMatch(/^[\x21-\x7e]+( [\x21-\x7e]+)*$/);
      }
    }
  });

  it("у каждого режима и урока непустой пул; неизвестный подрежим — по умолчанию", () => {
    for (const mode of getPracticeModes()) {
      for (const sub of mode.submodes) expect((sub.lines ?? sub.words).length, `${mode.id}/${sub.id}`).toBeGreaterThan(0);
    }

    expect(getSubmode("english", "nope").id).toBe("standard");
    expect(getSubmode("nope").id).toBe("mix");

    const dojo = getDojo();

    for (const stage of dojo.stages.filter((st) => !st.isWarmup)) {
      expect((dojo.stagePools.get(stage.id) ?? dojo.fullFlowPool).length, stage.id).toBeGreaterThan(0);
    }
  });

  // F-TY-12
  it("лицензии портированных данных на месте", () => {
    expect(existsSync(join(__dirname, "data/LICENSE"))).toBe(true);
    expect(existsSync(join(__dirname, "../../assets/typing-sounds/LICENSE"))).toBe(true);
  });
});
