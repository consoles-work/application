import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "@xterm/xterm/css/xterm.css";
import "./styles/globals.css";
import "./lib/i18n";

// Одна сборка на все окна: ?window=typing — окно тренажёра печати (app_shell.rs,
// open_typing_window). Оно грузится отдельным чанком — главному окну словари и
// звуки тренажёра не нужны.
const TypingWindow = lazy(() => import("./components/typing/TypingWindow").then((m) => ({ default: m.TypingWindow })));

const isTypingWindow = new URLSearchParams(window.location.search).get("window") === "typing";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      {isTypingWindow ? (
        <Suspense fallback={<div className="h-screen w-screen bg-surface-0" />}>
          <TypingWindow />
        </Suspense>
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </React.StrictMode>
);
