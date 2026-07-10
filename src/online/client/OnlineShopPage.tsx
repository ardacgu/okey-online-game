'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { de } from '@/i18n/de';
import { findShopAvatarAsset } from '@/online/shop/shop-avatar-assets';
import type { ShopReadModel } from '@/online/shop/shop-read-model';
import {
  loadOnlineShopReadModel,
  purchaseOnlineShopItem,
  readShopActionError,
} from './online-shop-client';

type OnlineShopViewProps =
  | Readonly<{ status: 'loading' | 'error'; readModel?: never }>
  | Readonly<{
      status: 'ready';
      readModel: ShopReadModel;
      pendingItemId?: string | null;
      actionError?: string | null;
      onBuy?: (itemId: string) => void;
    }>;

export function OnlineShopPage() {
  const [readModel, setReadModel] = useState<ShopReadModel | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const purchaseRequestIds = useRef(new Map<string, string>());

  useEffect(() => {
    const controller = new AbortController();

    async function loadShop() {
      try {
        const nextReadModel = await loadOnlineShopReadModel();

        if (controller.signal.aborted) {
          return;
        }
        setReadModel(nextReadModel);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        console.error('Online shop read failed.', error);
        setLoadFailed(true);
      }
    }

    void loadShop();

    return () => controller.abort();
  }, []);

  if (loadFailed) {
    return <OnlineShopView status="error" />;
  }

  if (!readModel) {
    return <OnlineShopView status="loading" />;
  }

  async function buyItem(itemId: string) {
    if (pendingItemId) {
      return;
    }

    const requestId = purchaseRequestIds.current.get(itemId) ?? createPurchaseRequestId();
    purchaseRequestIds.current.set(itemId, requestId);
    setPendingItemId(itemId);
    setActionError(null);

    try {
      const result = await purchaseOnlineShopItem(itemId, requestId);

      if (!result.ok) {
        setActionError(readShopActionError(result.error));
        return;
      }

      purchaseRequestIds.current.delete(itemId);
      setReadModel(result.shop);
    } catch {
      setActionError(de.shop.actionErrors.PURCHASE_FAILED);
    } finally {
      setPendingItemId(null);
    }
  }

  return (
    <OnlineShopView
      actionError={actionError}
      onBuy={(itemId) => void buyItem(itemId)}
      pendingItemId={pendingItemId}
      readModel={readModel}
      status="ready"
    />
  );
}

export function OnlineShopView(props: OnlineShopViewProps) {
  const avatarItems = props.status === 'ready'
    ? props.readModel.items.filter((item) => item.category === 'avatar')
    : [];

  return (
    <main className="okey-page okey-avatar-shop-page">
      <section className="okey-page-shell okey-avatar-shop-shell">
        <header className="okey-avatar-shop-header">
          <div className="okey-avatar-shop-header-copy">
            <p className="okey-eyebrow">Okey Online</p>
            <h1>{de.shop.title}</h1>
            <p>{de.shop.subtitle}</p>
          </div>
          <div className="okey-avatar-shop-header-actions">
            {props.status === 'ready' ? (
              <p className="okey-avatar-shop-balance" aria-label={`${props.readModel.coinBalance} ${de.auth.coins}`}>
                <span aria-hidden="true">₺</span>
                <strong>{props.readModel.coinBalance}</strong> {de.auth.coins}
              </p>
            ) : null}
            <Link className="okey-avatar-shop-back" href="/online">
              ← {de.shop.backToLobby}
            </Link>
          </div>
        </header>

        {props.status === 'ready' ? (
          <>
            {props.actionError ? (
              <p className="okey-avatar-shop-error" role="alert">{props.actionError}</p>
            ) : null}
            <section className="okey-avatar-shop-collection" aria-labelledby="avatar-shop-collection-title">
              <div className="okey-avatar-shop-section-heading">
                <div>
                  <p className="okey-eyebrow">Deine neue Spielfigur</p>
                  <h2 id="avatar-shop-collection-title">Avatare</h2>
                </div>
                <Link href="/profile">Im Profil auswählen →</Link>
              </div>
              <ul className="okey-avatar-shop-grid">
                {avatarItems.map((item, itemIndex) => {
                  const avatarAsset = findShopAvatarAsset(item.id);
                  const isPending = props.pendingItemId === item.id;
                  const lacksCoins = item.available && !item.owned && !item.canBuy;
                  const statusLabel = item.owned
                    ? de.shop.purchased
                    : lacksCoins
                      ? de.shop.insufficientFunds
                      : item.statusLabel;

                  return (
                    <li className="okey-avatar-shop-card" key={item.id}>
                      <div className="okey-avatar-shop-image-wrap">
                        {avatarAsset ? (
                          <Image
                            alt={avatarAsset.alt}
                            className="okey-avatar-shop-image"
                            height={1254}
                            loading={itemIndex < 3 ? 'eager' : 'lazy'}
                            sizes="(max-width: 620px) 82vw, (max-width: 1050px) 40vw, 20vw"
                            src={avatarAsset.src}
                            width={1254}
                          />
                        ) : (
                          <p className="okey-avatar-shop-image-missing">Avatar-Bild fehlt</p>
                        )}
                        <span className={`okey-avatar-shop-rarity okey-avatar-shop-rarity-${item.rarity}`}>
                          {de.shop.rarityLabels[item.rarity]}
                        </span>
                      </div>
                      <div className="okey-avatar-shop-card-body">
                        <div className="okey-avatar-shop-card-title">
                          <h3>{item.name}</h3>
                          <p><strong>{item.price}</strong> {de.auth.coins}</p>
                        </div>
                        <p className={`okey-avatar-shop-status${item.owned ? ' is-owned' : lacksCoins ? ' is-blocked' : ''}`}>
                          {statusLabel}
                        </p>
                        {item.owned ? (
                          <button className="okey-avatar-shop-purchased" disabled type="button">{de.shop.purchased}</button>
                        ) : item.available ? (
                          <button
                            className="okey-button okey-avatar-shop-buy"
                            disabled={isPending || !item.canBuy}
                            onClick={() => props.onBuy?.(item.id)}
                            title={lacksCoins ? de.shop.insufficientFunds : undefined}
                            type="button"
                          >
                            {isPending ? de.shop.buying : de.shop.buy}
                          </button>
                        ) : (
                          <button className="okey-avatar-shop-unavailable" disabled type="button">{de.shop.unavailable}</button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        ) : (
          <section className="okey-avatar-shop-state" role={props.status === 'error' ? 'alert' : 'status'}>
            <p>{props.status === 'error' ? de.shop.loadError : de.shop.loading}</p>
          </section>
        )}

        <footer className="okey-avatar-shop-footer">
          <p>Gekaufte Avatare verwaltest du in deinem Profil.</p>
          <Link href="/profile">Zum Profil</Link>
          <Link href="/online">
            {de.shop.backToLobby}
          </Link>
        </footer>
      </section>
    </main>
  );
}

function createPurchaseRequestId(): string {
  return globalThis.crypto.randomUUID();
}
