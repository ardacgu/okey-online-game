# Sichere Entwicklung mit Remote-Supabase

## 1. Zweck

Eine entfernte Supabase-Instanz speichert echte Testdaten. Schon eine scheinbar harmlose Browserprüfung kann Profile, Räume, Raummitglieder oder andere Datensätze anlegen oder verändern. Auch Gastzugänge können dabei dauerhafte Remote-Daten erzeugen.

Migrationen und Datenbankbefehle wie `db push` dürfen niemals versehentlich gegen eine entfernte Instanz ausgeführt werden. Diese Regeln sollen unbeabsichtigte Schreibzugriffe verhindern und dafür sorgen, dass das aktive Ziel vor jedem interaktiven Test eindeutig geklärt ist.

## 2. Grundregel

Solange `.env.local` auf Remote-Supabase zeigt, sind folgende Aktionen ohne ausdrückliche Freigabe nicht erlaubt:

- Browser-Raumtests
- Raum-Erstellung
- Raum-Beitritt
- Profil-Speicherung
- Shop-Käufe
- Migrationen
- `supabase db push`
- `supabase db reset`

Dabei spielt es keine Rolle, ob die Anwendung selbst über `localhost` geöffnet wird: Ein lokaler Next.js-Server kann weiterhin eine entfernte Supabase-Instanz verwenden.

## 3. Erlaubt

Ohne Remote-Schreibzugriff sind grundsätzlich erlaubt:

- statische Codeprüfungen
- TypeScript-Tests
- Unit-Tests ohne Remote-Supabase
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `git diff --check`
- rein statische Dokumentation
- statische Prüfung von SQL-Dateien

Tests gelten nur dann als risikofrei, wenn sie keinen Supabase-Client mit Remote-Konfiguration initialisieren und keine schreibenden API-Routen aufrufen.

## 4. Nur mit Vorsicht erlaubt

Folgende Prüfungen dürfen erst beginnen, nachdem eindeutig bestätigt wurde, dass keine entfernte Supabase-Instanz verwendet wird:

- Browserprüfungen
- Online-Lobby testen
- Raum erstellen
- Raum beitreten
- Profile speichern
- Shop-API mit echten Nutzerdaten testen

Vor einem Klick muss geklärt sein, welche API-Anfrage er auslöst und ob diese Anfrage Daten schreibt.

## 5. Verbotene Befehle ohne ausdrückliche Freigabe

Diese Befehle dürfen ohne ausdrückliche Freigabe nicht ausgeführt werden:

```bash
supabase db push
supabase db reset
supabase migration up
supabase link
```

Zusätzlich verboten sind:

- manuelle Remote-Datenbankbereinigung ohne Freigabe
- SQL-Ausführung im Supabase Dashboard ohne Freigabe
- Migrationen gegen eine Remote-Datenbank ohne Freigabe

Auch das Entfernen versehentlich erzeugter Testdaten ist eine Remote-Änderung und erfordert daher vorherige Freigabe.

## 6. Vor jeder Browserprüfung prüfen

Zuerst den lokalen Git-Kontext prüfen:

```bash
git branch --show-current
git status --short
```

Danach manuell und ohne Ausgabe von Zugangsdaten klären:

- Welcher Online-Repository-Modus ist aktiv?
- Nutzt `.env.local` Remote-Supabase?
- Ist Memory- oder Local-Modus aktiv?
- Werden API-Routen beim Browserklick schreiben?
- Kann der Test Profile, Räume oder Mitglieder erstellen?

`.env.local` darf weder in Antworten kopiert noch committet werden. Für die Sicherheitsentscheidung genügt die Information, ob das konfigurierte Ziel lokal oder remote ist; Schlüssel und vollständige URLs dürfen nicht ausgegeben werden.

## 7. Sicherer Testmodus

Browserprüfungen für Online-Funktionen sind erst sicher, wenn mindestens eine der folgenden Bedingungen erfüllt ist:

- Der Memory-Modus ist eindeutig aktiv.
- Eine eindeutig lokale Supabase-Testinstanz wird verwendet.
- Der Nutzer hat Remote-Tests und die erwarteten Schreibzugriffe ausdrücklich erlaubt.

Ist das Ziel unklar, findet keine interaktive Browserprüfung statt. Stattdessen werden nur statische Tests und Codeprüfungen ausgeführt.

## 8. Codex-Regel

Bevor Codex eine Browserprüfung ausführt, muss Codex berichten:

- ob `.env.local` auf eine entfernte Instanz zeigt
- ob der geplante Test Schreibzugriffe auslösen kann
- welche APIs durch die geplanten Aktionen aufgerufen werden
- ob der Nutzer Remote-Schreibzugriffe ausdrücklich erlaubt hat

Ohne ausdrückliche Freigabe darf Codex keine Browseraktion ausführen, die Remote-Daten schreiben kann. Die Prüfung muss vor dem Start des Entwicklungsservers und vor dem ersten interaktiven Klick erfolgen.

## 9. Shop-Spezialregel

Für die Shop-Entwicklung gelten zusätzlich folgende Regeln:

- Eine Read-API ohne Schreibzugriffe darf statisch oder in einem sicheren lokalen Modus getestet werden.
- Eine Kauf-API darf nicht gegen Remote-Supabase getestet werden.
- Shop-Migrationen dürfen nicht remote ausgeführt werden.
- Echte Coins, Besitzdaten und aktive Auswahlen dürfen erst nach ausdrücklicher Freigabe remote geschrieben werden.
- Gäste dürfen den Shop ansehen, dabei aber keine dauerhaften Remote-Daten erzeugen.

Auch wenn die Shop-Seite selbst nur liest, kann der Weg durch Gastzugang oder Online-Lobby bereits Profile oder Sitzungsdaten schreiben. Deshalb muss der gesamte Browserpfad betrachtet werden, nicht nur die Shop-Route.

## 10. Zusammenfassung

```text
Kein Remote-Schreiben ohne Freigabe.
Keine Migration ohne Freigabe.
Kein db push.
Keine Browser-Raumtests gegen Remote.
Erst prüfen, dann klicken.
```
