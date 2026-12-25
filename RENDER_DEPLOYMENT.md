# ULTRON — Render Production Deployment Guide

Deploy the ULTRON Next.js frontend and backend API routes together as a single **Render Web Service**, backed by **Supabase PostgreSQL** (never Render's ephemeral local filesystem).

---

## 1. Prepare Supabase PostgreSQL (Required)
1. Create or open your project at https://supabase.com.
2. Open **SQL Editor** and run **both** files in order:
   1. `supabase/schema.sql`
   2. `supabase/phase10_devices.sql`
3. Go to **Project Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY`

---

## 2. Create the Render Web Service
1. Push your ULTRON repository to a **private GitHub repo** (`.gitignore` already excludes `.env.local` and `data/`).
2. Sign in to https://dashboard.render.com.
3. Click **New + → Web Service** (or **Blueprint** to auto-import `render.yaml`).
4. Connect your private GitHub repository and verify:
   - **Runtime:** Node
   - **Build Command:** `npm ci --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`

> **Important:** Do **NOT** set `NODE_ENV=production` in Render env vars (Next.js sets it automatically for `next build` and `next start`). If `NODE_ENV=production` is set during build without `--include=dev`, `npm ci` skips TypeScript and Tailwind v4 and the build fails. Also paste values **without** surrounding quotes (`"..."`).

---

## 3. Complete Environment Variable Checklist (Set in Render Dashboard)

Generate two strong random secrets locally:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | Required? | Recommended Value |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | `production` |
| `ULTRON_STORAGE_MODE` | Yes | `supabase` *(never `local` on Render)* |
| `ENABLE_LOCAL_LAPTOP_BRIDGE` | Yes | `false` *(laptop control uses `windows-agent.mjs`)* |
| `ULTRON_OWNER_NAME` | Yes | `Bismaya` |
| `ULTRON_OWNER_PASSWORD` | Yes | Strong private passcode |
| `ULTRON_SESSION_SECRET` | Yes | 64-char random hex string |
| `ULTRON_ENCRYPTION_KEY` | Yes | 64-char random hex string |
| `NEXT_PUBLIC_APP_URL` | Yes | `https://YOUR-SERVICE.onrender.com` |
| `GEMINI_API_KEY` | Yes | From Google AI Studio |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Optional | `gemini-flash-lite-latest` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Your Supabase `service_role` key |
| `ELEVENLABS_API_KEY` | Optional | From ElevenLabs dashboard |
| `ELEVENLABS_DEFAULT_VOICE_ID` | Optional | `gPPH6SLdL8XSX6GNJ40G` |
| `ELEVENLABS_MODEL_ID` | Optional | `eleven_multilingual_v2` |
| `GOOGLE_CLIENT_ID` | Optional | From Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Optional | From Google Cloud Console |
| `GOOGLE_REDIRECT_URI` | Optional | `https://YOUR-SERVICE.onrender.com/api/auth/google/callback` |
| `YOUTUBE_API_KEY` | Optional | From Google Cloud Console |
| `ALPHA_VANTAGE_API_KEY` | Optional | Extra stock fundamentals |
| `TAVILY_API_KEY` | Optional | Full web search |
| `ULTRON_CALL_WEBHOOK_SECRET` | Optional | Secret token for Twilio voicemail webhook |

> **Security:** Never put `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, or `ELEVENLABS_API_KEY` in Android, browser code, or Git.

---

## 4. Google OAuth Callback Update (If Using Google Workspace)
In **Google Cloud Console → Credentials → OAuth 2.0 Client ID**, add:
```text
https://YOUR-SERVICE.onrender.com/api/auth/google/callback
```

---

## 5. Verify Deployment
Open:
```text
https://YOUR-SERVICE.onrender.com/api/health
```
Confirm JSON returns:
- `"ok": true`
- `"storageMode": "supabase"`

---

## 6. Connect Windows Laptop & Android Phone to Render Cloud

### Windows Laptop (ASUS TUF A15)
1. Log in at `https://YOUR-SERVICE.onrender.com` → **Device Manager** → **Windows Laptop (ASUS TUF A15)** → **Generate 6-Digit Code**.
2. On your laptop in PowerShell:
   ```powershell
   cd D:\ultron
   node scripts/windows-agent.mjs --pair <6-DIGIT-CODE> --url https://YOUR-SERVICE.onrender.com --name "ASUS TUF A15"
   ```
3. Future runs:
   ```powershell
   node scripts/windows-agent.mjs
   ```
   The agent automatically reconnects and retries if your internet drops.

### Android Phone (Realme 12+)
1. Open `d:\ultron\android` in Android Studio, install the app on your Realme 12+.
2. Generate an **Android (Realme 12+)** 6-digit code in **Device Manager**.
3. Enter **Server URL:** `https://YOUR-SERVICE.onrender.com` and the 6-digit code → **Pair Device**.

*(Or use Chrome on your Realme 12+ → open `https://YOUR-SERVICE.onrender.com` → **Add to Home Screen**.)*
