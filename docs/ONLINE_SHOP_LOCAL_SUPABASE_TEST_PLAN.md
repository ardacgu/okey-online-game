# Sicherer lokaler Supabase-Testplan für den Online-Shop

## 1. Ziel

Bevor eine Shop-Migration oder Kauf-RPC jemals remote angewendet wird, muss die komplette Kaufkette in einer isolierten lokalen Supabase-Umgebung geprüft werden.

Lokale Tests sind nötig, weil sich wichtige Eigenschaften nicht zuverlässig nur durch statische Prüfung bestätigen lassen:

- Wallet-Abbuchung, Besitz-Eintrag und Kauftransaktion müssen atomar committen oder vollständig zurückrollen.
- RLS, Grants und RPC-Execute-Rechte müssen mit unterschiedlichen Rollen und Nutzern praktisch geprüft werden.
- Gleichzeitige Requests, Retries und Doppelklicks müssen idempotent bleiben.
- Advisory Locks, Wallet-Locks und Unique Constraints müssen unter echter Parallelität zusammenwirken.
- Fehler nach einem RPC-Commit, beispielsweise beim anschließenden Read-Modell, dürfen bei einem Retry keinen zweiten Kauf auslösen.

Remote-Supabase ist keine Testumgebung. Fehlerhafte Migrationen, Test-Wallets, Testkäufe oder unvollständige RLS-Regeln dürfen nicht zuerst gegen eine geteilte oder produktive Remote-Instanz ausprobiert werden.

## 2. Aktueller Stand

- Käufe sind in der Purchase-API weiterhin deaktiviert.
- `createShopPurchaseRepositoryForRuntime()` liefert ausschließlich das deaktivierte Repository.
- Das Supabase-Purchase-Repository und der RPC-Invoker sind nur vorbereitet und nicht produktiv angebunden.
- Die Kauf-RPC existiert nur als Draft in `docs/ONLINE_SHOP_PURCHASE_RPC_DRAFT.sql`.
- Die Shop-Tabellenmigration existiert lokal unter `supabase/migrations/20260629000000_online_shop_storage.sql`.
- Keine Shop-Migration und keine Kauf-RPC wurden angewendet.
- Die Shop-Read-API liefert weiterhin das sichere statische Read-Modell.
- Keine Remote-Datenbank wurde verändert.
- Laut Readiness-Review sind Supabase CLI und Docker CLI aktuell nicht installiert.

Dieser Plan installiert oder startet nichts und führt keine Datenbankoperation aus.

## 3. Voraussetzungen für eine spätere lokale Testphase

Die folgenden Voraussetzungen werden erst nach ausdrücklicher Nutzerfreigabe eingerichtet:

1. Docker Desktop ist installiert und vollständig gestartet.
2. Die zum Projekt passende Supabase CLI ist installiert.
3. Das lokale Supabase-Projekt kann ohne Remote-Link gestartet werden.
4. Die bestehenden Projektmigrationen lassen sich in einer leeren lokalen Datenbank ausführen.
5. Eine separate lokale Testkonfiguration zeigt ausschließlich auf `localhost` beziehungsweise `127.0.0.1`.
6. Lokale Publishable-/Anon-/Service-Role-Testschlüssel stammen ausschließlich aus der lokalen Instanz.
7. Testkonfiguration und Geheimnisse sind gitignored und werden weder committed noch in Ausgaben kopiert.

`.env.local` wird weder verändert noch angezeigt. Für spätere Integrationstests sollte eine getrennte, gitignorierte Testkonfiguration oder ein isolierter Testprozess mit explizit gesetzten lokalen Variablen verwendet werden. Vor jedem Testlauf muss geprüft werden, dass keine Remote-URL und kein Remote-Schlüssel übernommen wurden; Werte selbst werden dabei nicht ausgegeben.

## 4. Sicherheitsregeln

### Trennung von Local und Remote

- Kein `supabase link` ohne ausdrückliche Freigabe.
- Kein `supabase db push` ohne ausdrückliche Freigabe.
- Kein `supabase db reset` gegen eine Remote- oder verlinkte Datenbank.
- Lokale Datenbankbefehle erst nach Prüfung ausführen, dass das Projekt nicht verlinkt ist und alle Ziele auf Loopback-Adressen zeigen.
- Keine Produktions-, Preview- oder geteilte Entwicklungsinstanz für Kauf-, Parallelitäts- oder RLS-Tests verwenden.
- Remote-Schreibzugriffe nur nach einer separaten ausdrücklichen Freigabe.

### Geheimnisse und Browser

- `.env.local` niemals committen, anzeigen oder in Logs kopieren.
- Service-Role-Schlüssel niemals an Browsercode oder Client-Tests geben.
- Browsercode darf nur lokale öffentliche Schlüssel erhalten, wenn später ausdrücklich lokale UI-Tests freigegeben werden.
- Keine Browser-Raumtests gegen Remote-Supabase.
- Realtime-Payloads bleiben auch lokal signal-only und dürfen keine privaten Shop- oder Spieldaten übertragen.

### Daten und Migrationen

- Nur künstliche lokale Nutzer, Profile, Wallets und Items verwenden.
- Keine Remote-Daten exportieren oder in die lokale Testumgebung kopieren.
- Vor jedem destruktiven lokalen Befehl Ziel, Link-Status und lokale URL erneut prüfen.
- SQL-Drafts zuerst separat statisch reviewen und erst danach in einer ausdrücklich lokalen Testmigration verwenden.
- Eine lokal bestandene Migration ist noch keine Freigabe für Remote-Anwendung.

## 5. Spätere lokale Testreihenfolge

### Phase A: reine Tooling-Prüfung

1. Nur Verfügbarkeit und Versionen prüfen:
   - `docker --version`
   - `supabase --version`
2. Keine Installation automatisch durchführen.
3. Fehlt ein Werkzeug, Ergebnis berichten und Nutzerfreigabe für Installation beziehungsweise Setup einholen.
4. Vor weiteren Schritten prüfen, dass kein Supabase-Link vorhanden ist. Keinen Link erzeugen.

### Phase B: lokale Umgebung nach Freigabe

5. Docker Desktop manuell starten und lokalen Docker-Status prüfen.
6. Lokale Supabase-Dienste ohne Remote-Link starten.
7. Lokale URLs prüfen, ohne Schlüssel oder `.env.local` auszugeben. Alle Ziele müssen Loopback-Adressen sein.
8. Einen eigenen lokalen Testprozess mit ausschließlich lokaler Konfiguration vorbereiten.

### Phase C: bestehendes Schema lokal prüfen

9. Alle bestehenden Migrationen ausschließlich lokal auf einer leeren Testdatenbank anwenden.
10. Tabellen, Foreign Keys, Check-/Unique-Constraints, Indizes, Grants und RLS-Status introspektiv prüfen.
11. Die 14 Shop-Seeds und `available = false` verifizieren.
12. Reguläre und anonyme lokale Auth-Nutzer erzeugen und den tatsächlichen Anonymous-Claim verifizieren.

### Phase D: Kauf-RPC lokal testen

13. Den bereinigten RPC-Draft zunächst als separate lokale Testmigration hinzufügen.
14. Funktionssignatur, Owner, `SECURITY DEFINER`, festen `search_path`, `REVOKE` und `GRANT` prüfen.
15. Künstliche Profile und Wallets für mindestens zwei reguläre Nutzer sowie einen anonymen Nutzer erzeugen.
16. Einige ausschließlich lokale Items bewusst für Tests verfügbar machen; Seed-/Produktionswerte nicht ungeprüft übernehmen.
17. Alle Kauf-, Fehler-, Idempotenz-, Parallelitäts- und Rollbackfälle aus Abschnitt 6 ausführen.
18. Nach jedem Fall Wallet, Besitz und Transaktionen direkt lokal verifizieren.

### Phase E: Anwendung lokal anbinden

19. Einen lokalen RPC-Client und ein echtes lokales Shop-Read-Modell implementieren und testen.
20. Die Read-API ausschließlich im lokalen Testmodus auf lokale DB-Daten umstellen.
21. Die Purchase-Factory ausschließlich für eine kontrollierte lokale Testkonfiguration aktivieren.
22. API-Integrationstests für abgemeldet, anonym, regulär, Retry und Read-Fehler durchführen.
23. Erst nach vollständig grüner lokaler Prüfkette eine mögliche Remote-Freigabe diskutieren.

Keine dieser Phasen wird durch dieses Dokument ausgeführt.

## 6. Geplante lokale Testfälle für die Kauf-RPC

### Validierung und Katalog

- Leere oder zu lange `itemId` beziehungsweise `requestId` → `INVALID_REQUEST`.
- Nicht vorhandenes Item → `ITEM_NOT_FOUND`.
- Vorhandenes, aber nicht verfügbares Item → `ITEM_NOT_AVAILABLE`.
- Preis wird ausschließlich aus `shop_items` gelesen; manipulierte Clientpreise werden nicht akzeptiert.

### Authentifizierung und Rechte

- Keine Session → `UNAUTHENTICATED`.
- Anonymer Supabase-Nutzer → `GUEST_NOT_ALLOWED`.
- Fehlender oder unbekannter Anonymous-Claim → fail-closed, kein Kauf.
- `p_user_id` stimmt nicht mit `auth.uid()` überein → kein Kauf.
- Nutzer A kann Wallet, Besitz oder Transaktionen von Nutzer B weder lesen noch verändern.
- `anon` und normale Clients besitzen keine direkten Insert-/Update-/Delete-Rechte auf Wallet, Besitz oder Transaktionen.
- Nur die ausdrücklich erlaubte Rolle kann die RPC ausführen.

### Guthaben und Besitz

- Fehlende Wallet-Zeile folgt der vorab festgelegten sicheren Strategie.
- Zu wenig Coins → `NOT_ENOUGH_COINS`, keinerlei Zustandsänderung.
- Bereits besessenes Item → `ALREADY_OWNED`, keinerlei Zustandsänderung.
- Erfolgreicher Kauf → genau eine Abbuchung, genau ein Besitz-Eintrag und genau eine Transaktion.
- Guthaben bleibt durch alle Fehlerfälle unverändert und niemals negativ.

### Idempotenz und Parallelität

- Gleiche `requestId`, gleicher Nutzer, gleiches Item → stabiler Replay ohne zweiten Coin-Abzug.
- Gleiche `requestId`, gleicher Nutzer, anderes Item → `PURCHASE_CONFLICT`.
- Gleiche `requestId` bei verschiedenen Nutzern → unabhängige Käufe.
- Zwei parallele identische Requests simulieren einen Doppelklick → höchstens ein Kauf.
- Zwei parallele unterschiedliche Käufe gegen dasselbe Wallet überschreiten das Guthaben nicht.
- Parallelkauf desselben Items mit unterschiedlichen Request-IDs erzeugt keinen doppelten Besitz.
- Lock- und Deadlock-Verhalten wird mit getrennten Datenbanksitzungen geprüft.

### Rollback und Recovery

- Erzwungener Fehler nach Wallet-Update, aber vor Besitz-Eintrag → vollständiger Rollback.
- Erzwungener Fehler nach Besitz-Eintrag, aber vor Transaktions-Eintrag → vollständiger Rollback.
- Unique-Constraint-Race wird kontrolliert gemappt und hinterlässt konsistenten Zustand.
- Erfolgreicher RPC-Commit mit anschließendem Read-Model-Fehler → API liefert sicher `SERVER_ERROR`; Retry führt keinen zweiten Kauf aus.
- Replay liefert mindestens stabile Kaufdaten (`itemId`, `requestId`, `pricePaid`). Die gewünschte Stabilität von Balance-/Inventar-Snapshots wird separat entschieden.

## 7. Was noch nicht passiert ist

- keine Installation von Docker oder Supabase CLI
- kein Docker-Start
- kein `supabase start`
- kein `supabase link`
- kein `supabase db push`
- kein lokaler oder Remote-`db reset`
- keine Migration erstellt, geändert oder ausgeführt
- keine RPC erstellt oder ausgeführt
- keine echte Supabase-Abfrage
- keine Remote-Datenbank gelesen oder verändert
- keine Coins verändert
- kein Besitz gespeichert
- keine Purchase-API-Aktivierung
- keine Read-API-Umstellung
- keine UI- oder Kaufbutton-Änderung
- keine Browserprüfung

## 8. Empfehlung für den nächsten Schritt

Als nächstes ausschließlich erneut prüfen, ob Docker CLI und Supabase CLI installiert sind:

```text
docker --version
supabase --version
```

Diese Prüfung installiert und startet nichts. Nach dem aktuellen Review ist zu erwarten, dass beide Werkzeuge fehlen. Das Ergebnis sollte dem Nutzer berichtet werden. Erst danach wird gemeinsam entschieden, ob Installation und lokales Setup ausdrücklich freigegeben werden.

Bis zu dieser Freigabe bleiben Migration, RPC, Repository-Factory, APIs und Remote-Supabase unverändert.
