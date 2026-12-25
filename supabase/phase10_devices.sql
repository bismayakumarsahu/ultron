-- ============================================================================
-- ULTRON PHASE 10 — Multi-Device, Sync, Call Assistant & Transfer Schema
-- Safe to run on top of existing supabase/schema.sql (uses IF NOT EXISTS).
-- All tables enable RLS; server-side API routes access via service role.
-- ============================================================================

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  name text not null,
  platform text not null check (platform in ('android', 'windows', 'web')),
  model text,
  capabilities text[] not null default '{}',
  status text not null default 'online' check (status in ('online', 'offline', 'revoked')),
  token_version int not null default 1,
  last_seen_at timestamptz not null default now(),
  telemetry jsonb,
  paired_at timestamptz not null default now(),
  revoked_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_devices_owner_status on public.devices (owner_id, status, last_seen_at desc);

create table if not exists public.device_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  code text not null unique,
  device_name text,
  platform text not null check (platform in ('android', 'windows', 'web')),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_device_id uuid references public.devices(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_pairing_codes_owner on public.device_pairing_codes (owner_id, expires_at desc);

create table if not exists public.device_commands (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  source_device_id uuid references public.devices(id) on delete set null,
  target_device_id uuid not null references public.devices(id) on delete cascade,
  action_type text not null,
  permission_level int not null check (permission_level between 1 and 4),
  summary text not null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  status text not null default 'queued' check (
    status in (
      'queued',
      'confirmation_required',
      'dispatched',
      'executing',
      'completed',
      'failed',
      'rejected',
      'blocked',
      'expired'
    )
  ),
  pending_action_id uuid references public.pending_actions(id) on delete set null,
  result jsonb,
  error text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (owner_id, idempotency_key)
);

create index if not exists idx_device_commands_target_status
  on public.device_commands (target_device_id, status, created_at asc);

create table if not exists public.device_notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  source_device_id uuid references public.devices(id) on delete set null,
  app_name text,
  title text not null,
  body text not null,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  read boolean not null default false,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_device_notifications_owner
  on public.device_notifications (owner_id, created_at desc);

create table if not exists public.call_events (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  device_id uuid references public.devices(id) on delete set null,
  caller_number text not null,
  caller_name text,
  call_type text not null check (call_type in ('missed', 'screened', 'voicemail', 'rejected')),
  greeting_played boolean not null default false,
  voicemail_transcript text,
  voicemail_audio_url text,
  source text not null default 'call_screening' check (
    source in ('call_screening', 'carrier_voicemail', 'cloud_webhook', 'manual')
  ),
  consent_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_call_events_owner on public.call_events (owner_id, created_at desc);

create table if not exists public.file_transfers (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default 'owner',
  source_device_id uuid references public.devices(id) on delete set null,
  target_device_id uuid references public.devices(id) on delete set null,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  direction text not null check (direction in ('android_to_windows', 'windows_to_android', 'cloud_upload')),
  status text not null default 'pending' check (status in ('pending', 'ready', 'downloaded', 'expired', 'failed')),
  storage_path text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_file_transfers_owner on public.file_transfers (owner_id, created_at desc);

alter table public.devices enable row level security;
alter table public.device_pairing_codes enable row level security;
alter table public.device_commands enable row level security;
alter table public.device_notifications enable row level security;
alter table public.call_events enable row level security;
alter table public.file_transfers enable row level security;
