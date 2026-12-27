import { buildUltronSystemPrompt } from "@/lib/ai/persona";
import { classifyIntentLocal, type TaskPlan } from "@/lib/ai/planner";
import {
  generateWithRouter,
  hasAnyConfiguredAiProvider,
} from "@/lib/ai/providers/router";
import type { AiMessage, AiToolSchema } from "@/lib/ai/providers/types";
import {
  addMessage,
  createConversation,
  getActiveStorageMode,
  getSettings,
  listMemories,
  listMessages,
} from "@/lib/memory/repository";
import { retrieveRelevantMemories } from "@/lib/memory/retriever";
import { getConnectedGoogleEmail } from "@/lib/integrations/google-oauth";
import { ULTRON_TOOL_DECLARATIONS } from "@/lib/tools/registry";
import { executeUltronTool } from "@/lib/tools/executor";
import type { PendingAction, ToolTrace } from "@/lib/db/types";

export interface BrainReply {
  conversationId: string;
  reply: string;
  toolTraces: ToolTrace[];
  pendingActions: PendingAction[];
  recalledMemories: Array<{ id: string; title: string; category: string }>;
  modelUsed: string;
  providerUsed?: "gemini" | "groq" | "none";
  plan?: TaskPlan;
}

function normalizeToolDeclarations(): AiToolSchema[] {
  return ULTRON_TOOL_DECLARATIONS.map((decl) => {
    const rawParams = decl.parameters as unknown as {
      properties?: Record<string, unknown>;
      required?: string[];
    };
    return {
      name: decl.name ?? "unknown",
      description: decl.description ?? "",
      parameters: {
        type: "object",
        properties: rawParams?.properties ?? {},
        required: rawParams?.required,
      },
    };
  });
}

export async function runUltronBrain(params: {
  ownerId: string;
  message: string;
  conversationId?: string;
}): Promise<BrainReply> {
  const { ownerId, message } = params;
  const settings = await getSettings(ownerId);
  const allMemories = await listMemories(ownerId);
  const recalled = retrieveRelevantMemories(allMemories, message, 8);
  const googleEmail = await getConnectedGoogleEmail(ownerId);
  const storageMode = getActiveStorageMode();
  const plan = classifyIntentLocal(message);

  let conversationId = params.conversationId;
  if (!conversationId) {
    const convo = await createConversation(ownerId, message.slice(0, 60), settings.language);
    conversationId = convo.id;
  }

  const history = await listMessages(ownerId, conversationId);
  await addMessage(ownerId, {
    conversation_id: conversationId,
    role: "user",
    content: message,
    memory_ids: recalled.map((m) => m.id),
  });

  if (!hasAnyConfiguredAiProvider()) {
    const honestMsg =
      `I am online, ${settings.owner_name}, though no AI provider is currently configured. ` +
      `Add your \`GEMINI_API_KEY\` or \`GROQ_API_KEY\` to \`.env.local\` and restart the server to enable full reasoning, tool calling, and conversation. ` +
      `In the meantime, your Tasks, Memory, Stocks, Tech News, and Settings modules remain fully operational.`;

    await addMessage(ownerId, {
      conversation_id: conversationId,
      role: "assistant",
      content: honestMsg,
      tool_calls: [],
    });

    return {
      conversationId,
      reply: honestMsg,
      toolTraces: [],
      pendingActions: [],
      recalledMemories: recalled.map((m) => ({ id: m.id, title: m.title, category: m.category })),
      modelUsed: "unconfigured",
      providerUsed: "none",
      plan,
    };
  }

  const systemInstruction = buildUltronSystemPrompt({
    settings,
    memories: recalled,
    googleConnected: Boolean(googleEmail),
    storageMode,
    nowIso: new Date().toISOString(),
  });

  const aiMessages: AiMessage[] = history.slice(-14).map((msg) => ({
    role: msg.role === "assistant" ? "assistant" : "user",
    content: msg.content,
  }));
  aiMessages.push({ role: "user", content: message });

  const toolSchemas = normalizeToolDeclarations();
  const toolTraces: ToolTrace[] = [];
  const pendingActions: PendingAction[] = [];
  let modelUsed = "unconfigured";
  let providerUsed: "gemini" | "groq" | "none" = "none";
  let finalText = "";

  for (let step = 0; step < 4; step++) {
    const response = await generateWithRouter({
      systemInstruction,
      messages: aiMessages,
      tools: toolSchemas,
      temperature: 0.65,
    });

    modelUsed = response.model;
    providerUsed = response.provider;

    if (!response.toolCalls.length) {
      finalText =
        response.text.trim() ||
        "I processed your request, though the AI model returned no text response.";
      break;
    }

    aiMessages.push({
      role: "assistant",
      content: response.text || undefined,
      toolCalls: response.toolCalls,
      rawParts: response.rawParts,
    });

    const toolResponses = [];
    for (const call of response.toolCalls) {
      const fnName = call.name || "unknown";
      const fnArgs = call.args ?? {};
      const result = await executeUltronTool(ownerId, fnName, fnArgs);

      toolTraces.push({
        name: fnName,
        args: fnArgs,
        status: result.status,
        summary: result.summary,
        pendingActionId: result.pendingAction?.id,
      });

      if (result.pendingAction) {
        pendingActions.push(result.pendingAction);
      }

      toolResponses.push({
        id: call.id,
        name: fnName,
        response: {
          ok: result.ok,
          status: result.status,
          summary: result.summary,
          data: result.data ?? null,
          error: result.error ?? null,
        },
      });
    }

    aiMessages.push({
      role: "tool",
      toolResponses,
    });
  }

  if (!finalText) {
    finalText =
      toolTraces.length > 0
        ? toolTraces.map((t) => `• ${t.summary}`).join("\n")
        : "I completed the tool step without an additional summary.";
  }

  await addMessage(ownerId, {
    conversation_id: conversationId,
    role: "assistant",
    content: finalText,
    tool_calls: toolTraces,
    memory_ids: recalled.map((m) => m.id),
  });

  return {
    conversationId,
    reply: finalText,
    toolTraces,
    pendingActions,
    recalledMemories: recalled.map((m) => ({ id: m.id, title: m.title, category: m.category })),
    modelUsed,
    providerUsed,
    plan,
  };
}
