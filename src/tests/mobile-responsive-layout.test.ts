import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/globals.css', 'utf8');
const homeSource = readFileSync('src/app/page.tsx', 'utf8');

describe('mobile responsive layout CSS', () => {
  it('uses a flowing portrait home layout on narrow mobile screens', () => {
    expect(css).toContain('@media (max-width: 520px)');
    expect(css).toContain('"brand"');
    expect(css).toContain('"menu"');
    expect(css).toContain('"bottom"');
    expect(css).toMatch(/\.okey-home-page\s*{[\s\S]*overflow:\s*hidden auto/);
  });

  it('uses a dedicated compact home layout for small landscape screens', () => {
    expect(css).toContain('@media (max-height: 520px) and (orientation: landscape)');
    expect(css).toContain('grid-template-areas:');
    expect(css).toContain('grid-template-columns: 1fr');
    expect(css).toContain('width: min(42rem, 100%)');
    expect(css).toContain('width: min(48rem, 100%)');
    expect(css).toContain('repeat(auto-fit, minmax(8rem, 1fr))');
  });

  it('keeps the debug view link behind an explicit development flag', () => {
    expect(homeSource).toContain('NEXT_PUBLIC_SHOW_DEBUG_LINK');
    expect(homeSource).toContain('SHOW_DEBUG_LINK');
    expect(homeSource).toContain('showDebugLink ?');
  });

  it('keeps the online account bar in document flow on mobile instead of fixed over content', () => {
    expect(css).toContain('@media (max-width: 860px), (max-height: 520px) and (pointer: coarse)');
    expect(css).toMatch(/\.okey-online-account-bar\s*{[\s\S]*position:\s*relative/);
    expect(css).toMatch(/\.okey-online-lobby-shell\s*{[\s\S]*padding-top:\s*0\.85rem/);
  });

  it('compacts the avatar shop for small landscape screens', () => {
    expect(css).toMatch(/\.okey-avatar-shop-page::before\s*{[\s\S]*background-attachment:\s*scroll/);
    expect(css).toMatch(/\.okey-avatar-shop-grid\s*{[\s\S]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(8\.5rem,\s*1fr\)\)/);
    expect(css).toMatch(/\.okey-avatar-shop-state\s*{[\s\S]*min-height:\s*11rem/);
  });

  it('keeps avatar shop cards single-column and readable on narrow phones', () => {
    expect(css).toMatch(/\.okey-avatar-shop-card\s*{[\s\S]*grid-template-columns:\s*1fr/);
    expect(css).toMatch(/\.okey-avatar-shop-image-wrap\s*{[\s\S]*width:\s*min\(100%,\s*15rem\)/);
    expect(css).toMatch(/\.okey-avatar-shop-card-title h3\s*{[\s\S]*white-space:\s*normal/);
    expect(css).toMatch(/\.okey-avatar-shop-buy,\s*[\s\S]*\.okey-avatar-shop-unavailable\s*{[\s\S]*font-size:\s*0\.72rem/);
  });
});
