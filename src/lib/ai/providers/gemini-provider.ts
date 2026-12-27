import { Type, type Content, type FunctionDeclaration, type Schema } from "@google/genai";
import { getGeminiClient } from "../gemini";
import { serverEnv } from "../../utils/env";
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  AiMessage,
  AiProvider,
  AiToolSchema,
} from "./types";

function mapJsonSchemaType(raw: unknown): Type {
  switch (String(raw ?? "").toLowerCase()) {
    case "string":
      return Type.STRING;
    case "number":
      return Type.NUMBER;
    case "integer":
      return Type.INTEGER;
    case "boolean":
      return Type.BOOLEAN;
    case "array":
      return Type.ARRAY;
    case "object":
    default:
      return Type.OBJECT;
  }
}

function toGeminiSchema(node: Record<string, unknown>): Schema {
  const schema: Schema = {
    type: mapJsonSchemaType(node.type),
  };
  if (typeof node.description === "string") schema.description = node.description;
  if (Array.isArray(node.enum)) schema.enum = node.enum.map(String);
  if (node.items && typeof node.items === "object") {
    schema.items = toGeminiSchema(node.items as Record<string, unknown>);
  }
  if (node.properties && typeof node.properties === "object") {
    const props: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(node.properties as Record<string, unknown>)) {
      if (v && typeof v === "object") {
        props[k] = toGeminiSchema(v as Record<string, unknown>);
      }
    }
    schema.properties = props;
  }
  if (Array.isArray(node.required)) {
    schema.required = node.required.map(String);
  }
  return schema;
}

function toGeminiDeclarations(tools?: AiToolSchema[]): FunctionDeclaration[] | undefined {
  if (!tools?.length) return undefined;
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: toGeminiSchema(tool.parameters as unknown as Record<string, unknown>),
  }));
}

function toGeminiContents(messages: AiMessage[]): Content[] {
  const contents: Content[] = [];
  for (const msg of messages) {
    if (msg.role === "assistant" && Array.isArray(msg.rawParts) && msg.rawParts.length > 0) {
      contents.push({ role: "model", parts: msg.rawParts as Content["parts"] });
      continue;
    }
    if (msg.role === "tool" && msg.toolResponses?.length) {
      contents.push({
        role: "user",
        parts: msg.toolResponses.map((tr) => ({
          functionResponse: {
            name: tr.name,
            response: tr.response,
          },
        })),
      });
      continue;
    }
    if (msg.role === "assistant" && msg.toolCalls?.length) {
      contents.push({
        role: "model",
        parts: msg.toolCalls.map((tc) => ({
          functionCall: {
            name: tc.name,
            args: tc.args,
          },
        })),
      });
      continue;
    }
    contents.push({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content ?? "" }],
    });
  }
  return contents;
}

export class GeminiProvider implements AiProvider {
  readonly name = "gemini" as const;

  isConfigured(): boolean {
    return Boolean(serverEnv.geminiApiKey);
  }

  getPrimaryModel(): string {
    return serverEnv.geminiModel;
  }

  getFallbackModel(): string {
    return serverEnv.geminiFallbackModel;
  }

  async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const client = getGeminiClient();
    if (!client) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const model = request.model || this.getPrimaryModel();
    const start = Date.now();
    const declarations = toGeminiDeclarations(request.tools);

    const response = await client.models.generateContent({
      model,
      contents: toGeminiContents(request.messages),
      config: {
        systemInstruction: request.systemInstruction,
        temperature: request.temperature ?? 0.65,
        maxOutputTokens: request.maxTokens,
        responseMimeType: request.jsonMode ? "application/json" : undefined,
        tools: declarations ? [{ functionDeclarations: declarations }] : undefined,
      },
    });

    const calls = (response.functionCalls ?? []).map((call) => ({
      name: call.name ?? "unknown",
      args: (call.args ?? {}) as Record<string, unknown>,
    }));

    const usageMeta = response.usageMetadata;
    const promptTokens = Number(usageMeta?.promptTokenCount ?? 0);
    const completionTokens = Number(usageMeta?.candidatesTokenCount ?? 0);

    return {
      provider: "gemini",
      model,
      text: response.text?.trim() ?? "",
      toolCalls: calls,
      rawParts: response.candidates?.[0]?.content?.parts,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
      latencyMs: Date.now() - start,
    };
  }
}
