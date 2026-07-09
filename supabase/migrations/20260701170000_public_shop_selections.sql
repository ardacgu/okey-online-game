-- Public cosmetic projection for players who share an online room/game.
-- Wallets, ownership and purchase history remain private and are never
-- returned by these functions.

create or replace function public.get_room_public_shop_selections(p_room_id uuid)
returns table (
  user_id uuid,
  active_avatar text,
  active_frame text,
  active_table text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    member.user_id,
    coalesce(selection.selected_avatar_id, 'avatar-simit') as active_avatar,
    coalesce(selection.selected_frame_id, 'frame-wood') as active_frame,
    coalesce(selection.selected_table_design_id, 'table-classic') as active_table
  from public.online_room_members as member
  left join public.shop_selections as selection on selection.user_id = member.user_id
  where member.room_id = p_room_id
    and member.member_type = 'human'
    and member.user_id is not null
    and public.is_room_member(p_room_id);
$function$;

create or replace function public.get_game_public_shop_selections(p_game_id uuid)
returns table (
  user_id uuid,
  active_avatar text,
  active_frame text,
  active_table text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    member.user_id,
    coalesce(selection.selected_avatar_id, 'avatar-simit') as active_avatar,
    coalesce(selection.selected_frame_id, 'frame-wood') as active_frame,
    coalesce(selection.selected_table_design_id, 'table-classic') as active_table
  from public.online_games as game
  join public.online_room_members as member on member.room_id = game.room_id
  left join public.shop_selections as selection on selection.user_id = member.user_id
  where game.game_id = p_game_id
    and member.member_type = 'human'
    and member.user_id is not null
    and public.is_game_member(p_game_id);
$function$;

revoke all on function public.get_room_public_shop_selections(uuid) from public, anon;
revoke all on function public.get_game_public_shop_selections(uuid) from public, anon;
grant execute on function public.get_room_public_shop_selections(uuid) to authenticated;
grant execute on function public.get_game_public_shop_selections(uuid) to authenticated;

comment on function public.get_room_public_shop_selections(uuid) is
  'Returns only public equipped cosmetics for human members of a room shared with the caller.';
comment on function public.get_game_public_shop_selections(uuid) is
  'Returns only public equipped cosmetics for human members of a game shared with the caller.';
