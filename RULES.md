# Okey Rules Implemented In This Project

## Current Scope

This project currently models the local turn flow for classic Turkish Okey. It does not yet implement meld validation, winning, scoring, seven pairs, strategic bots, or online multiplayer.

## Initial Deal

- The game uses 106 physical tiles.
- One normal number tile is selected as the indicator tile.
- The Okey tile is the next number of the same color. After 13 comes 1.
- The false joker cannot be an indicator tile.
- The starting player receives 15 tiles.
- The other three players receive 14 tiles.
- The indicator tile is outside all hands, discard piles, and the draw pile.

## First Action Of The Starting Player

The starting player begins with 15 tiles. Therefore the first phase is `waitingForDiscard`, not `waitingForDraw`. The starting player must discard one tile before the next player starts a normal turn.

## Phases

- `waitingForDraw`: the active player may draw from the draw pile or take the previous player's top discard.
- `waitingForDiscard`: the active player must discard one tile from their hand.
- `finished`: the game accepts no further actions.

## Drawing From The Pile

Only the active player may draw. Drawing is only allowed in `waitingForDraw`. Drawing removes the top tile from the draw pile, adds it to the active player's hand, and moves the phase to `waitingForDiscard`.

If the draw pile is empty, the game moves to `finished` with finish reason `drawPileEmpty`. This local milestone ends the game without a winner in that case.

## Taking The Previous Discard

Only the active player may take a discard. This is only allowed in `waitingForDraw` and replaces drawing from the pile. The player may only take the top tile from the immediately previous player's discard pile. If that pile is empty, the engine raises a domain error.

## Discarding

Only the active player may discard. Discarding is only allowed in `waitingForDiscard`. The player must own the exact physical tile ID. The tile is removed from the hand and placed face up on that player's discard pile. The next player becomes active, the phase becomes `waitingForDraw`, and the turn number increases.

## Player Order

Player order is cyclic and based on player IDs, not array indices passed as IDs. After the fourth player comes the first player. Before the first player is the fourth player.

## Local Development Opponents

The current non-human players are local development test players. `executeDevelopmentTurn()` uses the same engine actions as the human flow. It draws when needed and discards a random tile when needed. It is not a finished bot or AI strategy.

## Validation

`validateGameState()` checks player count, unique player IDs, active and starting players, phase, status, turn number, discard ownership, unique physical tile IDs across all locations, valid indicator tile, correct Okey tile, and traceable hand sizes for the current phase.
