import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

describe('PWA manifest', () => {
  it('uses standalone app display values for home screen installs', () => {
    const pwaManifest = manifest();

    expect(pwaManifest.name).toBe('Okey Online');
    expect(pwaManifest.short_name).toBe('Okey');
    expect(pwaManifest.start_url).toBe('/');
    expect(pwaManifest.scope).toBe('/');
    expect(pwaManifest.display).toBe('standalone');
    expect(pwaManifest.background_color).toBe('#1b0f08');
    expect(pwaManifest.theme_color).toBe('#2a160c');
  });

  it('references an existing local app icon', () => {
    const pwaManifest = manifest();
    const icons = pwaManifest.icons ?? [];

    expect(icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: '/images/okey-logo.png',
          sizes: '1254x1254',
          type: 'image/png',
        }),
      ]),
    );
    expect(existsSync(join(process.cwd(), 'public/images/okey-logo.png'))).toBe(true);
  });
});
