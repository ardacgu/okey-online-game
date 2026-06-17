import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getOnlineRepositoryMode,
  getSupabaseAdminConfig,
  getSupabasePublicConfig,
  hasSupabaseAdminConfig,
  shouldUseSupabaseRepository,
} from '@/lib/supabase/config';

describe('Supabase configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses memory mode by default without Supabase variables', () => {
    vi.stubEnv('ONLINE_REPOSITORY_MODE', 'memory');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');

    expect(getOnlineRepositoryMode()).toBe('memory');
    expect(shouldUseSupabaseRepository()).toBe(false);
    expect(hasSupabaseAdminConfig()).toBe(false);
  });

  it('uses Supabase in auto mode only when full admin config exists', () => {
    vi.stubEnv('ONLINE_REPOSITORY_MODE', 'auto');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable');
    vi.stubEnv('SUPABASE_SECRET_KEY', 'secret');

    expect(shouldUseSupabaseRepository()).toBe(true);
    expect(getSupabasePublicConfig()).toEqual({
      url: 'https://example.supabase.co',
      publishableKey: 'publishable',
    });
    expect(getSupabaseAdminConfig().secretKey).toBe('secret');
  });

  it('does not include secret values in missing-config errors', () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'do-not-leak-this-secret');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');

    expect(() => getSupabasePublicConfig()).toThrow(/Supabase public configuration is missing/);

    try {
      getSupabasePublicConfig();
    } catch (error) {
      expect(String(error)).not.toContain('do-not-leak-this-secret');
    }
  });
});
