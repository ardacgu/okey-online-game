import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';
import { isMobileDebugEnabled, isMobileEmergencyControlsEnabled } from '@/components/debug/mobile-debug';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { MobileLobbyFallback } from '@/components/online/MobileLobbyFallback';
import { OnlineAccessGate } from '@/components/auth/OnlineAccessGate';

export default async function OnlinePage({ searchParams }: { searchParams: Promise<{ access?: string; debugMobile?: string; emergencyControls?: string }> }) {
  const { access, debugMobile, emergencyControls } = await searchParams;
  const isDevelopment = process.env.NODE_ENV !== 'production';

  return (
    <>
      <MobileDebugBootstrap enabled={isMobileDebugEnabled(debugMobile, isDevelopment)} />
      <ClientHydrationProbe />
      <OnlineAccessGate initialGuestAccess={access === 'guest'} />
      <MobileLobbyFallback enabled={isMobileEmergencyControlsEnabled(emergencyControls, isDevelopment)} />
    </>
  );
}
