# Okey Online

Lokales Next.js-Projekt fuer ein klassisches tuerkisches Okey-Spiel. Der aktuelle Stand enthaelt ein lokales Spiel gegen strategische Bots und einen serverautoritativen Online-Prototyp mit wahlweise InMemory-Speicher oder Supabase-Persistenz. Werbung, Tracking, Zahlungen und Deployment sind nicht implementiert.

## Start

```bash
npm run dev
```

Lokale Seiten:

- `/` - Startseite mit Einstieg ins lokale Testspiel
- `/play/local` - lokaler Okey-Zugablauf
- `/online` - lokaler Online-Prototyp mit Entwicklungsidentitaet und Raeumen
- `/debug-game` - technische Debug-Ansicht des Startzustands

## Aktueller Meilenstein

- frameworkfreie Spiel-Engine in `src/game-engine`
- vollstaendiger lokaler Zugablauf: Ziehen, vorherigen Ablagestein aufnehmen, Ablegen, Spielerwechsel
- Gruppen- und Serienpruefung fuer klassisches Okey
- echte Okey-Steine als universelle Joker
- falsche Joker als fester Wert des berechneten Okey-Steins
- vollstaendige Gewinnhandpruefung fuer 14 Steine
- aktiver Standardmodus ohne sieben Paare, ohne Goesterge und ohne Punktesystem
- Gewinnmeldung durch bewusstes Ablegen und Melden
- menschliche Gewinnmeldung prueft die sichtbaren Rack-Gruppen statt einer automatisch korrigierten Alternativanordnung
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
- serverautoritatives Online-Scaffold in `src/online`
- lokale Entwicklungsidentitaeten mit signiertem Token fuer `/api/online/*`
- optionale Supabase-Authentifizierung mit anonymen Sessions, persistenter Speicherung und signalbasierter Realtime-Aktualisierung
- Repository-Modi `memory`, `supabase` und `auto`
- Raeume mit sechsstelligen Codes, vier Sitzen, Host-Aktionen und Bot-Auffuellung
- idempotente Spielbefehle mit `commandId` und `expectedVersion`
- sanitisierte Online-Views: eigene Hand nur fuer den jeweiligen Menschen, Gegner nur als Zaehler
- Online-Gewinnmeldungen senden sichtbare Tile-IDs und Gruppengrenzen; der Server validiert vollstaendig
- vorherige Ablage wird lokal und online zentral aus der geordneten Spielerliste bestimmt: beim menschlichen Standardsitz ist links der vorherige Spieler, rechts der naechste Spieler
- umfangreiche Vitest-Tests

## Online-Prototyp

Der Online-Modus bleibt serverautoritativ und providergekapselt. Standardmaessig nutzt er `memory`; mit Supabase-Umgebungsvariablen kann derselbe Service ueber `supabase` oder `auto` gegen eine persistente Datenbank, Supabase Auth und private Realtime-Signale laufen.

- `src/online/domain` definiert Raum-, Sitz-, Command-, Event- und View-Typen.
- `src/online/application/online-game-service.ts` ist die serverautoritative Schicht. Sie prueft Raumrechte, Versionsnummern, Idempotenz, sichtbare Gewinnanordnungen und ruft danach ausschliesslich die bestehende Engine auf.
- `src/online/views/game-views.ts` trennt oeffentliche und private Sicht. Ziehstapelwerte, fremde Haende und verdeckte Bot-Handwerte werden nicht ausgegeben. Die private Player-View enthaelt nur den serverseitig berechneten `takeableDiscard` fuer den eigenen Spieler.
- `src/online/server/dev-identity.ts` stellt nur fuer lokale Entwicklung im Memory-Modus signierte Identitaeten aus. In Supabase-Modi und in Produktion ist dieser Weg deaktiviert.
- `src/lib/supabase` enthaelt getrennte Browser-, Server- und Admin-Clients. Der Admin-Client ist server-only und verwendet ausschliesslich `SUPABASE_SECRET_KEY`.
- `supabase/migrations` enthaelt Tabellen, Constraints, RLS-Policies, private Realtime-Policies, das atomare RPC `persist_online_game_command` und eine Cleanup-Funktion fuer leere Warteraeume.
- API-Routen liegen unter `/api/online/*`; UI-Einstiege liegen unter `/online`, `/online/room/[roomCode]` und `/online/game/[gameId]`.

Die wichtigsten Variablen stehen in `.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
ONLINE_REPOSITORY_MODE=memory
LOCAL_ONLINE_AUTH_SECRET=replace-with-a-long-random-local-secret
```

Bekannte Grenze: Ohne konfigurierte Supabase-Instanz laeuft der Online-Modus weiter im InMemory-Modus. Die Migrationen und Typen sind vorbereitet, wurden in dieser Umgebung aber nicht gegen eine echte Supabase-Datenbank angewendet, weil keine Supabase-Konfiguration vorhanden war.

## Bot-Architektur

Die Bot-Schicht liegt in `src/bots`.

- `views.ts` erstellt eine `BotGameView`. Der Bot sieht seine eigene Hand, Handgroessen der anderen Spieler, oeffentliche Ablagestapel, den Anzeigestein, den Okey und die Anzahl der verdeckten Ziehstapelsteine. Gegnerische Haende und die Reihenfolge im Ziehstapel werden nicht uebergeben.
- `evaluation.ts` bewertet eine Hand deterministisch mit einfachen Heuristiken fuer komplette Melds, Naehe zu Melds, Paare, echte Okeys und falsche Joker.
- `strategy.ts` entscheidet je nach Schwierigkeit, ob der sichtbare Ablagestein genommen oder verdeckt gezogen wird, waehlt einen Ablagestein und meldet einen echten Gewinn, wenn die verbleibenden 14 Steine gueltig sind.

Die Bots verwenden keine externe KI, keinen externen Dienst und keine bezahlte Technologie. `executeDevelopmentTurn()` bleibt als Kompatibilitaetshelfer vorhanden und ruft intern die Bot-Strategie auf.

## Drag-and-drop und Animation

Die direkte Tischinteraktion ist in `src/lib/table-interaction.ts` und der lokalen Spieloberflaeche getrennt:

- `table-interaction.ts` modelliert `DragSourceType`, `DraggedTile`, `TableDropTarget`, `PendingTableAction` und `TileMovement` frameworkfrei und testbar.
- `player-order.ts` modelliert `getRelativeTablePositions()` und `getTakeablePreviousDiscard()` als gemeinsame Quelle fuer Tischsitze und den einzig erlaubten offenen Ablagestein.
- `rack-layout.ts` haelt die visuelle Rack-Reihenfolge getrennt von der regeltechnischen Hand.
- Die React-Oberflaeche misst echte DOM-Positionen mit `getBoundingClientRect()`, zeigt eine temporaere Vorschau ueber dem Tisch und uebernimmt den neuen Engine-Zustand erst nach der Bewegung.
- Ziehen vom verdeckten Stapel zeigt bis zur Ankunft nur die Rueckseite. Bot-Zieh- und Bot-Ablageanimationen zeigen ebenfalls keine verdeckten Steinwerte.
- Drop-Ziele sind Rack-Reihen, eigener Ablagebereich und `Ablegen und Okey melden`.
- Ablagestein-Drag und Klick werden vor der Engine-Aktion gegen `getTakeablePreviousDiscard()` geprueft; fremde oder vergrabene Ablagesteine koennen dadurch keine versehentliche Aufnahme ausloesen.
- Klicks, Buttons und Tastatursteuerung bleiben als Alternativen erhalten.
- Bei `prefers-reduced-motion` werden Bewegungen stark verkuerzt.

Bekannte Grenze: Die Animationen sind bewusst leichtgewichtig und nutzen temporaere Overlays statt einer vollstaendigen Physik- oder Timeline-Engine. Das haelt die lokale Version kostenlos, wartbar und ohne externe Drag-and-drop-Bibliothek.

## Gewinnpruefung

Eine normale Gewinnhand besteht aus 14 Steinen, die vollstaendig auf gueltige Gruppen und Serien verteilt werden. Eine Gruppe hat drei oder vier Steine derselben Zahl in unterschiedlichen Farben. Eine Serie hat mindestens drei Steine derselben Farbe mit direkt aufeinanderfolgenden Zahlen. Die 1 kann als niedrigste Zahl vor der 2 oder als hoechste Zahl nach der 13 verwendet werden; ein weiterer Umlauf ist nicht erlaubt.

Die beiden echten Joker sind die normalen Steine mit Farbe und Zahl des berechneten Jokers. Sie koennen in Gruppen und Serien fehlende Steine ersetzen. Die falschen Joker sind keine freien Joker; sie werden regeltechnisch als fester Farb- und Zahlenwert des berechneten Jokers behandelt. Sieben Paare sind im aktiven Modus keine Gewinnhand.

Die Suchstrategie in `findWinningArrangement()` verwendet Backtracking fuer Standardgruppen und -serien. Fuer menschliche Gewinnmeldungen ist `validateVisibleWinningArrangement()` massgeblich: Die sichtbaren Rack-Gruppen werden einzeln geprueft, und ungueltige Gruppen werden markiert.

## Nicht enthalten

Nicht enthalten sind Punktesystem, mehrere Runden, Goesterge, Okey 101, sieben Paare, Partner-Okey, vollstaendige Spielhistorie, persistente Online-Multiplayer-Infrastruktur, Benutzerkonten, Datenbank, Rangliste, Freunde, Chat, Turniere, Werbung, Tracking, Cookie-Banner, Zahlungen und Deployment. Die Bots sind heuristische Gegner, keine perfekte Okey-KI.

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
