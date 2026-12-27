export type AiProviderName = "gemini" | "groq";

export interface AiToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface AiToolResponse {
  id?: string;
  name: string;
  response: Record<string, unknown>;
}

export interface AiMessage {
  role: "user" | "assistant" | "tool";
  content?: string;
  toolCalls?: AiToolCall[];
  toolResponses?: AiToolResponse[];
  /** Optional provider-native parts for lossless multi-turn tool replay (e.g. Gemini) */
  rawParts?: unknown;
}

export interface AiToolSchema {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface AiUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AiGenerateRequest {
  systemInstruction: string;
  messages: AiMessage[];
  tools?: AiToolSchema[];
  temperature?: number;
  maxTokens?: number;
  model?: string;
  timeoutMs?: number;
  jsonMode?: boolean;
}

export interface AiGenerateResponse {
  provider: AiProviderName;
  model: string;
  text: string;
  toolCalls: AiToolCall[];
  rawParts?: unknown;
  usage: AiUsage;
  latencyMs: number;
}

export interface AiUsageRecord {
  provider: AiProviderName;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  ok: boolean;
  error?: string;
  timestamp: string;
}

export interface AiProviderStatus {
  provider: AiProviderName;
  configured: boolean;
  primaryModel: string;
  fallbackModel: string;
}

export interface AiProvider {
  readonly name: AiProviderName;
  isConfigured(): boolean;
  getPrimaryModel(): string;
  getFallbackModel(): string;
  generate(request: AiGenerateRequest): Promise<AiGenerateResponse>;
}
