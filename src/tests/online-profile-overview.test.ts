import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineProfileOverview } from '@/components/auth/OnlineProfileOverview';

describe('online profile overview', () => {
  it('shows the player identity while private inventory data stays in the inventory view', () => {
    const markup = renderToStaticMarkup(createElement(OnlineProfileOverview, { displayName: 'Ada' }));

    expect(markup).toContain('aria-label="Profilübersicht"');
    expect(markup).toContain('data-avatar-id="avatar-simit"');
    expect(markup).toContain('data-avatar-image="/shop/avatars/avatar-simit.png"');
    expect(markup).toContain('Ada');
    expect(markup).not.toContain('data-currency-balance');
    expect(markup).not.toContain('Shop kommt später');
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('<a');
  });
});
