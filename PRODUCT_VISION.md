# Product Vision

The long-term goal is a professional, publicly available, commercially usable online Okey game that can scale beyond the local development mode.

## Target Platforms

- Desktop
- Tablet
- Smartphone

## Planned Languages

- German
- Turkish
- English

## Planned Product Areas

- Play against local computer-controlled opponents
- Online multiplayer
- Private and public rooms
- Leaderboards
- Tournaments
- Friends and invitations
- Player statistics
- Moderation and reporting
- Scalable server-side validation for online play
- Reuse the framework-free win validation on the server for multiplayer integrity

## Current Online Direction

The online path now has a server-authoritative scaffold with a provider-neutral service layer and an optional Supabase adapter. The service layer defines rooms, seats, commands, versions, idempotency, sanitized views, and storage contracts; Supabase supplies one durable implementation for Auth, persistence, and Realtime invalidation.

The InMemory repository remains the free local development adapter. The Supabase repository is the current production-direction adapter, but it still needs a real project migration, generated types, operational review, abuse controls, and deployment configuration before public launch.

The active rule mode is one Ahoy-style standard match: one round, no seven pairs, no Goesterge, no score deductions, draw on empty draw pile, and visible rack grouping for human win declarations.

## Current Local Gameplay Direction

The local mode should feel like a real table first: draw from the table, take the visible previous discard, select or reorder tiles on the rack, discard from the table area, and let bots play without a large debug control column. Bot analysis may remain available for development, but it should stay secondary and collapsible.

The current bots are intentionally local and deterministic enough to test. They are a product stepping stone, not a paid AI dependency and not a replacement for future server-side validation.

Direct manipulation is now part of the product baseline. Mouse, touch, and keyboard users should be able to act on the table itself: drag from draw pile to rack, drag the visible discard to the rack, drag rack tiles to discard or win declaration, and still use compact click controls when dragging is inconvenient.

Seat semantics are part of the interaction contract. For the default human viewpoint, the previous player is on the left, the opposite player is at the top, and the next player is on the right. Local and online clients should derive the takeable discard from the shared player order instead of inferring it from ad hoc visual arrays.

Animations should protect hidden information. Face-down draw and bot hand movements must stay face down until the rule state makes a tile public.

## Monetization And Advertising

Advertising is not implemented in the current project. Future advertising must never cover tiles, the rack, discard piles, draw controls, or other critical gameplay elements. Possible advertising surfaces are lobby pages, the start page, or post-game screens.

Privacy, consent, and regional legal requirements must be designed before any advertising, analytics, or tracking technology is added.

## Architecture Principles

- Keep game rules framework-independent.
- Keep win checking, Okey assignment, and future scoring separate.
- Validate online game actions on the server.
- Keep provider dependencies encapsulated so services can be replaced.
- Keep Supabase-specific clients, migrations, and Realtime subscriptions away from the framework-free engine.
- Avoid placing commercial or tracking code inside core gameplay components.
- Keep early development and testing as close to free as possible while preserving a scalable structure.
- Keep bot knowledge limited to legal public information plus the bot's own hand.
- Keep online client views sanitized so hidden hands and draw pile order never leave the server.
- Keep human win declarations tied to visible rack groups; do not auto-correct visibly invalid hands through alternative permutations.
- Treat Realtime as an invalidation channel. The API response remains authoritative.
