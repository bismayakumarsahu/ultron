import type { IntegrationStatus } from "@/lib/db/types";

export const serverEnv = {
  get ownerName() {
    return process.env.ULTRON_OWNER_NAME?.trim() || "Sir";
  },
  get ownerPassword() {
    return process.env.ULTRON_OWNER_PASSWORD?.trim() || "";
  },
  get sessionSecret() {
    return process.env.ULTRON_SESSION_SECRET?.trim() || "";
  },
  get encryptionKey() {
    return process.env.ULTRON_ENCRYPTION_KEY?.trim() || "";
  },
  get appUrl() {
    return (
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      process.env.RENDER_EXTERNAL_URL?.trim() ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
    );
  },
  get geminiApiKey() {
    return process.env.GEMINI_API_KEY?.trim() || "";
  },
  get geminiModel() {
    return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  },
  get geminiFallbackModel() {
    return process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-flash-lite-latest";
  },
  get groqApiKey() {
    return process.env.GROQ_API_KEY?.trim() || "";
  },
  get groqModel() {
    return process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
  },
  get groqFallbackModel() {
    return process.env.GROQ_FALLBACK_MODEL?.trim() || "llama-3.1-8b-instant";
  },
  get aiPrimaryProvider(): "gemini" | "groq" {
    const raw = process.env.AI_PRIMARY_PROVIDER?.trim().toLowerCase();
    return raw === "groq" ? "groq" : "gemini";
  },
  get supabaseUrl() {
    return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  },
  get supabaseServiceRoleKey() {
    return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  },
  get storageMode(): "supabase" | "local" {
    const raw = process.env.ULTRON_STORAGE_MODE?.trim().toLowerCase();
    if (raw === "local") return "local";
    if (raw === "supabase") return "supabase";
    // Auto-select supabase when configured; otherwise local only outside Vercel prod
    if (this.supabaseUrl && this.supabaseServiceRoleKey) return "supabase";
    return "local";
  },
  get elevenLabsApiKey() {
    return process.env.ELEVENLABS_API_KEY?.trim() || "";
  },
  get elevenLabsDefaultVoiceId() {
    return process.env.ELEVENLABS_DEFAULT_VOICE_ID?.trim() || "gPPH6SLdL8XSX6GNJ40G";
  },
  get elevenLabsModelId() {
    return process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2";
  },
  get googleClientId() {
    return process.env.GOOGLE_CLIENT_ID?.trim() || "";
  },
  get googleClientSecret() {
    return process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  },
  get googleRedirectUri() {
    return (
      process.env.GOOGLE_REDIRECT_URI?.trim() ||
      `${this.appUrl}/api/auth/google/callback`
    );
  },
  get youtubeApiKey() {
    return process.env.YOUTUBE_API_KEY?.trim() || "";
  },
  get alphaVantageApiKey() {
    return process.env.ALPHA_VANTAGE_API_KEY?.trim() || "";
  },
  get tavilyApiKey() {
    return process.env.TAVILY_API_KEY?.trim() || "";
  },
  get enableLaptopBridge() {
    return process.env.ENABLE_LOCAL_LAPTOP_BRIDGE?.trim().toLowerCase() === "true";
  },
  get desktopEnabled() {
    return process.env.ULTRON_DESKTOP_ENABLED?.trim().toLowerCase() !== "false";
  },
  get desktopPort() {
    const raw = Number(process.env.ULTRON_DESKTOP_PORT?.trim() || "3417");
    return Number.isInteger(raw) && raw >= 1024 && raw <= 65535 ? raw : 3417;
  },
  get picovoiceAccessKey() {
    return process.env.PICOVOICE_ACCESS_KEY?.trim() || "";
  },
  get picovoiceKeywordPath() {
    return (
      process.env.PICOVOICE_KEYWORD_PATH?.trim() ||
      "src-tauri/models/hey-ultron_windows.ppn"
    );
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
};

export function isSupabaseConfigured(): boolean {
  return Boolean(serverEnv.supabaseUrl && serverEnv.supabaseServiceRoleKey);
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(serverEnv.googleClientId && serverEnv.googleClientSecret);
}

export function buildIntegrationStatuses(googleConnectedEmail: string | null): IntegrationStatus[] {
  const supabaseOk = isSupabaseConfigured();
  const googleOAuthOk = isGoogleOAuthConfigured();
  const googleConnected = Boolean(googleConnectedEmail);

  return [
    {
      id: "gemini",
      label: "Google Gemini AI Brain",
      configured: Boolean(serverEnv.geminiApiKey),
      connected: Boolean(serverEnv.geminiApiKey),
      mode: serverEnv.geminiModel,
      detail: serverEnv.geminiApiKey
        ? `Primary model ${serverEnv.geminiModel} (fallback: ${serverEnv.geminiFallbackModel})`
        : "Missing GEMINI_API_KEY in .env.local",
      requiredEnv: ["GEMINI_API_KEY"],
    },
    {
      id: "groq",
      label: "Groq AI Brain (Fallback / Fast Provider)",
      configured: Boolean(serverEnv.groqApiKey),
      connected: Boolean(serverEnv.groqApiKey),
      mode: serverEnv.groqApiKey ? serverEnv.groqModel : "unconfigured",
      detail: serverEnv.groqApiKey
        ? `Model ${serverEnv.groqModel} (fallback: ${serverEnv.groqFallbackModel})${serverEnv.aiPrimaryProvider === "groq" ? " — active primary" : " — active fallback"}`
        : "Optional: add GROQ_API_KEY for fast Llama models & multi-provider failover",
      requiredEnv: ["GROQ_API_KEY"],
    },
    {
      id: "elevenlabs",
      label: "ElevenLabs Voice Engine",
      configured: Boolean(serverEnv.elevenLabsApiKey),
      connected: Boolean(serverEnv.elevenLabsApiKey),
      mode: serverEnv.elevenLabsApiKey ? serverEnv.elevenLabsModelId : "browser-fallback",
      detail: serverEnv.elevenLabsApiKey
        ? `Multilingual TTS active (${serverEnv.elevenLabsModelId})`
        : "Not configured — using browser speech synthesis fallback",
      requiredEnv: ["ELEVENLABS_API_KEY"],
    },
    {
      id: "database",
      label: "Persistent Memory DB",
      configured: supabaseOk || serverEnv.storageMode === "local",
      connected: supabaseOk || serverEnv.storageMode === "local",
      mode: supabaseOk && serverEnv.storageMode === "supabase" ? "supabase-postgres" : "local-json-dev",
      detail:
        supabaseOk && serverEnv.storageMode === "supabase"
          ? "Connected to Supabase PostgreSQL"
          : "Local dev mode (./data/local-store.json). Add Supabase keys for cloud/Vercel persistence.",
      requiredEnv: ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
    },
    {
      id: "google",
      label: "Google Workspace (Calendar, Gmail, Meet)",
      configured: googleOAuthOk,
      connected: googleConnected,
      mode: googleConnected ? "oauth2" : "disconnected",
      detail: googleConnected
        ? `Authorized as ${googleConnectedEmail}`
        : googleOAuthOk
          ? "OAuth configured — click Connect Google Account in Settings"
          : "Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
      requiredEnv: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"],
    },
    {
      id: "youtube",
      label: "YouTube Data API",
      configured: Boolean(serverEnv.youtubeApiKey) || googleOAuthOk,
      connected: Boolean(serverEnv.youtubeApiKey) || googleConnected,
      mode: googleConnected ? "oauth2+api" : serverEnv.youtubeApiKey ? "api-key" : "unconfigured",
      detail: googleConnected
        ? "Full authorized YouTube channel & search access"
        : serverEnv.youtubeApiKey
          ? "Public YouTube search & channel stats via API key"
          : "Add YOUTUBE_API_KEY or connect Google OAuth",
      requiredEnv: ["YOUTUBE_API_KEY"],
    },
    {
      id: "stocks",
      label: "Stock Market Data",
      configured: true,
      connected: true,
      mode: serverEnv.alphaVantageApiKey ? "yahoo+alphavantage" : "yahoo-finance",
      detail: serverEnv.alphaVantageApiKey
        ? "Live quotes/charts via Yahoo Finance + fundamentals via Alpha Vantage"
        : "Live quotes & historical charts via Yahoo Finance (add ALPHA_VANTAGE_API_KEY for extra fundamentals)",
      requiredEnv: [],
    },
    {
      id: "news",
      label: "Web Search & Tech News",
      configured: true,
      connected: true,
      mode: serverEnv.tavilyApiKey ? "tavily+rss" : "live-rss",
      detail: serverEnv.tavilyApiKey
        ? "Live web search (Tavily) + real tech RSS feeds"
        : "Real-time RSS feeds (Hacker News, TechCrunch, The Verge). Add TAVILY_API_KEY for full web search.",
      requiredEnv: [],
    },
    {
      id: "laptop",
      label: "Allowlisted Laptop Bridge",
      configured: serverEnv.enableLaptopBridge,
      connected: serverEnv.enableLaptopBridge,
      mode: serverEnv.enableLaptopBridge ? "allowlist-only" : "disabled",
      detail: serverEnv.enableLaptopBridge
        ? "Strictly allowlisted local actions enabled (no arbitrary shell commands)"
        : "Disabled for safety. Set ENABLE_LOCAL_LAPTOP_BRIDGE=true on local Windows only.",
      requiredEnv: ["ENABLE_LOCAL_LAPTOP_BRIDGE"],
    },
    {
      id: "picovoice",
      label: "Picovoice Wake Word ('Hey Ultron')",
      configured: Boolean(serverEnv.picovoiceAccessKey),
      connected: Boolean(serverEnv.picovoiceAccessKey),
      mode: serverEnv.picovoiceAccessKey ? "porcupine-local" : "unconfigured",
      detail: serverEnv.picovoiceAccessKey
        ? `Access key configured server-side (model: ${serverEnv.picovoiceKeywordPath})`
        : "Add PICOVOICE_ACCESS_KEY and a Windows .ppn model for local wake-word detection",
      requiredEnv: ["PICOVOICE_ACCESS_KEY"],
    },
  ];
}
