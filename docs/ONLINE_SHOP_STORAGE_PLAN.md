# Speicherplan für den Online-Shop

## Status und Abgrenzung

Dieses Dokument ist ausschließlich ein technischer Plan. Es führt keine Datenbank-, API-, UI- oder Spiellogik ein.

Der aktuelle Shop bleibt vollständig lokal und statisch:

- `src/online/shop/shop-items.ts` definiert Katalogdaten.
- `src/online/shop/shop-inventory.ts` enthält nur prüfende TypeScript-Hilfsfunktionen.
- `src/online/shop/shop-selection.ts` enthält nur lokale Auswahltypen und sichere Fallback-IDs.
- Alle aktuellen Items sind `available: false`.

## Bestehende Architektur

Die bestehende Supabase-Struktur bietet bereits geeignete Muster:

- `profiles` speichert derzeit nur `user_id`, `display_name` und Zeitstempel.
- Browser-, Cookie-Server- und Admin-Clients sind getrennt.
- Der Browser kennt nur öffentliche Supabase-Konfiguration; Secret-/Service-Role-Schlüssel bleiben serverseitig.
- `/api/online/profiles` ermittelt die Identität aus der Session und akzeptiert keine vom Browser vorgegebene User-ID.
- Online-Spielschreibvorgänge laufen serverseitig und nutzen für kritische Persistenz eine transaktionale RPC.
- `persist_online_game_command` zeigt bereits ein brauchbares Muster für Sperren, Versionsprüfung und idempotente Command-IDs.
- RLS beschränkt Profile auf `auth.uid()` und hält private Spielzustände vollständig vor Browserzugriffen geschlossen.
- Realtime-Payloads sind nur Signale; Clients laden danach sanitizte Ansichten neu.

Wichtig für den Shop: Eine anonyme Supabase-Session besitzt ebenfalls eine User-ID und läuft typischerweise mit der Rolle `authenticated`. Eine reine Prüfung auf `auth.uid()` reicht deshalb nicht aus, um dauerhafte Shop-Aktionen auf registrierte Nutzer zu begrenzen.

## Zu speichernde Daten

Für eingeloggte, nicht-anonyme Nutzer werden später benötigt:

- Coin-Guthaben als nicht-negative Ganzzahl
- IDs der besessenen Shop-Items
- aktive Avatar-ID
- aktive Rahmen-ID
- aktive Tischdesign-ID
- Zeitstempel und optional eine Version für konkurrierende Änderungen
- idempotente Kauf-Request-ID und ein minimales Transaktionsprotokoll

Die Item-ID muss dauerhaft stabil sein und den IDs aus `shop-items.ts` entsprechen. Anzeigenamen, Preise und Verfügbarkeit dürfen bei sicherheitsrelevanten Prüfungen niemals aus Browserdaten übernommen werden.

## Strukturvarianten

### Option A: zusätzliche Spalten in `profiles`

Mögliche Spalten wären `coin_balance`, `owned_item_ids`, `selected_avatar_id`, `selected_frame_id` und `selected_table_design_id`.

Vorteile:

- wenige Tabellen
- einfacher Einzelabruf

Nachteile:

- Inventar als Array oder JSON ist schlecht normalisierbar und schwer eindeutig zu halten.
- Fremdschlüssel pro Inventareintrag sind kaum sauber durchsetzbar.
- Gleichzeitige Käufe erzeugen leicht verlorene Updates.
- Besitzhistorie und Idempotenz werden unübersichtlich.
- Die bestehende `profiles self update`-Policy erlaubt Nutzern Updates an ihrem eigenen Profil. Sensible Coin-Spalten in derselben Tabelle würden zusätzliche Spaltenrechte und besondere Schutzmaßnahmen benötigen.
- Profilpflege und Shop-Transaktionen würden unnötig gekoppelt.

### Option B: eigene Shop-Tabellen

Empfohlen werden getrennte Tabellen für Katalog, Wallet, Besitz, Auswahl und Kauf-Idempotenz.

Vorteile:

- klare Verantwortlichkeiten und präzise RLS-Regeln
- eindeutiger Besitz über zusammengesetzte Primärschlüssel
- atomare Käufe mit Zeilensperre und Transaktion
- Preise und Verfügbarkeit sind datenbankseitig autoritativ
- Shop kann unabhängig von Profilen und Online-Räumen erweitert werden
- saubere Audit- und Retry-Grundlage

Nachteil ist eine etwas umfangreichere Migration. Dieser Mehraufwand ist für Coins und Käufe gerechtfertigt.

### Empfehlung

Option B wird empfohlen. Insbesondere Coins und Besitz dürfen nicht in einem vom Nutzer allgemein aktualisierbaren Profil-Datensatz liegen. `profiles` sollte Identitäts-/Darstellungsdaten behalten; der Shop erhält eine eigene, serverkontrollierte Domäne.

## Empfohlenes Datenmodell

Die Namen sind Vorschläge und müssen vor einer Migration nochmals abgestimmt werden.

### `shop_items`

Autoritativer Katalog für spätere Käufe:

| Spalte | Zweck |
| --- | --- |
| `item_id text primary key` | stabile ID aus `shop-items.ts` |
| `name text` | serverseitige Bezeichnung oder administrativer Name |
| `category text` | nur `avatar`, `frame`, `table` |
| `rarity text` | erlaubte Seltenheitswerte |
| `price bigint` | nicht-negativer Coin-Preis |
| `available boolean` | serverseitige Freigabe, initial überall `false` |
| `created_at`, `updated_at` | Nachvollziehbarkeit |

Der Browser darf diesen Katalog später lesen, aber niemals schreiben. Alternativ kann die UI weiter den TypeScript-Katalog rendern; die Kauf-RPC muss trotzdem ihren eigenen autoritativen Preis und Status aus der Datenbank lesen.

### `shop_wallets`

Genau ein Wallet je dauerhaftem Nutzer:

| Spalte | Zweck |
| --- | --- |
| `user_id uuid primary key` | Fremdschlüssel auf `auth.users`, Löschen per Cascade |
| `coin_balance bigint` | `>= 0`, Default `0` |
| `version bigint` | optional für optimistische Reads |
| `created_at`, `updated_at` | Nachvollziehbarkeit |

Es gibt keine direkte Browser-Policy für Insert oder Update. Coin-Gutschriften und -Abzüge dürfen nur über vertrauenswürdige Serverprozesse/RPCs erfolgen.

### `shop_owned_items`

Normalisierte Besitzzuordnung:

| Spalte | Zweck |
| --- | --- |
| `user_id uuid` | Fremdschlüssel auf `auth.users` |
| `item_id text` | Fremdschlüssel auf `shop_items` |
| `acquired_at timestamptz` | Erwerbszeitpunkt |
| `source text` | später z. B. `purchase`, `grant`, `migration` |
| `purchase_request_id uuid` | optionale Referenz zur idempotenten Transaktion |

Primärschlüssel: `(user_id, item_id)`. Dadurch kann dasselbe Item nicht doppelt besessen werden.

### `shop_selections`

Genau eine aktive Auswahl je dauerhaftem Nutzer:

| Spalte | Zweck |
| --- | --- |
| `user_id uuid primary key` | Fremdschlüssel auf `auth.users` |
| `selected_avatar_id text null` | Fremdschlüssel auf `shop_items` |
| `selected_frame_id text null` | Fremdschlüssel auf `shop_items` |
| `selected_table_design_id text null` | Fremdschlüssel auf `shop_items` |
| `version bigint` | optional gegen verlorene Updates |
| `updated_at` | Nachvollziehbarkeit |

Die Spalten sollten zunächst `null` erlauben. `null` bedeutet: Die Anwendung nutzt die lokalen sicheren Fallbacks aus `getDefaultShopSelection()`. Damit muss in der ersten Migration kein aktuell gesperrtes Item als Besitz simuliert werden.

Eine Auswahl-RPC muss zusätzlich prüfen, dass das Item existiert, zur richtigen Kategorie gehört, verfügbar ist und vom Nutzer besessen wird.

### `shop_purchase_transactions`

Minimale Idempotenz- und Audit-Tabelle:

| Spalte | Zweck |
| --- | --- |
| `user_id uuid` | Käufer aus `auth.uid()` |
| `request_id uuid` | vom Client einmalig erzeugter Idempotenzschlüssel |
| `item_id text` | gewünschtes Item |
| `charged_coins bigint` | tatsächlich abgezogener Preis |
| `status text` | z. B. `applied` oder `rejected` |
| `created_at` | Nachvollziehbarkeit |

Eindeutiger Schlüssel: `(user_id, request_id)`. Ein Retry gibt das bereits gespeicherte Ergebnis zurück und belastet das Wallet nicht erneut.

## RLS- und Berechtigungskonzept

Spätere Policies und Grants sollten mindestens Folgendes sicherstellen:

- `shop_items`: Lesen erlaubt, keinerlei Browser-Insert/-Update/-Delete.
- `shop_wallets`: Nutzer darf nur die eigene Zeile lesen; keine direkten Browser-Schreibrechte.
- `shop_owned_items`: Nutzer darf nur eigene Zeilen lesen; keine direkten Browser-Schreibrechte.
- `shop_selections`: Nutzer darf nur die eigene Auswahl lesen. Änderungen laufen vorzugsweise ausschließlich über eine validierende RPC; keine freien Tabellenupdates.
- `shop_purchase_transactions`: Nutzer darf höchstens eigene sanitizte Transaktionen lesen; keine direkten Schreibrechte.
- Service Role bleibt ausschließlich in Servercode und erhält nur die benötigten Tabellen-/Funktionsrechte.
- Jede Security-Definer-Funktion setzt einen festen `search_path`, verwendet intern `auth.uid()` und akzeptiert keine User-ID als vertrauenswürdigen Parameter.
- RPC-Ausführung wird nur der benötigten Rolle gewährt; Standardrechte werden explizit geprüft beziehungsweise entzogen.
- Anonyme Nutzer werden zusätzlich abgewiesen. `to authenticated` allein reicht nicht, weil anonyme Supabase-Nutzer ebenfalls authentifizierte JWTs besitzen können.

Die genaue, von der eingesetzten Supabase-Version bereitgestellte Anonymous-Claim-Struktur muss vor der Migration lokal verifiziert werden. Die serverseitige Auth-Prüfung sollte unabhängig davon `user.is_anonymous` kontrollieren.

## Sichere Kaufoperation

Ein Kauf darf nicht als Folge mehrerer Browser-Schreibvorgänge implementiert werden. Eine serverseitige Route ruft später eine einzelne transaktionale RPC auf.

Die RPC muss innerhalb derselben Datenbanktransaktion:

1. `auth.uid()` ermitteln und fehlende oder anonyme Identitäten ablehnen.
2. `(user_id, request_id)` auf eine bereits verarbeitete Anfrage prüfen.
3. das Item aus `shop_items` laden; Browserpreis und Browserstatus ignorieren.
4. Existenz, Kategorie und `available = true` prüfen.
5. vorhandenen Besitz prüfen.
6. die Wallet-Zeile mit `FOR UPDATE` sperren.
7. ausreichendes Guthaben gegen den aktuellen Datenbankpreis prüfen.
8. das Guthaben atomar und nur unter der Bedingung `coin_balance >= price` reduzieren.
9. den Besitz atomar eintragen; der eindeutige Besitzschlüssel verhindert Duplikate.
10. die Transaktion mit der Request-ID protokollieren.
11. nur ein sanitiztes Ergebnis zurückgeben.

Bei Fehlern muss die gesamte Transaktion zurückrollen. Doppelklick, Netzwerk-Retry oder parallele Requests dürfen aufgrund von Request-ID, Unique Constraints und Wallet-Sperre höchstens einen Kauf erzeugen.

Es soll keine Funktion geben, mit der ein Browser Coin-Beträge frei setzt. Auch eine zukünftige Belohnungslogik muss eine vertrauenswürdige, nachvollziehbare serverseitige Quelle verwenden.

## Sichere Auswahloperation

Auch eine Auswahl sollte später über Serverroute plus RPC laufen:

1. permanente, nicht-anonyme Session prüfen.
2. Item anhand der serverseitigen ID laden.
3. erwartete Kategorie für das Auswahlfeld prüfen.
4. Verfügbarkeit und Besitz prüfen.
5. nur die eigene `shop_selections`-Zeile schreiben.
6. optional eine erwartete Version prüfen, um verlorene parallele Updates zu vermeiden.
7. sanitizte Auswahl zurückgeben.

Das Frontend darf eine Auswahl optimistisch darstellen, muss bei Ablehnung aber auf das Server-Read-Modell zurückfallen.

## Gäste

- Gäste dürfen die statische Shop-Seite und öffentliche Kataloginformationen sehen.
- Gäste erhalten kein dauerhaftes Wallet und kein persistiertes Inventar.
- Gäste dürfen keine Kauf- oder Auswahl-RPC ausführen.
- Bei einer Kauf-/Auswahlabsicht zeigt die spätere UI eine Login-Aufforderung.
- Es wird kein temporärer Gastbesitz in ein späteres Konto übertragen.
- In Supabase-Modi muss ausdrücklich zwischen anonymer Session und dauerhaftem Account unterschieden werden.
- Im Memory-Modus bleibt die bestehende lokale Entwicklungsidentität unverändert und erhält keine Shop-Persistenz.

## Eingeloggte Nutzer

- Eine Serverroute lädt ein sanitiztes Read-Modell aus Wallet, Besitz und Auswahl.
- Fehlende Wallet-/Auswahlzeilen werden sicher als `0` Coins, leeres Inventar und `null`-Auswahl behandelt oder serverseitig idempotent initialisiert.
- Lobby und Profil dürfen später echte Auswahlwerte erst nach erfolgreichem Read anzeigen.
- Kauf und Auswahl werden nach Erfolg erneut vom Server geladen; lokale Werte sind niemals autoritativ.
- Realtime ist für den ersten Shop-Meilenstein nicht erforderlich. Falls später genutzt, bleiben Payloads signal-only und lösen einen Refetch des sanitizten Read-Modells aus.

## Empfohlene Umsetzungsreihenfolge

1. Datenmodell, Anonymous-Erkennung und Bedrohungsmodell abstimmen.
2. Vorwärtsgerichtete, rückwärtskompatible Migration entwerfen.
3. Migration lokal auf leerer und bestehender Datenbank prüfen; Rollback-/Recovery-Plan dokumentieren.
4. generierte Supabase-Typen aktualisieren.
5. serverseitiges Repository und sanitiztes Shop-Read-Modell bauen.
6. Auth-Tests für permanent, anonym, abgemeldet und falsche User-ID ergänzen.
7. atomare, idempotente Kauf-RPC plus Serverroute bauen und adversarial testen.
8. validierende Auswahl-RPC plus Serverroute bauen.
9. Read-Modell in Profil/Lobby/Shop anbinden, weiterhin ohne aktivierte Aktionen.
10. Kauf- und Auswahl-UI erst nach abgeschlossener Sicherheitsprüfung aktivieren.
11. Integrations-, RLS-, Parallelitäts-, Retry- und Migrationstests ausführen.
12. Design und visuelle Ausarbeitung ganz am Schluss vornehmen.

## Risiken und Schutzmaßnahmen

| Risiko | Schutzmaßnahme |
| --- | --- |
| Coin-Manipulation im Frontend | Datenbankwert ist autoritativ; keine direkten Wallet-Schreibrechte |
| manipulierte Preise/Verfügbarkeit | RPC liest `shop_items`, nie Browserwerte |
| doppelte Käufe | `(user_id, request_id)`, Besitz-Unique-Constraint, Transaktion |
| parallele Käufe über Guthaben | Wallet-Zeilensperre und bedingtes atomisches Update |
| fremde Daten lesen/ändern | RLS mit `auth.uid()` auf jeder nutzerbezogenen Tabelle |
| anonyme Session wird als Konto behandelt | explizite Anonymous-Prüfung in Servercode und RPC |
| Auswahl eines fremden/gesperrten Items | Kategorie-, Verfügbarkeits- und Besitzprüfung serverseitig |
| Secret Key im Browser | bestehende Clienttrennung beibehalten; Admin-Client nur serverseitig |
| inkonsistente TypeScript-/DB-Kataloge | stabile IDs, Katalog-Synchronisationsprüfung und Migrationstest |
| bestehende Räume werden beeinflusst | Shop-Tabellen ohne Fremdschlüssel oder Trigger auf Online-Raumtabellen |
| Migration bricht bestehende Nutzer | neue nullable/Default-fähige Tabellen, kein Umschreiben bestehender Raumdaten |
| sensible Daten in Realtime | kein Shop-Realtime zunächst; später ausschließlich signal-only |

## Konkrete spätere TODO-Liste

- [ ] Prüfen, wie die eingesetzte Supabase-Version Anonymous-Status im JWT/RPC-Kontext verfügbar macht.
- [ ] Finale Tabellen- und Constraint-Namen festlegen.
- [ ] Entscheiden, wie `shop-items.ts` und `shop_items` synchron gehalten werden.
- [ ] Coin-Werte und Preise als ganzzahlige `bigint`-Werte bestätigen.
- [ ] Rückwärtskompatible Migration separat erstellen und lokal testen.
- [ ] RLS-Matrix für abgemeldet, anonym, Nutzer A, Nutzer B und Service Role testen.
- [ ] Berechtigungen für Tabellen und RPCs explizit prüfen.
- [ ] Sanitiztes Shop-Read-Modell und Repository-Adapter definieren.
- [ ] Idempotente Kauf-RPC mit konkurrierenden Requests testen.
- [ ] Auswahl-RPC mit Kategorie- und Besitzprüfung testen.
- [ ] Fehlercodes für nicht verfügbar, bereits besessen und zu wenig Coins definieren.
- [ ] Audit-/Aufbewahrungsregeln für Kauftransaktionen festlegen.
- [ ] Login-Aufforderung für Gäste erst nach fertigem Backend aktivieren.
- [ ] Profil-/Lobby-Anbindung ohne Kopplung an Raum- oder Spiellogik umsetzen.
- [ ] UI-Aktionen erst nach vollständiger Sicherheits- und Integrationstestabdeckung freischalten.
