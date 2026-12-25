import type { Content } from "@google/genai";
import { getGeminiClient } from "@/lib/ai/gemini";
import { buildUltronSystemPrompt } from "@/lib/ai/persona";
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
import { serverEnv } from "@/lib/utils/env";
import type { PendingAction, ToolTrace } from "@/lib/db/types";

export interface BrainReply {
  conversationId: string;
  reply: string;
  toolTraces: ToolTrace[];
  pendingActions: PendingAction[];
  recalledMemories: Array<{ id: string; title: string; category: string }>;
  modelUsed: string;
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

  const gemini = getGeminiClient();
  if (!gemini) {
    const honestMsg =
      `I am online, ${settings.owner_name}, though my Gemini neural core is currently unpowered. ` +
      `Add your \`GEMINI_API_KEY\` to \`.env.local\` and restart the server to enable full reasoning, tool calling, and conversation. ` +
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
    };
  }

  const systemInstruction = buildUltronSystemPrompt({
    settings,
    memories: recalled,
    googleConnected: Boolean(googleEmail),
    storageMode,
    nowIso: new Date().toISOString(),
  });

  const contents: Content[] = history.slice(-14).map((msg) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));
  contents.push({ role: "user", parts: [{ text: message }] });

  const toolTraces: ToolTrace[] = [];
  const pendingActions: PendingAction[] = [];
  let modelUsed = serverEnv.geminiModel;
  let finalText = "";

  const runGenerate = async (targetModel: string, currentContents: Content[]) => {
    return gemini.models.generateContent({
      model: targetModel,
      contents: currentContents,
      config: {
        systemInstruction,
        temperature: 0.65,
        tools: [{ functionDeclarations: ULTRON_TOOL_DECLARATIONS }],
      },
    });
  };

  for (let step = 0; step < 4; step++) {
    let response;
    try {
      response = await runGenerate(modelUsed, contents);
    } catch (err) {
      if (modelUsed !== serverEnv.geminiFallbackModel && serverEnv.geminiFallbackModel) {
        modelUsed = serverEnv.geminiFallbackModel;
        response = await runGenerate(modelUsed, contents);
      } else {
        throw err;
      }
    }

    const calls = response.functionCalls ?? [];
    if (!calls.length) {
      finalText = response.text?.trim() || "I processed your request, though Gemini returned no text response.";
      break;
    }

    // Add model function-call turn
    const modelParts = response.candidates?.[0]?.content?.parts ?? [];
    contents.push({ role: "model", parts: modelParts });

    const responseParts = [];
    for (const call of calls) {
      const fnName = call.name ?? "unknown";
      const fnArgs = (call.args ?? {}) as Record<string, unknown>;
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

      responseParts.push({
        functionResponse: {
          name: fnName,
          response: {
            ok: result.ok,
            status: result.status,
            summary: result.summary,
            data: result.data ?? null,
            error: result.error ?? null,
          },
        },
      });
    }

    contents.push({ role: "user", parts: responseParts });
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
  };
}
