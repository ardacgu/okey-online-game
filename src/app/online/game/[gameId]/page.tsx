import { OnlineGameClient } from '@/online/client/OnlineGameClient';

export default async function OnlineGamePage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;

  return <OnlineGameClient gameId={gameId} />;
}
