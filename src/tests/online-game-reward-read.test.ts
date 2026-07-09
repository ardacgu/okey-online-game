import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockShouldUseSupabaseRepository = vi.hoisted(() => vi.fn());
const mockCreateCookieSupabaseServerClient = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/config', () => ({
  shouldUseSupabaseRepository: mockShouldUseSupabaseRepository,
}));

vi.mock('@/lib/supabase/server', () => ({
  createCookieSupabaseServerClient: mockCreateCookieSupabaseServerClient,
}));

const { enrichGameViewWithOwnWinReward } = await import('@/online/shop/online-game-reward');

beforeEach(() => {
  vi.clearAllMocks();
  mockShouldUseSupabaseRepository.mockReturnValue(true);
});

describe('online game reward read model', () => {
  it('adds only the current winner reward amount to a finished private game view', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { amount: 75 }, error: null });
    const eq = vi.fn();
    const query = { eq, maybeSingle };
    eq.mockReturnValue(query);
    const select = vi.fn().mockReturnValue(query);
    const from = vi.fn().mockReturnValue({ select });
    mockCreateCookieSupabaseServerClient.mockResolvedValue({ from });

    const result = await enrichGameViewWithOwnWinReward(createGameView());

    expect(result.winRewardCoins).toBe(75);
    expect(from).toHaveBeenCalledWith('shop_coin_rewards');
    expect(eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(JSON.stringify(result)).not.toContain('coinBalance');
  });

  it('does not query rewards for an active game', async () => {
    const result = await enrichGameViewWithOwnWinReward({ ...createGameView(), status: 'active' });

    expect(result.winRewardCoins).toBeNull();
    expect(mockCreateCookieSupabaseServerClient).not.toHaveBeenCalled();
  });
});

function createGameView() {
  return {
    gameId: 'game-1',
    roomCode: 'ABC123',
    version: 2,
    phase: 'finished' as const,
    status: 'finished' as const,
    activePlayerId: 'user-1',
    turnNumber: 1,
    indicatorTile: { id: 'red-1-1', kind: 'number' as const, color: 'red' as const, number: 1 as const, copy: 1 as const },
    okeyTile: { color: 'red' as const, number: 2 as const },
    drawPileCount: 0,
    players: [],
    discardPiles: [],
    lastAction: { type: 'initialDeal' as const, playerId: null, tileId: null, turnNumber: 0, message: 'Start' },
    result: null,
    turnTimer: null,
    selfPlayerId: 'user-1',
    takeableDiscard: { playerId: 'user-2', count: 0, topTile: null, canTake: false },
  };
}
