import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlayerSeat } from '@/components/game/PlayerSeat';
import type { Player } from '@/types/game';

const remoteHuman: Player = { id: 'arda', name: 'Arda 2', seatIndex: 1, playerType: 'human', isBot: false, hand: [] };
const bot: Player = { id: 'bot', name: 'Bot', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: 'medium', hand: [] };

function renderSeat(player: Player, position: 'bottom' | 'left' | 'top' | 'right', opponentLayout = false): string {
  return renderToStaticMarkup(
    createElement(PlayerSeat, { player, discardPile: [], active: false, position, opponentLayout }),
  );
}

describe('PlayerSeat opponent layout', () => {
  it('renders remote humans in the opponent seat layout without making them bots', () => {
    const markup = renderSeat(remoteHuman, 'top', true);

    expect(markup).toContain('okey-bot-seat-layout');
    expect(markup).toContain('okey-opponent-rack');
    expect(markup).toContain('Arda 2');
    expect(markup).toContain('okey-seat-human');
  });

  it('keeps bots in the opponent seat layout and the bottom human on the simple seat layout', () => {
    expect(renderSeat(bot, 'left')).toContain('okey-bot-seat-layout');
    expect(renderSeat(remoteHuman, 'bottom')).not.toContain('okey-bot-seat-layout');
  });

  it('keeps a visible processing state for online bot turns after the timer deadline', () => {
    const markup = renderToStaticMarkup(
      createElement(PlayerSeat, {
        player: bot,
        discardPile: [],
        active: true,
        position: 'top',
        thinking: true,
        thinkingProcessing: true,
      }),
    );

    expect(markup).toContain('okey-bot-thinking-processing');
    expect(markup).toContain('data-bot-processing="true"');
  });
});
