# Plan für die atomare Online-Shop-Kauf-RPC

## 1. Ziel

Die spätere PostgreSQL-RPC soll einen Shop-Kauf vollständig serverseitig und in genau einer Transaktion ausführen. Sie muss:

- die Identität und Kaufberechtigung prüfen,
- das Item und dessen Verfügbarkeit prüfen,
- Preis und Guthaben ausschließlich aus der Datenbank lesen,
- das Wallet sperren und das Guthaben prüfen,
- Coins abbuchen,
- den Besitz eintragen,
- die Kauftransaktion protokollieren,
- `requestId` idempotent behandeln und
- ein sanitiztes Ergebnis oder einen stabilen Fehlercode zurückgeben.

In diesem Schritt wird keine RPC implementiert oder ausgeführt.

## 2. Warum eine RPC und eine atomare Transaktion nötig sind

Ein Kauf darf nicht aus mehreren Frontend-Schreibvorgängen zusammengesetzt werden. Der Browser ist nur Quelle der Kaufabsicht, niemals Quelle von Preis, Guthaben, Besitz oder Verfügbarkeit.

- Coins dürfen nicht vom Frontend mitgesendet oder berechnet werden.
- Der Preis muss aus `public.shop_items` stammen.
- Das Guthaben muss aus `public.shop_wallets` stammen.
- Besitz und bisherige Käufe müssen serverseitig geprüft werden.
- Wallet-Abbuchung, Besitz-Eintrag und Transaktionsprotokoll müssen gemeinsam committen oder gemeinsam zurückrollen.
- Doppelklicks, Netzwerk-Retries und parallele Requests dürfen höchstens einen Kauf erzeugen.

Ohne eine einzelne Transaktion könnte ein Wallet belastet werden, obwohl der Besitz-Eintrag scheitert, oder dasselbe Guthaben könnte durch parallele Requests mehrfach ausgegeben werden.

## 3. Geplanter RPC-Name

Empfohlener Name:

```text
purchase_shop_item
```

Dieser Name entspricht bereits dem TODO-Kommentar in `supabase/migrations/20260629000000_online_shop_storage.sql`.

## 4. Eingaben und Identitätsquelle

Mögliche technische Parameter sind:

```text
p_user_id uuid
p_item_id text
p_request_id text
```

Die sicherere Signatur für eine RPC, die mit dem JWT des eingeloggten Nutzers aufgerufen wird, ist jedoch:

```text
purchase_shop_item(p_item_id text, p_request_id text)
```

Dabei stammt die User-ID ausschließlich aus `auth.uid()`. Ein vom Browser gesendetes `p_user_id` darf niemals autoritativ sein.

Falls ein späterer ausschließlich serverseitiger Invoker mit Service Role zwingend `p_user_id` übergeben muss, muss diese ID aus der bereits geprüften serverseitigen Identity stammen. Die API darf sie nicht aus dem Request-Body übernehmen. Vor der Implementierung muss entschieden werden, ob die RPC mit Nutzer-JWT oder ausschließlich über einen Server-Invoker läuft; eine unklare Mischung beider Modelle ist zu vermeiden.

Erlaubte Kaufabsicht aus dem Client:

- `itemId`
- `requestId`

Nicht als Eingabe erlaubt:

- `coinBalance`
- Preis oder Rabatt
- Item-Objekt
- Besitzstatus
- Verfügbarkeit
- frei behauptete User-ID

`p_item_id` und `p_request_id` müssen nicht leer und längenbegrenzt sein. Die serverseitige API validiert sie bereits, die RPC prüft sie zusätzlich als Defense in Depth.

## 5. Geplanter atomarer Ablauf

Die RPC soll vollständig innerhalb einer PostgreSQL-Transaktion laufen:

1. `auth.uid()` beziehungsweise die ausdrücklich freigegebene Server-Identity prüfen.
2. Fehlende Identität und anonyme Supabase-Nutzer ablehnen.
3. `p_item_id` und `p_request_id` validieren.
4. Einen vorhandenen Datensatz in `shop_purchase_transactions` für `(user_id, request_id)` suchen.
5. Bei einem Treffer mit anderem `item_id` `PURCHASE_CONFLICT` zurückgeben.
6. Bei einem passenden bereits erfolgreichen Kauf das stabile Ergebnis rekonstruieren, ohne erneut Coins abzuziehen.
7. Das Item aus `shop_items` laden; fehlt es, `ITEM_NOT_FOUND` zurückgeben.
8. `available = true` verlangen; andernfalls `ITEM_NOT_AVAILABLE` zurückgeben.
9. Die Wallet-Zeile mit `SELECT ... FOR UPDATE` sperren. Die Strategie für eine fehlende Wallet-Zeile muss vorab festgelegt werden.
10. Nach dem Lock die Idempotenzprüfung erneut durchführen, damit parallele gleiche Requests sicher serialisiert werden.
11. Vorhandenen Besitz in `shop_owned_items` prüfen; andernfalls bei Besitz `ALREADY_OWNED` zurückgeben.
12. Das aktuelle `coin_balance` mit dem Datenbankpreis vergleichen; bei zu wenig Coins `NOT_ENOUGH_COINS` zurückgeben.
13. Coins mit einer zusätzlichen Bedingung wie `coin_balance >= price` abbuchen.
14. `(user_id, item_id)` in `shop_owned_items` eintragen.
15. `(user_id, item_id, request_id, price_paid)` in `shop_purchase_transactions` eintragen.
16. Ein sanitiztes Ergebnis zurückgeben und die Transaktion committen.

Jeder unerwartete Fehler muss die gesamte Transaktion zurückrollen. Datenbankdetails, Constraint-Namen und interne Fehlermeldungen dürfen nicht ungefiltert an den Browser gelangen.

## 6. Idempotenz und Parallelität

Die bestehende Migration definiert bereits:

```text
unique (user_id, request_id)
```

Damit gelten folgende Regeln:

- Gleiche `requestId`, gleicher User und gleiches Item: keine zweite Abbuchung und kein zweiter Besitz-Eintrag.
- Gleiche `requestId`, gleicher User, anderes Item: `PURCHASE_CONFLICT`.
- Gleiche `requestId` bei verschiedenen Usern: voneinander unabhängige Requests.
- Bereits verarbeitete erfolgreiche Requests liefern ein stabiles, rekonstruierbares Ergebnis.

Eine reine Vorab-Abfrage reicht bei parallelen Transaktionen nicht aus. Wallet-Lock, erneute Idempotenzprüfung und Unique Constraint müssen gemeinsam wirken. Falls zwei identische Requests gleichzeitig starten, muss der Verlierer entweder den inzwischen gespeicherten Erfolg wiedergeben oder kontrolliert auf ihn auflösen; er darf keinen rohen Unique-Constraint-Fehler ausgeben.

Die aktuelle Tabelle protokolliert nur erfolgreiche Käufe ausreichend (`item_id` und `price_paid`). Falls auch abgelehnte Kaufversuche dauerhaft idempotent wiedergegeben werden sollen, wären später zusätzliche Status-/Fehlerspalten oder ein getrenntes Request-Protokoll nötig. Das ist vor dem SQL-Draft zu entscheiden und darf nicht stillschweigend in die bestehende Migration eingefügt werden.

## 7. Fehlercodes

Die RPC beziehungsweise der Server-Invoker soll ausschließlich kontrollierte Codes an das bestehende Repository weitergeben:

| RPC-Code | Bedeutung |
| --- | --- |
| `ITEM_NOT_FOUND` | Das Item existiert nicht. |
| `ITEM_NOT_AVAILABLE` | Das Item ist serverseitig nicht freigegeben. |
| `ALREADY_OWNED` | Der User besitzt das Item bereits. |
| `NOT_ENOUGH_COINS` | Das gesperrte Wallet enthält zu wenig Coins. |
| `PURCHASE_CONFLICT` | Die Request-ID kollidiert mit einem anderen Item oder einer unauflösbaren parallelen Anfrage. |
| `INVALID_REQUEST` | Item-ID oder Request-ID ist ungültig. |
| `SERVER_ERROR` | Unerwarteter oder unbekannter Fehler. |

Das vorbereitete `shop-purchase-supabase-repository.ts` mappt unbekannte Codes und Invoker-Exceptions bereits sicher auf `SERVER_ERROR`. Auth-Fehler (`UNAUTHENTICATED`, `GUEST_NOT_ALLOWED`) werden derzeit vor dem Repository in der Purchase-API behandelt; die RPC muss diese Regeln trotzdem als Defense in Depth erzwingen.

## 8. Sicherheitsmodell

- Keine direkten Client-Writes auf `shop_wallets`.
- Keine direkten Client-Writes auf `shop_owned_items`.
- Keine direkten Client-Writes auf `shop_purchase_transactions`.
- Keine Preise oder Coin-Werte aus Browserdaten übernehmen.
- RLS muss Lesen auf eigene Datensätze begrenzen und Fremdzugriffe verhindern.
- Die RPC darf nur für authentifizierte, nicht-anonyme Nutzer ausführbar sein.
- Die Rolle `authenticated` allein genügt nicht, weil anonyme Supabase-Nutzer ebenfalls diese Rolle besitzen können.
- Der genaue Anonymous-Claim in `auth.jwt()` muss vor dem SQL-Draft lokal gegen die eingesetzte Supabase-Version verifiziert werden.
- Eine `SECURITY DEFINER`-Funktion muss einen festen, minimalen `search_path` verwenden und alle Tabellen vollständig qualifizieren.
- Standardmäßige Execute-Rechte für `public` und nicht benötigte Rollen müssen entzogen werden.
- Falls die RPC mit Nutzer-JWT arbeitet, ist `auth.uid()` die autoritative Identität.
- Falls ein Server-Invoker Service Role nutzt, bleibt der Schlüssel ausschließlich serverseitig und die API muss die User-ID vorher sicher authentifizieren.
- Service-Role-Schlüssel dürfen niemals in Browsercode, Responses oder Logs gelangen.

Die genaue Wahl zwischen Nutzer-JWT-RPC und server-only Service-Role-Invoker muss vor der Umsetzung dokumentiert und getestet werden. Nutzer-JWT plus `auth.uid()` reduziert das Risiko einer manipulierten `p_user_id`; Service Role erfordert dagegen besonders strikte Servergrenzen.

## 9. Beziehung zur bestehenden lokalen Migration

Geprüft wurde ausschließlich lesend:

```text
supabase/migrations/20260629000000_online_shop_storage.sql
```

Für die Kauf-RPC relevant sind:

### `public.shop_items`

- Autoritative Quelle für Item-ID, Preis und `available`.
- Preis ist durch `price >= 0` geschützt.
- Alle 14 Seed-Items sind derzeit `available = false`; damit muss aktuell jeder Kauf als `ITEM_NOT_AVAILABLE` enden.

### `public.shop_wallets`

- Enthält ein Wallet je `profiles(user_id)`.
- `coin_balance >= 0` verhindert negative Guthaben.
- Die Wallet-Zeile muss während des Kaufs gesperrt werden.
- Offen ist, ob fehlende Wallets vorab erstellt oder innerhalb eines sicheren Initialisierungspfads als `0` Coins angelegt werden.

### `public.shop_owned_items`

- Der Primärschlüssel `(user_id, item_id)` verhindert doppelten Besitz.
- Fremdschlüssel binden User an `profiles(user_id)` und Item an `shop_items(id)`.

### `public.shop_purchase_transactions`

- Speichert `user_id`, `item_id`, `request_id` und den tatsächlich gezahlten `price_paid`.
- `unique (user_id, request_id)` bildet die Idempotenzbasis.
- `price_paid >= 0` schützt das Auditfeld.

### `public.profiles`

- Alle nutzerbezogenen Shop-Tabellen referenzieren korrekt `public.profiles(user_id)`.
- Vor einem Kauf muss daher ein passendes Profil existieren oder eine ausdrücklich definierte, sichere Profilanlage erfolgen.

### `public.shop_selections`

- Gehört nicht zur Kauftransaktion und darf durch `purchase_shop_item` nicht verändert werden.
- Eine spätere Auswahl benötigt eine getrennte, besitz- und kategorieprüfende RPC.

Die Migration aktiviert RLS auf allen Shop-Tabellen und enthält nur Self-Read-/Katalog-Read-Policies, keine direkten Client-Write-Policies. Schreibrechte sind derzeit für `service_role` vorgesehen. Eine Kauf-RPC selbst existiert noch nicht; es gibt nur TODO-Kommentare.

## 10. Spätere sichere Umsetzungsschritte

1. Aufrufmodell festlegen: Nutzer-JWT mit `auth.uid()` oder server-only Service-Role-Invoker.
2. Anonymous-Claim und Rechteverhalten lokal gegen die konkrete Supabase-Version verifizieren.
3. Verhalten für fehlende Profile und Wallet-Zeilen festlegen.
4. Gewünschte Idempotenz für erfolgreiche und abgelehnte Requests festlegen.
5. SQL-RPC zunächst als getrennten Draft schreiben.
6. SQL statisch und in einer ausschließlich lokalen Supabase-Testumgebung prüfen.
7. Parallelitäts-, Retry-, Doppelklick-, RLS- und Fehler-Mapping-Tests erstellen.
8. Erst nach ausdrücklicher Freigabe eine neue Migration/RPC hinzufügen.
9. Erst nach ausdrücklicher Freigabe die Migration anwenden.
10. Den vorbereiteten Repository-Invoker an die echte RPC anbinden.
11. Das Supabase-Purchase-Repository in der Purchase-API aktivieren.
12. Die Read-API auf autoritative Datenbankdaten umstellen.
13. Erst danach den UI-Kaufbutton aktivieren.

## 11. In diesem Schritt ausdrücklich nicht umgesetzt

- keine RPC-Funktion
- keine SQL-Datei und keine Migration
- keine Änderung oder Ausführung bestehender Migrationen
- kein `supabase db push` oder `supabase db reset`
- keine echte Supabase-Abfrage
- keine API-Änderung
- kein Kauf
- kein Coin-Abzug
- keine Besitz- oder Inventarspeicherung
- keine Remote-Datenbankänderung
- keine UI- oder Designänderung
- keine Browserprüfung

## 12. Merkliste

```text
Kein Kauf ohne atomare Transaktion.
Keine Coins aus dem Frontend.
Keine Preise aus dem Frontend.
Idempotenz ist Pflicht.
Keine Migration ohne Freigabe.
Keine Remote-Schreibzugriffe ohne Freigabe.
```
