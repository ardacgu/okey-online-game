import Link from 'next/link';
import { createInitialGameState } from '@/game-engine';
import { de } from '@/i18n/de';

export default function DebugGamePage() {
  const state = createInitialGameState();

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-8 text-slate-100">
      <div className="mx-auto max-w-4xl">
        <Link className="text-sm font-semibold text-cyan-300 underline-offset-4 hover:underline" href="/">
          Zur Startseite
        </Link>
        <h1 className="mt-6 text-3xl font-bold">Debug Game</h1>
        <p className="mt-2 text-slate-300">Technische Ansicht des lokalen Startzustands.</p>
        <pre className="mt-6 overflow-auto rounded-lg bg-black p-4 text-xs leading-5 text-slate-200">
          {JSON.stringify(
            {
              phase: de.game.phases[state.phase],
              activePlayerId: state.activePlayerId,
              startingPlayerId: state.startingPlayerId,
              turnNumber: state.turnNumber,
              drawPile: state.drawPile.length,
              players: state.players.map((player) => ({
                id: player.id,
                name: player.name,
                hand: player.hand.length,
                isBot: player.isBot,
              })),
              indicatorTile: state.indicatorTile,
              okeyTile: state.okeyTile,
            },
            null,
            2,
          )}
        </pre>
      </div>
    </main>
  );
}
