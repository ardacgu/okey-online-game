import { describe, expect, it } from 'vitest';
import { generateGuestDisplayName } from '@/online/domain/online-display-name';

describe('online display names', () => {
  it('generates a friendly guest session name', () => {
    expect(generateGuestDisplayName(() => 0.4252)).toBe('Spieler 4826');
  });

  it('keeps guest names in the expected compact range', () => {
    expect(generateGuestDisplayName(() => 0)).toBe('Spieler 1000');
    expect(generateGuestDisplayName(() => 0.9999)).toBe('Spieler 9999');
  });
});
