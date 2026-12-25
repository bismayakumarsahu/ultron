# ULTRON — Advanced Personal AI Assistant

A real, production-ready, voice-first personal AI operating system inspired by Marvel's Ultron, built with **Next.js 15, TypeScript, Tailwind CSS v4, Google Gemini API, ElevenLabs TTS, Supabase PostgreSQL, Google OAuth 2.0 (Calendar, Gmail, Meet, YouTube), live Yahoo Finance market data, and live Tech RSS/Tavily search**.

---

## Features Built
- **AI Brain (Google Gemini API)** — Natural English/Hindi conversation, long-term memory recall, multi-step tool calling, conversation summarization, and automatic fallback model.
- **Voice System (ElevenLabs + Web Speech API)** — `"Hey Ultron"` wake phrase, live microphone input, realistic multilingual TTS with browser fallback, interruptible speech, voice selector, and reactive waveform.
- **Long-Term Memory Vault** — Persistent CRUD database (Supabase PostgreSQL primary + explicit local-dev JSON store), relevance ranking, and a **secret sanitizer** that blocks API keys, passwords, JWTs, and card numbers.
- **Human-in-the-Loop Safety Gate** — Sending emails, creating/deleting Calendar events, and locking the workstation always queue a **Pending Confirmation** for explicit Approve/Reject.
- **Google Workspace OAuth 2.0** — Encrypted tokens (AES-256-GCM) powering Google Calendar, Gmail (read, AI brief, draft, confirm-send), Google Meet links + consented transcript summaries, and YouTube Data API.
- **Stock Research** — Real live quotes, interactive price charts (`Recharts`), Alpha Vantage fundamentals support, and AI research briefs (*never executes trades*).
- **Allowlisted Laptop Controls** — Opt-in (`ENABLE_LOCAL_LAPTOP_BRIDGE=true`) strict allowlist for Windows (CPU/RAM status, Notepad, Calculator, VS Code, File Explorer, Settings, confirm-gated lock screen). Never runs arbitrary shell commands.
- **Futuristic PWA HUD** — Dark navy/black glassmorphism, orange & electric blue accents, animated reactive ULTRON AI core, responsive mobile & desktop layouts, and installable PWA manifest + service worker.

---

## Beginner Setup Guide (Windows PowerShell)

### Step 1: Open the project folder
```powershell
cd "C:\Users\BISMAYA KUMAR SAHU\.gemini\antigravity\scratch\ultron"
```

### Step 2: Install dependencies (already installed if run here)
```powershell
npm install --legacy-peer-deps
```

### Step 3: Create your `.env.local` file
```powershell
Copy-Item .env.example .env.local
```
Generate two strong random secrets for JWT sessions and OAuth token encryption:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Paste those into `ULTRON_SESSION_SECRET` and `ULTRON_ENCRYPTION_KEY` in `.env.local`.

### Step 4: Add your API keys to `.env.local`
1. **Google Gemini API (Required for AI reasoning)**: https://aistudio.google.com/apikey -> set `GEMINI_API_KEY`.
2. **Owner Login Password**: Set `ULTRON_OWNER_PASSWORD` to a strong passcode.
3. **ElevenLabs Voice (Optional — browser voice works as fallback)**: https://elevenlabs.io -> set `ELEVENLABS_API_KEY`.
4. **Supabase PostgreSQL (Recommended for persistent cloud/Vercel DB)**:
   - Create a free project at https://supabase.com
   - Open **SQL Editor**, paste the entire `supabase/schema.sql`, and click **Run**.
   - Copy **Project URL** -> `NEXT_PUBLIC_SUPABASE_URL` and **Service Role Key** -> `SUPABASE_SERVICE_ROLE_KEY`.
   - Set `ULTRON_STORAGE_MODE="supabase"`.
5. **Google OAuth 2.0 (Calendar, Gmail, Meet, YouTube)**:
   - Open https://console.cloud.google.com
   - Create a project and enable: **Google Calendar API**, **Gmail API**, **YouTube Data API v3**.
   - Configure **OAuth consent screen** (External -> add your Gmail as a Test User).
   - Create **OAuth 2.0 Client ID (Web application)** with Authorized redirect URI:
     - Local: `http://localhost:3000/api/auth/google/callback`
     - Production: `https://YOUR-DOMAIN.vercel.app/api/auth/google/callback`
   - Paste `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` into `.env.local`.
   - Optional: add `YOUTUBE_API_KEY` for public video searches before signing in.
6. **Optional extras**: `ALPHA_VANTAGE_API_KEY` (extra stock fundamentals), `TAVILY_API_KEY` (full web search beyond live tech RSS).

### Step 5: Run ULTRON locally
```powershell
npm run dev
```
Open http://localhost:3000 in **Chrome or Edge** (best microphone/voice support). Sign in with `ULTRON_OWNER_PASSWORD`, then open **System Settings** to inspect live module statuses and click **Connect Google Account**.

### Step 6: Run verification scripts
```powershell
npm run typecheck
npm run test:unit
npm run build
```
With the server running in another terminal:
```powershell
npm run test:integrations
```

### Step 7: Install as Mobile / Desktop App (PWA)
- On **Chrome / Edge (Desktop)**: Click the **Install** icon in the address bar.
- On **Android / iOS**: Open your deployed HTTPS URL -> Menu -> **Add to Home Screen**.

### Step 8: Deploy to Vercel
1. Push this folder to a **private GitHub repository** (`.gitignore` already blocks `.env.local` and `data/`).
2. Import the repo in https://vercel.com.
3. Add all environment variables from `.env.local` in **Vercel -> Project Settings -> Environment Variables**, setting:
   - `ULTRON_STORAGE_MODE="supabase"`
   - `NEXT_PUBLIC_APP_URL="https://YOUR-DOMAIN.vercel.app"`
   - `GOOGLE_REDIRECT_URI="https://YOUR-DOMAIN.vercel.app/api/auth/google/callback"`
   - `ENABLE_LOCAL_LAPTOP_BRIDGE="false"`
4. Add the production redirect URI to Google Cloud Console OAuth credentials.
5. Deploy!

---

## Security Notice
- Never commit `.env.local` or `data/local-store.json`.
- All external API keys remain strictly server-side inside Next.js API Route Handlers.
- Google OAuth tokens are encrypted with AES-256-GCM before being stored.
- ULTRON refuses to execute arbitrary shell commands and never executes financial trades.
