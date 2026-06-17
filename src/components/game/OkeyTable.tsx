import { calculateOkeyTile, createTileSet, dealTiles, shuffleTiles } from '@/game-engine';
import type { Player } from '@/types/game';
import { StatBadge } from '@/components/ui/StatBadge';

const demoPlayers: readonly Player[] = [
  { id: 'player-1', name: 'Du', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
  { id: 'bot-1', name: 'Computer 1', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: 'easy', hand: [] },
  { id: 'bot-2', name: 'Computer 2', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] },
  { id: 'bot-3', name: 'Computer 3', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: 'hard', hand: [] },
];

export function OkeyTable() {
  const tileSet = createTileSet();
  const shuffledTiles = shuffleTiles(tileSet, createSeededRandom(42));
  const indicatorTile = shuffledTiles.find((tile) => tile.kind === 'number');

  if (!indicatorTile) {
    throw new Error('A valid Okey tile set must contain at least one number tile.');
  }

  const okeyTile = calculateOkeyTile(indicatorTile);
  const dealResult = dealTiles(shuffledTiles, demoPlayers, 'player-1');
  const humanPlayer = dealResult.players[0];

  return (
    <section className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-8 lg:grid-cols-[1fr_320px] lg:px-8">
      <div className="relative min-h-[520px] overflow-hidden rounded-lg border border-emerald-900/20 bg-[#174f3a] p-4 shadow-2xl shadow-black/20 sm:p-6">
        <div className="absolute inset-6 rounded-full border-[18px] border-[#b98746] bg-[#0f6a49] shadow-inner" />
        <div className="relative z-10 grid h-full min-h-[480px] grid-rows-[96px_1fr_128px] gap-4">
          <PlayerStrip name="Computer 2" tileCount={14} position="top" />
          <div className="grid grid-cols-[88px_1fr_88px] items-center gap-3 sm:grid-cols-[128px_1fr_128px]">
            <PlayerStrip name="Computer 1" tileCount={14} position="side" />
            <div className="mx-auto flex aspect-square w-full max-w-[260px] flex-col items-center justify-center rounded-full border border-white/20 bg-black/10 text-center text-white shadow-inner">
              <span className="text-xs uppercase tracking-wide text-white/65">Anzeigestein</span>
              <span className="mt-2 text-3xl font-bold">{formatTile(indicatorTile)}</span>
              <span className="mt-4 text-xs uppercase tracking-wide text-white/65">Okey</span>
              <span className="mt-2 text-2xl font-semibold">{formatOkeyTile(okeyTile)}</span>
            </div>
            <PlayerStrip name="Computer 3" tileCount={14} position="side" />
          </div>
          <div className="rounded-md border border-white/15 bg-black/15 p-3">
            <div className="mb-3 flex items-center justify-between text-white">
              <span className="text-sm font-semibold">Deine Steine</span>
              <span className="text-sm text-white/70">{humanPlayer.hand.length} Steine</span>
            </div>
            <div className="grid grid-cols-8 gap-2 sm:grid-cols-15">
              {humanPlayer.hand.map((tile) => (
                <div
                  key={tile.id}
                  className="flex aspect-[3/4] min-h-12 items-center justify-center rounded border border-stone-300 bg-stone-50 text-sm font-bold text-stone-950 shadow"
                >
                  {formatTile(tile)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-emerald-700">Meilenstein 1</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-950">Klassisches Okey</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Lokaler Grundstein für einen Menschen gegen drei Computergegner: Steinsatz, Mischen, Okey-Bestimmung und Austeilen laufen bereits in der frameworkfreien Engine.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatBadge label="Steine" value={String(tileSet.length)} />
          <StatBadge label="Ziehstapel" value={String(dealResult.drawPile.length)} />
          <StatBadge label="Spieler" value={String(dealResult.players.length)} />
          <StatBadge label="Start" value="15" />
        </div>
        <div className="rounded-md bg-slate-950 p-4 text-sm text-slate-100">
          <div className="font-semibold">Nächste Ausbaustufe</div>
          <p className="mt-2 leading-6 text-slate-300">Bot-Strategie, Spielzüge, Ablagebereiche und später Online-Räume koennen jetzt auf der getesteten Domain-Schicht aufbauen.</p>
        </div>
      </aside>
    </section>
  );
}

type PlayerStripProps = Readonly<{
  name: string;
  tileCount: number;
  position: 'top' | 'side';
}>;

function PlayerStrip({ name, tileCount, position }: PlayerStripProps) {
  const className =
    position === 'top'
      ? 'mx-auto flex w-full max-w-xl items-center justify-between rounded-md border border-white/15 bg-black/15 px-4 py-3 text-white'
      : 'flex min-h-40 flex-col items-center justify-center rounded-md border border-white/15 bg-black/15 px-2 py-3 text-center text-white';

  return (
    <div className={className}>
      <span className="text-sm font-semibold">{name}</span>
      <span className="text-xs text-white/70">{tileCount} Steine</span>
    </div>
  );
}

function formatTile(tile: { kind: 'false-joker' } | { kind: 'number'; color: string; number: number }) {
  if (tile.kind === 'false-joker') {
    return 'J';
  }

  return getColorInitial(tile.color) + tile.number;
}

function formatOkeyTile(tile: { color: string; number: number }) {
  return getColorName(tile.color) + ' ' + tile.number;
}

function getColorInitial(color: string) {
  const initials: Record<string, string> = {
    red: 'R',
    blue: 'B',
    black: 'S',
    yellow: 'G',
  };

  return initials[color] ?? '?';
}

function getColorName(color: string) {
  const names: Record<string, string> = {
    red: 'Rot',
    blue: 'Blau',
    black: 'Schwarz',
    yellow: 'Gelb',
  };

  return names[color] ?? color;
}

function createSeededRandom(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
