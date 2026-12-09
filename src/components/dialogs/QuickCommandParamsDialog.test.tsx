// Окно параметров `??` быстрой команды (docs/TESTING.md, F-UI-06)
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { parseTemplate } from "../../lib/quickCommandParams";
import { quickCommand } from "../../test/fixtures";
import { QuickCommandParamsDialog } from "./QuickCommandParamsDialog";

function setup(command: string, initial: Record<string, string> = {}, confirm = false) {
  const onSubmit = vi.fn();
  const onClose = vi.fn();

  const template = parseTemplate(command);

  render(
    <QuickCommandParamsDialog cmd={quickCommand({ label: "Checkout", command, confirm })} template={template} initial={initial} onSubmit={onSubmit} onClose={onClose} />
  );

  return { onSubmit, onClose, run: screen.getByRole("button", { name: /Выполнить/ }), insert: screen.getByRole("button", { name: "В терминал" }) };
}

describe("QuickCommandParamsDialog", () => {
  it("поле на каждый ??, курсор в первом, запомненное подставлено", () => {
    setup("git push ?? ??", { "#1": "origin" });

    const fields = screen.getAllByRole("textbox");

    expect(fields).toHaveLength(2);
    expect(fields[0]).toHaveFocus();
    expect(fields[0]).toHaveValue("origin");
    expect(screen.getByText("Параметр 2")).toBeInTheDocument();
  });

  it("пустое поле — кнопки недоступны и подсказка, какие заполнить", async () => {
    const { onSubmit, run, insert } = setup("rm -rf /var/www/??");

    expect(run).toBeDisabled();
    expect(insert).toBeDisabled();
    expect(screen.getByText("Заполните параметры: 1")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox"), "   {Enter}");

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("предпросмотр — итоговая команда по мере ввода; Enter выполняет", async () => {
    const { onSubmit } = setup("git checkout ??");

    await userEvent.type(screen.getByRole("textbox"), "main");

    expect(screen.getByText("Будет выполнено").nextSibling?.textContent).toBe("git checkout main");

    await userEvent.keyboard("{Enter}");

    expect(onSubmit).toHaveBeenCalledWith({ values: { "#1": "main" }, enter: true });
  });

  it("«В терминал» — без Enter", async () => {
    const { onSubmit, insert } = setup("ssh ??", { "#1": "prod" });

    await userEvent.click(insert);

    expect(onSubmit).toHaveBeenCalledWith({ values: { "#1": "prod" }, enter: false });
  });

  it("опасная команда — предупреждение, без лишнего вопроса; Esc закрывает", async () => {
    const { onClose, onSubmit } = setup("sudo reboot ??", { "#1": "now" }, true);

    expect(screen.getByText(/помечена как опасная/)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
