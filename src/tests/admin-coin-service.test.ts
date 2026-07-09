import { describe, expect, it } from 'vitest';
import { validateAdminCoinAdjustmentRequest } from '@/admin/server/admin-coin-service';

describe('admin coin service validation', () => {
  it('accepts a valid signed adjustment request', () => {
    expect(
      validateAdminCoinAdjustmentRequest({
        targetUserId: ' target-user ',
        amountDelta: 75,
        reason: ' Bonus für Test ',
      }),
    ).toEqual({
      targetUserId: 'target-user',
      amountDelta: 75,
      reason: 'Bonus für Test',
    });
  });

  it('accepts subtracting coins as a negative delta', () => {
    expect(
      validateAdminCoinAdjustmentRequest({
        targetUserId: 'target-user',
        amountDelta: -25,
        reason: 'Korrektur',
      }),
    ).toEqual({
      targetUserId: 'target-user',
      amountDelta: -25,
      reason: 'Korrektur',
    });
  });

  it.each([
    null,
    {},
    { amountDelta: 50, reason: 'Test' },
    { targetUserId: 'target-user', amountDelta: 0, reason: 'Test' },
    { targetUserId: 'target-user', amountDelta: 1.5, reason: 'Test' },
    { targetUserId: 'target-user', amountDelta: 50, reason: '  ' },
  ])('rejects invalid adjustment requests', (request) => {
    expect(validateAdminCoinAdjustmentRequest(request)).toBeNull();
  });
});
