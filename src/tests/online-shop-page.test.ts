import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineShopPage } from '@/online/client/OnlineShopPage';
import { de } from '@/i18n/de';
import { shopCategories, shopItems } from '@/online/shop/shop-items';

describe('online shop page', () => {
  it('shows the static shop foundations without purchase controls', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopPage));

    expect(markup).toContain('Shop');
    expect(markup).toContain('Schalte später Avatare, Rahmen und Tischdesigns frei.');
    expect(markup).toContain('0 Münzen');
    expect(markup).toContain('href="/online?access=guest"');

    for (const category of shopCategories) {
      expect(markup).toContain(de.shop.categoryLabels[category]);
    }

    for (const item of shopItems) {
      expect(markup).toContain(item.name);
      expect(markup).toContain(`Preis: ${item.price} Münzen`);
      expect(markup).toContain(`Seltenheit: ${de.shop.rarityLabels[item.rarity]}`);
    }

    expect(markup.match(/Bald verfügbar/g)).toHaveLength(14);
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('Kaufen');
  });
});
