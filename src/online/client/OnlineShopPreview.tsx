import Link from 'next/link';
import { de } from '@/i18n/de';

export function OnlineShopPreview() {
  return (
    <aside className="okey-online-shop-preview" aria-labelledby="online-shop-preview-title">
      <div>
        <p className="okey-online-shop-kicker">{de.auth.shopPreviewKicker}</p>
        <h2 id="online-shop-preview-title">{de.auth.shopComingSoon}</h2>
        <p>{de.auth.shopPreviewText}</p>
      </div>
      <ul aria-label={de.auth.shopPreviewCategoriesLabel}>
        {de.auth.shopPreviewCategories.map((category) => (
          <li key={category}>{category}</li>
        ))}
      </ul>
      <Link className="okey-button-secondary w-fit px-4 py-2 text-sm" href="/online/shop">
        {de.auth.shopLink}
      </Link>
    </aside>
  );
}
