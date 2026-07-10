import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineShopPage, OnlineShopView } from '@/online/client/OnlineShopPage';
import { de } from '@/i18n/de';
import { buildSupabaseShopReadModelFromRows } from '@/online/shop/shop-supabase-read-service';
import { shopItems } from '@/online/shop/shop-items';

const avatarItems = shopItems.filter((item) => item.category === 'avatar');

describe('online shop page', () => {
  it('renders only avatars with images and server-backed purchase controls', () => {
    const readModel = buildSupabaseShopReadModelFromRows({
      itemRows: shopItems.map((item) => ({
        ...item,
        available: true,
        description: null,
      })),
      walletRow: { user_id: 'user-1', coin_balance: 5000 },
      ownedItemRows: [],
      selectionRow: null,
    });
    const markup = renderToStaticMarkup(createElement(OnlineShopView, { readModel, status: 'ready' }));

    expect(markup).toContain('Avatar-Shop');
    expect(markup).toContain(de.shop.subtitle);
    expect(markup).toContain('5000 Münzen');
    expect(markup).toContain('href="/online"');

    for (const item of avatarItems) {
      expect(markup).toContain(item.name);
      expect(markup).toContain(`%2Fshop%2Favatars%2F${item.id}.png`);
      expect(markup).toContain(de.shop.rarityLabels[item.rarity]);
    }

    expect(markup.match(/class="okey-avatar-shop-card"/g)).toHaveLength(5);
    expect(markup).not.toContain('>Rahmen<');
    expect(markup).not.toContain('>Tischdesigns<');
    expect(markup).not.toContain('>Türkisches Café<');
    expect(markup).toContain(de.shop.notPurchased);
    expect(markup).toContain(de.shop.buy);
    expect(markup).not.toContain(de.shop.equip);
  });

  it('shows a stable loading state before the request completes', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopPage));

    expect(markup).toContain(de.shop.loading);
    expect(markup).toContain('role="status"');
  });

  it('shows purchased avatars without offering equipment controls', () => {
    const readModel = buildSupabaseShopReadModelFromRows({
      itemRows: avatarItems.map((item) => ({ ...item, available: true, description: null })),
      walletRow: { user_id: 'user-1', coin_balance: 0 },
      ownedItemRows: [{ user_id: 'user-1', item_id: 'avatar-simit' }],
      selectionRow: {
        user_id: 'user-1',
        selected_avatar_id: 'avatar-simit',
        selected_frame_id: null,
        selected_table_design_id: null,
      },
    });
    const markup = renderToStaticMarkup(createElement(OnlineShopView, { readModel, status: 'ready' }));

    expect(markup).toContain(de.shop.purchased);
    expect(markup).toContain(de.shop.insufficientFunds);
    expect(markup).not.toContain(de.shop.equip);
    expect(markup).not.toContain(de.shop.active);
    expect(markup).toContain('disabled');
  });

  it('shows a stable error state without shop actions', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopView, { status: 'error' }));

    expect(markup).toContain(de.shop.loadError);
    expect(markup).toContain('role="alert"');
    expect(markup).not.toContain('<button');
  });
});
