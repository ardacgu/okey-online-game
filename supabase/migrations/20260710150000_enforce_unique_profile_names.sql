-- Enforce fixed unique player names at the database boundary.
--
-- The previous migration added the normalized reservation column and a unique
-- partial index. This follow-up also covers legacy rows that still have a
-- display_name but no display_name_normalized reservation.

with ranked_active_names as (
  select
    profile.user_id,
    row_number() over (
      partition by lower(btrim(profile.display_name))
      order by
        (profile.display_name_normalized is not null and profile.display_name_locked = true) desc,
        profile.created_at asc,
        profile.user_id asc
    ) as name_rank,
    count(*) over (partition by lower(btrim(profile.display_name))) as duplicate_count
  from public.profiles as profile
  where profile.account_deleted_at is null
)
update public.profiles as profile
set display_name = 'Spieler' || left(replace(profile.user_id::text, '-', ''), 8),
    display_name_normalized = null,
    display_name_locked = false,
    updated_at = timezone('utc', now())
from ranked_active_names as ranked
where profile.user_id = ranked.user_id
  and ranked.duplicate_count > 1
  and ranked.name_rank > 1;

with valid_candidates as (
  select
    profile.user_id,
    lower(btrim(profile.display_name)) as normalized_name,
    count(*) over (partition by lower(btrim(profile.display_name))) as duplicate_count
  from public.profiles as profile
  where profile.account_deleted_at is null
    and profile.display_name ~ '^[A-Za-z0-9]{3,16}$'
)
update public.profiles as profile
set display_name = btrim(profile.display_name),
    display_name_normalized = candidate.normalized_name,
    display_name_locked = true,
    updated_at = timezone('utc', now())
from valid_candidates as candidate
where profile.user_id = candidate.user_id
  and candidate.duplicate_count = 1
  and profile.display_name_normalized is null;

create unique index if not exists profiles_display_name_normalized_active_unique
  on public.profiles(display_name_normalized)
  where display_name_normalized is not null
    and account_deleted_at is null;

create or replace function public.enforce_unique_profile_display_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_name text;
begin
  if new.account_deleted_at is not null then
    new.display_name_normalized := null;
    new.display_name_locked := false;
    return new;
  end if;

  new.display_name := btrim(new.display_name);
  normalized_name := lower(new.display_name);

  if new.display_name !~ '^[A-Za-z0-9]{3,16}$' then
    raise exception 'INVALID_PROFILE_DISPLAY_NAME'
      using errcode = '23514',
            constraint = 'profiles_display_name_format_check';
  end if;

  if exists (
    select 1
    from public.profiles as existing_profile
    where existing_profile.user_id <> new.user_id
      and existing_profile.account_deleted_at is null
      and (
        existing_profile.display_name_normalized = normalized_name
        or lower(btrim(existing_profile.display_name)) = normalized_name
      )
  ) then
    raise exception 'DUPLICATE_PROFILE_DISPLAY_NAME'
      using errcode = '23505',
            constraint = 'profiles_display_name_normalized_active_unique';
  end if;

  new.display_name_normalized := normalized_name;
  new.display_name_locked := true;

  return new;
end;
$$;

drop trigger if exists profiles_enforce_unique_display_name on public.profiles;
create trigger profiles_enforce_unique_display_name
before insert or update of display_name, display_name_normalized, display_name_locked, account_deleted_at
on public.profiles
for each row execute function public.enforce_unique_profile_display_name();

comment on function public.enforce_unique_profile_display_name() is
  'Normalizes active fixed player names and rejects duplicate active names, including legacy rows without display_name_normalized.';
