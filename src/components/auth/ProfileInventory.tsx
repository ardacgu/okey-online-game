'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { de } from '@/i18n/de';
import { getShopAvatarAsset } from '@/online/shop/shop-avatar-assets';
import type { ShopReadModel } from '@/online/shop/shop-read-model';
import {
  loadOnlineShopReadModel,
  readShopActionError,
  selectOnlineShopItem,
} from '@/online/client/online-shop-client';
import { OnlineAvatarBadge } from './OnlineAvatarBadge';

export function ProfileInventory({ displayName }: Readonly<{ displayName: string }>) {
  const [shop, setShop] = useState<ShopReadModel | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let disposed = false;

    void loadOnlineShopReadModel().then(
      (readModel) => {
        if (!disposed) {
          setShop(readModel);
        }
      },
      () => {
        if (!disposed) {
          setError(de.shop.inventoryLoadError);
        }
      },
    );

    return () => {
      disposed = true;
    };
  }, []);

  async function equip(itemId: string) {
    if (pendingItemId) {
      return;
    }

    setPendingItemId(itemId);
    setError('');

    try {
      const result = await selectOnlineShopItem(itemId);

      if (!result.ok) {
        setError(readShopActionError(result.error));
        return;
      }

      setShop(result.shop);
    } catch {
      setError(de.shop.actionErrors.SELECTION_FAILED);
    } finally {
      setPendingItemId(null);
    }
  }

  return <ProfileInventoryView displayName={displayName} error={error} onEquip={(itemId) => void equip(itemId)} pendingItemId={pendingItemId} shop={shop} />;
}

export function ProfileInventoryView({
  shop,
  displayName = '',
  pendingItemId = null,
  error = '',
  onEquip,
}: Readonly<{
  shop: ShopReadModel | null;
  displayName?: string;
  pendingItemId?: string | null;
  error?: string;
  onEquip?: (itemId: string) => void;
}>) {
  const ownedAvatars = shop?.items.filter((item) => item.category === 'avatar' && item.owned) ?? [];
  const standardAvatar = shop?.items.find((item) => item.id === 'avatar-simit');
  const displayedAvatars = standardAvatar && !ownedAvatars.some((item) => item.id === standardAvatar.id)
    ? [standardAvatar, ...ownedAvatars]
    : ownedAvatars;
  const activeAvatar = ownedAvatars.find((item) => item.selected) ?? standardAvatar;
  const activeAvatarAsset = getShopAvatarAsset(activeAvatar?.id);

  return (
    <section className="okey-profile-avatar-area" aria-labelledby="profile-inventory-title">
      <div className="okey-profile-avatar-hero">
        <OnlineAvatarBadge avatarId={activeAvatarAsset.id} />
        <div>
          <p className="okey-eyebrow">{de.shop.activeAvatar}</p>
          <h2>{activeAvatar?.name ?? activeAvatarAsset.name}</h2>
          {displayName ? <p>{displayName}</p> : null}
        </div>
        {shop ? (
          <strong className="okey-profile-coin-balance">₺ {shop.coinBalance} {de.auth.coins}</strong>
        ) : null}
      </div>

      {error ? <p className="okey-profile-inventory-message is-error" role="alert">{error}</p> : null}
      {!shop && !error ? <p className="okey-profile-inventory-message" role="status">{de.shop.loading}</p> : null}

      {shop ? (
        <div className="okey-profile-avatar-collection">
          <div className="okey-profile-avatar-heading">
            <div>
              <p className="okey-eyebrow">{de.shop.inventoryKicker}</p>
              <h2 id="profile-inventory-title">{de.shop.inventoryTitle}</h2>
            </div>
            <span>{ownedAvatars.length} gekauft · {de.shop.standardAvatarIncluded}</span>
          </div>
          {displayedAvatars.length === 0 ? (
            <p className="okey-profile-inventory-message">{de.shop.noOwnedAvatars}</p>
          ) : (
            <ul className="okey-profile-avatar-grid">
              {displayedAvatars.map((item) => {
                const asset = getShopAvatarAsset(item.id);
                const isActive = item.id === activeAvatar?.id;
                const isUnownedStandard = item.id === 'avatar-simit' && !item.owned;

                return (
                  <li className={`okey-profile-avatar-card${isActive ? ' is-active' : ''}`} key={item.id}>
                    <Image alt={asset.alt} data-avatar-shape="rounded-square" height={1254} sizes="140px" src={asset.src} width={1254} />
                    <div>
                      <strong>{item.name}</strong>
                      <span>{de.shop.rarityLabels[item.rarity]}</span>
                    </div>
                    {isActive ? (
                      <p>{isUnownedStandard ? de.shop.activeStandardAvatar : de.shop.active}</p>
                    ) : isUnownedStandard ? (
                      <p>{de.shop.standardAvatar}</p>
                    ) : (
                      <button
                        disabled={pendingItemId !== null}
                        onClick={() => onEquip?.(item.id)}
                        type="button"
                      >
                        {pendingItemId === item.id ? de.shop.selectingAvatar : de.shop.selectAvatar}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
