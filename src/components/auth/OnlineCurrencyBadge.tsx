import { de } from '@/i18n/de';

export const defaultOnlineCurrencyBalance = 0;

export function OnlineCurrencyBadge() {
  const label = `${defaultOnlineCurrencyBalance} ${de.auth.coins}`;

  return (
    <span className="okey-online-currency-badge" data-currency-balance={defaultOnlineCurrencyBalance} aria-label={label}>
      <span className="okey-online-currency-coin" aria-hidden="true">₺</span>
      <span>{label}</span>
    </span>
  );
}
