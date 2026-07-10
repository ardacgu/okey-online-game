import type { SupabaseClient } from '@supabase/supabase-js';
import { shouldUseSupabaseRepository } from '@/lib/supabase/config';
import { createCookieSupabaseServerClient } from '@/lib/supabase/server';
import { logSafeSupabaseError } from '@/lib/supabase/safe-error';
import type { Database } from '@/types/supabase';
import type {
  OnlineCommandResult,
  PlayerGameViewResponse,
  PublicShopSelectionView,
  RoomView,
} from '../domain/types';

type PublicSelectionRow = Readonly<{
  user_id: string;
  active_avatar: string;
  active_frame: string;
  active_table: string;
}>;

export async function enrichRoomViewWithPublicShopSelections(room: RoomView): Promise<RoomView> {
  if (!shouldUseSupabaseRepository()) {
    return room;
  }

  const client = await createCookieSupabaseServerClient();
  const selections = await loadPublicSelections(client, 'get_room_public_shop_selections', {
    p_room_id: room.roomId,
  });

  return applyPublicSelectionsToRoomView(room, selections);
}

export async function enrichGameViewWithPublicShopSelections(
  game: PlayerGameViewResponse,
): Promise<PlayerGameViewResponse> {
  if (!shouldUseSupabaseRepository()) {
    return game;
  }

  const client = await createCookieSupabaseServerClient();
  const selections = await loadPublicSelections(client, 'get_game_public_shop_selections', {
    p_game_id: game.gameId,
  });

  return applyPublicSelectionsToGameView(game, selections);
}

export async function enrichOnlineCommandResultWithPublicShopSelections(
  result: OnlineCommandResult,
): Promise<OnlineCommandResult> {
  if (!shouldUseSupabaseRepository()) {
    return result;
  }

  const client = await createCookieSupabaseServerClient();
  const selections = await loadPublicSelections(client, 'get_room_public_shop_selections', {
    p_room_id: result.room.roomId,
  });

  return {
    ...result,
    room: applyPublicSelectionsToRoomView(result.room, selections),
    game: result.game && 'selfPlayerId' in result.game
      ? applyPublicSelectionsToGameView(result.game, selections)
      : result.game,
  };
}

export function applyPublicSelectionsToRoomView(
  room: RoomView,
  selections: ReadonlyMap<string, PublicShopSelectionView>,
): RoomView {
  const members = room.members.map((member) => ({
    ...member,
    publicShopSelection: member.type === 'human'
      ? selections.get(member.memberId) ?? member.publicShopSelection
      : null,
  }));

  return {
    ...room,
    members,
    seats: room.seats.map((seat) => ({
      ...seat,
      member: members.find((member) => member.memberId === seat.memberId) ?? null,
    })),
  };
}

export function applyPublicSelectionsToGameView(
  game: PlayerGameViewResponse,
  selections: ReadonlyMap<string, PublicShopSelectionView>,
): PlayerGameViewResponse {
  return {
    ...game,
    players: game.players.map((player) => ({
      ...player,
      publicShopSelection: player.memberType === 'human'
        ? selections.get(player.id) ?? player.publicShopSelection
        : null,
    })),
  };
}

async function loadPublicSelections(
  client: SupabaseClient<Database>,
  functionName: 'get_room_public_shop_selections' | 'get_game_public_shop_selections',
  params: { p_room_id: string } | { p_game_id: string },
): Promise<ReadonlyMap<string, PublicShopSelectionView>> {
  const response = functionName === 'get_room_public_shop_selections'
    ? await client.rpc(functionName, params as { p_room_id: string })
    : await client.rpc(functionName, params as { p_game_id: string });

  if (response.error) {
    logSafeSupabaseError('Public shop selection read failed', response.error);
    return new Map();
  }

  return new Map((response.data as PublicSelectionRow[]).map((row) => [
    row.user_id,
    {
      activeAvatar: row.active_avatar,
      activeFrame: row.active_frame,
      activeTable: row.active_table,
    },
  ]));
}
