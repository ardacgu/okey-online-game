import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OnlineAccountBarView } from '@/components/auth/OnlineAccountBar';

describe('online account bar', () => {
  it('shows current wallet and equipped avatar data for a signed-in user', () => {
    const markup = renderToStaticMarkup(createElement(OnlineAccountBarView, {
      user: { displayName: 'Ada' },
      guestAccess: false,
      balance: 425,
      avatarId: 'avatar-cay',
      frameId: 'frame-gold',
      busy: false,
      error: '',
      onLogout: vi.fn(),
      onResetGuestAccess: vi.fn(),
    }));

    expect(markup).toContain('Ada');
    expect(markup).toContain('data-currency-balance="425"');
    expect(markup).toContain('data-avatar-id="avatar-cay"');
    expect(markup).toContain('data-avatar-image="/shop/avatars/avatar-cay.png"');
    expect(markup).toContain('data-avatar-shape="rounded-square"');
    expect(markup).toContain('%2Fshop%2Favatars%2Favatar-cay.png');
    expect(markup).toContain('data-frame-id="frame-gold"');
    expect(markup).toContain('href="/profile"');
  });
});
