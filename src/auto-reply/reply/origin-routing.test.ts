import { describe, expect, it } from "vitest";
import {
  resolveOriginAccountId,
  resolveOriginMessageProvider,
  resolveOriginMessageTo,
} from "./origin-routing.js";

describe("origin-routing helpers", () => {
  it("prefers originating channel over provider for message provider", () => {
    const provider = resolveOriginMessageProvider({
      originatingChannel: "Telegram",
      provider: "heartbeat",
    });

    expect(provider).toBe("telegram");
  });

  it("falls back to provider when originating channel is missing", () => {
    const provider = resolveOriginMessageProvider({
      provider: "  Slack  ",
    });

    expect(provider).toBe("slack");
  });

  it("prefers originating destination over fallback destination", () => {
    const to = resolveOriginMessageTo({
      originatingTo: "channel:C1",
      to: "channel:C2",
    });

    expect(to).toBe("channel:C1");
  });

  it("prefers originating account over fallback account", () => {
    const accountId = resolveOriginAccountId({
      originatingAccountId: "work",
      accountId: "personal",
    });

    expect(accountId).toBe("work");
  });

  it("falls back to lastChannel when provider is a heartbeat synthetic value", () => {
    const provider = resolveOriginMessageProvider({
      lastChannel: "whatsapp",
      provider: "heartbeat",
    });

    expect(provider).toBe("whatsapp");
  });

  it("falls back to lastChannel when provider is a cron-event synthetic value", () => {
    const provider = resolveOriginMessageProvider({
      lastChannel: "telegram",
      provider: "cron-event",
    });

    expect(provider).toBe("telegram");
  });

  it("falls back to lastChannel when provider is exec-event synthetic value", () => {
    const provider = resolveOriginMessageProvider({
      lastChannel: "discord",
      provider: "exec-event",
    });

    expect(provider).toBe("discord");
  });

  it("filters out internal originatingChannel values and falls back to lastChannel", () => {
    const provider = resolveOriginMessageProvider({
      originatingChannel: "heartbeat" as never,
      lastChannel: "slack",
      provider: "heartbeat",
    });

    expect(provider).toBe("slack");
  });

  it("uses provider as final fallback when lastChannel is absent during heartbeat", () => {
    const provider = resolveOriginMessageProvider({
      provider: "heartbeat",
    });

    // No lastChannel → falls through to provider unchanged
    expect(provider).toBe("heartbeat");
  });

  it("prefers originatingChannel over lastChannel when both are set and originating is real", () => {
    const provider = resolveOriginMessageProvider({
      originatingChannel: "Telegram",
      lastChannel: "slack",
      provider: "whatsapp",
    });

    expect(provider).toBe("telegram");
  });

  it("skips internal lastChannel and falls back to provider", () => {
    // lastChannel should only ever be a real channel, but guard anyway
    const provider = resolveOriginMessageProvider({
      lastChannel: "heartbeat",
      provider: "slack",
    });

    expect(provider).toBe("slack");
  });
});
