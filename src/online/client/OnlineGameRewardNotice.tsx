import { de } from '@/i18n/de';

export function OnlineGameRewardNotice({ amount }: Readonly<{ amount: number | null | undefined }>) {
  if (!amount || amount <= 0) {
    return null;
  }

  return (
    <p className="mt-1 text-sm font-black text-[#0c7a62]" role="status">
      {de.shop.winReward(amount)}
    </p>
  );
}
