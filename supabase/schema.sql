-- ============================================================================
-- ULTRON — Supabase PostgreSQL Persistent Schema
-- Paste and execute this entire file inside Supabase Dashboard -> SQL Editor.
-- All tables are scoped to `owner_id` (default 'owner' for single-user mode).
-- Row Level Security (RLS) is enabled; server-side API routes use service role.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. User Settings & Preferences
create table if not exists public.user_settings (
  owner_id text primary key default 'owner',
  owner_name text not null default 'Sir',
  language text not null default 'en-IN', -- 'en-IN' | 'en-US' | 'hi-IN' | 'auto'
  voice_id text not null default 'gPPH6SLdL8XSX6GNJ40G',
  voice_provider text not null default 'auto', -- 'elevenlabs' | 'browser' | 'auto'
  auto_speak boolean not null default true,
  wake_phrase_enabled boolean not null default false,
  wake_phrase text not null default 'hey ultron',
  sarcasm_level text not null default 'balanced', -- 'minimal' | 'balanced' | 'high'
  response_style text not null default 'concise', -- 'concise' | 'detailed'
  timezone text not null default 'Asia/Kolkata',
  laptop_control_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2. Long-Term Memory (never stores API keys or passwords)
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  category text not null check (category in ('profile', 'preference', 'project', 'fact', 'command', 'reminder', 'note')),
  title text not null,
  content text not null,
  tags text[] not null default '{}',
  importance int not null default 3 check (importance between 1 and 5),
  source text not null default 'manual', -- 'manual' | 'conversation' | 'tool'
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_memories_owner_category on public.memories (owner_id, category);
create index if not exists idx_memories_updated on public.memories (owner_id, updated_at desc);

-- 3. Conversations & Messages
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  title text not null default 'New Conversation',
  summary text,
  language text not null default 'en-IN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_owner on public.conversations (owner_id, updated_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  owner_id text not null default 'owner',
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null,
  tool_calls jsonb,
  memory_ids text[],
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation on public.messages (conversation_id, created_at asc);

-- 4. Tasks & Reminders
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  title text not null,
  description text,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  category text not null default 'general',
  due_at timestamptz,
  reminder_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_owner_status on public.tasks (owner_id, status, due_at asc);

-- 5. Pending Human-in-the-Loop Confirmations
create table if not exists public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  action_type text not null,
  summary text not null,
  payload jsonb not null,
  risk_level text not null default 'high' check (risk_level in ('medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed', 'failed')),
  result jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_pending_actions_owner_status on public.pending_actions (owner_id, status, created_at desc);

-- 6. Audit Log (tracks every executed tool and consequential decision)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  action_type text not null,
  status text not null,
  summary text not null,
  metadata jsonb,
  created_at timestamptz not null default now()
);

-- 7. Encrypted Google OAuth 2.0 Tokens (encrypted with AES-256-GCM before insert)
create table if not exists public.oauth_tokens (
  owner_id text not null default 'owner',
  provider text not null, -- 'google'
  account_email text,
  scopes text,
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  expiry_date bigint,
  updated_at timestamptz not null default now(),
  primary key (owner_id, provider)
);

-- 8. Meeting Notes (linked to Google Calendar / Meet events)
create table if not exists public.meeting_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  event_id text,
  title text not null,
  meet_link text,
  scheduled_at timestamptz,
  prep_notes text,
  transcript text,
  summary text,
  action_items text[] not null default '{}',
  consent_confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security on every table.
-- Server routes authenticate the owner and access via SUPABASE_SERVICE_ROLE_KEY.
alter table public.user_settings enable row level security;
alter table public.memories enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.tasks enable row level security;
alter table public.pending_actions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.oauth_tokens enable row level security;
alter table public.meeting_notes enable row level security;

-- Seed default settings row if absent
insert into public.user_settings (owner_id, owner_name)
values ('owner', 'Sir')
on conflict (owner_id) do nothing;
