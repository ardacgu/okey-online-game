import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = readFileSync(join(process.cwd(), 'supabase/config.toml'), 'utf8');
const nextConfig = readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8');

describe('local Supabase network config', () => {
  it('enables anonymous sign-ins for local online guest rooms', () => {
    expect(config).toContain('enable_anonymous_sign_ins = true');
  });

  it('keeps tracked local auth redirects on loopback defaults', () => {
    expect(config).toContain('site_url = "http://localhost:3000"');
    expect(config).toContain('http://127.0.0.1:3000');
    expect(config).toContain('http://localhost:3000');
  });

  it('does not keep hard-coded LAN IPs in tracked dev config', () => {
    expect(config).not.toMatch(/192\.168\.\d+\.\d+/);
    expect(nextConfig).not.toMatch(/192\.168\.\d+\.\d+/);
    expect(nextConfig).toContain('NEXT_ALLOWED_DEV_ORIGINS');
    expect(nextConfig).toContain('LOCAL_DEV_HOST');
  });
});
