// Окно тренажёра: тест скорости до конца, рекорд в настройках (docs/TESTING.md, F-UI-20)
// Время подменено: 30 секунд теста проходят мгновенно
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { callsOf, fakeBackend, type IpcCall } from "../../test/ipc";
import { TypingWindow } from "./TypingWindow";

let calls: IpcCall[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance", "Date"] });

  calls = fakeBackend({
    get_settings: { "ui.language": "ru", "typing.muted": "true", "typing.practice": JSON.stringify({ mode: "english", submode: "standard", duration: 30 }) },
    set_setting: null,
    record_usage_stats: null,
  });
});

afterEach(() => vi.useRealTimers());

/** Набрать текущее слово без ошибок и пробел */
function typeCurrentWord() {
  const word = document.querySelector("[data-current]")?.textContent ?? "";

  for (const ch of word) fireEvent.keyDown(window, { key: ch, code: `Key${ch.toUpperCase()}` });

  fireEvent.keyDown(window, { key: " ", code: "Space" });

  return word;
}

it("тест: 20 слов без ошибок, время вышло — итог и новый рекорд в typing.best", async () => {
  render(<TypingWindow />);

  // Настройки из «БД»
  await act(async () => {});

  const typed = Array.from({ length: 20 }, () => {
    const word = typeCurrentWord();

    act(() => vi.advanceTimersByTime(300));

    return word;
  });

  expect(typed.every((w) => /^[a-z]+$/.test(w))).toBe(true);

  act(() => vi.advanceTimersByTime(30_000));

  expect(screen.getByText(/Новый рекорд/)).toBeInTheDocument();

  const best = callsOf(calls, "set_setting").find((c) => c.key === "typing.best");

  expect(JSON.parse(String(best?.value))).toHaveProperty("english:standard:30");
});

it("Tab — заново, набранное сбрасывается", async () => {
  render(<TypingWindow />);

  await act(async () => {});

  const first = typeCurrentWord();

  fireEvent.keyDown(window, { key: "Tab", code: "Tab" });

  expect(document.querySelector("[data-current]")?.textContent).not.toBe(undefined);
  expect(screen.getByText("начните печатать")).toBeInTheDocument();
  expect(first.length).toBeGreaterThan(0);
});
