import { describe, expect, it, vi } from 'vitest';
import { submitRoomRequestWithProfileSave } from '@/online/client/online-lobby-flow';

describe('online lobby room requests', () => {
  it('waits for the room request before starting a slow profile save', async () => {
    let resolveRoom: (value: { roomCode: string }) => void = () => undefined;
    let resolveProfile: (value: boolean) => void = () => undefined;
    const order: string[] = [];
    const requestRoom = vi.fn(() => new Promise<{ roomCode: string }>((resolve) => {
      order.push('room');
      resolveRoom = resolve;
    }));
    const saveProfile = vi.fn(() => {
      order.push('profile');
      return new Promise<boolean>((resolve) => {
        resolveProfile = resolve;
      });
    });

    const roomResult = submitRoomRequestWithProfileSave({ requestRoom, saveProfile, onProfileFailure: vi.fn() });
    expect(order).toEqual(['room']);
    expect(requestRoom).toHaveBeenCalledTimes(1);

    resolveRoom({ roomCode: 'ABC123' });
    await expect(roomResult).resolves.toEqual({ roomCode: 'ABC123' });
    expect(order).toEqual(['room', 'profile']);

    resolveProfile(true);
  });

  it('keeps room creation usable when the profile save aborts', async () => {
    const onProfileFailure = vi.fn();
    const result = await submitRoomRequestWithProfileSave({
      requestRoom: async () => ({ roomCode: 'ABC123' }),
      saveProfile: async () => {
        throw Object.assign(new Error('Fetch is aborted'), { name: 'AbortError' });
      },
      onProfileFailure,
    });

    await Promise.resolve();
    expect(result.roomCode).toBe('ABC123');
    expect(onProfileFailure).toHaveBeenCalledTimes(1);
  });

  it('uses the same non-blocking flow for a room join request', async () => {
    const requestRoom = vi.fn(async () => ({ roomCode: 'JOIN12' }));

    await expect(submitRoomRequestWithProfileSave({ requestRoom, saveProfile: async () => false, onProfileFailure: vi.fn() })).resolves.toEqual({ roomCode: 'JOIN12' });
    expect(requestRoom).toHaveBeenCalledTimes(1);
  });
});
