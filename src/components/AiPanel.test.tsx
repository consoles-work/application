// AI-чат: отправка, стриминг HTTP и CLI, ошибки, контекст из терминала (docs/TESTING.md, F-UI-15)
// Сеть не нужна: fetch подменён; события Claude CLI шлёт сам тест
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../stores/appStore";
import { callsOf, fakeBackend, type Handler, type IpcCall } from "../test/ipc";
import { AiPanel } from "./AiPanel";

const cli = vi.hoisted(() => ({ handlers: {} as Record<string, (e: { payload: unknown }) => void> }));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, cb: (e: { payload: unknown }) => void) => {
    cli.handlers[name] = cb;

    return () => {};
  }),
}));

const initial = useAppStore.getState();

const store = () => useAppStore.getState();

let session = 0;

/** У каждого теста свой чат: панель помнит загруженную историю между ремонтами */
function setup(settings: Record<string, string>, handlers: Record<string, Handler | unknown> = {}): { calls: IpcCall[]; id: string } {
  useAppStore.setState(initial, true);

  const id = `s${++session}`;

  useAppStore.setState({
    settings,
    aiSessions: [{ id, title: "Новый чат", provider: "openai", model: "", createdAt: "", updatedAt: "" }],
    activeAiSessionId: id,
  });

  const calls = fakeBackend({
    load_ai_messages: [],
    save_ai_message: ({ id: msg, sessionId, role, content }: Record<string, unknown>) => ({ id: msg, sessionId, role, content, createdAt: "" }),
    update_ai_message: null,
    rename_ai_session: null,
    ai_run: null,
    ai_cancel: null,
    set_setting: null,
    ...handlers,
  });

  return { calls, id };
}

afterEach(() => vi.unstubAllGlobals());

function sseResponse(lines: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      lines.forEach((l) => c.enqueue(new TextEncoder().encode(`${l}\n`)));

      c.close();
    },
  });

  return new Response(body);
}

const chunk = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}`;

const input = () => screen.getByPlaceholderText(/Введите вопрос|Вопрос/);

beforeEach(() => {
  cli.handlers = {};
});

describe("AiPanel", () => {
  it("без API-ключа — подсказка, ничего не отправляется", async () => {
    const { calls } = setup({ "ai.provider": "openai" });

    render(<AiPanel />);

    await userEvent.type(input(), "hi{Enter}");

    expect(store().toasts.map((t) => t.message)).toEqual(["Укажите API-ключ в Настройках → Агенты"]);
    expect(callsOf(calls, "save_ai_message")).toEqual([]);
  });

  it("HTTP: ответ стримится, финальный текст — в БД, первый ответ даёт чату заголовок", async () => {
    const { calls, id } = setup({ "ai.provider": "openai", "ai.apiKey.openai": "sk-1" });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(sseResponse([chunk("Используйте "), chunk("`df -h`"), "data: [DONE]"])));

    render(<AiPanel />);

    await userEvent.type(input(), "как посмотреть место на диске?{Enter}");

    expect(await screen.findByText("df -h")).toBeInTheDocument();

    await waitFor(() => expect(callsOf(calls, "update_ai_message")).toHaveLength(1));

    expect(callsOf(calls, "save_ai_message").map((c) => c.role)).toEqual(["user", "assistant"]);
    expect(callsOf(calls, "update_ai_message")[0].content).toBe("Используйте `df -h`");
    expect(callsOf(calls, "rename_ai_session")).toEqual([{ id, title: "Используйте `df -h`" }]);
    expect(store().aiIsStreaming).toBe(false);

    const [, init] = vi.mocked(fetch).mock.calls[0];

    expect(JSON.parse(String(init?.body)).messages).toEqual([{ role: "user", content: "как посмотреть место на диске?" }]);
  });

  it("ошибка API — её текст вместо пустого ответа", async () => {
    setup({ "ai.provider": "openai", "ai.apiKey.openai": "bad" });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("invalid key", { status: 401 })));

    render(<AiPanel />);

    await userEvent.type(input(), "hi{Enter}");

    expect((await screen.findAllByText(/Ошибка: API error 401: invalid key/)).length).toBeGreaterThan(0);

    expect(store().aiMessages.at(-1)).toEqual({ role: "assistant", content: "Ошибка: API error 401: invalid key" });
  });

  it("выделенное в терминале уходит контекстом и больше не предлагается", async () => {
    setup({ "ai.provider": "openai", "ai.apiKey.openai": "sk-1" });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(sseResponse([chunk("ok")])));

    useAppStore.setState({ terminalSelection: "permission denied (publickey)" });

    render(<AiPanel />);

    await userEvent.type(input(), "что это?{Enter}");

    await waitFor(() => expect(fetch).toHaveBeenCalled());

    const sent = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).messages[0].content as string;

    expect(sent).toBe("что это?\n\nОбъясни это:\n```\npermission denied (publickey)\n```");

    await waitFor(() => expect(store().aiIsStreaming).toBe(false));

    expect(screen.getByPlaceholderText("Введите вопрос... (Enter)")).toBeInTheDocument();
  });

  it("Claude CLI: запуск на бэкенде, куски и итог — событиями", async () => {
    const { calls, id } = setup({ "ai.provider": "claude-cli", "ai.model": "opus" });

    render(<AiPanel />);

    await waitFor(() => expect(cli.handlers["ai://chunk"]).toBeDefined());

    await userEvent.type(input(), "привет{Enter}");

    await waitFor(() => expect(callsOf(calls, "ai_run")).toHaveLength(1));

    expect(callsOf(calls, "ai_run")[0].request).toMatchObject({ sessionId: id, model: "opus", prompt: "привет" });

    act(() => cli.handlers["ai://chunk"]({ payload: { sessionId: "чужой", text: "мимо" } }));
    act(() => cli.handlers["ai://chunk"]({ payload: { sessionId: id, text: "Здрав" } }));

    expect(await screen.findByText("Здрав")).toBeInTheDocument();

    act(() => cli.handlers["ai://done"]({ payload: { sessionId: id, content: "Здравствуйте!", ok: true } }));

    expect(await screen.findByText("Здравствуйте!")).toBeInTheDocument();

    await waitFor(() => expect(callsOf(calls, "update_ai_message")[0]?.content).toBe("Здравствуйте!"));

    expect(screen.queryByText(/мимо/)).toBeNull();
  });

  it("Claude CLI: ошибка — её текст", async () => {
    const { id } = setup({ "ai.provider": "claude-cli" });

    render(<AiPanel />);

    await waitFor(() => expect(cli.handlers["ai://error"]).toBeDefined());

    await userEvent.type(input(), "hi{Enter}");

    act(() => cli.handlers["ai://error"]({ payload: { sessionId: id, message: "Invalid API key · Please run /login" } }));

    expect(await screen.findByText(/Ошибка: Invalid API key/)).toBeInTheDocument();
  });
});
