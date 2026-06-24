import type { BotDifficulty } from '@/types/game';
import type { RackLayout, RackSlot } from '@/lib/rack-layout';
import { OnlineGameError } from '../domain/errors';
import { normalizeRoomCode } from '../domain/room-code';
import type { OnlineGameCommand, OnlinePlayerIdentity, OnlineTurnTimerCommand, RoomSeat } from '../domain/types';

const botDifficulties = new Set<BotDifficulty>(['easy', 'medium', 'hard']);

export function parseDisplayName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new OnlineGameError('VALIDATION_ERROR', 'Bitte gib einen Anzeigenamen an.');
  }

  const normalized = value.trim().replaceAll(/\s+/g, ' ').slice(0, 24);

  if (normalized.length < 2) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Der Anzeigename muss mindestens zwei Zeichen lang sein.');
  }

  return normalized;
}

export function parseDisplayNameOrDefault(value: unknown, fallback = 'Spieler'): string {
  if (typeof value !== 'string') {
    return fallback;
  }

  try {
    return parseDisplayName(value);
  } catch {
    return fallback;
  }
}

export function parseRoomCode(value: unknown): string {
  if (typeof value !== 'string') {
    throw new OnlineGameError('INVALID_ROOM_CODE', 'Bitte gib einen Raumcode an.');
  }

  return normalizeRoomCode(value);
}

export function parseSeatIndex(value: unknown): RoomSeat['seatIndex'] {
  if (value !== 0 && value !== 1 && value !== 2 && value !== 3) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Der Sitzplatz muss zwischen 0 und 3 liegen.');
  }

  return value;
}

export function parseBotDifficulty(value: unknown): BotDifficulty {
  if (typeof value !== 'string' || !botDifficulties.has(value as BotDifficulty)) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Die Bot-Schwierigkeit ist unbekannt.');
  }

  return value as BotDifficulty;
}

export function parseStringField(value: unknown, fieldName: string, maxLength = 128): string {
  if (typeof value !== 'string') {
    throw new OnlineGameError('VALIDATION_ERROR', 'Feld "' + fieldName + '" fehlt.');
  }

  const trimmed = value.trim();

  if (!trimmed || trimmed.length > maxLength) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Feld "' + fieldName + '" ist ungueltig.');
  }

  return trimmed;
}

export function parseExpectedVersion(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Die Spielversion ist ungueltig.');
  }

  return value;
}

export function parseOnlineCommand(body: unknown, gameId: string, identity: OnlinePlayerIdentity): OnlineGameCommand {
  const data = assertRecord(body);
  const type = parseStringField(data.type, 'type', 48);
  const commandId = parseStringField(data.commandId, 'commandId', 128);
  const expectedVersion = parseExpectedVersion(data.expectedVersion);

  if (type === 'drawFromPile') {
    return { commandId, gameId, playerId: identity.playerId, expectedVersion, type };
  }

  if (type === 'takePreviousDiscard') {
    return { commandId, gameId, playerId: identity.playerId, expectedVersion, type };
  }

  if (type === 'discardTile') {
    return {
      commandId,
      gameId,
      playerId: identity.playerId,
      expectedVersion,
      type,
      tileId: parseStringField(data.tileId, 'tileId', 64),
    };
  }

  if (type === 'discardAndDeclareWin') {
    return {
      commandId,
      gameId,
      playerId: identity.playerId,
      expectedVersion,
      type,
      tileId: parseStringField(data.tileId, 'tileId', 64),
      visibleArrangement: parseRackLayout(data.visibleArrangement),
    };
  }

  throw new OnlineGameError('INVALID_COMMAND', 'Dieser Spielbefehl ist unbekannt.');
}

export function parseOnlineTurnTimerCommand(body: unknown, gameId: string): OnlineTurnTimerCommand {
  const data = assertRecord(body);
  const type = parseStringField(data.type, 'type', 48);

  if (type !== 'botTurn' && type !== 'timeoutTurn') {
    throw new OnlineGameError('INVALID_COMMAND', 'Dieser Timer-Befehl ist unbekannt.');
  }

  return {
    commandId: parseStringField(data.commandId, 'commandId', 128),
    gameId,
    expectedVersion: parseExpectedVersion(data.expectedVersion),
    activePlayerId: parseStringField(data.activePlayerId, 'activePlayerId', 128),
    turnKey: parseStringField(data.turnKey, 'turnKey', 128),
    type,
  };
}

export function parseRackLayout(value: unknown): RackLayout {
  const data = assertRecord(value);

  if (!Array.isArray(data.rows) || data.rows.length !== 2) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Die sichtbare Rack-Anordnung fehlt.');
  }

  const rows = data.rows.map((row) => {
    if (!Array.isArray(row)) {
      throw new OnlineGameError('VALIDATION_ERROR', 'Die Rack-Reihe ist ungueltig.');
    }

    return row.map((tileId) => (tileId === null ? null : parseStringField(tileId, 'tileId', 64)));
  }) as [RackSlot[], RackSlot[]];
  const rawBoundaries = Array.isArray(data.groupBoundaries) ? data.groupBoundaries : [[], []];
  const groupBoundaries = [0, 1].map((rowIndex) => {
    const row = rawBoundaries[rowIndex];

    if (!Array.isArray(row)) {
      return [];
    }

    return row.filter((boundary): boundary is number => typeof boundary === 'number' && Number.isInteger(boundary));
  }) as [number[], number[]];

  return { rows, groupBoundaries };
}

export function assertRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new OnlineGameError('VALIDATION_ERROR', 'Der Request-Body ist ungueltig.');
  }

  return value as Record<string, unknown>;
}
