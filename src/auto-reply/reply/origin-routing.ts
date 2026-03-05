import type { OriginatingChannelType } from "../templating.js";

/**
 * Internal/synthetic provider values injected during heartbeat and cron turns.
 * These should not be used as `messageProvider` in system prompts because they
 * would cause the system prompt to differ between heartbeat and normal turns,
 * breaking Anthropic prompt cache prefix stability.
 */
const INTERNAL_PROVIDER_VALUES = new Set(["heartbeat", "cron-event", "exec-event"]);

function normalizeProviderValue(value?: string): string | undefined {
  const normalized = value?.trim().toLowerCase();
  return normalized || undefined;
}

function isInternalProvider(value: string): boolean {
  return INTERNAL_PROVIDER_VALUES.has(value);
}

/**
 * Resolve the message provider for system prompt context using a three-step priority chain:
 *
 * 1. `originatingChannel` — explicit reply routing (e.g. cross-channel announce)
 * 2. `lastChannel` — session's last known real channel; survives heartbeat/cron turns
 *    so the system prompt stays stable across turn types (cache prefix stability)
 * 3. `provider` — fallback for new sessions or when no channel history exists
 *
 * Steps 1 and 2 filter out internal/synthetic values (`heartbeat`, `cron-event`,
 * `exec-event`) to prevent ephemeral turn types from polluting the system prompt.
 */
export function resolveOriginMessageProvider(params: {
  originatingChannel?: OriginatingChannelType;
  lastChannel?: string;
  provider?: string;
}): string | undefined {
  const originatingChannel = normalizeProviderValue(params.originatingChannel);
  if (originatingChannel && !isInternalProvider(originatingChannel)) {
    return originatingChannel;
  }

  const lastChannel = normalizeProviderValue(params.lastChannel);
  if (lastChannel && !isInternalProvider(lastChannel)) {
    return lastChannel;
  }

  return normalizeProviderValue(params.provider);
}

export function resolveOriginMessageTo(params: {
  originatingTo?: string;
  to?: string;
}): string | undefined {
  return params.originatingTo ?? params.to;
}

export function resolveOriginAccountId(params: {
  originatingAccountId?: string;
  accountId?: string;
}): string | undefined {
  return params.originatingAccountId ?? params.accountId;
}
