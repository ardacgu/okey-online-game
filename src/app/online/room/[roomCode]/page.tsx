import { OnlineRoomClient } from '@/online/client/OnlineRoomClient';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { MobileRoomFallback } from '@/components/online/MobileRoomFallback';
import { isMobileEmergencyControlsEnabled } from '@/components/debug/mobile-debug';

export default async function OnlineRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ roomCode: string }>;
  searchParams: Promise<{ emergencyControls?: string }>;
}) {
  const { roomCode } = await params;
  const { emergencyControls } = await searchParams;

  return (
    <>
      <ClientHydrationProbe />
      <OnlineRoomClient roomCode={roomCode} />
      <MobileRoomFallback enabled={isMobileEmergencyControlsEnabled(emergencyControls, process.env.NODE_ENV !== 'production')} />
    </>
  );
}
