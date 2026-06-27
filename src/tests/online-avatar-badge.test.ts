import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultOnlineAvatarId, OnlineAvatarBadge } from '@/components/auth/OnlineAvatarBadge';

describe('online avatar badge', () => {
  it('renders the static simit default without requiring stored profile data', () => {
    const markup = renderToStaticMarkup(createElement(OnlineAvatarBadge, { showLabel: true }));

    expect(defaultOnlineAvatarId).toBe('simit');
    expect(markup).toContain('data-avatar-id="simit"');
    expect(markup).toContain('Standardavatar Simit');
  });

  it('renders a neutral avatar for online guests', () => {
    const markup = renderToStaticMarkup(createElement(OnlineAvatarBadge, { guest: true }));

    expect(markup).toContain('data-avatar-id="guest"');
    expect(markup).toContain('aria-label="Gastavatar"');
    expect(markup).not.toContain('Standardavatar Simit');
  });
});
