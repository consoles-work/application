// Звук клавиш: на что отвечает терминал и засыпание аудиовыхода (docs/TESTING.md, F-TY-13, F-TY-14)
import { afterEach, describe, expect, it, vi } from "vitest";
import { keyPressChar, playKey } from "./sound";

const press = (key: string, more: Partial<KeyboardEvent> = {}) => keyPressChar({ type: "keydown", key, metaKey: false, repeat: false, ...more });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("keyPressChar", () => {
  // F-TY-13
  it("буквы любой раскладки, стрелки и Ctrl+C звучат; пробел, Backspace и Enter — своими звуками", () => {
    expect(["a", "ф", "ArrowUp", " ", "Backspace", "Enter"].map((k) => press(k))).toEqual(["a", "ф", "ArrowUp", " ", "\b", "\n"]);

    expect(press("c", { ctrlKey: true })).toBe("c");
  });

  it("модификаторы, сочетания с Cmd, автоповтор и отпускание — молча", () => {
    expect(["Shift", "Control", "Alt", "Meta", "CapsLock"].map((k) => press(k))).toEqual([null, null, null, null, null]);

    expect(press("v", { metaKey: true })).toBeNull();
    expect(press("Backspace", { repeat: true })).toBeNull();
    expect(press("a", { type: "keyup" })).toBeNull();
    expect(press("a", { type: "keypress" })).toBeNull();
  });
});

describe("playKey", () => {
  // F-TY-14
  it("после паузы аудиовыход засыпает, следующее нажатие его будит и звучит", async () => {
    vi.useFakeTimers();

    const started = vi.fn();

    const ctx = {
      state: "running",
      destination: {},
      createGain: () => ({ gain: { value: 0 }, connect: vi.fn() }),
      createBufferSource: () => ({ buffer: null, connect: vi.fn(), start: started }),
      decodeAudioData: async () => ({}),
      suspend: vi.fn(async () => void (ctx.state = "suspended")),
      resume: vi.fn(async () => void (ctx.state = "running")),
    };

    vi.stubGlobal("AudioContext", function () {
      return ctx;
    });

    vi.stubGlobal("fetch", async () => ({ arrayBuffer: async () => new ArrayBuffer(0) }));

    // Первое нажатие только загружает записи
    playKey("a");

    await vi.advanceTimersByTimeAsync(0);

    playKey("a");

    expect(started).toHaveBeenCalledTimes(1);

    // Набор продолжается — не засыпает
    await vi.advanceTimersByTimeAsync(9_000);

    playKey("\n");

    await vi.advanceTimersByTimeAsync(9_000);

    expect(ctx.suspend).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1_000);

    expect(ctx.suspend).toHaveBeenCalledTimes(1);

    playKey(" ");

    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(started).toHaveBeenCalledTimes(3);
  });
});
