// Внешний вид: темы, масштаб, цвета wiki, иконки консолей, ссылки «О программе» (docs/TESTING.md, F-TH-*, F-WC-01, F-CI-01, F-AP-01)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle } from "@tiptap/extension-text-style";
import { Server, SquareTerminal, Terminal } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { localConsole, sshConsole } from "../test/fixtures";
import { displayUrl } from "./appInfo";
import { CONSOLE_ICONS, consoleIcon } from "./consoleIcons";
import { applyTheme, applyUiScale, getThemeById, resolveThemeId, showTheme, THEMES, visibleThemeId } from "./themes";
import { WIKI_TEXT_COLORS, WikiColor, wikiColorCss } from "./wikiTextColor";

const XTERM_KEYS = [
  "background", "foreground", "cursor", "selectionBackground",
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
];

describe("темы", () => {
  // F-TH-01
  it("18 тем: 9 тёмных и 9 светлых, id уникальны, полная палитра xterm и водяной знак", () => {
    expect(THEMES).toHaveLength(18);
    expect(THEMES.filter((t) => t.dark)).toHaveLength(9);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(18);

    for (const theme of THEMES) {
      expect(Object.keys(theme.xterm).sort(), theme.id).toEqual([...XTERM_KEYS].sort());
      expect(Object.values(theme.xterm).every((c) => /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)), theme.id).toBe(true);
      expect(theme.watermark.prod && theme.watermark.plain, theme.id).toBeTruthy();
    }
  });

  // F-TH-02
  it("«случайная» тема стабильна в пределах запуска; выбор другой — сбрасывает", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);

    const first = resolveThemeId("random");

    random.mockReturnValue(0.01);

    expect(resolveThemeId("random")).toBe(first);
    expect(resolveThemeId("nord")).toBe("nord");
    expect(resolveThemeId("random")).toBe(THEMES[0].id);

    expect(getThemeById("removed-theme")).toBe(THEMES[0]);
    expect(visibleThemeId("nord", "dracula")).toBe("dracula");
    expect(visibleThemeId("nord", null)).toBe("nord");
  });

  it("показ темы ставит data-theme и режим; применение настройки разрешает «random»", () => {
    const light = THEMES.find((t) => !t.dark)!;

    showTheme(light.id);

    expect(document.documentElement.dataset).toMatchObject({ theme: light.id, themeMode: "light" });

    applyTheme("dracula");

    expect(document.documentElement.dataset).toMatchObject({ theme: "dracula", themeMode: "dark" });
  });

  // F-TH-03
  it("масштаб интерфейса: s/m/l/xl → 14/16/18/20 px; мусор — m", () => {
    const sizes = (["s", "m", "l", "xl", "huge", undefined] as const).map((scale) => {
      applyUiScale(scale);

      return document.documentElement.style.fontSize;
    });

    expect(sizes).toEqual(["14px", "16px", "18px", "20px", "16px", "16px"]);
    expect(document.documentElement.dataset.uiScale).toBe("m");
  });

  // F-TH-04
  it("у каждой темы есть блок CSS; цвета wiki заданы для тёмных и светлых", () => {
    const css = readFileSync(join(__dirname, "../styles/globals.css"), "utf-8");

    for (const theme of THEMES) expect(css, theme.id).toContain(`[data-theme="${theme.id}"]`);

    for (const color of WIKI_TEXT_COLORS) expect(css.match(new RegExp(`--wiki-color-${color}:`, "g"))?.length ?? 0, color).toBeGreaterThanOrEqual(2);
  });
});

describe("цвет текста в wiki", () => {
  // F-WC-01
  it("в документе — id цвета из палитры; чужие цвета при вставке отбрасываются", () => {
    const editor = new Editor({ extensions: [StarterKit, TextStyle, WikiColor] });

    editor.commands.setContent(
      // Так wiki сама кладёт цвет в буфер обмена; рядом — цвет с чужого сайта и подделка data-color
      '<p><span data-color="red" style="color: var(--wiki-color-red)">красный</span> <span style="color: #333">с сайта</span> <span data-color="#ff00ff" style="color: #ff00ff">чужой</span></p>'
    );

    const marks = JSON.stringify(editor.getJSON());

    expect(marks).toContain('"color":"red"');
    expect(marks).not.toContain("#333");
    expect(marks).not.toContain("#ff00ff");

    expect(editor.getHTML()).toBe(`<p><span data-color="red" style="color: ${wikiColorCss("red")};">красный</span> <span>с сайта</span> <span>чужой</span></p>`);

    editor.destroy();
  });
});

describe("иконки и ссылки", () => {
  // F-CI-01
  it("иконка консоли: выбранная, иначе по типу подключения; неизвестная — тоже по типу", () => {
    const own = CONSOLE_ICONS.find((i) => i.id !== "")!;

    expect(consoleIcon(sshConsole({ icon: own.id }))).toBe(own.Icon);
    expect(consoleIcon(sshConsole({ icon: "" }))).toBe(Server);
    expect(consoleIcon(localConsole({ icon: "nope" }))).toBe(Terminal);
    expect([Server, Terminal]).not.toContain(SquareTerminal);
  });

  // F-AP-01
  it("адрес для показа — без схемы и косой черты в конце", () => {
    expect(displayUrl("https://consoles.work/")).toBe("consoles.work");
    expect(displayUrl("http://github.com/consoles-work/application")).toBe("github.com/consoles-work/application");
  });
});
