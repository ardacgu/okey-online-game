import Link from 'next/link';
import Image from 'next/image';
import { de } from '@/i18n/de';
import { LocalGameLaunchButton } from '@/components/game/LocalGameLaunchButton';
import { HowToPlayModal } from '@/components/home/HowToPlayModal';
import { canUseDebugRoutes } from '@/components/debug/debug-route-access';

export default function Home() {
  const showDebugLink = canUseDebugRoutes() && (process.env.NEXT_PUBLIC_SHOW_DEBUG_LINK === '1' || process.env.SHOW_DEBUG_LINK === '1');

  return (
    <main className="okey-page okey-home-page">
      <header className="okey-home-brand" aria-label={de.common.appName}>
        <Image
          src="/images/okey-logo.png"
          alt="Okey Online Logo"
          width={92}
          height={92}
          priority
          className="okey-brand-logo okey-home-logo rounded-full"
        />
        <div>
          <strong>{de.home.greeting}</strong>
        </div>
      </header>

      <section className="okey-home-menu" aria-labelledby="home-title">
        <p className="okey-home-kicker">{de.common.developmentNotice}</p>
        <h1 id="home-title">{de.common.appName}</h1>
        <p className="okey-home-subtitle">{de.home.subtitle}</p>

        <nav className="okey-home-actions" aria-label="Hauptmenü">
          <LocalGameLaunchButton />
          <Link
            className="okey-home-button okey-home-button-secondary"
            href="/online"
          >
            {de.common.onlineGameLink}
          </Link>
          <HowToPlayModal />
          {showDebugLink ? (
            <Link className="okey-home-debug-link" href="/debug-game">
              {de.common.debugLink}
            </Link>
          ) : null}
        </nav>
      </section>

      <nav className="okey-home-bottom-nav" aria-label="Schnellmenü">
        <LocalGameLaunchButton variant="bottom" />
        <Link className="okey-home-bottom-item" href="/online">
          <span aria-hidden="true">◉</span>
          <div>
            <strong>{de.home.onlineInfoTitle}</strong>
            <p>{de.home.onlineInfoText}</p>
          </div>
        </Link>
        <button className="okey-home-bottom-item" type="button" aria-disabled="true" disabled>
          <span aria-hidden="true">♜</span>
          <div>
            <strong>{de.home.futureInfoTitle}</strong>
            <p>{de.home.futureInfoText}</p>
          </div>
        </button>
        <button className="okey-home-bottom-item" type="button" aria-disabled="true" disabled>
          <span aria-hidden="true">↗</span>
          <div>
            <strong>{de.home.rankingInfoTitle}</strong>
            <p>{de.home.rankingInfoText}</p>
          </div>
        </button>
      </nav>
    </main>
  );
}
