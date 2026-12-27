import { serverEnv } from "../../utils/env";
import { GeminiProvider } from "./gemini-provider";
import { GroqProvider } from "./groq-provider";
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  AiProvider,
  AiProviderName,
  AiProviderStatus,
  AiUsageRecord,
} from "./types";

const MAX_USAGE_RECORDS = 200;
const usageHistory: AiUsageRecord[] = [];

function recordUsage(entry: AiUsageRecord): void {
  usageHistory.push(entry);
  if (usageHistory.length > MAX_USAGE_RECORDS) {
    usageHistory.splice(0, usageHistory.length - MAX_USAGE_RECORDS);
  }
}

export function getAiUsageSummary() {
  const totals = {
    requests: usageHistory.length,
    failures: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    byProvider: {
      gemini: { requests: 0, tokens: 0, failures: 0 },
      groq: { requests: 0, tokens: 0, failures: 0 },
    },
  };

  for (const r of usageHistory) {
    totals.promptTokens += r.promptTokens;
    totals.completionTokens += r.completionTokens;
    totals.totalTokens += r.totalTokens;
    totals.byProvider[r.provider].requests += 1;
    totals.byProvider[r.provider].tokens += r.totalTokens;
    if (!r.ok) {
      totals.failures += 1;
      totals.byProvider[r.provider].failures += 1;
    }
  }

  return totals;
}

export function resetAiUsageForTest(): void {
  usageHistory.length = 0;
}

export interface RouterOptions {
  providers?: AiProvider[];
  primaryProvider?: AiProviderName;
}

export function getDefaultProviders(): AiProvider[] {
  return [new GeminiProvider(), new GroqProvider()];
}

export function getAiProviderStatuses(providers = getDefaultProviders()): AiProviderStatus[] {
  return providers.map((p) => ({
    provider: p.name,
    configured: p.isConfigured(),
    primaryModel: p.getPrimaryModel(),
    fallbackModel: p.getFallbackModel(),
  }));
}

export function hasAnyConfiguredAiProvider(providers = getDefaultProviders()): boolean {
  return providers.some((p) => p.isConfigured());
}

/**
 * Routes an AI generation request across configured providers & models:
 *   1. Primary provider -> primary model
 *   2. Primary provider -> fallback model (if distinct)
 *   3. Secondary provider -> primary model
 *   4. Secondary provider -> fallback model (if distinct)
 */
export async function generateWithRouter(
  request: AiGenerateRequest,
  options: RouterOptions = {}
): Promise<AiGenerateResponse> {
  const providers = options.providers ?? getDefaultProviders();
  const preferred = options.primaryProvider ?? serverEnv.aiPrimaryProvider;

  const ordered = [
    ...providers.filter((p) => p.name === preferred && p.isConfigured()),
    ...providers.filter((p) => p.name !== preferred && p.isConfigured()),
  ];

  if (ordered.length === 0) {
    throw new Error(
      "No AI provider is configured. Add GEMINI_API_KEY or GROQ_API_KEY to .env.local."
    );
  }

  const attempts: Array<{ provider: AiProvider; model: string }> = [];
  for (const provider of ordered) {
    const primary = request.model && provider.name === preferred
      ? request.model
      : provider.getPrimaryModel();
    attempts.push({ provider, model: primary });

    const fallback = provider.getFallbackModel();
    if (fallback && fallback !== primary) {
      attempts.push({ provider, model: fallback });
    }
  }

  const errors: string[] = [];

  for (const attempt of attempts) {
    const started = Date.now();
    try {
      const response = await attempt.provider.generate({
        ...request,
        model: attempt.model,
      });

      recordUsage({
        provider: response.provider,
        model: response.model,
        promptTokens: response.usage.promptTokens,
        completionTokens: response.usage.completionTokens,
        totalTokens: response.usage.totalTokens,
        latencyMs: response.latencyMs,
        ok: true,
        timestamp: new Date().toISOString(),
      });

      return response;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${attempt.provider.name}:${attempt.model} -> ${message}`);
      recordUsage({
        provider: attempt.provider.name,
        model: attempt.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - started,
        ok: false,
        error: message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  throw new Error(`All AI providers failed: ${errors.join(" | ")}`);
}
