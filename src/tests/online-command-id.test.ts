import { describe, expect, it } from 'vitest';
import { createOnlineCommandId } from '@/online/client/online-command-id';

describe('createOnlineCommandId', () => {
  it('uses the secure random UUID generator when available', () => {
    expect(createOnlineCommandId(() => 'secure-command-id')).toBe('secure-command-id');
  });

  it('creates a non-empty fallback ID when randomUUID is unavailable on a LAN HTTP origin', () => {
    const commandId = createOnlineCommandId(null);

    expect(commandId).toMatch(/^client-[a-z0-9]+-[a-z0-9]+$/);
  });
});
