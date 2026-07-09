import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WinDialog } from '@/components/game/WinDialog';
import type { GameResult, Player, Tile } from '@/types/game';

describe('round result dialog', () => {
  it('shows the online coin reward inside the win dialog', () => {
    const markup = renderToStaticMarkup(createElement(WinDialog, {
      result: createResult(),
      players,
      rewardCoins: 75,
      onClose: vi.fn(),
      onNewGame: vi.fn(),
    }));

    expect(markup).toContain('+75 Münzen erhalten');
    expect(markup).toContain('Gewinner: Ada');
    expect(markup).toContain('Final abgelegt');
  });

  it('shows a draw result dialog without win-hand details', () => {
    const markup = renderToStaticMarkup(createElement(WinDialog, {
      result: null,
      finishReason: 'drawPileEmpty',
      players,
      closeHref: '/',
      closeLabel: 'Zur Startseite',
      newGameLabel: 'Neue Partie starten',
      onClose: vi.fn(),
      onNewGame: vi.fn(),
    }));

    expect(markup).toContain('Unentschieden');
    expect(markup).toContain('Die Runde endet ohne Gewinner.');
    expect(markup).toContain('Keine Steine mehr im Stapel.');
    expect(markup).toContain('Neue Partie starten');
    expect(markup).toContain('Zur Startseite');
    expect(markup).not.toContain('Final abgelegt');
    expect(markup).not.toContain('Gewinnkombination');
  });

  it('wires online finished views to reward and draw dialog props', () => {
    const source = readFileSync(join(process.cwd(), 'src/online/client/OnlineGameClient.tsx'), 'utf8');

    expect(source).toContain("game?.status === 'finished'");
    expect(source).toContain('rewardCoins={game.winRewardCoins}');
    expect(source).toContain("finishReason={game.result ? 'declaredWin' : 'drawPileEmpty'}");
    expect(source).toContain('newGameLabel="Zum Raum"');
  });

  it('wires local draw results to the result dialog and start-page action', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/game/LocalGame.tsx'), 'utf8');

    expect(source).toContain('shouldShowRoundResultDialog(localState.game)');
    expect(source).toContain("game.finishReason === 'drawPileEmpty'");
    expect(source).toContain('closeHref="/"');
    expect(source).toContain('newGameLabel="Neue Partie starten"');
  });
});

const tile: Tile = {
  id: 'red-1-a',
  kind: 'number',
  color: 'red',
  number: 1,
  copy: 1,
};

const players: readonly Player[] = [
  { id: 'player-1', name: 'Ada', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
];

function createResult(): GameResult {
  return {
    winnerId: 'player-1',
    winType: 'standard',
    finalDiscardTile: tile,
    finalDiscardWasOkey: false,
    arrangement: {
      type: 'standard',
      melds: [],
      pairs: [],
      tiles: [],
      jokerAssignments: [],
    },
  };
}
