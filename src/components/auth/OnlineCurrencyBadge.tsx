import { de } from '@/i18n/de';

export const defaultOnlineCurrencyBalance = 0;

export function OnlineCurrencyBadge({ balance = defaultOnlineCurrencyBalance }: Readonly<{ balance?: number }>) {
  const safeBalance = Number.isFinite(balance) ? Math.max(0, Math.floor(balance)) : defaultOnlineCurrencyBalance;
  const label = `${safeBalance} ${de.auth.coins}`;

  return (
    <span className="okey-online-currency-badge" data-currency-balance={safeBalance} aria-label={label}>
      <span className="okey-online-currency-coin" aria-hidden="true">₺</span>
      <span>{label}</span>
    </span>
  );
}
