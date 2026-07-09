import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineGameRewardNotice } from '@/online/client/OnlineGameRewardNotice';

describe('online game reward notice', () => {
  it('shows the awarded coins to the winner', () => {
    const markup = renderToStaticMarkup(createElement(OnlineGameRewardNotice, { amount: 75 }));

    expect(markup).toContain('+75 Münzen erhalten');
    expect(markup).toContain('role="status"');
  });

  it('renders nothing without a reward', () => {
    expect(renderToStaticMarkup(createElement(OnlineGameRewardNotice, { amount: null }))).toBe('');
  });
});
