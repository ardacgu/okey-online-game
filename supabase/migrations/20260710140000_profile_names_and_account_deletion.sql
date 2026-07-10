-- Fixed unique player names and safe account deletion/anonymization.
--
-- This migration does not hard-delete gameplay history. Deleted accounts are
-- anonymized and blocked at the server identity boundary so old rooms, games,
-- and audit logs remain referentially safe.

alter table public.profiles
  add column if not exists display_name_normalized text,
  add column if not exists display_name_locked boolean not null default false,
  add column if not exists account_deleted_at timestamptz,
  add column if not exists account_deleted_by uuid references public.profiles(user_id) on delete set null,
  add column if not exists account_deletion_reason text;

-- Lock only existing names that already satisfy the new compact rule and are
-- unique case-insensitively. This avoids breaking local projects that may have
-- older duplicate or spaced display names.
with valid_candidates as (
  select
    profile.user_id,
    lower(profile.display_name) as normalized_name,
    count(*) over (partition by lower(profile.display_name)) as duplicate_count
  from public.profiles as profile
  where profile.account_deleted_at is null
    and profile.display_name ~ '^[A-Za-z0-9]{3,16}$'
)
update public.profiles as profile
set display_name_normalized = candidate.normalized_name,
    display_name_locked = true,
    updated_at = timezone('utc', now())
from valid_candidates as candidate
where profile.user_id = candidate.user_id
  and candidate.duplicate_count = 1
  and profile.display_name_locked = false;

create unique index if not exists profiles_display_name_normalized_active_unique
  on public.profiles(display_name_normalized)
  where display_name_normalized is not null
    and account_deleted_at is null;

create table if not exists public.account_deletion_audit (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid references public.profiles(user_id) on delete restrict,
  target_user_id uuid not null references public.profiles(user_id) on delete restrict,
  action text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint account_deletion_audit_action_check check (action in ('self_delete', 'delete')),
  constraint account_deletion_audit_reason_length check (char_length(btrim(reason)) between 3 and 240),
  constraint account_deletion_audit_admin_check check (
    (action = 'self_delete' and admin_user_id is null)
    or (action = 'delete' and admin_user_id is not null)
  )
);

create index if not exists account_deletion_audit_target_created_idx
  on public.account_deletion_audit(target_user_id, created_at desc);

alter table public.account_deletion_audit enable row level security;

revoke all on table public.account_deletion_audit from anon, authenticated;
grant select, insert on table public.account_deletion_audit to service_role;

grant select, insert, update on table public.profiles to service_role;

comment on column public.profiles.display_name_normalized is
  'Lowercase unique reservation for fixed registered player names. Null means the name is not reserved.';
comment on column public.profiles.display_name_locked is
  'True after a registered user has set the one-time immutable player name.';
comment on column public.profiles.account_deleted_at is
  'Set when the account is safely anonymized/deleted for app access.';
comment on table public.account_deletion_audit is
  'Server-created audit log for self-service and admin account deletion/anonymization.';
