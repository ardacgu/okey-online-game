import { OnlineRoomClient } from '@/online/client/OnlineRoomClient';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { MobileRoomFallback } from '@/components/online/MobileRoomFallback';

export default async function OnlineRoomPage({ params }: { params: Promise<{ roomCode: string }> }) {
  const { roomCode } = await params;

  return (
    <>
      <ClientHydrationProbe />
      <OnlineRoomClient roomCode={roomCode} />
      <MobileRoomFallback roomCode={roomCode} />
    </>
  );
}
