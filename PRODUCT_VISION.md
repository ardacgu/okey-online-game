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

## Current Local Gameplay Direction

The local mode should feel like a real table first: draw from the table, take the visible previous discard, select or reorder tiles on the rack, discard from the table area, and let bots play without a large debug control column. Bot analysis may remain available for development, but it should stay secondary and collapsible.

The current bots are intentionally local and deterministic enough to test. They are a product stepping stone, not a paid AI dependency and not a replacement for future server-side validation.

## Monetization And Advertising

Advertising is not implemented in the current project. Future advertising must never cover tiles, the rack, discard piles, draw controls, or other critical gameplay elements. Possible advertising surfaces are lobby pages, the start page, or post-game screens.

Privacy, consent, and regional legal requirements must be designed before any advertising, analytics, or tracking technology is added.

## Architecture Principles

- Keep game rules framework-independent.
- Keep win checking, Okey assignment, and future scoring separate.
- Validate online game actions on the server in future milestones.
- Keep provider dependencies encapsulated so services can be replaced.
- Avoid placing commercial or tracking code inside core gameplay components.
- Keep early development and testing as close to free as possible while preserving a scalable structure.
- Keep bot knowledge limited to legal public information plus the bot's own hand.
