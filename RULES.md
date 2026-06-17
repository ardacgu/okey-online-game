# Okey Rules Implemented In This Project

## Current Scope

This project currently models the local turn flow, meld validation, win declaration, seven pairs, and local strategic bots for classic Turkish Okey. It does not yet implement scoring, multiple rounds, or online multiplayer.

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

## Groups

A group contains exactly three or four tiles with the same number and different colors. Duplicate colors are not allowed. Real Okey tiles may represent missing colors. False jokers are treated only as the fixed effective Okey value.

## Runs

A run contains at least three tiles of the same color with directly consecutive numbers. `1-2-3` is valid. `12-13-1` is valid. `13-1-2` and `12-13-1-2` are invalid because the 1 may be used either low or high, but the run may not loop beyond the 1.

## Real Okey Tiles

The two normal tiles whose color and number match the calculated Okey are universal jokers. They keep their physical IDs, but in a group, run, or seven-pairs hand they may represent missing valid tiles.

## False Jokers

False jokers are not universal jokers. They are treated as a fixed natural tile with the color and number of the calculated Okey.

## Seven Pairs

Seven pairs is a separate winning type. The hand must contain exactly seven pairs and use all 14 tiles. A natural pair has the same color and number. Real Okey tiles may replace missing partners. False jokers use their fixed effective Okey value. Groups, runs, and pairs are not mixed in this winning type.

## Declaring A Win

Normal `discardTile()` never wins automatically. A player must use `discardTileAndDeclareWin()`: the selected tile is treated as the final discard, the remaining 14 tiles are checked, and only a valid arrangement ends the game. A successful result stores the winner, win type, final discard, whether that discard was a real Okey, and the concrete arrangement. The point system is intentionally not implemented yet.

## Winning Search Strategy

The standard winning search uses backtracking. It sorts remaining physical tiles, chooses the first remaining tile, generates only possible groups and runs containing that tile, and memoizes failed remaining-ID sets. This avoids checking every permutation of a 14-tile hand and keeps the engine usable later on the server.

## Player Order

Player order is cyclic and based on player IDs, not array indices passed as IDs. After the fourth player comes the first player. Before the first player is the fourth player.

## Local Bots

The non-human players are local bots with three difficulty levels:

- `easy`: uses more random choices and may ignore useful visible discards.
- `medium`: takes visible discards only when they noticeably improve the hand and uses low random noise for discards.
- `hard`: uses deterministic hand evaluation thresholds and discards toward the best remaining hand score.

Bots receive a restricted `BotGameView`: their own hand, public player metadata, opponent hand counts, public top discards, indicator tile, Okey tile, draw pile count, phase, status, turn, and last action. They do not receive opponent hand contents or draw pile order. Bot execution still applies the same engine functions as human play: draw, take previous discard, discard, and declare win.

`executeDevelopmentTurn()` remains as a compatibility helper for older tests and debug controls. It delegates to the strategic bot turn executor.

## Validation

`validateGameState()` checks player count, unique player IDs, active and starting players, phase, status, turn number, discard ownership, unique physical tile IDs across all locations, valid indicator tile, correct Okey tile, and traceable hand sizes for the current phase.
