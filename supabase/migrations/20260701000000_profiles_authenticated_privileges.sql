-- RLS policies alone do not grant table privileges. Start from no direct
-- privileges so operations such as TRUNCATE cannot bypass row-level policies.
revoke all privileges on table public.profiles from anon, authenticated, service_role;

-- Supabase anonymous users use the authenticated role. Both regular and
-- anonymous authenticated sessions remain restricted to their own row by the
-- existing auth.uid()-based RLS policies.
grant select, insert, update on table public.profiles to authenticated;

-- Keep server-side repository access explicit and minimal.
grant select, insert, update on table public.profiles to service_role;
