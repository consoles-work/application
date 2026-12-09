// Экран пароля на вход (docs/TESTING.md, F-UI-02)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { callsOf, fakeBackend } from "../test/ipc";
import { LockScreen } from "./LockScreen";

function setup(check: (password: string) => boolean | Promise<boolean>) {
  const calls = fakeBackend({ verify_password: ({ password }: Record<string, unknown>) => check(String(password)) });

  const onUnlock = vi.fn();

  render(<LockScreen onUnlock={onUnlock} />);

  return { calls, onUnlock, input: screen.getByPlaceholderText("Пароль"), unlock: screen.getByRole("button", { name: "Войти" }) };
}

describe("LockScreen", () => {
  it("поле пароля скрывает ввод; пустой пароль не проверяется", () => {
    const { calls, input, unlock } = setup(() => true);

    expect(input).toHaveAttribute("type", "password");
    expect(unlock).toBeDisabled();
    expect(calls).toEqual([]);
  });

  it("верный пароль по Enter — разблокировка", async () => {
    const { calls, onUnlock, input } = setup((p) => p === "right");

    await userEvent.type(input, "right{Enter}");

    await waitFor(() => expect(onUnlock).toHaveBeenCalledOnce());

    expect(callsOf(calls, "verify_password")).toEqual([{ password: "right" }]);
  });

  it("неверный — сообщение, поле очищено, приложение закрыто", async () => {
    const { onUnlock, input, unlock } = setup(() => false);

    await userEvent.type(input, "wrong");
    await userEvent.click(unlock);

    expect(await screen.findByText("Неверный пароль")).toBeInTheDocument();
    expect(input).toHaveValue("");
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it("проверка упала — тоже закрыто, введённое не теряется", async () => {
    const { onUnlock, input } = setup(() => {
      throw new Error("db is locked");
    });

    await userEvent.type(input, "pass{Enter}");

    expect(await screen.findByText("Неверный пароль")).toBeInTheDocument();
    expect(input).toHaveValue("pass");
    expect(onUnlock).not.toHaveBeenCalled();
  });
});
