import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineShopPage } from '@/online/client/OnlineShopPage';
import { de } from '@/i18n/de';

describe('online shop page', () => {
  it('shows the static shop foundations without purchase controls', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopPage));

    expect(markup).toContain('Shop');
    expect(markup).toContain('Schalte später Avatare, Rahmen und Tischdesigns frei.');
    expect(markup).toContain('0 Münzen');
    expect(markup).toContain('href="/online?access=guest"');

    for (const category of de.shop.categories) {
      expect(markup).toContain(category.title);
      for (const item of category.items) {
        expect(markup).toContain(item);
      }
    }

    expect(markup.match(/Bald verfügbar/g)).toHaveLength(14);
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('Kaufen');
  });
});
