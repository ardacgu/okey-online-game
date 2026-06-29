import Link from 'next/link';
import { de } from '@/i18n/de';
import { shopCategories, shopItems } from '@/online/shop/shop-items';

export function OnlineShopPage() {
  return (
    <main className="okey-page">
      <section className="okey-page-shell min-h-screen py-20">
        <div className="okey-card mx-auto max-w-4xl rounded-[1.25rem] p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-4xl font-black tracking-tight text-[#23180f]">{de.shop.title}</h1>
              <p className="mt-2 text-[#5f452e]">{de.shop.subtitle}</p>
            </div>
            <p className="rounded-full border border-[#7a4b25]/20 px-4 py-2 font-black text-[#3b2415]">
              {de.shop.balance}
            </p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {shopCategories.map((category, categoryIndex) => (
              <section key={category} aria-labelledby={`shop-category-${categoryIndex}`}>
                <h2 className="text-xl font-black text-[#3b2415]" id={`shop-category-${categoryIndex}`}>
                  {de.shop.categoryLabels[category]}
                </h2>
                <ul className="mt-3 grid gap-2">
                  {shopItems.filter((item) => item.category === category).map((item) => (
                    <li className="rounded-xl border border-[#7a4b25]/15 bg-[#fff8ea]/45 p-3" key={item.id}>
                      <p className="font-bold text-[#3b2415]">{item.name}</p>
                      <p className="mt-1 text-xs text-[#5f452e]">
                        {de.shop.priceLabel}: {item.price} {de.auth.coins} · {de.shop.rarityLabel}:{' '}
                        {de.shop.rarityLabels[item.rarity]}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#7a5a2e]">{de.shop.unavailable}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <Link className="okey-button-secondary mt-8 inline-block px-4 py-3 text-sm" href="/online?access=guest">
            {de.shop.backToLobby}
          </Link>
        </div>
      </section>
    </main>
  );
}
