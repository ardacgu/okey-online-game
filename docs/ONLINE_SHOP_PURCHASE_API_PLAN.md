# Plan für eine sichere Online-Shop-Kauf-API

## 1. Ziel

Später soll eine serverseitige Kauf-API entstehen, beispielsweise:

```text
POST /api/online/shop/purchase
```

Die API soll ein Shop-Item kaufen, Coins abbuchen, den Besitz speichern und anschließend den aktuellen Shop-Zustand zurückgeben. In dieser Phase wird die API nur geplant und nicht implementiert.

## 2. Grundregeln

Die Kauf-API muss jede Kaufanfrage serverseitig prüfen:

- Der Nutzer ist eingeloggt und seine Identität stammt aus der serverseitig validierten Sitzung.
- Gäste dürfen nicht kaufen.
- Das angefragte Item existiert.
- Das Item ist aktuell verfügbar.
- Das Item ist grundsätzlich kaufbar.
- Der Nutzer besitzt das Item noch nicht.
- Das Wallet enthält genügend Coins.
- Der Kauf ist anhand einer Request-ID idempotent.
- Coins und Besitz werden atomar geändert.
- Das Frontend darf Coins niemals selbst verändern.
- Das Frontend darf Besitz niemals selbst verändern.

Clientdaten sind nur eine Kaufabsicht und niemals die Quelle für Preis, Guthaben, Besitz oder Verfügbarkeit.

## 3. Request-Struktur

Eine mögliche Anfrage lautet:

```json
{
  "itemId": "avatar-lahmacun",
  "requestId": "uuid-or-client-command-id"
}
```

- `itemId` bezeichnet das gewünschte Shop-Item. Die API muss den Wert validieren und das Item serverseitig laden.
- `requestId` identifiziert genau einen Kaufversuch. Sie muss ein gültiges, begrenztes Format besitzen und verhindert doppelte Käufe bei Reload, Retry oder Doppelklick.

Die Anfrage darf keinen Preis, kein Coin-Guthaben, keine Nutzer-ID und keinen behaupteten Besitzstatus enthalten. Die Nutzer-ID wird ausschließlich aus der validierten Sitzung abgeleitet.

## 4. Response-Struktur

Eine erfolgreiche Antwort kann das aktualisierte Shop-Read-Model enthalten:

```json
{
  "ok": true,
  "shop": {
    "coinBalance": 0,
    "items": []
  }
}
```

Das tatsächliche `shop`-Objekt sollte dem bestehenden `ShopReadModel` entsprechen und damit auch die aktiven Auswahl-IDs und abgeleiteten Itemzustände enthalten.

Eine Fehlerantwort kann so aussehen:

```json
{
  "ok": false,
  "error": "NOT_ENOUGH_COINS"
}
```

Geplante Fehlercodes:

- `UNAUTHENTICATED`: Es existiert keine gültige Sitzung.
- `GUEST_NOT_ALLOWED`: Die Sitzung gehört zu einem Gast ohne Kaufrecht.
- `ITEM_NOT_FOUND`: Das angefragte Item existiert nicht.
- `ITEM_NOT_AVAILABLE`: Das Item ist noch nicht oder nicht mehr verfügbar.
- `ALREADY_OWNED`: Der Nutzer besitzt das Item bereits.
- `NOT_ENOUGH_COINS`: Das serverseitige Guthaben reicht nicht aus.
- `INVALID_REQUEST`: Request-Body, `itemId` oder `requestId` sind ungültig.
- `PURCHASE_CONFLICT`: Der Kauf kollidiert mit einer parallelen oder bereits verarbeiteten Anfrage.
- `SERVER_ERROR`: Ein unerwarteter serverseitiger Fehler ist aufgetreten.

HTTP-Status und Fehlercode sollten konsistent aufeinander abgebildet werden. Interne Datenbankfehler, Schlüssel und vertrauliche Details dürfen nicht an den Browser gelangen.

## 5. Datenbanklogik

Ein Kauf darf nicht nur im Frontend berechnet oder durch mehrere unabhängige Client-Schreibzugriffe ausgeführt werden. Die spätere Datenbankoperation muss atomar sein, vorzugsweise als geprüfte Transaktion oder serverseitige RPC-Funktion:

1. Wallet-Zeile sperren oder eine gleichwertige Transaktionssicherung verwenden.
2. Item serverseitig laden und Existenz, Preis sowie Verfügbarkeit prüfen.
3. Vorhandenen Besitz und bisherigen Idempotenz-Datensatz prüfen.
4. Aktuelles Coin-Guthaben prüfen.
5. Coins mit einer geschützten Bedingung abbuchen.
6. Besitz in `shop_owned_items` eintragen.
7. Kauf in `shop_purchase_transactions` speichern.
8. Transaktion committen und anschließend das aktuelle Shop-Read-Model zurückgeben.

Schlägt ein Schritt fehl, müssen alle Änderungen zurückgerollt werden. Es darf niemals ein abgebuchtes Wallet ohne Besitzdatensatz oder einen Besitzdatensatz ohne passende Abbuchung geben.

## 6. Idempotenz

`requestId` ist Pflicht, weil Browser und Netzwerke eine Anfrage mehrfach senden können. Sie schützt insbesondere vor:

- doppelten Käufen
- Wiederholungen bei schlechtem Internet
- Doppelklicks
- automatischen Browser- oder Client-Retries

Die Datenbank sollte `requestId` mindestens gemeinsam mit der Nutzer-ID eindeutig speichern. Wird dieselbe Kombination erneut gesendet, darf keine zweite Abbuchung stattfinden. Die API soll entweder dieselbe erfolgreiche Kaufantwort reproduzieren oder eindeutig melden, dass die Anfrage bereits verarbeitet wurde.

Eine identische `requestId` mit einer abweichenden `itemId` ist als Konflikt zu behandeln und darf keinen Kauf auslösen.

## 7. Sicherheit

- Preise stammen ausschließlich aus dem serverseitigen Katalog beziehungsweise der Datenbank.
- `coinBalance` stammt ausschließlich aus dem serverseitigen Wallet.
- Item-Verfügbarkeit stammt ausschließlich vom Server beziehungsweise aus der Datenbank.
- Authentifizierung und Gastprüfung erfolgen serverseitig.
- RLS und/oder eine geschützte RPC-Funktion verhindern Zugriffe auf fremde Wallets und Inventare.
- Für Wallet, Besitz und Kauftransaktionen gibt es keine direkte Client-Write-Policy.
- Admin- oder Service-Role-Zugangsdaten bleiben ausschließlich auf dem Server und dürfen niemals in Browsercode gelangen.
- Die Kaufoperation prüft Berechtigungen auch dann vollständig, wenn das Frontend einen Button deaktiviert.
- Fehlerprotokolle müssen nachvollziehbar sein, dürfen aber keine Tokens oder Geheimnisse enthalten.

## 8. Gäste

Gäste dürfen Shop-Katalog und Preise ansehen, aber nicht kaufen. Bei einem Kaufversuch erhalten sie später einen Hinweis wie `Zum Kaufen anmelden`.

Für die reine Shop-Ansicht ist kein dauerhafter Remote-Datensatz für Gäste erforderlich. Der Aufruf der Shop-Seite darf daher nicht nebenbei Profile, Wallets, Inventare oder andere dauerhafte Datensätze erzeugen.

## 9. Aktueller Projektstand

Der aktuelle Stand bleibt bewusst rein lesend:

- Die Shop-Seite lädt über `GET /api/online/shop`.
- Ein statischer Shop-Read-Service liefert sichere Fallback-Daten.
- Supabase-Row-Typen und Mapper sind nur für eine spätere Anbindung vorbereitet.
- Eine Kauf-API existiert noch nicht.
- Die Shop-Migration existiert lokal, wurde aber nicht ausgeführt.
- Remote-Supabase darf ohne ausdrückliche Freigabe weder beschrieben noch für interaktive Schreibtests verwendet werden.

## 10. Nicht jetzt umsetzen

In diesem Schritt werden ausdrücklich nicht umgesetzt:

- keine API
- keine Migration
- kein `supabase db push`
- keine echte Datenbankabfrage
- keine Coin-Abbuchung
- keine Speicherung von Items oder Besitz
- keine Kaufbuttons
- keine Browserprüfung gegen Remote-Supabase

## 11. Empfohlene spätere Reihenfolge

1. Purchase-API-Typen, Fehlercodes und Request-Validierung lokal erstellen.
2. Unit-Tests mit einem Fake-Repository schreiben.
3. Server-Repository und atomare RPC-/Transaktionsgrenze planen.
4. Migration ausschließlich lokal und isoliert prüfen.
5. Migration erst nach ausdrücklicher Freigabe anwenden.
6. Read-Service kontrolliert auf Datenbankdaten umstellen.
7. Kauf-API gegen eine lokale oder isolierte Testdatenbank testen.
8. UI-Kaufbutton erst nach bestandenen Sicherheits- und Idempotenztests aktivieren.
9. Remote-Tests und Remote-Rollout erst nach ausdrücklicher Freigabe durchführen.

## 12. Merkliste

```text
Kein Kauf im Frontend.
Coins nur serverseitig ändern.
Besitz nur serverseitig ändern.
Idempotenz ist Pflicht.
Keine Remote-Schreibzugriffe ohne Freigabe.
Keine Migration ohne Freigabe.
```
