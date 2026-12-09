// Ошибка отрисовки — текст вместо чёрного экрана (docs/TESTING.md, F-UI-01)
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

function Broken(): JSX.Element {
  throw new Error("editor destroyed");
}

it("упавший компонент — сообщение с текстом ошибки и кнопкой перезагрузки", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  // React в dev-режиме повторно бросает пойманную ошибку в window — ожидаемо, не печатаем
  const silence = (e: ErrorEvent) => e.preventDefault();

  window.addEventListener("error", silence);

  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>
  );

  expect(screen.getByText("Ошибка интерфейса")).toBeInTheDocument();
  expect(screen.getAllByText(/Error: editor destroyed/)[0]).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Перезагрузить" })).toBeInTheDocument();

  window.removeEventListener("error", silence);
});

it("без ошибки — просто содержимое", () => {
  render(
    <ErrorBoundary>
      <p>всё хорошо</p>
    </ErrorBoundary>
  );

  expect(screen.getByText("всё хорошо")).toBeInTheDocument();
});
