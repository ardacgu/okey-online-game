import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { shopAvatarAssets } from '@/online/shop/shop-avatar-assets';

const cssSource = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
const playerSeatSource = readFileSync(join(process.cwd(), 'src/components/game/PlayerSeat.tsx'), 'utf8');

describe('online avatar presentation', () => {
  it('ships every shared shop avatar as a PNG with genuinely transparent outer corners', async () => {
    for (const asset of shopAvatarAssets) {
      const image = sharp(join(process.cwd(), 'public', asset.src));
      const metadata = await image.metadata();
      const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const alphaAt = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];

      expect(metadata.format, asset.id).toBe('png');
      expect(metadata.hasAlpha, asset.id).toBe(true);
      expect(metadata.channels, asset.id).toBe(4);
      expect(
        [
          alphaAt(0, 0),
          alphaAt(info.width - 1, 0),
          alphaAt(0, info.height - 1),
          alphaAt(info.width - 1, info.height - 1),
        ],
        asset.id,
      ).toEqual([0, 0, 0, 0]);
      expect(data.some((value, index) => index % info.channels === 3 && value === 0), asset.id).toBe(true);
    }
  });

  it('uses rounded-square contained images instead of round crops for shop avatars', () => {
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*{[^}]*border:\s*0\s*!important/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*{[^}]*border-radius:\s*0\.7rem/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*{[^}]*background:\s*transparent\s*!important/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*{[^}]*box-shadow:\s*none\s*!important/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*{[^}]*padding:\s*0\s*!important/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*>\s*img\s*{[^}]*display:\s*block/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*>\s*img\s*{[^}]*object-fit:\s*contain/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image\s*>\s*img\s*{[^}]*background:\s*transparent/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image::before,[\s\S]*?\.okey-online-avatar-has-image\s*>\s*span::after\s*{[^}]*display:\s*none\s*!important/);
    expect(cssSource).toMatch(/\.okey-online-avatar-has-image::before,[\s\S]*?\.okey-online-avatar-has-image\s*>\s*span::after\s*{[^}]*content:\s*none\s*!important/);
    expect(cssSource).toMatch(/\.okey-avatar-shop-image-wrap\s*{[^}]*background:\s*transparent/);
    expect(cssSource).toMatch(/\.okey-avatar-shop-image\s*{[^}]*object-fit:\s*contain/);
    expect(cssSource).toMatch(/\.okey-profile-avatar-card\s*>\s*img\s*{[^}]*background:\s*transparent/);
  });

  it('gives account and online player-seat avatars explicit readable sizes', () => {
    expect(cssSource).toMatch(/\.okey-online-account-bar\s+\.okey-online-avatar-has-image\s*{[^}]*width:\s*2\.65rem/);
    expect(cssSource).toMatch(/\.okey-seat-info-with-avatar[\s\S]*?\.okey-online-avatar-has-image\s*{[^}]*width:\s*4\.25rem/);
    expect(cssSource).toMatch(/\.okey-seat-left[\s\S]*?\.okey-online-avatar\s*{[^}]*width:\s*3\.4rem/);
  });

  it('keeps human player-seat avatar images free of light wrappers and glows', () => {
    expect(cssSource).toMatch(/\.okey-seat-info-with-avatar[\s\S]*?\.okey-online-avatar-has-image\s*{[^}]*border:\s*0/);
    expect(cssSource).toMatch(/\.okey-seat-info-with-avatar[\s\S]*?\.okey-online-avatar-has-image\s*{[^}]*outline:\s*0/);
    expect(cssSource).toMatch(/\.okey-seat-info-with-avatar[\s\S]*?\.okey-online-avatar-has-image\s*{[^}]*background:\s*transparent/);
    expect(cssSource).toMatch(/\.okey-seat-info-with-avatar[\s\S]*?\.okey-online-avatar-has-image\s*{[^}]*box-shadow:\s*none/);
    expect(cssSource).not.toMatch(/\.okey-seat-active[^{]*\.okey-online-avatar[^}]*{[^}]*box-shadow/);
  });

  it('adds the profile-card layout only for human seats with public avatar data', () => {
    expect(playerSeatSource).toContain("isHumanSeat && publicShopSelection ? ' okey-seat-info-with-avatar' : ''");
    expect(playerSeatSource).toContain("isHumanSeat && publicShopSelection ? ' okey-human-opponent-info' : ''");
    expect(playerSeatSource).toContain('isHumanSeat && publicShopSelection ? (');
  });
});
