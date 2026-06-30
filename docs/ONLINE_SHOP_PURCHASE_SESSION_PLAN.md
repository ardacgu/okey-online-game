# Plan für die serverseitige Purchase-Session-Auflösung

## 1. Ziel

Die Online-Shop-Purchase-API soll später serverseitig und zuverlässig unterscheiden:

- nicht angemeldet: `UNAUTHENTICATED`
- Gast: `GUEST_NOT_ALLOWED`
- eingeloggter Nutzer: validierte `userId`

Nur ein tatsächlich eingeloggter Nutzer darf den Purchase-Use-Case bis zur Repository-Grenze erreichen. Identitäten aus Request-Bodies oder anderen ungeprüften Clientdaten dürfen niemals als Kaufberechtigung dienen.

## 2. Aktueller Stand

- `shop-purchase-session.ts` existiert ausschließlich als reine Mapping-Grenze.
- `mapShopPurchaseSessionToAuthInput()` liest keine echte Sitzung, keine Cookies und keinen Request.
- `POST /api/online/shop/purchase` verwendet aktuell bewusst den Kontext `anonymous`.
- Käufe sind weiterhin deaktiviert.
- Es gibt keine aktive Supabase-Kaufanbindung.
- Die vorbereitete Shop-Migration wurde nicht ausgeführt.

## 3. Spätere sichere Umsetzung

Später soll eine ausschließlich serverseitige Funktion entstehen, beispielsweise:

```text
resolveShopPurchaseSessionFromRequest(...)
```

Diese Funktion soll:

- echte eingeloggte Nutzer anhand einer serverseitig validierten Sitzung erkennen
- Gäste eindeutig erkennen
- fehlende oder ungültige Sitzungen als `anonymous` behandeln
- nur einen minimalen `ShopPurchaseSessionContext` zurückgeben
- niemals Service-Role-Zugangsdaten in Browsercode verwenden
- niemals Wallet oder Inventar direkt durch den Client schreiben lassen

Der Resolver darf keine vom Browser behauptete `userId` vertrauen. Erst sein Ergebnis wird durch `mapShopPurchaseSessionToAuthInput()` in den bestehenden Purchase-Auth-Kontext übersetzt.

## 4. Supabase-Regeln

- Supabase Auth darf für Purchase-Operationen nur serverseitig geprüft werden.
- Supabase-Service-Role-Schlüssel dürfen niemals an Browsercode gelangen.
- Wallets, Besitzdaten und Kauftransaktionen dürfen keine direkten Client-Write-Pfade erhalten.
- RLS und/oder eine geschützte RPC-Funktion müssen Zugriffe auf fremde Wallets, Inventare und Transaktionen verhindern.
- Die Nutzer-ID muss aus der geprüften Sitzung stammen, nicht aus dem Purchase-Request.
- Remote-Supabase darf nur nach ausdrücklicher Freigabe beschrieben oder für schreibende Tests verwendet werden.

## 5. Geplantes API-Verhalten

Die Purchase-API soll später konsistent antworten:

- ungültiger Request: HTTP 400 mit `INVALID_REQUEST`
- nicht angemeldet: HTTP 401 mit `UNAUTHENTICATED`
- Gast: HTTP 403 mit `GUEST_NOT_ALLOWED`
- eingeloggter Nutzer: Der Purchase-Use-Case darf das injizierte Repository aufrufen.

Auch bei einem eingeloggten Nutzer bleiben Item-, Besitz-, Guthaben-, Verfügbarkeits- und Idempotenzprüfungen serverseitig verpflichtend.

## 6. In diesem Schritt nicht umsetzen

- keine echte Session-Auflösung
- keine API-Änderung
- keine Supabase-Abfrage
- keine Migration
- kein Kauf
- kein Coin-Abzug
- keine Speicherung von Besitz oder Inventar
- keine UI-Änderung

## 7. Empfohlene sichere Reihenfolge

1. Server-Session-Resolver lokal mit Fake-Inputs testen.
2. Purchase-API an den Resolver anbinden, das Purchase-Repository aber weiterhin deaktiviert lassen.
3. Eine atomare Supabase-Repository-/RPC-Lösung planen.
4. Migration erst nach ausdrücklicher Freigabe anwenden.
5. Shop-Read-API kontrolliert auf echte Datenbankdaten umstellen.
6. Purchase-API mit echter atomarer Repository-Logik aktivieren.
7. UI-Kaufbutton erst nach bestandenen Sicherheits- und Idempotenztests aktivieren.
8. Browser-Tests erst nach Freigabe und niemals gegen Remote-Supabase ohne ausdrückliche Erlaubnis ausführen.

## 8. Merkliste

```text
Kein Kauf ohne echte serverseitige Auth.
Keine Coins aus dem Frontend übernehmen.
Keine Wallet-/Inventar-Writes vom Client.
Keine Remote-Schreibzugriffe ohne Freigabe.
Keine Migration ohne Freigabe.
```
