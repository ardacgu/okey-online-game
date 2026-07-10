import Image from 'next/image';
import { de } from '@/i18n/de';
import { defaultShopAvatarItemId, getShopAvatarAsset } from '@/online/shop/shop-avatar-assets';

export const defaultOnlineAvatarId = defaultShopAvatarItemId;

type OnlineAvatarBadgeProps = Readonly<{
  guest?: boolean;
  showLabel?: boolean;
  avatarId?: string;
  frameId?: string;
}>;

export function OnlineAvatarBadge({
  guest = false,
  showLabel = false,
  avatarId = defaultOnlineAvatarId,
  frameId = 'frame-wood',
}: OnlineAvatarBadgeProps) {
  const normalizedFrameId = normalizeCosmeticId(frameId, 'frame-', 'wood');
  const avatarAsset = getShopAvatarAsset(avatarId);
  const label = guest ? de.auth.guestAvatar : avatarAsset.alt;

  return (
    <span className="okey-online-avatar-with-label">
      <span
        className={`okey-online-avatar ${guest ? 'okey-online-avatar-guest' : 'okey-online-avatar-has-image'} okey-online-frame-${normalizedFrameId}`}
        data-avatar-id={guest ? 'guest' : avatarAsset.id}
        data-avatar-image={guest ? undefined : avatarAsset.src}
        data-avatar-shape={guest ? 'round' : 'rounded-square'}
        data-frame-id={frameId}
        role="img"
        aria-label={label}
      >
        {guest ? <span aria-hidden="true" /> : (
          <Image alt="" height={1254} sizes="64px" src={avatarAsset.src} width={1254} />
        )}
      </span>
      {showLabel ? <span className="okey-online-avatar-label">{label}</span> : null}
    </span>
  );
}

function normalizeCosmeticId(value: string, prefix: string, fallback: string): string {
  const normalized = value.startsWith(prefix) ? value.slice(prefix.length) : value;

  return /^[a-z0-9-]+$/.test(normalized) ? normalized : fallback;
}
