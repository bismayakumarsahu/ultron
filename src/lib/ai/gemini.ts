import { GoogleGenAI } from "@google/genai";
import { serverEnv } from "@/lib/utils/env";

let cachedClient: GoogleGenAI | null = null;
let cachedKey = "";

export function getGeminiClient(): GoogleGenAI | null {
  const key = serverEnv.geminiApiKey;
  if (!key) return null;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = new GoogleGenAI({ apiKey: key });
    cachedKey = key;
  }
  return cachedClient;
}

export async function generateWithFallback(
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  const client = getGeminiClient();
  if (!client) {
    throw new Error("GEMINI_API_KEY is not configured in .env.local.");
  }
  try {
    return await client.models.generateContent({
      ...params,
      model: params.model || serverEnv.geminiModel,
    });
  } catch (primaryErr) {
    if (serverEnv.geminiFallbackModel && serverEnv.geminiFallbackModel !== params.model) {
      return await client.models.generateContent({
        ...params,
        model: serverEnv.geminiFallbackModel,
      });
    }
    throw primaryErr;
  }
}
