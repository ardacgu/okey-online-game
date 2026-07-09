import { de } from '@/i18n/de';
import { OnlineAvatarBadge } from './OnlineAvatarBadge';

type OnlineProfileOverviewProps = Readonly<{
  displayName: string;
}>;

export function OnlineProfileOverview({ displayName }: OnlineProfileOverviewProps) {
  return (
    <section className="okey-online-profile-overview" aria-label={de.auth.profileOverview}>
      <OnlineAvatarBadge />
      <div className="okey-online-profile-identity">
        <span>{de.auth.displayName}</span>
        <strong>{displayName}</strong>
      </div>
    </section>
  );
}
