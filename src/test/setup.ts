// ══════════════════════════════════════
// Общая подготовка тестов фронта (vitest.config.ts → setupFiles)
// ══════════════════════════════════════
// Тексты в тестах — русские, поэтому перед каждым тестом интерфейс явно
// переключается на русский (у приложения по умолчанию английский, `DEFAULT_LANGUAGE`);
// после каждого теста — размонтировать компоненты и снять подмену IPC, чтобы
// тесты не влияли друг на друга.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { clearMocks } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach } from "vitest";
import i18n from "../lib/i18n";

// В jsdom нет canvas — декоративные фоны (экран блокировки) просто не рисуются
HTMLCanvasElement.prototype.getContext = () => null;

// И прокрутки к элементу (лента AI-чата) — в тестах она ничего не делает
Element.prototype.scrollIntoView = () => {};

// Тесты не ходят в сеть: кому нужен ответ сервера, подставляет его сам (vi.stubGlobal)
globalThis.fetch = () => Promise.reject(new Error("сеть в тестах отключена"));

beforeEach(async () => {
  await i18n.changeLanguage("ru");
});

afterEach(() => {
  cleanup();

  clearMocks();
});
