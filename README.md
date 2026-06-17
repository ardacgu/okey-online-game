# Okey Online

Lokales Next.js-Projekt fuer ein klassisches tuerkisches Okey-Spiel. Der aktuelle Stand ist ein Entwicklungsmeilenstein: ein Mensch spielt lokal gegen drei nicht-strategische Testgegner. Online-Modus, Benutzerkonten, Datenbank, Werbung und Zahlungen sind noch nicht implementiert.

## Start

```bash
npm run dev
```

Lokale Seiten:

- `/` - Startseite mit Einstieg ins lokale Testspiel
- `/play/local` - lokaler Okey-Zugablauf
- `/debug-game` - technische Debug-Ansicht des Startzustands

## Aktueller Meilenstein

- frameworkfreie Spiel-Engine in `src/game-engine`
- vollstaendiger lokaler Zugablauf: Ziehen, vorherigen Ablagestein aufnehmen, Ablegen, Spielerwechsel
- Startspieler beginnt mit 15 Steinen und muss zuerst ablegen
- alle anderen Spieler beginnen mit 14 Steinen
- danach beginnt der naechste Spieler in der Ziehphase
- eigener Spieler unten mit sichtbarem Steinbrett
- drei verdeckte gegnerische Haende
- lokale Entwicklungssteuerung fuer Testgegner
- zentrale deutsche Textstruktur in `src/i18n/de.ts`
- umfangreiche Vitest-Tests

## Nicht enthalten

Noch nicht umgesetzt sind strategische Computergegner, Gewinnpruefung, Serien- und Gruppenwertung, sieben Paare, Punktesystem, Drag-and-drop, Online-Multiplayer, Benutzerkonten, Datenbank, Lobby, Rangliste, Freunde, Chat, Turniere, Werbung, Tracking, Cookie-Banner, Zahlungen und Deployment.

## Qualitaetssicherung

Vor Abschluss eines Meilensteins ausfuehren:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Audit-Hinweis

`npm audit` meldet derzeit moderate Hinweise ueber die von Next.js gebuendelte PostCSS-Abhaengigkeit. `npm audit fix --force` darf nicht ausgefuehrt werden, weil npm dafuer ein brechendes Downgrade von Next.js vorschlaegt. Next.js und React werden deshalb nicht aufgrund dieses Hinweises downgraded.
