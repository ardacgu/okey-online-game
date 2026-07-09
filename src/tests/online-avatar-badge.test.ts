import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultOnlineAvatarId, OnlineAvatarBadge } from '@/components/auth/OnlineAvatarBadge';

describe('online avatar badge', () => {
  it('renders the static simit default without requiring stored profile data', () => {
    const markup = renderToStaticMarkup(createElement(OnlineAvatarBadge, { showLabel: true }));

    expect(defaultOnlineAvatarId).toBe('avatar-simit');
    expect(markup).toContain('data-avatar-id="avatar-simit"');
    expect(markup).toContain('data-avatar-image="/shop/avatars/avatar-simit.png"');
    expect(markup).toContain('data-avatar-shape="rounded-square"');
    expect(markup).toContain('%2Fshop%2Favatars%2Favatar-simit.png');
  });

  it('falls back to the simit image for an unknown or empty avatar id', () => {
    const emptyMarkup = renderToStaticMarkup(createElement(OnlineAvatarBadge, { avatarId: '' }));
    const unknownMarkup = renderToStaticMarkup(createElement(OnlineAvatarBadge, { avatarId: 'avatar-unknown' }));

    expect(emptyMarkup).toContain('data-avatar-id="avatar-simit"');
    expect(unknownMarkup).toContain('data-avatar-image="/shop/avatars/avatar-simit.png"');
  });

  it('renders a neutral avatar for online guests', () => {
    const markup = renderToStaticMarkup(createElement(OnlineAvatarBadge, { guest: true }));

    expect(markup).toContain('data-avatar-id="guest"');
    expect(markup).toContain('data-avatar-shape="round"');
    expect(markup).toContain('aria-label="Gastavatar"');
    expect(markup).not.toContain('data-avatar-image');
  });
});
