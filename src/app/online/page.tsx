import { OnlineLobby } from '@/online/client/OnlineLobby';
import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';
import { isMobileDebugEnabled } from '@/components/debug/mobile-debug';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { MobileLobbyFallback } from '@/components/online/MobileLobbyFallback';

export default async function OnlinePage({ searchParams }: { searchParams: Promise<{ debugMobile?: string }> }) {
  const { debugMobile } = await searchParams;

  return (
    <>
      <MobileDebugBootstrap enabled={isMobileDebugEnabled(debugMobile, process.env.NODE_ENV !== 'production')} />
      <ClientHydrationProbe />
      <OnlineLobby />
      <MobileLobbyFallback />
    </>
  );
}
