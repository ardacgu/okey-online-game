-- Server-only user bans for online access control.
--
-- This migration does not delete auth users, profiles, wallets, inventory, or
-- rewards. It only records admin-managed bans and an immutable ban audit log.

create table if not exists public.admin_user_bans (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references public.profiles(user_id) on delete cascade,
  admin_user_id uuid not null references public.profiles(user_id) on delete restrict,
  reason text not null,
  banned_until timestamptz,
  is_permanent boolean not null default false,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(user_id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint admin_user_bans_duration_check check (is_permanent or banned_until is not null),
  constraint admin_user_bans_reason_length check (char_length(btrim(reason)) between 3 and 240),
  constraint admin_user_bans_revoked_consistency check (
    (revoked_at is null and revoked_by is null)
    or (revoked_at is not null and revoked_by is not null)
  )
);

create table if not exists public.admin_user_ban_audit (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.profiles(user_id) on delete restrict,
  target_user_id uuid not null references public.profiles(user_id) on delete cascade,
  action text not null,
  banned_until timestamptz,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint admin_user_ban_audit_action_check check (action in ('ban', 'unban')),
  constraint admin_user_ban_audit_reason_length check (char_length(btrim(reason)) between 3 and 240)
);

create index if not exists admin_user_bans_active_idx
  on public.admin_user_bans(target_user_id, created_at desc)
  where revoked_at is null;

create index if not exists admin_user_ban_audit_target_created_idx
  on public.admin_user_ban_audit(target_user_id, created_at desc);

alter table public.admin_user_bans enable row level security;
alter table public.admin_user_ban_audit enable row level security;

-- Browser roles must not read or write ban storage directly. Server API routes
-- use service_role after server-side admin authorization.
revoke all on table public.admin_user_bans from anon, authenticated;
revoke all on table public.admin_user_ban_audit from anon, authenticated;
grant select, insert, update on table public.admin_user_bans to service_role;
grant select, insert on table public.admin_user_ban_audit to service_role;

create or replace function public.admin_ban_user(
  p_admin_user_id uuid,
  p_target_user_id uuid,
  p_banned_until timestamptz,
  p_is_permanent boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_reason text;
  v_ban_id uuid;
  v_created_at timestamptz;
begin
  v_reason := btrim(coalesce(p_reason, ''));
  p_is_permanent := coalesce(p_is_permanent, false);

  if p_admin_user_id is null
    or p_target_user_id is null
    or p_admin_user_id = p_target_user_id
    or char_length(v_reason) < 3
    or char_length(v_reason) > 240
    or (not p_is_permanent and p_banned_until is null)
    or (not p_is_permanent and p_banned_until <= now())
  then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  if not exists (select 1 from public.profiles where user_id = p_admin_user_id) then
    return jsonb_build_object('ok', false, 'error', 'ADMIN_NOT_FOUND');
  end if;

  if not exists (select 1 from public.profiles where user_id = p_target_user_id) then
    return jsonb_build_object('ok', false, 'error', 'USER_NOT_FOUND');
  end if;

  update public.admin_user_bans
  set revoked_at = now(),
      revoked_by = p_admin_user_id
  where target_user_id = p_target_user_id
    and revoked_at is null
    and (is_permanent or banned_until > now());

  insert into public.admin_user_bans (
    target_user_id,
    admin_user_id,
    reason,
    banned_until,
    is_permanent
  )
  values (
    p_target_user_id,
    p_admin_user_id,
    v_reason,
    case when p_is_permanent then null else p_banned_until end,
    p_is_permanent
  )
  returning id, created_at into v_ban_id, v_created_at;

  insert into public.admin_user_ban_audit (
    admin_user_id,
    target_user_id,
    action,
    banned_until,
    reason
  )
  values (
    p_admin_user_id,
    p_target_user_id,
    'ban',
    case when p_is_permanent then null else p_banned_until end,
    v_reason
  );

  return jsonb_build_object(
    'ok', true,
    'banId', v_ban_id,
    'targetUserId', p_target_user_id,
    'adminUserId', p_admin_user_id,
    'isPermanent', p_is_permanent,
    'bannedUntil', case when p_is_permanent then null else p_banned_until end,
    'reason', v_reason,
    'createdAt', v_created_at
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', 'BAN_FAILED');
end;
$function$;

create or replace function public.admin_unban_user(
  p_admin_user_id uuid,
  p_target_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_reason text;
  v_revoked_count integer;
begin
  v_reason := btrim(coalesce(p_reason, ''));

  if p_admin_user_id is null
    or p_target_user_id is null
    or char_length(v_reason) < 3
    or char_length(v_reason) > 240
  then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  if not exists (select 1 from public.profiles where user_id = p_admin_user_id) then
    return jsonb_build_object('ok', false, 'error', 'ADMIN_NOT_FOUND');
  end if;

  if not exists (select 1 from public.profiles where user_id = p_target_user_id) then
    return jsonb_build_object('ok', false, 'error', 'USER_NOT_FOUND');
  end if;

  update public.admin_user_bans
  set revoked_at = now(),
      revoked_by = p_admin_user_id
  where target_user_id = p_target_user_id
    and revoked_at is null
    and (is_permanent or banned_until > now());

  get diagnostics v_revoked_count = row_count;

  insert into public.admin_user_ban_audit (
    admin_user_id,
    target_user_id,
    action,
    banned_until,
    reason
  )
  values (
    p_admin_user_id,
    p_target_user_id,
    'unban',
    null,
    v_reason
  );

  return jsonb_build_object(
    'ok', true,
    'targetUserId', p_target_user_id,
    'adminUserId', p_admin_user_id,
    'revokedCount', v_revoked_count,
    'reason', v_reason
  );
exception
  when others then
    return jsonb_build_object('ok', false, 'error', 'UNBAN_FAILED');
end;
$function$;

revoke all on function public.admin_ban_user(uuid, uuid, timestamptz, boolean, text)
  from public, anon, authenticated;
revoke all on function public.admin_unban_user(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_ban_user(uuid, uuid, timestamptz, boolean, text)
  to service_role;
grant execute on function public.admin_unban_user(uuid, uuid, text)
  to service_role;

comment on table public.admin_user_bans is
  'Server-created active/revoked user bans. Does not delete users or gameplay data.';
comment on table public.admin_user_ban_audit is
  'Immutable server-created audit log for admin ban and unban actions.';
