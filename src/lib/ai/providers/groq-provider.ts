import { serverEnv } from "../../utils/env";
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  AiMessage,
  AiProvider,
  AiToolCall,
} from "./types";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

interface GroqMessagePayload {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
  name?: string;
}

function toGroqMessages(systemInstruction: string, messages: AiMessage[]): GroqMessagePayload[] {
  const out: GroqMessagePayload[] = [{ role: "system", content: systemInstruction }];
  let callCounter = 0;

  for (const msg of messages) {
    if (msg.role === "assistant" && msg.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: msg.content ?? null,
        tool_calls: msg.toolCalls.map((tc) => ({
          id: tc.id || `call_${++callCounter}`,
          type: "function",
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.args ?? {}),
          },
        })),
      });
      continue;
    }

    if (msg.role === "tool" && msg.toolResponses?.length) {
      for (const tr of msg.toolResponses) {
        out.push({
          role: "tool",
          tool_call_id: tr.id || `call_${callCounter}`,
          name: tr.name,
          content: JSON.stringify(tr.response ?? {}),
        });
      }
      continue;
    }

    out.push({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: msg.content ?? "",
    });
  }

  return out;
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export class GroqProvider implements AiProvider {
  readonly name = "groq" as const;

  isConfigured(): boolean {
    return Boolean(serverEnv.groqApiKey);
  }

  getPrimaryModel(): string {
    return serverEnv.groqModel;
  }

  getFallbackModel(): string {
    return serverEnv.groqFallbackModel;
  }

  async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const apiKey = serverEnv.groqApiKey;
    if (!apiKey) {
      throw new Error("GROQ_API_KEY is not configured.");
    }

    const model = request.model || this.getPrimaryModel();
    const timeoutMs = request.timeoutMs ?? 25_000;
    const start = Date.now();

    const body: Record<string, unknown> = {
      model,
      messages: toGroqMessages(request.systemInstruction, request.messages),
      temperature: request.temperature ?? 0.65,
    };

    if (request.maxTokens) body.max_tokens = request.maxTokens;
    if (request.jsonMode) body.response_format = { type: "json_object" };
    if (request.tools?.length) {
      body.tools = request.tools.map((tool) => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      }));
      body.tool_choice = "auto";
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(GROQ_CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Groq API error (${res.status}): ${errText.slice(0, 240)}`);
      }

      const data = (await res.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id?: string;
              function?: { name?: string; arguments?: string };
            }>;
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const message = data.choices?.[0]?.message;
      const toolCalls: AiToolCall[] = (message?.tool_calls ?? []).map((tc) => ({
        id: tc.id,
        name: tc.function?.name ?? "unknown",
        args: safeParseJsonObject(tc.function?.arguments ?? "{}"),
      }));

      const promptTokens = Number(data.usage?.prompt_tokens ?? 0);
      const completionTokens = Number(data.usage?.completion_tokens ?? 0);
      const totalTokens = Number(data.usage?.total_tokens ?? promptTokens + completionTokens);

      return {
        provider: "groq",
        model,
        text: (message?.content ?? "").trim(),
        toolCalls,
        usage: { promptTokens, completionTokens, totalTokens },
        latencyMs: Date.now() - start,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
