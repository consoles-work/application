// Кликабельные ссылки: открываются только безопасные схемы (docs/TESTING.md, F-LN-*)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openExternal } from "./appInfo";
import { findLinks, isSafeExternalUrl, openLink, splitLinks } from "./links";

vi.mock("./appInfo", () => ({ openExternal: vi.fn() }));

describe("isSafeExternalUrl", () => {
  // F-LN-01
  it.each(["https://consoles.work", "http://localhost:8080/a?b=1", "mailto:me@example.com"])("%s — можно", (url) => {
    expect(isSafeExternalUrl(url)).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "file:///etc/passwd",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox",
    "ssh://host",
    "http://",
    "mailto:",
    "not a url",
    "",
  ])("%s — нельзя", (url) => {
    expect(isSafeExternalUrl(url)).toBe(false);
  });
});

describe("openLink", () => {
  beforeEach(() => vi.mocked(openExternal).mockClear());

  // F-LN-03
  it("опасная схема не доходит до системного браузера", () => {
    expect(openLink("javascript:alert(1)")).toBe(false);
    expect(openLink("file:///etc/passwd")).toBe(false);
    expect(openLink(null)).toBe(false);

    expect(openExternal).not.toHaveBeenCalled();
  });

  it("безопасная — открывается", () => {
    expect(openLink("https://consoles.work")).toBe(true);

    expect(openExternal).toHaveBeenCalledWith("https://consoles.work");
  });
});

describe("findLinks / splitLinks", () => {
  // F-LN-02
  it("хвостовая пунктуация, Markdown и скобки — не часть ссылки", () => {
    const urls = (text: string) => findLinks(text).map((l) => l.url);

    expect(urls("см. https://x.ru.")).toEqual(["https://x.ru"]);
    expect(urls("(см. https://x.ru)")).toEqual(["https://x.ru"]);
    expect(urls("[текст](https://x.ru)")).toEqual(["https://x.ru"]);
    expect(urls("**https://x.ru**")).toEqual(["https://x.ru"]);
    expect(urls("https://en.wikipedia.org/wiki/Rust_(language)")).toEqual(["https://en.wikipedia.org/wiki/Rust_(language)"]);
    expect(urls("a https://a.io b http://b.io")).toEqual(["https://a.io", "http://b.io"]);
    expect(urls("main.rs и config.py")).toEqual([]);
  });

  it("куски склеиваются в исходный текст", () => {
    const text = "до https://a.io/x, между mailto:me@x.io после";

    const parts = splitLinks(text);

    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.filter((p) => p.url).map((p) => p.url)).toEqual(["https://a.io/x", "mailto:me@x.io"]);
  });
});
