import { OnlineLobby } from '@/online/client/OnlineLobby';
import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';
import { isMobileDebugEnabled, isMobileEmergencyControlsEnabled } from '@/components/debug/mobile-debug';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { MobileLobbyFallback } from '@/components/online/MobileLobbyFallback';

export default async function OnlinePage({ searchParams }: { searchParams: Promise<{ debugMobile?: string; emergencyControls?: string }> }) {
  const { debugMobile, emergencyControls } = await searchParams;
  const isDevelopment = process.env.NODE_ENV !== 'production';

  return (
    <>
      <MobileDebugBootstrap enabled={isMobileDebugEnabled(debugMobile, isDevelopment)} />
      <ClientHydrationProbe />
      <OnlineLobby />
      <MobileLobbyFallback enabled={isMobileEmergencyControlsEnabled(emergencyControls, isDevelopment)} />
    </>
  );
}
