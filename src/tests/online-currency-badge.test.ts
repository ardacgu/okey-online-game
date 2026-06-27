import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  defaultOnlineCurrencyBalance,
  OnlineCurrencyBadge,
} from '@/components/auth/OnlineCurrencyBadge';

describe('online currency badge', () => {
  it('renders a static zero balance without profile or persistence data', () => {
    const markup = renderToStaticMarkup(createElement(OnlineCurrencyBadge));

    expect(defaultOnlineCurrencyBalance).toBe(0);
    expect(markup).toContain('data-currency-balance="0"');
    expect(markup).toContain('0 Münzen');
  });
});
