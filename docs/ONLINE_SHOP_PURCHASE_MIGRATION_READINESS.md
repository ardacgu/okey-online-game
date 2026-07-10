# Readiness-Review für Online-Shop-Migration und Kauf-RPC

## Ergebnis in Kürze

Der aktuelle Stand ist strukturell gut vorbereitet, aber noch nicht bereit für eine Remote-Anwendung. Die Tabellenmigration, der RPC-Draft und die TypeScript-Grenzen passen statisch zusammen. Vor einer echten RPC-Migration sollte jedoch zuerst eine ausschließlich lokale Supabase-Testumgebung vorbereitet werden.

Empfehlung: **B – zuerst lokale Testumgebung und Sicherheitsprüfungen vorbereiten.**

## 1. Aktueller Stand

- Die Shop-Tabellenmigration existiert lokal unter `supabase/migrations/20260629000000_online_shop_storage.sql`.
- Die atomare Kauf-RPC existiert ausschließlich als Draft unter `docs/ONLINE_SHOP_PURCHASE_RPC_DRAFT.sql`.
- Das TypeScript-Supabase-Repository und der dependency-injizierte RPC-Invoker sind vorbereitet.
- Die Purchase-API erkennt abgemeldete, anonyme und echte Nutzer, verwendet aber weiterhin ausschließlich das deaktivierte Repository aus der Factory.
- `createShopPurchaseRepositoryForRuntime()` besitzt bewusst keinen Aktivierungsschalter und liefert immer das deaktivierte Repository.
- Die Shop-Read-API verwendet weiterhin das sichere statische Read-Modell.
- Keine Shop-Migration und keine RPC wurden angewendet.
- Keine Remote-Datenbank wurde in diesem Review gelesen oder verändert.
- Supabase CLI und Docker CLI sind auf dem geprüften System aktuell nicht installiert. Deshalb war keine isolierte lokale Datenbankprüfung möglich.

## 2. Tabellen-Check

Statisch geprüft wurde `supabase/migrations/20260629000000_online_shop_storage.sql`.

### Vorhandene Tabellen

| Tabelle | Zweck | Relevante Schutzmechanismen |
| --- | --- | --- |
| `public.shop_items` | Autoritativer Katalog, Preis und Verfügbarkeit | Primärschlüssel `id`; Preis `>= 0`; erlaubte Kategorien und Rarities |
| `public.shop_wallets` | Coin-Guthaben pro User | Primärschlüssel/FK `user_id`; Guthaben `>= 0` |
| `public.shop_owned_items` | Normalisierter Item-Besitz | Primärschlüssel `(user_id, item_id)` verhindert doppelten Besitz |
| `public.shop_selections` | Aktiver Avatar, Rahmen und Tisch | Eine Zeile pro User; Auswahl-IDs referenzieren `shop_items` |
| `public.shop_purchase_transactions` | Kauf-Audit und Idempotenz | UUID-Primärschlüssel; Unique `(user_id, request_id)`; `price_paid >= 0` |

### Profilreferenzen

Alle nutzerbezogenen Shop-Tabellen referenzieren korrekt `public.profiles(user_id)` mit `on delete cascade`:

- `shop_wallets.user_id`
- `shop_owned_items.user_id`
- `shop_selections.user_id`
- `shop_purchase_transactions.user_id`

Es wird nirgendwo `profiles(id)` verwendet. Die RPC prüft zusätzlich, ob das Profil für `p_user_id` existiert.

### Foreign Keys und Unique Constraints

- `shop_owned_items.item_id` referenziert `shop_items(id)` mit `on delete restrict`.
- Die drei Auswahlspalten referenzieren `shop_items(id)` mit `on delete restrict`.
- `shop_purchase_transactions.item_id` referenziert `shop_items(id)` mit `on delete restrict`.
- `(user_id, item_id)` verhindert doppelten Besitz.
- `(user_id, request_id)` bildet die Datenbankbasis für idempotente Käufe.

### RLS und Policies

RLS wird für alle fünf Shop-Tabellen aktiviert.

- `shop_items`: lesbar für `anon` und `authenticated`.
- Wallet, Besitz, Auswahl und Transaktionen: nur Self-Read für `authenticated` mit `user_id = auth.uid()`.
- Es existieren keine direkten Client-Write-Policies für Wallet, Besitz, Auswahl oder Transaktionen.
- `service_role` erhält Tabellenrechte für spätere vertrauenswürdige Serveroperationen. Dieser Schlüssel muss strikt serverseitig bleiben.

Wichtig: Anonyme Supabase-Nutzer können ebenfalls die Rolle `authenticated` besitzen. Die Self-Read-Policies ersetzen deshalb nicht die explizite Anonymous-Prüfung der Kauf-RPC.

### Seed-Daten

Die Migration enthält alle 14 erwarteten Items:

- 5 Avatare
- 5 Rahmen
- 4 Tischdesigns

Alle Seeds werden ausdrücklich mit `available = false` angelegt beziehungsweise beim Konflikt wieder auf `false` gesetzt. Solange dies nicht in einer späteren freigegebenen Änderung bewusst angepasst wird, muss jeder Kaufversuch eines vorhandenen Items `ITEM_NOT_AVAILABLE` ergeben.

## 3. RPC-Readiness

### Name und Parameter

Der Draft plant:

```text
public.purchase_shop_item(
  p_user_id uuid,
  p_item_id text,
  p_request_id text
)
```

Der RPC-Invoker verwendet den Namen `purchase_shop_item` und mappt exakt:

| TypeScript | SQL |
| --- | --- |
| `userId` | `p_user_id` |
| `itemId` | `p_item_id` |
| `requestId` | `p_request_id` |

Die TypeScript-Grenzen trimmen alle drei IDs. Preis, Coin-Guthaben, Item-Objekt, Besitz und Verfügbarkeit gehören nicht zum RPC-Request.

### Identität und Anonymous-Schutz

Der Draft prüft:

- `auth.uid()` muss vorhanden sein.
- `auth.uid()` muss exakt `p_user_id` entsprechen.
- `auth.jwt() ->> 'is_anonymous'` muss ausdrücklich `false` sein.
- Fehlender oder unbekannter Anonymous-Claim fällt geschlossen auf `GUEST_NOT_ALLOWED` zurück.

Vor einer echten Migration muss lokal verifiziert werden, ob `is_anonymous` in der eingesetzten Supabase-Version tatsächlich an diesem JWT-Pfad und in dieser Textform verfügbar ist. Alternativ sollte die finale Signatur `p_user_id` entfernen und die User-ID ausschließlich aus `auth.uid()` ableiten.

### Rückgabe

Der RPC-Draft liefert bei Erfolg ein rohes JSONB-Kaufresultat:

- `ok`
- `replayed`
- `itemId`
- `requestId`
- `pricePaid`
- `coinBalance`
- `ownedItemIds`

Bei Fehlern liefert er `{ "ok": false, "error": "..." }`.

Das RPC-Ergebnis ist absichtlich noch kein vollständiges `ShopReadModel`. Das Repository validiert das rohe Ergebnis und lädt anschließend über einen injizierten Loader ein frisches sanitiztes Read-Modell. Erst daraus entsteht `ShopPurchaseSuccess` mit `{ ok: true, shop }`.

### Fehlercodes

SQL-Draft und TypeScript-Mapping unterstützen:

- `UNAUTHENTICATED`
- `GUEST_NOT_ALLOWED`
- `ITEM_NOT_FOUND`
- `ITEM_NOT_AVAILABLE`
- `ALREADY_OWNED`
- `NOT_ENOUGH_COINS`
- `PURCHASE_CONFLICT`
- `INVALID_REQUEST`
- `SERVER_ERROR`

Unbekannte Codes, ungültige RPC-Rückgaben, Transportfehler, Invoker-Exceptions und Read-Model-Fehler fallen im TypeScript-Repository auf `SERVER_ERROR` zurück.

### Idempotenz und Transaktionsidee

Der Draft kombiniert:

1. Validierung und Auth-Prüfung,
2. einen transaktionsweiten Advisory Lock für `userId + requestId`,
3. eine erste Transaktionssuche,
4. einen `FOR UPDATE`-Lock auf dem Wallet,
5. eine erneute Transaktionssuche nach dem Wallet-Lock,
6. den Unique Constraint `(user_id, request_id)`,
7. den Besitz-Primärschlüssel `(user_id, item_id)`,
8. Wallet-Abbuchung, Besitz-Eintrag und Transaktions-Eintrag im selben PL/pgSQL-Block.

Gleiche Request-ID und gleiches Item sollen ohne erneuten Coin-Abzug wiedergegeben werden. Gleiche Request-ID und anderes Item ergeben `PURCHASE_CONFLICT`.

Der stabile Teil eines Replays sind Item, Request-ID und gezahlter Preis. `coinBalance` und `ownedItemIds` bilden den aktuellen Zustand ab und können sich durch spätere Käufe verändern. Für eine byte-identische Replay-Antwort wären zusätzliche gespeicherte Snapshot-Daten nötig.

## 4. Repository-Kompatibilität

### RPC-Invoker

- Name stimmt: `purchase_shop_item`.
- Parameter stimmen mit dem Draft überein.
- Der Invoker besitzt nur einen minimalen dependency-injizierten Client-Typ.
- Er importiert keinen Supabase-Client und baut selbst keine Verbindung auf.
- Transportfehler und Exceptions werden kontrolliert zu `SERVER_ERROR`.

### Supabase-Purchase-Repository

- Erwartet die rohe JSONB-Erfolgsform des Drafts.
- Prüft `itemId` und `requestId` gegen die gesendeten Werte.
- Prüft Boolean-/Integer-/Array-Felder fail-closed.
- Mappt alle geplanten Fehlercodes und unbekannte Fehler sicher.
- Lädt nach Erfolg ein frisches `ShopReadModel` über eine injizierte Read-Grenze.
- Übermittelt an den Invoker ausschließlich `userId`, `itemId` und `requestId`.

### Repository-Factory

- `createShopPurchaseRepositoryForRuntime()` liefert aktuell immer ein deaktiviertes Repository.
- Das deaktivierte Repository gibt `SERVER_ERROR` zurück und führt keinen Kauf aus.
- Die Factory importiert weder RPC-Invoker noch Supabase- oder In-Memory-Purchase-Repository.
- Eine Aktivierung erfordert eine sichtbare, reviewbare Codeänderung; es gibt keinen versehentlich aktivierbaren Environment-Schalter.

## 5. Sicherheitscheck

- Keine Preise aus dem Frontend.
- Keine `coinBalance` aus dem Frontend.
- Keine Besitz- oder Verfügbarkeitsbehauptungen aus dem Frontend.
- Preis und Verfügbarkeit stammen aus `shop_items`.
- Guthaben stammt aus dem gesperrten Wallet.
- Anonyme Supabase-Nutzer dürfen nicht kaufen.
- Fehlender Anonymous-Status fällt geschlossen zurück.
- Keine direkten Client-Writes auf Wallet, Besitz oder Transaktionen.
- Service Role niemals im Browser, in Responses oder in Logs.
- Eine `SECURITY DEFINER`-RPC benötigt einen festen `search_path` und vollständig qualifizierte Tabellen; der Draft berücksichtigt dies.
- Funktionsrechte müssen vor Anwendung explizit gehärtet werden. PostgreSQL-Funktionen können standardmäßig Execute-Rechte für `public` erhalten; die im Draft noch kommentierten `REVOKE`-/`GRANT`-Anweisungen müssen final geprüft und wirksam ausgeführt werden.
- RLS-/RPC-Rechte müssen mit echtem Nutzer-JWT, anonymem JWT, fehlender Session und fremder User-ID lokal getestet werden.
- Remote-Schreibzugriffe und Migrationen nur nach ausdrücklicher Freigabe.

## 6. Risiken und offene Punkte

### Lokale Infrastruktur fehlt

- Supabase CLI ist nicht installiert.
- Docker CLI ist nicht installiert.
- Die Migration wurde deshalb nicht gegen eine lokale PostgreSQL-/Supabase-Instanz angewendet.
- SQL-Syntax, Funktionsrechte, RLS-Verhalten und Transaktionssemantik sind nur statisch plausibel, nicht praktisch bestätigt.

### SQL- und Berechtigungsfragen

- Die RPC ist nur ein Draft und keine Migration.
- Der endgültige Anonymous-Claim-Pfad muss verifiziert werden.
- Es muss entschieden werden, ob `p_user_id` bestehen bleibt oder ausschließlich `auth.uid()` verwendet wird.
- Die derzeit kommentierten `REVOKE`-/`GRANT`-Anweisungen müssen vor einer Anwendung finalisiert werden.
- Es muss geprüft werden, welcher Funktions-Owner die `SECURITY DEFINER`-RPC besitzt und welche Tabellenrechte dieser Owner effektiv hat.
- Die bestehenden breiten Tabellenrechte für `service_role` sind nur sicher, solange der Schlüssel strikt serverseitig bleibt.

### Daten- und Transaktionsfragen

- Eine fehlende Wallet-Zeile wird im Draft wie zu wenig Guthaben behandelt. Eine sichere Initialisierungsstrategie ist noch festzulegen.
- Ein fehlendes Profil verhindert Käufe. Profilanlage und Walletanlage müssen in der späteren Account-Lebenszyklusplanung eindeutig geregelt sein.
- Replay-Antworten sind semantisch idempotent, aber wegen aktueller Read-Daten nicht zwingend byte-identisch.
- Der `unique_violation`-Fallback ist allgemein `PURCHASE_CONFLICT`; konkrete Constraint-Races sollten lokal gezielter auf Replay, `ALREADY_OWNED` oder Konflikt aufgelöst werden.
- Parallelitäts-, Doppelklick-, Retry-, Lock-, Deadlock- und Rollback-Tests fehlen.
- Fehler nach erfolgreichem RPC-Commit, aber vor erfolgreichem Read-Modell-Load führen zu `SERVER_ERROR`; ein Retry muss deshalb nachweislich sicher den bereits verarbeiteten Kauf wiedergeben.

### Readiness außerhalb der RPC

- Die Shop-Read-API liest aktuell weiterhin statische Daten und nicht Wallet, Besitz oder Auswahl aus Supabase.
- Ein echter Read-Model-Loader ist noch nicht produktiv angeschlossen.
- Die Purchase-API nutzt weiterhin die deaktivierte Factory.
- Alle 14 Items sind weiterhin nicht verfügbar.

## 7. Empfehlung für den nächsten Schritt

### Empfehlung: B – zuerst lokale Testumgebung vorbereiten

Der RPC-Draft sollte noch nicht direkt in eine echte Migration umgewandelt werden. Zuerst sollte eine isolierte lokale Umgebung mit kompatibler Supabase CLI und Docker eingerichtet werden. Danach:

1. bestehende Migrationen lokal auf einer leeren Datenbank anwenden,
2. die Shop-Tabellen, Constraints, Seeds, Grants und RLS-Policies introspektiv prüfen,
3. den Anonymous-Claim mit echten lokalen regulären und anonymen Sessions verifizieren,
4. den RPC-Draft zunächst lokal als temporären SQL-Draft testen,
5. Idempotenz-, Parallelitäts-, Retry-, Rollback- und Rechte-Tests durchführen,
6. Signatur, Wallet-Initialisierung, Replay-Semantik und Funktionsrechte final entscheiden,
7. erst danach eine neue, getrennte RPC-Migration entwerfen,
8. diese Migration nochmals statisch und lokal prüfen,
9. eine Remote-Anwendung weiterhin nur nach ausdrücklicher Freigabe durchführen.

Wenn diese lokale Prüfkette vollständig grün ist, kann anschließend Option A folgen: den bereinigten RPC-Draft in eine echte neue Migration überführen, weiterhin ohne sie automatisch remote anzuwenden.

## 8. In diesem Review nicht gemacht

- keine Migration erstellt oder geändert
- keine Migration ausgeführt
- kein `supabase db push`
- kein `supabase db reset`
- keine echte Supabase-Abfrage oder RPC
- keine Remote-Datenbank gelesen oder verändert
- keine API geändert
- keine Coins verändert
- kein Besitz gespeichert
- keine UI geändert
- keine Browserprüfung
- keine Bot-, Engine-, Timer- oder Worker-Datei geändert
- kein Commit, Push oder Stash
