import type { StreamFn } from "@mariozechner/pi-agent-core";
import type { Context, Model } from "@mariozechner/pi-ai";
import { createAssistantMessageEventStream } from "@mariozechner/pi-ai";
import { describe, expect, it } from "vitest";
import { applyExtraParamsToAgent } from "./extra-params.js";

type StreamPayload = {
  messages: Array<{
    role: string;
    content: unknown;
  }>;
  tools?: unknown[];
};

function runOpenRouterPayload(
  payload: StreamPayload,
  modelId: string,
  extraParams?: Record<string, unknown>,
) {
  const baseStreamFn: StreamFn = (_model, _context, options) => {
    options?.onPayload?.(payload);
    return createAssistantMessageEventStream();
  };
  const agent = { streamFn: baseStreamFn };

  // Build a minimal cfg if extraParams are given, so resolveExtraParams can find them
  const cfg = extraParams
    ? ({
        agents: {
          defaults: {
            models: {
              [`openrouter/${modelId}`]: { params: extraParams },
            },
          },
        },
      } as Parameters<typeof applyExtraParamsToAgent>[1])
    : undefined;

  applyExtraParamsToAgent(agent, cfg, "openrouter", modelId);

  const model = {
    api: "openai-completions",
    provider: "openrouter",
    id: modelId,
  } as Model<"openai-completions">;
  const context: Context = { messages: [] };

  void agent.streamFn?.(model, context, {});
}

describe("extra-params: OpenRouter Anthropic cache_control", () => {
  it("injects cache_control into system message and last message for OpenRouter Anthropic models (default/short)", () => {
    const payload = {
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Hello" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6");

    expect(payload.messages[0].content).toEqual([
      { type: "text", text: "You are a helpful assistant.", cache_control: { type: "ephemeral" } },
    ]);
    // Last message (user) also gets cache_control for conversation history caching
    expect(payload.messages[1].content).toEqual([
      { type: "text", text: "Hello", cache_control: { type: "ephemeral" } },
    ]);
  });

  it("adds cache_control to last content block when system message is already array", () => {
    const payload = {
      messages: [
        {
          role: "system",
          content: [
            { type: "text", text: "Part 1" },
            { type: "text", text: "Part 2" },
          ],
        },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6");

    const content = payload.messages[0].content as Array<Record<string, unknown>>;
    expect(content[0]).toEqual({ type: "text", text: "Part 1" });
    expect(content[1]).toEqual({
      type: "text",
      text: "Part 2",
      cache_control: { type: "ephemeral" },
    });
  });

  it("does not inject cache_control for OpenRouter non-Anthropic models", () => {
    const payload = {
      messages: [{ role: "system", content: "You are a helpful assistant." }],
    };

    runOpenRouterPayload(payload, "google/gemini-3-pro");

    expect(payload.messages[0].content).toBe("You are a helpful assistant.");
  });

  it("injects cache_control on last message for OpenRouter Anthropic models even when no system message exists", () => {
    const payload = {
      messages: [{ role: "user", content: "Hello" }],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6");

    // Last (and only) message gets cache_control
    expect(payload.messages[0].content).toEqual([
      { type: "text", text: "Hello", cache_control: { type: "ephemeral" } },
    ]);
  });

  it("injects ttl=1h for OpenRouter Anthropic models when cacheRetention is 'long'", () => {
    const payload = {
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Hello" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6", { cacheRetention: "long" });

    expect(payload.messages[0].content).toEqual([
      {
        type: "text",
        text: "You are a helpful assistant.",
        cache_control: { type: "ephemeral", ttl: "1h" },
      },
    ]);
    expect(payload.messages[1].content).toEqual([
      { type: "text", text: "Hello", cache_control: { type: "ephemeral", ttl: "1h" } },
    ]);
  });

  it("upgrades bare ephemeral blocks to ttl=1h for OpenRouter Anthropic models when cacheRetention is 'long'", () => {
    // Simulate a payload with a bare { type: "ephemeral" } on a tool result block
    const payload = {
      messages: [
        { role: "system", content: "System" },
        {
          role: "tool",
          content: [
            {
              type: "tool_result",
              tool_use_id: "toolu_01",
              content: "result text",
              cache_control: { type: "ephemeral" }, // bare, no ttl
            },
          ],
        },
        { role: "user", content: "Next" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6", { cacheRetention: "long" });

    // Tool result bare ephemeral should be upgraded to ttl=1h
    const toolContent = payload.messages[1].content as Array<Record<string, unknown>>;
    expect(toolContent[0].cache_control).toEqual({ type: "ephemeral", ttl: "1h" });

    // System message gets ttl=1h
    expect(payload.messages[0].content).toEqual([
      { type: "text", text: "System", cache_control: { type: "ephemeral", ttl: "1h" } },
    ]);

    // Last message gets ttl=1h
    expect(payload.messages[2].content).toEqual([
      { type: "text", text: "Next", cache_control: { type: "ephemeral", ttl: "1h" } },
    ]);
  });

  it("does not inject cache_control for OpenRouter Anthropic models when cacheRetention is 'none'", () => {
    const payload = {
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Hello" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6", { cacheRetention: "none" });

    expect(payload.messages[0].content).toBe("You are a helpful assistant.");
    expect(payload.messages[1].content).toBe("Hello");
  });

  it("uses bare ephemeral for OpenRouter Anthropic models when cacheRetention is 'short' (default behavior)", () => {
    const payload = {
      messages: [
        { role: "system", content: "System" },
        { role: "user", content: "Hello" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6", { cacheRetention: "short" });

    expect(payload.messages[0].content).toEqual([
      { type: "text", text: "System", cache_control: { type: "ephemeral" } },
    ]);
    expect(payload.messages[1].content).toEqual([
      { type: "text", text: "Hello", cache_control: { type: "ephemeral" } },
    ]);
  });

  it("resolves legacy cacheControlTtl='1h' as long behavior for OpenRouter Anthropic models", () => {
    const payload = {
      messages: [
        { role: "system", content: "System" },
        { role: "user", content: "Hello" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6", { cacheControlTtl: "1h" });

    expect(payload.messages[0].content).toEqual([
      { type: "text", text: "System", cache_control: { type: "ephemeral", ttl: "1h" } },
    ]);
    expect(payload.messages[1].content).toEqual([
      { type: "text", text: "Hello", cache_control: { type: "ephemeral", ttl: "1h" } },
    ]);
  });

  it("does not inject cache_control for OpenRouter non-Anthropic models even with cacheRetention='long'", () => {
    const payload = {
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Hello" },
      ],
    };

    runOpenRouterPayload(payload, "google/gemini-3-pro", { cacheRetention: "long" });

    expect(payload.messages[0].content).toBe("You are a helpful assistant.");
    expect(payload.messages[1].content).toBe("Hello");
  });

  it("injects cache_control on last tool definition for OpenRouter Anthropic models (default/short)", () => {
    const payload: StreamPayload = {
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Hello" },
      ],
      tools: [
        { name: "tool_one", description: "First tool" },
        { name: "tool_two", description: "Second tool" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6");

    const tools = payload.tools as Array<Record<string, unknown>>;
    // Only the last tool gets cache_control
    expect(tools[0].cache_control).toBeUndefined();
    expect(tools[1].cache_control).toEqual({ type: "ephemeral" });
  });

  it("injects ttl=1h on last tool definition when cacheRetention is 'long'", () => {
    const payload: StreamPayload = {
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: "Hello" },
      ],
      tools: [
        { name: "tool_one", description: "First tool" },
        { name: "tool_two", description: "Second tool" },
      ],
    };

    runOpenRouterPayload(payload, "anthropic/claude-opus-4-6", { cacheRetention: "long" });

    const tools = payload.tools as Array<Record<string, unknown>>;
    expect(tools[0].cache_control).toBeUndefined();
    expect(tools[1].cache_control).toEqual({ type: "ephemeral", ttl: "1h" });
  });
});
