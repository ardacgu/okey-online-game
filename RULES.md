# Active Okey Rules

This project uses one active standard mode inspired by the observed rule flow of the Ahoy Games app "Okey!". Only mechanics and rule flow are used. The project keeps its own name, interface, text, assets, sounds, and visual design.

## Scope

- One match is exactly one round.
- The match ends with one valid win or with a draw when the draw pile is empty.
- There is no Okey 101 mode.
- There is no seven-pairs win.
- There is no Goesterge rule.
- There is no classic score, point deduction, start value of 20, next round, or multi-round match flow.
- Discarding a real joker as the final tile is a normal win without a multiplier or special scoring.

## Tiles

The set has exactly 106 physical tiles: four colors, numbers 1 to 13, two copies of each color-number tile, and two false jokers. Every physical tile has a unique ID and may appear in exactly one state location.

The visible indicator tile is called the main tile in user-facing copy. It stays open on the table and is not part of any hand, discard pile, or draw pile.

The real joker is the next number of the same color as the main tile. After 13 comes 1. Both physical normal tiles of that color-number value are real jokers and may represent any missing tile inside a valid run or group.

False jokers are not universal jokers. They have exactly the fixed identity of the real joker value.

## Players And Order

There are exactly four players. The table positions are:

- human player at the bottom
- previous player on the left
- opposite player at the top
- next player on the right

Only the immediately previous player's top discard, visually the left discard for the human seat, may be taken. Player order is based on player IDs in the ordered player list; IDs are never treated as array indexes.

## Deal And Turns

One player receives 15 tiles and starts. The other three players receive 14 tiles. The starting player does not draw; they must discard exactly one tile first.

A normal turn has two steps:

1. Take exactly one tile, either from the face-down draw pile or the top discard of the immediately previous player.
2. Discard exactly one owned tile.

A player may not draw twice, take a discard and draw in the same turn, take from any other discard pile, take a buried discard, skip discarding after drawing, act outside their turn, or act after the match is finished.

If the draw pile is empty when a draw is required, the match finishes as a draw with finish reason `drawPileEmpty`.

## Runs

A run has at least three tiles of the same color in directly consecutive numbers.

Valid: `1-2-3`, `5-6-7`, `12-13-1`.

Invalid: two-tile runs, gaps, mixed colors, `13-1-2`, and `12-13-1-2`. The 1 may be used low before 2 or high after 13, but it may not continue a loop.

## Groups

A group has exactly three or four tiles of the same number in different colors. Duplicate colors, mixed numbers, and five-tile groups are invalid. Real jokers may replace missing colors. False jokers count only as their fixed real-joker value.

## Winning

Before a win attempt, the player has 15 tiles. They put one final tile into the bank. The remaining 14 tiles must be fully partitioned into valid runs and groups. Every physical tile must be used exactly once.

For human wins, the visible rack grouping is authoritative. The player creates group boundaries on the two-row rack. The engine validates each visible group separately. An alternative abstract permutation must not turn a visibly invalid rack into a win.

If a visible win attempt is invalid:

- the final tile is not discarded
- state is unchanged
- in online play, version is unchanged
- the phase remains `waitingForDiscard`
- invalid visible groups are marked
- the player may reorder and try again

Bots may use the abstract standard winning search to choose a legal win, but that search also excludes seven pairs.

## Online Mode

Online commands are server-authoritative. The client sends command ID, expected version, final tile ID, and visible rack tile IDs plus group boundaries. The server verifies ownership and validates the visible arrangement. Clients never send claimed validity, hidden draw pile values, opponent hands, or bot hands.
