import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ProfileInventoryView } from '@/components/auth/ProfileInventory';
import { de } from '@/i18n/de';
import { buildSupabaseShopReadModelFromRows } from '@/online/shop/shop-supabase-read-service';

describe('online profile inventory', () => {
  it('shows only owned avatars with matching images and marks the active avatar', () => {
    const shop = buildSupabaseShopReadModelFromRows({
      itemRows: [
        { id: 'avatar-simit', name: 'Simit', category: 'avatar', rarity: 'wood', price: 0, available: true, description: null },
        { id: 'frame-gold', name: 'Gold', category: 'frame', rarity: 'gold', price: 1000, available: true, description: null },
        { id: 'table-bazaar', name: 'Bazaar', category: 'table', rarity: 'gold', price: 1200, available: true, description: null },
      ],
      walletRow: { user_id: 'user-1', coin_balance: 400 },
      ownedItemRows: [
        { user_id: 'user-1', item_id: 'avatar-simit' },
        { user_id: 'user-1', item_id: 'frame-gold' },
      ],
      selectionRow: {
        user_id: 'user-1',
        selected_avatar_id: 'avatar-simit',
        selected_frame_id: null,
        selected_table_design_id: null,
      },
    });
    const markup = renderToStaticMarkup(createElement(ProfileInventoryView, { shop }));

    expect(markup).toContain(de.shop.inventoryTitle);
    expect(markup).toContain('400 Münzen');
    expect(markup).toContain('data-avatar-id="avatar-simit"');
    expect(markup).toContain('data-avatar-image="/shop/avatars/avatar-simit.png"');
    expect(markup).toContain('%2Fshop%2Favatars%2Favatar-simit.png');
    expect(markup).toContain('Simit');
    expect(markup).not.toContain('>Rahmen<');
    expect(markup).not.toContain('>Tischdesigns<');
    expect(markup).not.toContain('>Gold<');
    expect(markup).not.toContain('Bazaar');
    expect(markup).toContain(de.shop.active);
  });

  it('offers the shared selection callback only for non-active owned avatars', () => {
    const onEquip = vi.fn();
    const shop = buildSupabaseShopReadModelFromRows({
      itemRows: [
        { id: 'avatar-simit', name: 'Simit', category: 'avatar', rarity: 'wood', price: 0, available: true, description: null },
        { id: 'avatar-cay', name: 'Çay', category: 'avatar', rarity: 'diamond', price: 2000, available: true, description: null },
        { id: 'frame-wood', name: 'Holz', category: 'frame', rarity: 'wood', price: 0, available: true, description: null },
        { id: 'table-classic', name: 'Klassisch', category: 'table', rarity: 'common', price: 0, available: true, description: null },
      ],
      walletRow: null,
      ownedItemRows: [
        { user_id: 'user-1', item_id: 'avatar-simit' },
        { user_id: 'user-1', item_id: 'avatar-cay' },
        { user_id: 'user-1', item_id: 'frame-wood' },
        { user_id: 'user-1', item_id: 'table-classic' },
      ],
      selectionRow: {
        user_id: 'user-1',
        selected_avatar_id: 'avatar-simit',
        selected_frame_id: null,
        selected_table_design_id: null,
      },
    });

    const markup = renderToStaticMarkup(createElement(ProfileInventoryView, { shop, onEquip }));

    expect(markup.match(/Auswählen/g)).toHaveLength(1);
    expect(markup).toContain('%2Fshop%2Favatars%2Favatar-cay.png');
    expect(markup).not.toContain('Ausrüsten');
    expect(markup).not.toContain('Klassisch');
    expect(onEquip).not.toHaveBeenCalled();
  });

  it('shows the free simit as the active standard instead of an empty contradictory inventory', () => {
    const shop = buildSupabaseShopReadModelFromRows({
      itemRows: [
        { id: 'avatar-simit', name: 'Simit', category: 'avatar', rarity: 'wood', price: 0, available: true, description: null },
      ],
      walletRow: { user_id: 'user-1', coin_balance: 0 },
      ownedItemRows: [],
      selectionRow: null,
    });
    const markup = renderToStaticMarkup(createElement(ProfileInventoryView, { shop }));

    expect(markup).toContain(de.shop.activeStandardAvatar);
    expect(markup).toContain(de.shop.standardAvatarIncluded);
    expect(markup).toContain('data-avatar-shape="rounded-square"');
    expect(markup).not.toContain(de.shop.noOwnedAvatars);
  });
});
