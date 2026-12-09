// AI-провайдеры: запрос, разбор потока, стриминг (docs/TESTING.md, F-AI-*). Сеть не нужна — fetch подменён
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnthropicProvider, ClaudeCliProvider, getProvider, OllamaProvider, OpenAiProvider, streamCompletion, type ChatMessage } from "./aiProviders";

const MESSAGES: ChatMessage[] = [
  { role: "system", content: "be brief" },
  { role: "user", content: "hi" },
];

afterEach(() => vi.unstubAllGlobals());

/** Ответ с телом из кусков байтов — как приходит поток по сети */
function streamResponse(chunks: Uint8Array[], status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((c) => controller.enqueue(c));

      controller.close();
    },
  });

  return new Response(body, { status });
}

const bytes = (s: string) => new TextEncoder().encode(s);

describe("запрос к провайдеру", () => {
  // F-AI-01
  it("OpenAI: ключ — только в Authorization, поток включён, system — среди сообщений", () => {
    const [url, init] = OpenAiProvider.buildFetchParams!(MESSAGES, "gpt-4o", "sk-KEY");

    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init.headers).toMatchObject({ Authorization: "Bearer sk-KEY" });
    expect(JSON.parse(String(init.body))).toEqual({ model: "gpt-4o", messages: MESSAGES, stream: true });
  });

  it("Anthropic: ключ — в x-api-key, system — отдельным полем, не среди сообщений", () => {
    const [url, init] = AnthropicProvider.buildFetchParams!(MESSAGES, "claude-sonnet-4-6", "sk-ant");

    const body = JSON.parse(String(init.body));

    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers).toMatchObject({ "x-api-key": "sk-ant", "anthropic-version": "2023-06-01" });
    expect(init.headers).not.toHaveProperty("Authorization");
    expect(body).toMatchObject({ system: "be brief", stream: true, messages: [{ role: "user", content: "hi" }] });

    const [, noSystem] = AnthropicProvider.buildFetchParams!([MESSAGES[1]], "m", "k");

    expect(JSON.parse(String(noSystem.body))).not.toHaveProperty("system");
  });

  it("Ollama: локальный адрес, ключ никуда не уходит", () => {
    const [url, init] = OllamaProvider.buildFetchParams!(MESSAGES, "llama3", "unused-key");

    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect(JSON.stringify(init)).not.toContain("unused-key");
  });
});

describe("разбор строк потока", () => {
  // F-AI-02
  it("OpenAI и Ollama: delta.content; [DONE], битый JSON и не data: — ничего", () => {
    expect(OpenAiProvider.parseChunk!('data: {"choices":[{"delta":{"content":"При"}}]}')).toBe("При");
    expect(OllamaProvider.parseChunk!('data: {"choices":[{"delta":{"content":"x"}}]}')).toBe("x");

    for (const line of ["data: [DONE]", "data: {broken", ": keep-alive", "event: ping", 'data: {"choices":[{"delta":{}}]}']) {
      expect(OpenAiProvider.parseChunk!(line)).toBeNull();
    }
  });

  it("Anthropic: только text_delta из content_block_delta", () => {
    expect(AnthropicProvider.parseChunk!('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"ok"}}')).toBe("ok");

    expect(AnthropicProvider.parseChunk!('data: {"type":"content_block_delta","delta":{"type":"input_json_delta","partial_json":"{"}}')).toBeNull();
    expect(AnthropicProvider.parseChunk!('data: {"type":"message_start","message":{}}')).toBeNull();
  });
});

describe("streamCompletion", () => {
  // F-AI-03
  it("строки и UTF-8, разрезанные между кусками, собираются; пустые строки пропускаются", async () => {
    const line = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n`;

    const whole = bytes(line("Привет") + "\n" + line(", мир") + "data: [DONE]\n");

    const cut = whole.indexOf(bytes("и")[1]); // посреди буквы «и»

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamResponse([whole.slice(0, cut), whole.slice(cut, cut + 7), whole.slice(cut + 7)])));

    const chunks: string[] = [];

    await streamCompletion({ provider: OpenAiProvider, messages: MESSAGES, model: "m", apiKey: "k", onChunk: (t) => chunks.push(t) });

    expect(chunks).toEqual(["Привет", ", мир"]);
  });

  it("ошибка API — с кодом и телом ответа", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"error":"invalid x-api-key"}', { status: 401 })));

    await expect(streamCompletion({ provider: AnthropicProvider, messages: MESSAGES, model: "m", apiKey: "bad", onChunk: () => {} })).rejects.toThrow(
      'API error 401: {"error":"invalid x-api-key"}'
    );
  });

  it("отмена передаётся в fetch", async () => {
    const fetch = vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"));

    vi.stubGlobal("fetch", fetch);

    const controller = new AbortController();

    controller.abort();

    await expect(
      streamCompletion({ provider: OpenAiProvider, messages: MESSAGES, model: "m", apiKey: "k", onChunk: () => {}, signal: controller.signal })
    ).rejects.toThrow("aborted");

    expect(fetch.mock.calls[0][1].signal).toBe(controller.signal);
  });

  // F-AI-04
  it("Claude CLI не работает через HTTP — понятная ошибка; неизвестный провайдер — OpenAI", async () => {
    await expect(streamCompletion({ provider: ClaudeCliProvider, messages: [], model: "m", apiKey: "", onChunk: () => {} })).rejects.toThrow(
      "не работает через HTTP"
    );

    expect(getProvider("anthropic")).toBe(AnthropicProvider);
    expect(getProvider("gemini")).toBe(OpenAiProvider);
  });
});
