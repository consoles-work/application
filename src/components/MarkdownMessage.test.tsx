// Ответ AI и заметки: чужой текст не исполняется и не открывает опасные ссылки (docs/TESTING.md, F-UI-16)
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openExternal } from "../lib/appInfo";
import { LinkifiedText } from "./LinkifiedText";
import { MarkdownMessage } from "./MarkdownMessage";

vi.mock("../lib/appInfo", () => ({ openExternal: vi.fn() }));

beforeEach(() => vi.mocked(openExternal).mockClear());

describe("MarkdownMessage", () => {
  it("сырой HTML из ответа не становится разметкой", () => {
    const { container } = render(<MarkdownMessage text={'<img src=x onerror="alert(1)"><script>alert(2)</script><b>bold</b>'} />);

    expect(container.querySelector("img, script, b")).toBeNull();
  });

  it("картинка не загружается — вместо неё ссылка с подписью", () => {
    const { container } = render(<MarkdownMessage text="![схема](https://tracker.example/pixel.png)" />);

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("link", { name: "схема" })).toBeInTheDocument();
  });

  it("у ссылок нет href (webview не уходит со страницы), опасная схема не открывается", () => {
    render(<MarkdownMessage text="[ok](https://consoles.work) и [bad](javascript:alert(1))" />);

    const ok = screen.getByRole("link", { name: "ok" });

    expect(ok).not.toHaveAttribute("href");

    fireEvent.click(screen.getByRole("link", { name: "bad" }));
    fireEvent.click(ok);

    expect(openExternal).toHaveBeenCalledTimes(1);
    expect(openExternal).toHaveBeenCalledWith("https://consoles.work");
  });

  it("блок кода: язык и «Копировать» копирует исходный текст", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<MarkdownMessage text={"```bash\necho <b>hi</b>\n```"} />);

    expect(screen.getByText("bash")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Копировать/ }));

    expect(writeText).toHaveBeenCalledWith("echo <b>hi</b>");
  });
});

describe("LinkifiedText", () => {
  it("ссылка кликабельна, клик не всплывает к родителю", () => {
    const parentClick = vi.fn();

    render(
      <div onClick={parentClick}>
        <LinkifiedText text="панель: https://panel.example.com/login." />
      </div>
    );

    fireEvent.click(screen.getByRole("link", { name: "https://panel.example.com/login" }));

    expect(openExternal).toHaveBeenCalledWith("https://panel.example.com/login");
    expect(parentClick).not.toHaveBeenCalled();
  });

  it("file:// и javascript: остаются текстом", () => {
    render(<LinkifiedText text="file:///etc/passwd javascript:alert(1)" />);

    expect(screen.queryByRole("link")).toBeNull();
  });
});
