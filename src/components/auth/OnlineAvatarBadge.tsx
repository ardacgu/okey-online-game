import { de } from '@/i18n/de';

export const defaultOnlineAvatarId = 'simit';

type OnlineAvatarBadgeProps = Readonly<{
  guest?: boolean;
  showLabel?: boolean;
}>;

export function OnlineAvatarBadge({ guest = false, showLabel = false }: OnlineAvatarBadgeProps) {
  const avatarId = guest ? 'guest' : defaultOnlineAvatarId;
  const label = guest ? de.auth.guestAvatar : de.auth.defaultAvatar;

  return (
    <span className="okey-online-avatar-with-label">
      <span
        className={`okey-online-avatar okey-online-avatar-${avatarId}`}
        data-avatar-id={avatarId}
        role="img"
        aria-label={label}
      >
        <span aria-hidden="true" />
      </span>
      {showLabel ? <span className="okey-online-avatar-label">{label}</span> : null}
    </span>
  );
}
