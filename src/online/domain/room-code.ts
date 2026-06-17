import { OnlineGameError } from './errors';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

export type RandomBytes = (length: number) => Uint8Array;

export function normalizeRoomCode(value: string): string {
  const normalized = value.trim().toUpperCase().replaceAll('-', '').replaceAll(' ', '');

  if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(normalized)) {
    throw new OnlineGameError('INVALID_ROOM_CODE', 'Der Raumcode ist ungültig.');
  }

  return normalized;
}

export function createRoomCode(randomBytes: RandomBytes = defaultRandomBytes): string {
  const bytes = randomBytes(ROOM_CODE_LENGTH);

  return Array.from(bytes, (byte) => ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length]).join('');
}

function defaultRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);

  return bytes;
}
