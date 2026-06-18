create or replace function public.broadcast_room_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_room uuid;
begin
  target_room := coalesce(new.room_id, old.room_id);

  perform realtime.send(
    jsonb_build_object(
      'roomId', target_room,
      'eventType', tg_table_name,
      'operation', tg_op,
      'version', extract(epoch from timezone('utc', now()))::integer,
      'createdAt', timezone('utc', now())
    ),
    'online_update',
    'room:' || target_room::text,
    true
  );

  return coalesce(new, old);
end;
$$;

create or replace function public.broadcast_game_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'gameId', new.game_id,
      'roomId', new.room_id,
      'eventType', tg_table_name,
      'operation', tg_op,
      'version', new.version,
      'createdAt', timezone('utc', now())
    ),
    'online_update',
    'game:' || new.game_id::text,
    true
  );

  return new;
end;
$$;

create or replace function public.broadcast_game_event_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.game_id is not null then
    perform realtime.send(
      jsonb_build_object(
        'gameId', new.game_id,
        'roomId', new.room_id,
        'eventType', new.event_type,
        'version', new.version,
        'createdAt', new.created_at
      ),
      'online_update',
      'game:' || new.game_id::text,
      true
    );
  end if;

  perform realtime.send(
    jsonb_build_object(
      'roomId', new.room_id,
      'eventType', new.event_type,
      'version', new.version,
      'createdAt', new.created_at
    ),
    'online_update',
    'room:' || new.room_id::text,
    true
  );

  return new;
end;
$$;
