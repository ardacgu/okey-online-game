# Ahoy-Style Rule Compatibility Audit

## Basis

The active standard mode is oriented toward the rule flow described by the user for the Ahoy Games app "Okey!". This audit covers mechanics only. No Ahoy name, logo, graphics, avatars, board design, button styling, tutorial text, sounds, music, icons, currencies, rewards, or protected visual presentation were copied.

Source status: the rule profile in this milestone is based on the user's written confirmation. Items not directly evidenced by a screenshot in this repository remain open assumptions.

## Implemented

- 106 physical tiles with unique IDs: `src/game-engine/tiles.ts`
- Main tile and next-number real joker: `src/game-engine/okey.ts`
- False joker fixed to the real-joker value: `src/game-engine/tile-identity.ts`
- Four players and cyclic left/top/right order: `src/game-engine/player-order.ts`
- Start player has 15 tiles and discards first: `src/game-engine/deal.ts`, `src/game-engine/state.ts`
- Normal draw/take/discard flow: `src/game-engine/state.ts`
- Only the immediately previous player's top discard can be taken: `takePreviousDiscard()`
- Empty draw pile ends the match as `drawPileEmpty`: `drawTileFromPile()`
- Standard runs and groups, including `12-13-1` valid and `12-13-1-2` invalid: `src/game-engine/melds.ts`
- Seven pairs excluded from active winning search: `src/game-engine/winning.ts`
- Human visible rack grouping is validated per group: `src/game-engine/visible-winning.ts`
- Invalid visible groups return reasons and tile IDs: `validateVisibleWinningArrangement()`
- Invalid win attempt leaves state unchanged: `discardTileAndDeclareVisibleWin()`
- Online win command sends visible tile IDs and boundaries: `src/online/domain/types.ts`, `src/online/server/validation.ts`
- Server validates online visible wins: `src/online/application/online-game-service.ts`

## Explicit Non-Features

- No seven pairs
- No Goesterge
- No point system
- No next round
- No multi-round match
- No special scoring for discarding a real joker
- No Ahoy assets, text, sound, brand names, currencies, rewards, or protected UI design

## Tests

- `src/tests/winning.test.ts`
- `src/tests/win-action.test.ts`
- `src/tests/visible-winning.test.ts`
- `src/tests/table-interaction.test.ts`
- `src/tests/online-service.test.ts`
- existing tile, meld, state, bot, rack, and online tests

## Open Assumptions

- Exact Ahoy app tutorial wording is intentionally not used and not treated as a source.
- Exact animation timing, sound, board appearance, reward flow, and monetization surfaces are out of scope.
- Future screenshots may refine edge cases, but active code currently follows the user's written milestone rules.
