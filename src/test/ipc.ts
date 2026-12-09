// ══════════════════════════════════════
// Подмена бэкенда в тестах: ответы на команды IPC и журнал вызовов
// ══════════════════════════════════════
// Команда без ответа в таблице — ошибка «command X not found», как в приложении
// с незарегистрированной командой; так тест сразу видит лишний вызов.

import { mockIPC } from "@tauri-apps/api/mocks";

export type Handler = (args: Record<string, unknown>) => unknown;

export interface IpcCall {
  cmd: string;
  args: Record<string, unknown>;
}

/** Подставить ответы; вернуть журнал вызовов (заполняется по ходу теста) */
export function fakeBackend(handlers: Record<string, Handler | unknown>): IpcCall[] {
  const calls: IpcCall[] = [];

  mockIPC((cmd, args) => {
    const payload = (args ?? {}) as Record<string, unknown>;

    calls.push({ cmd, args: payload });

    if (!(cmd in handlers)) throw new Error(`command ${cmd} not found`);

    const handler = handlers[cmd];

    return typeof handler === "function" ? (handler as Handler)(payload) : handler;
  });

  return calls;
}

/** Вызовы одной команды */
export function callsOf(calls: IpcCall[], cmd: string): Record<string, unknown>[] {
  return calls.filter((c) => c.cmd === cmd).map((c) => c.args);
}

/**
 * Ответ на `ask()` / `confirm()` из @tauri-apps/plugin-dialog: они идут командой
 * `plugin:dialog|message` и ждут в ответ надпись нажатой кнопки
 */
export function dialogAnswer(yes: () => boolean): Handler {
  return (args) => {
    const buttons = args.buttons as { ok?: string; cancel?: string } | string | undefined;

    const custom = typeof buttons === "object" ? buttons : {};

    return yes() ? (custom.ok ?? "Yes") : (custom.cancel ?? "No");
  };
}
