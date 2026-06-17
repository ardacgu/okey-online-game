# Okey Online

Lokales Next.js-Projekt fuer ein klassisches tuerkisches Okey-Spiel. Der aktuelle Stand ist ein Entwicklungsmeilenstein: ein Mensch spielt lokal gegen drei strategische Bots. Online-Modus, Benutzerkonten, Datenbank, Werbung und Zahlungen sind noch nicht implementiert.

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
- diskriminierte Spielertypen fuer Mensch und Bot
- strategische lokale Bots mit `easy`, `medium` und `hard`
- eingeschraenkte Bot-Sicht ohne gegnerische Haende und ohne Ziehstapel-Reihenfolge
- Handbewertung fuer Meld-Potenzial, Paare, Seriennaehe, Gruppennaehe, echte Okeys und falsche Joker
- automatische Bot-Zuege ueber die normalen Engine-Aktionen
- direkte Tischaktionen: Ziehstapel ziehen/anklicken, sichtbaren Ablagestein ziehen/aufnehmen, Stein ablegen, Gewinn melden
- gemeinsame Pointer-Event-Drag-Architektur fuer Rack-Steine, Ziehstapel und vorherigen Ablagestein
- Maus-/Touch-Reordering im eigenen Steinbrett mit stabiler Rack-Layout-Hilfe und Pfeiltasten-Alternative
- sichtbare Steinbewegungen zwischen gemessenen Tischpositionen fuer Mensch und Bots
- kompakte Steuerbereiche ohne grosse permanente rechte Kontrollspalte
- reduzierte Bot-Analyse als aufklappbarer Debug-Bereich
- zentrale deutsche Textstruktur in `src/i18n/de.ts`
- umfangreiche Vitest-Tests

## Bot-Architektur

Die Bot-Schicht liegt in `src/bots`.

- `views.ts` erstellt eine `BotGameView`. Der Bot sieht seine eigene Hand, Handgroessen der anderen Spieler, oeffentliche Ablagestapel, den Anzeigestein, den Okey und die Anzahl der verdeckten Ziehstapelsteine. Gegnerische Haende und die Reihenfolge im Ziehstapel werden nicht uebergeben.
- `evaluation.ts` bewertet eine Hand deterministisch mit einfachen Heuristiken fuer komplette Melds, Naehe zu Melds, Paare, echte Okeys und falsche Joker.
- `strategy.ts` entscheidet je nach Schwierigkeit, ob der sichtbare Ablagestein genommen oder verdeckt gezogen wird, waehlt einen Ablagestein und meldet einen echten Gewinn, wenn die verbleibenden 14 Steine gueltig sind.

Die Bots verwenden keine externe KI, keinen externen Dienst und keine bezahlte Technologie. `executeDevelopmentTurn()` bleibt als Kompatibilitaetshelfer vorhanden und ruft intern die Bot-Strategie auf.

## Drag-and-drop und Animation

Die direkte Tischinteraktion ist in `src/lib/table-interaction.ts` und der lokalen Spieloberflaeche getrennt:

- `table-interaction.ts` modelliert `DragSourceType`, `DraggedTile`, `TableDropTarget`, `PendingTableAction` und `TileMovement` frameworkfrei und testbar.
- `rack-layout.ts` haelt die visuelle Rack-Reihenfolge getrennt von der regeltechnischen Hand.
- Die React-Oberflaeche misst echte DOM-Positionen mit `getBoundingClientRect()`, zeigt eine temporaere Vorschau ueber dem Tisch und uebernimmt den neuen Engine-Zustand erst nach der Bewegung.
- Ziehen vom verdeckten Stapel zeigt bis zur Ankunft nur die Rueckseite. Bot-Zieh- und Bot-Ablageanimationen zeigen ebenfalls keine verdeckten Steinwerte.
- Drop-Ziele sind Rack-Reihen, eigener Ablagebereich und `Ablegen und Okey melden`.
- Klicks, Buttons und Tastatursteuerung bleiben als Alternativen erhalten.
- Bei `prefers-reduced-motion` werden Bewegungen stark verkuerzt.

Bekannte Grenze: Die Animationen sind bewusst leichtgewichtig und nutzen temporaere Overlays statt einer vollstaendigen Physik- oder Timeline-Engine. Das haelt die lokale Version kostenlos, wartbar und ohne externe Drag-and-drop-Bibliothek.

## Gewinnpruefung

Eine normale Gewinnhand besteht aus 14 Steinen, die vollstaendig auf gueltige Gruppen und Serien verteilt werden. Eine Gruppe hat drei oder vier Steine derselben Zahl in unterschiedlichen Farben. Eine Serie hat mindestens drei Steine derselben Farbe mit direkt aufeinanderfolgenden Zahlen. Die 1 kann als niedrigste Zahl vor der 2 oder als hoechste Zahl nach der 13 verwendet werden; ein weiterer Umlauf ist nicht erlaubt.

Die beiden echten Okey-Steine sind die normalen Steine mit Farbe und Zahl des berechneten Okey. Sie koennen in Gruppen, Serien und sieben Paaren fehlende Steine ersetzen. Die falschen Joker sind keine freien Joker; sie werden regeltechnisch als fester Farb- und Zahlenwert des berechneten Okey behandelt.

Die Suchstrategie in `findWinningArrangement()` verwendet Backtracking: zuerst wird ein kanonisch sortierter Rest gebildet, dann wird der erste verbleibende physische Stein gewaehlt und es werden nur Gruppen und Serien erzeugt, die diesen Stein enthalten. Bereits erfolglose Resthaende werden ueber physische Stein-IDs memoisiert. Es wird keine ungefilterte Permutation aller 14 Steine erzeugt.

## Nicht enthalten

Noch nicht umgesetzt sind Punktesystem, mehrere Runden, Goesterge-Punkte, Partner-Okey, vollstaendige Spielhistorie, Online-Multiplayer, Benutzerkonten, Datenbank, Lobby, Rangliste, Freunde, Chat, Turniere, Werbung, Tracking, Cookie-Banner, Zahlungen und Deployment. Die Bots sind heuristische lokale Gegner, keine perfekte Okey-KI.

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
