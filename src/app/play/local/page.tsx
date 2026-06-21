import { LocalGame } from '@/components/game/LocalGame';
import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';
import { isMobileDebugEnabled } from '@/components/debug/mobile-debug';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';

export default async function LocalPlayPage({ searchParams }: { searchParams: Promise<{ debugMobile?: string }> }) {
  const { debugMobile } = await searchParams;

  return (
    <main className="okey-page">
      <MobileDebugBootstrap enabled={isMobileDebugEnabled(debugMobile, process.env.NODE_ENV !== 'production')} />
      {isMobileDebugEnabled(debugMobile, process.env.NODE_ENV !== 'production') ? <ClientHydrationProbe /> : null}
      <LocalGame />
    </main>
  );
}
