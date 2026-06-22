import { LocalGame } from '@/components/game/LocalGame';
import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';
import { isMobileDebugEnabled } from '@/components/debug/mobile-debug';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { isLocalBotDebugEnabled } from '@/lib/bot-debug';

export default async function LocalPlayPage({ searchParams }: { searchParams: Promise<{ debugMobile?: string; debugBots?: string }> }) {
  const { debugMobile, debugBots } = await searchParams;
  const botDebugEnabled = isLocalBotDebugEnabled(debugBots, process.env.NODE_ENV);

  return (
    <main className="okey-page">
      <MobileDebugBootstrap enabled={isMobileDebugEnabled(debugMobile, process.env.NODE_ENV !== 'production')} />
      {isMobileDebugEnabled(debugMobile, process.env.NODE_ENV !== 'production') ? <ClientHydrationProbe /> : null}
      <LocalGame botDebugEnabled={botDebugEnabled} />
    </main>
  );
}
