import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  defaultOnlineCurrencyBalance,
  OnlineCurrencyBadge,
} from '@/components/auth/OnlineCurrencyBadge';

describe('online currency badge', () => {
  it('keeps zero as the safe fallback balance', () => {
    const markup = renderToStaticMarkup(createElement(OnlineCurrencyBadge));

    expect(defaultOnlineCurrencyBalance).toBe(0);
    expect(markup).toContain('data-currency-balance="0"');
    expect(markup).toContain('0 Münzen');
  });

  it('renders a current server-provided wallet balance', () => {
    const markup = renderToStaticMarkup(createElement(OnlineCurrencyBadge, { balance: 375 }));

    expect(markup).toContain('data-currency-balance="375"');
    expect(markup).toContain('375 Münzen');
  });
});
