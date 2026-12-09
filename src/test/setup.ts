// ══════════════════════════════════════
// Общая подготовка тестов фронта (vitest.config.ts → setupFiles)
// ══════════════════════════════════════
// Интерфейс на русском, как у приложения по умолчанию; после каждого теста —
// размонтировать компоненты и снять подмену IPC, чтобы тесты не влияли друг на друга.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { clearMocks } from "@tauri-apps/api/mocks";
import { afterEach } from "vitest";
import "../lib/i18n";

// В jsdom нет canvas — декоративные фоны (экран блокировки) просто не рисуются
HTMLCanvasElement.prototype.getContext = () => null;

// И прокрутки к элементу (лента AI-чата) — в тестах она ничего не делает
Element.prototype.scrollIntoView = () => {};

afterEach(() => {
  cleanup();

  clearMocks();
});
