import type { ReactNode } from "react";

// Общее для экранов тренажёра: пропсы экрана и кнопка-«таблетка».

export interface TypingViewProps {
  settings: Record<string, string>;
  /** Сохранить настройку (локально сразу, в БД — в фоне) */
  save: (key: string, value: string) => void;
  muted: boolean;
}

/**
 * Кнопка выбора режима. Фокус не берёт (tabIndex -1, mousedown без фокуса):
 * иначе пробел и Enter во время теста «нажимали» бы последнюю кликнутую кнопку.
 */
export function Pill({
  active,
  small,
  title,
  onClick,
  children,
}: {
  active: boolean;
  small?: boolean;
  title?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={-1}
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded-md font-mono transition-colors ${small ? "px-2 py-0.5 text-2xs" : "px-3 py-1 text-xs"} ${
        active ? "bg-accent/15 text-accent" : "text-text-muted hover:text-text-secondary hover:bg-surface-2"
      }`}
    >
      {children}
    </button>
  );
}
