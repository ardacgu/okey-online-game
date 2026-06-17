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
- Gruppen- und Serienpruefung fuer klassisches Okey
- echte Okey-Steine als universelle Joker
- falsche Joker als fester Wert des berechneten Okey-Steins
- vollstaendige Gewinnhandpruefung fuer 14 Steine
- alternative Gewinnart mit sieben Paaren
- Gewinnmeldung durch bewusstes Ablegen und Melden
- Startspieler beginnt mit 15 Steinen und muss zuerst ablegen
- alle anderen Spieler beginnen mit 14 Steinen
- danach beginnt der naechste Spieler in der Ziehphase
- eigener Spieler unten mit sichtbarem Steinbrett
- drei verdeckte gegnerische Haende
- lokale Entwicklungssteuerung fuer Testgegner
- zentrale deutsche Textstruktur in `src/i18n/de.ts`
- umfangreiche Vitest-Tests

## Gewinnpruefung

Eine normale Gewinnhand besteht aus 14 Steinen, die vollstaendig auf gueltige Gruppen und Serien verteilt werden. Eine Gruppe hat drei oder vier Steine derselben Zahl in unterschiedlichen Farben. Eine Serie hat mindestens drei Steine derselben Farbe mit direkt aufeinanderfolgenden Zahlen. Die 1 kann als niedrigste Zahl vor der 2 oder als hoechste Zahl nach der 13 verwendet werden; ein weiterer Umlauf ist nicht erlaubt.

Die beiden echten Okey-Steine sind die normalen Steine mit Farbe und Zahl des berechneten Okey. Sie koennen in Gruppen, Serien und sieben Paaren fehlende Steine ersetzen. Die falschen Joker sind keine freien Joker; sie werden regeltechnisch als fester Farb- und Zahlenwert des berechneten Okey behandelt.

Die Suchstrategie in `findWinningArrangement()` verwendet Backtracking: zuerst wird ein kanonisch sortierter Rest gebildet, dann wird der erste verbleibende physische Stein gewaehlt und es werden nur Gruppen und Serien erzeugt, die diesen Stein enthalten. Bereits erfolglose Resthaende werden ueber physische Stein-IDs memoisiert. Es wird keine ungefilterte Permutation aller 14 Steine erzeugt.

## Nicht enthalten

Noch nicht umgesetzt sind strategische Computergegner, Bot-Schwierigkeitsgrade, Punktesystem, mehrere Runden, Goesterge-Punkte, Partner-Okey, vollstaendige Spielhistorie, Drag-and-drop, Online-Multiplayer, Benutzerkonten, Datenbank, Lobby, Rangliste, Freunde, Chat, Turniere, Werbung, Tracking, Cookie-Banner, Zahlungen und Deployment.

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
