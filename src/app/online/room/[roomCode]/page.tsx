import { OnlineRoomClient } from '@/online/client/OnlineRoomClient';

export default async function OnlineRoomPage({ params }: { params: Promise<{ roomCode: string }> }) {
  const { roomCode } = await params;

  return <OnlineRoomClient roomCode={roomCode} />;
}
