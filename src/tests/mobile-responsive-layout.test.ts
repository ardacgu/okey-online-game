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

  it('keeps the rules modal above home chrome and scrollable on phones', () => {
    expect(css).toMatch(/@media \(max-width:\s*560px\)\s*{[\s\S]*\.okey-rules-backdrop\s*{[\s\S]*z-index:\s*9990/);
    expect(css).toMatch(/@media \(max-width:\s*560px\)\s*{[\s\S]*\.okey-rules-backdrop\s*{[\s\S]*align-items:\s*center/);
    expect(css).toMatch(/@media \(max-width:\s*560px\)\s*{[\s\S]*\.okey-rules-backdrop\s*{[\s\S]*rgba\(49,\s*25,\s*10,\s*0\.98\)/);
    expect(css).toMatch(/@media \(max-width:\s*560px\)\s*{[\s\S]*\.okey-rules-modal\s*{[\s\S]*grid-template-rows:\s*auto minmax\(0,\s*1fr\) auto/);
    expect(css).toMatch(/@media \(max-width:\s*560px\)\s*{[\s\S]*\.okey-rules-slide\s*{[\s\S]*overflow-y:\s*auto/);
    expect(css).toMatch(/@media \(max-width:\s*560px\)\s*{[\s\S]*\.okey-rules-footer\s*{[\s\S]*position:\s*sticky/);
    expect(css).toMatch(/html\.okey-rules-open,\s*body\.okey-rules-open\s*{[\s\S]*overflow:\s*hidden/);
  });

  it('improves only mobile game mode table proportions for phone PWA landscape', () => {
    expect(css).toContain('@media (max-width: 900px) and (max-height: 500px) and (pointer: coarse) and (orientation: landscape)');
    expect(css).toContain('@media (display-mode: standalone) and (max-width: 900px) and (max-height: 500px) and (pointer: coarse) and (orientation: landscape)');
    expect(css).toMatch(/\.okey-mobile-game-table\s*{[\s\S]*grid-template-columns:\s*minmax\(3\.55rem,\s*0\.58fr\) minmax\(0,\s*3\.15fr\) minmax\(3\.55rem,\s*0\.58fr\)/);
    expect(css).toMatch(/\.okey-mobile-indicator-station \.okey-tile\s*{[\s\S]*width:\s*clamp\(1\.55rem,\s*7vh,\s*2rem\)/);
    expect(css).toMatch(/\.okey-mobile-seat-self \.okey-mobile-seat-timer\s*{[\s\S]*height:\s*0\.22rem/);
  });

  it('keeps the opposite bot timer visible while side bots stay compact in mobile game mode', () => {
    expect(css).toMatch(/\.okey-mobile-game-table\s*{[\s\S]*grid-template-rows:\s*2\.25rem minmax\(0,\s*1\.08fr\) minmax\(2\.7rem,\s*0\.34fr\) minmax\(7\.25rem,\s*0\.6fr\)/);
    expect(css).toMatch(/\.okey-mobile-table-top-seat \.okey-mobile-seat-badge\s*{[\s\S]*min-height:\s*2\.05rem/);
    expect(css).toMatch(/\.okey-mobile-table-top-seat \.okey-mobile-seat-thinking,\s*[\s\S]*\.okey-mobile-table-top-seat \.okey-mobile-seat-timer\s*{[\s\S]*height:\s*0\.2rem/);
    expect(css).toMatch(/\.okey-mobile-seat-left,\s*[\s\S]*\.okey-mobile-seat-right\s*{[\s\S]*height:\s*100%/);
  });
});
