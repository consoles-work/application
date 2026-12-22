// Звук клавиш при наборе в любом поле главного окна (docs/TESTING.md, F-TY-15)
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { useAppStore } from "../stores/appStore";
import { useKeySounds } from "./useKeySounds";

const sound = vi.hoisted(() => ({ playKey: vi.fn(), setKeyVolume: vi.fn() }));

vi.mock("../lib/typing/sound", async (original) => ({ ...(await original<typeof import("../lib/typing/sound")>()), playKey: sound.playKey, setKeyVolume: sound.setKeyVolume }));

function Fields({ enabled = true }: { enabled?: boolean }) {
  useKeySounds(enabled);

  return (
    <>
      <input aria-label="input" />
      <input aria-label="password" type="password" />
      <textarea aria-label="textarea" onKeyDown={(e) => e.nativeEvent.stopImmediatePropagation()} />
      <div contentEditable suppressContentEditableWarning>
        <p>wiki</p>
      </div>
      <input aria-label="readonly" readOnly />
      <input aria-label="checkbox" type="checkbox" />
      <button>кнопка</button>
    </>
  );
}

const press = (el: Element, key = "a") => {
  sound.playKey.mockClear();

  fireEvent.keyDown(el, { key });

  return sound.playKey.mock.calls.length;
};

beforeEach(() => useAppStore.setState({ settings: {} }));

it("поля ввода и редактор звучат, по разу на нажатие; кнопки, галочки и поля только для чтения — нет", () => {
  render(<Fields />);

  expect(["input", "password", "textarea"].map((name) => press(screen.getByLabelText(name)))).toEqual([1, 1, 1]);
  expect(press(screen.getByText("wiki"))).toBe(1);

  expect(["readonly", "checkbox"].map((name) => press(screen.getByLabelText(name)))).toEqual([0, 0]);
  expect(press(screen.getByRole("button"), "Enter")).toBe(0);
  expect(press(document.body)).toBe(0);
});

it("вставка молчит; настройка действует сразу; до загрузки настроек — молча", async () => {
  const { rerender } = render(<Fields />);

  const input = screen.getByLabelText("input");

  sound.playKey.mockClear();

  await userEvent.click(input);
  await userEvent.paste("вставленный текст");

  expect(input).toHaveValue("вставленный текст");
  expect(sound.playKey).not.toHaveBeenCalled();

  useAppStore.setState({ settings: { "terminal.keySound": "false" } });

  expect(press(input)).toBe(0);

  useAppStore.setState({ settings: {} });

  expect(press(input)).toBe(1);

  rerender(<Fields enabled={false} />);

  expect(press(input)).toBe(0);
});

it("громкость из настройки передаётся перед каждым щелчком", () => {
  render(<Fields />);

  const input = screen.getByLabelText("input");

  useAppStore.setState({ settings: { "terminal.keySoundVolume": "250" } });
  press(input);

  expect(sound.setKeyVolume).toHaveBeenLastCalledWith("250");
});
