import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineProfileOverview } from '@/components/auth/OnlineProfileOverview';

describe('online profile overview', () => {
  it('shows the player, static avatar and currency foundations without shop controls', () => {
    const markup = renderToStaticMarkup(createElement(OnlineProfileOverview, { displayName: 'Ada' }));

    expect(markup).toContain('aria-label="Profilübersicht"');
    expect(markup).toContain('data-avatar-id="simit"');
    expect(markup).toContain('Ada');
    expect(markup).toContain('data-currency-balance="0"');
    expect(markup).toContain('0 Münzen');
    expect(markup).toContain('Shop kommt später');
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('<a');
  });
});
