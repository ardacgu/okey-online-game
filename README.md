# Okey Online Game

## Kurzbeschreibung

**Okey Online Game** ist ein browserbasiertes Okey-Spiel. Das Projekt bietet eine lokale Runde gegen Bot-Gegner und einen Online-Modus mit Räumen, Bots im Raum und serverseitig kontrollierten Spielzügen.

Das Spiel läuft als Webanwendung im Browser und besitzt eine grafische Oberfläche mit moderner Startseite, Spieltisch, Steinbrett, Drag-and-Drop-Bedienung und responsivem Layout.

## Projektziel

Das Projekt wurde für die Schulabgabe **FSKI1-GPG-2526** entwickelt. Ziel war ein GUI-Projekt mit sichtbarer Komplexität, sauberer Modularisierung und nachvollziehbarer technischer Umsetzung.

Der Schwerpunkt liegt auf einem spielbaren Okey-Prototyp, der lokale Spiellogik, Bot-Entscheidungen, Online-Räume, Fehlerbehandlung und Tests kombiniert. Die Veröffentlichung und Abgabe erfolgt über GitHub.

## Hauptfunktionen

- moderne Startseite mit Einstieg in lokales Spiel und Online-Modus
- lokales Spiel gegen Bot-Gegner
- lokaler Pre-Game-Startscreen auf `/play/local`
- Bot-Gegner mit unterschiedlichen Denkzeiten
- Online-Räume mit Raumcodes
- Räume erstellen und Räumen beitreten
- Bots im Online-Raum hinzufügen
- serverseitig kontrollierte Online-Züge
- Drag-and-Drop- und Klickbedienung für zentrale Spielaktionen
- Gewinnprüfung für gültige sichtbare Rack-Gruppierung
- responsive Weboberfläche für Desktop und mobile Geräte
- getrennte Spiellogik und React-Oberfläche
- sanitisierte Online-Ansichten, damit verdeckte Informationen nicht an Clients gesendet werden

## Technologie-Stack

- **TypeScript** für typsicheren Code
- **Next.js** als Webframework
- **React** für die Benutzeroberfläche
- **Tailwind CSS / CSS** für Styling und Layout
- **Supabase** für optionale Online-Persistenz, Auth und Realtime-Signale
- **Vitest** für automatisierte Tests
- **ESLint** für statische Codeprüfung
- **TypeScript Checks** mit `tsc --noEmit`

Alle verwendeten Bibliotheken und Dienste sind kostenlos nutzbar. Es sind keine Werbung, kein Tracking, keine Zahlungen, keine Accounts außerhalb der erlaubten Supabase-Online-Funktion und keine Datenbank außerhalb der Online-Adapter eingebaut.

## Installation und Start

Voraussetzung ist eine aktuelle Node.js-Installation.

```bash
npm install
npm run dev
```

Danach ist die Anwendung lokal im Browser verfügbar. Die wichtigsten Routen sind:

- `/` - Startseite
- `/play/local` - lokales Spiel gegen Bots
- `/online` - Online-Lobby
- `/online/room/[roomCode]` - Online-Raum
- `/online/game/[gameId]` - Online-Spiel

Wichtige Prüf- und Build-Befehle:

```bash
npm run test
npm run lint
npm run typecheck
npm run build
```

Ein einzelner Test kann zum Beispiel so ausgeführt werden:

```bash
npm run test -- src/tests/local-bot-thinking.test.ts
```

## Bedienung

1. Startseite öffnen.
2. Für eine lokale Runde den lokalen Spielmodus wählen.
3. Auf `/play/local` zuerst **Spiel starten** drücken.
4. Steine per Drag-and-Drop, Klick oder angebotenen Alternativbuttons bedienen.
5. Für ein Online-Spiel `/online` öffnen.
6. Einen Raum erstellen oder einem Raum per Code beitreten.
7. Bei Bedarf Bots zum Online-Raum hinzufügen und das Spiel starten.

## Projektstruktur und Modularisierung

Das Projekt ist in klar getrennte Bereiche aufgeteilt:

- `src/app` enthält Next.js-Seiten und API-Routen.
- `src/components` enthält React-Komponenten für Oberfläche, Spieltisch, Lobby, Debug- und UI-Elemente.
- `src/game-engine` enthält die frameworkfreie Spiel-Engine, Regeln, Validierung, Gewinnprüfung, Sortierung, Zustand und Fehlerklassen.
- `src/bots` enthält Bot-Sichten, Bewertungslogik, Strategien und Entwicklungszüge.
- `src/online` enthält Online-Domain-Typen, Services, Repositories, Server-Helfer, Client-Code und sanitisierte Views.
- `src/lib` enthält gemeinsam genutzte Hilfsfunktionen, Supabase-Konfiguration, lokale Session-Helfer und Interaktionslogik.
- `src/i18n` enthält zentralisierte deutsche Oberflächentexte.
- `src/tests` enthält Vitest-Tests für Engine, Bots, Online-Logik, UI-Helfer und Sicherheitsfälle.
- `src/types` enthält zentrale TypeScript-Typen.
- `src/workers` enthält den lokalen Bot-Worker.
- `docs` enthält ergänzende Projektdokumentation.

Wichtig für die Architektur: Die Spielregeln und die Gewinnprüfung sind nicht von React abhängig. Dadurch können sie lokal, in Tests und später auch serverseitig verwendet werden.

## Exception Handling und Fehlerbehandlung

Das Projekt behandelt Fehler an mehreren Stellen nachvollziehbar:

- ungültige Spielzüge werden in der Engine und in Service-Schichten abgefangen
- Online-Commands werden serverseitig validiert
- `commandId` und `expectedVersion` schützen Online-Züge vor doppelter Ausführung und Versionskonflikten
- API-Fehler werden in kontrollierte HTTP-Antworten und Meldungen übersetzt
- Supabase-Fehler werden über sichere Fehlerhilfen behandelt, damit Secrets nicht in Client-Antworten landen
- Online-Routen geben nur sanitisierte Views zurück und keine vollständigen internen Spielzustände
- der Bot-Timer prüft, ob der Zug noch aktuell ist, bevor ein Bot-Zug ausgeführt wird
- lokale Bots verwenden eingeschränkte Bot-Views und erhalten keine versteckten Gegnerhände oder Ziehstapel-Reihenfolge
- kritische Fälle sind durch automatisierte Tests abgesichert

## Tests und Qualitätssicherung

Die Qualitätssicherung erfolgt über automatisierte Tests, Linting, Typecheck und Build.

Abgedeckt sind unter anderem:

- Bot-Timing-Tests
- lokale Bot-Worker-Tests
- Bot-Sicht- und Bot-Strategie-Tests
- Meld- und Gewinnprüfungen
- sichtbare Gewinnvalidierung
- Online-Service- und Command-Tests
- Repository-Contract-Tests
- Supabase-Konfigurations- und Sicherheits-Tests
- Drag-and-Drop- und Rack-Layout-Helfer
- mobile Fallbacks und UI-Hilfslogik

Vor der Abgabe sollten diese Befehle erfolgreich laufen:

```bash
npm run test -- src/tests/local-bot-thinking.test.ts
npm run lint
npm run typecheck
npm run build
git diff --check
```

## Umgebungsvariablen

Echte Zugangsdaten dürfen nicht in GitHub gespeichert werden. Die Datei `.env.local` ist für lokale Werte gedacht und darf nicht committed werden.

Die sichere Vorlage `.env.example` dokumentiert die benötigten Variablen ohne echte Secrets:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
ADMIN_USER_IDS=
ONLINE_REPOSITORY_MODE=memory
LOCAL_ONLINE_AUTH_SECRET=replace-with-a-long-random-local-secret
NEXT_ALLOWED_DEV_ORIGINS=
ENABLE_DEBUG_ROUTES=
```

Hinweise:

- Browser-Code darf nur öffentliche Supabase-Werte verwenden.
- `SUPABASE_SECRET_KEY` bleibt serverseitig.
- `NEXT_PUBLIC_SITE_URL` sollte lokal auf `http://localhost:3000` zeigen und in Vercel auf die echte Produktionsdomain gesetzt werden.
- `ADMIN_USER_IDS` ist eine kommagetrennte Liste der Supabase-User-IDs, die Zugriff auf den Admin-Bereich bekommen.
- Im Modus `ONLINE_REPOSITORY_MODE=memory` funktioniert die lokale Entwicklungsidentität.
- In Supabase-Modi wird die Entwicklungsidentität deaktiviert.
- `NEXT_ALLOWED_DEV_ORIGINS` ist nur für lokale Network-Tests gedacht, zum Beispiel mit der LAN-IP des Entwicklungsrechners. Die getrackte Konfiguration enthält bewusst keine feste LAN-IP.
- `ENABLE_DEBUG_ROUTES=1` schaltet Debug-Routen in Production bewusst frei. Für normale Deployments leer lassen.
- `.env.local` bleibt lokal, wird nicht committed und darf keine echten Secrets in Git bringen.

Für lokale Tests über ein Handy im selben Netzwerk kann der Dev-Server so gestartet werden:

```bash
npm run dev:network
```

Dann können temporär lokale Werte wie diese in `.env.local` verwendet werden:

```env
NEXT_PUBLIC_SUPABASE_URL=http://<deine-mac-lan-ip>:54321
NEXT_ALLOWED_DEV_ORIGINS=<deine-mac-lan-ip>
```

Für Supabase Cloud müssen vor einem Deployment die Auth-Einstellungen (`site_url` und erlaubte Redirect-URLs) auf die echte Domain zeigen. Die getrackte `supabase/config.toml` bleibt auf lokale Loopback-Defaults ausgerichtet.

## Erfüllung der Schulanforderungen

| Anforderung | Umsetzung im Projekt |
| --- | --- |
| Projekt mit GUI | Browseroberfläche mit Startseite, lokalem Spiel, Online-Lobby und Spieltisch |
| Variablennamen, Klassendefinitionen usw. in Englisch | Code, Dateinamen, Funktionen, Typen und Ordner sind englisch benannt |
| README vorhanden | Diese README dokumentiert Projektziel, Start, Struktur, Tests und Abgabehinweise |
| Komplexität fließt in die Benotung ein | Engine-Regeln, Botlogik, Online-Modus, serverseitige Commands, Tests und responsive UI zeigen technische Komplexität |
| Spiel/Webanwendung erlaubt | Das Projekt ist ein browserbasiertes Okey-Spiel mit Next.js |
| Exception Handling | Fehlerbehandlung ist in Engine, Online-Service, API-Routen, Supabase-Helfern und Tests dokumentiert |
| Veröffentlichung auf GitHub | Projekt ist für eine GitHub-Abgabe vorbereitet; Secrets bleiben außerhalb des Repositories |
| Abgabe bis 30.06.2026 | Checkliste in `docs/SCHULABGABE_CHECKLISTE.md` enthält das Abgabedatum |
| richtige Modularisierung | Klare Trennung in `src/app`, `src/components`, `src/game-engine`, `src/bots`, `src/online`, `src/lib` und `src/tests` |
| maximal 2 Projektmitglieder | Aktuell dokumentiert mit einem Projektmitglied |
| Kurs/Projektkennung | `FSKI1-GPG-2526` |

## Projektmitglieder

- Name: Arda
- Anzahl Projektmitglieder: 1
- Kurs/Projektkennung: FSKI1-GPG-2526

## Nicht enthalten

Nicht enthalten sind Punktesystem, mehrere Runden, Gösterge, Okey 101, sieben Paare, Rangliste, Freunde, Chat, Turniere, Werbung, Tracking, Cookie-Banner, Zahlungen und Deployment.

## Audit-Hinweis

Falls `npm audit` Hinweise meldet, müssen diese getrennt bewertet werden. Automatische Fixes mit brechenden Versionsänderungen sollten nicht ohne Prüfung ausgeführt werden.
