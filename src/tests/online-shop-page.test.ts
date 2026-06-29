import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GET as getShopReadModel } from '@/app/api/online/shop/route';
import { OnlineShopPage, OnlineShopView } from '@/online/client/OnlineShopPage';
import { de } from '@/i18n/de';
import type { ShopReadModel } from '@/online/shop/shop-read-model';
import { shopCategories, shopItems } from '@/online/shop/shop-items';

describe('online shop page', () => {
  it('renders the shop read API response without purchase controls', async () => {
    const response = getShopReadModel();
    const readModel = (await response.json()) as ShopReadModel;
    const markup = renderToStaticMarkup(createElement(OnlineShopView, { readModel, status: 'ready' }));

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

  it('shows a stable loading state before the request completes', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopPage));

    expect(markup).toContain(de.shop.loading);
    expect(markup).toContain('role="status"');
  });

  it('shows a stable error state without shop actions', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopView, { status: 'error' }));

    expect(markup).toContain(de.shop.loadError);
    expect(markup).toContain('role="alert"');
    expect(markup).not.toContain('<button');
  });
});
