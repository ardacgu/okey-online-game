import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = readFileSync(join(process.cwd(), 'supabase/config.toml'), 'utf8');
const nextConfig = readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8');

describe('local Supabase network config', () => {
  it('enables anonymous sign-ins for local online guest rooms', () => {
    expect(config).toContain('enable_anonymous_sign_ins = true');
  });

  it('allows the current network dev origin for local auth redirects', () => {
    expect(config).toContain('site_url = "http://192.168.178.52:3000"');
    expect(config).toContain('http://192.168.178.52:3000');
    expect(config).toContain('http://localhost:3000');
  });

  it('does not keep the previous phone network IP in local dev config', () => {
    expect(config).not.toContain('192.168.13.196');
    expect(nextConfig).not.toContain('192.168.13.196');
    expect(nextConfig).toContain('192.168.178.52');
  });
});
