# Review der Auth- und Session-Struktur für Shop-Purchases

## 1. Ziel

Die Purchase-API soll später echte eingeloggte Nutzer sicher erkennen. Diese Anbindung darf nicht allein auf einem clientseitigen Auth-Zustand oder einer vom Browser übermittelten Nutzer-ID beruhen.

Vor der Implementierung muss deshalb klar sein, welche Auth-, Gast-, Cookie- und Profilstrukturen bereits existieren und welche davon eine geeignete serverseitige Sicherheitsgrenze bilden. Dieses Dokument fasst den aktuellen Codezustand zusammen, ohne eine Session oder Kaufoperation zu aktivieren.

## 2. Gefundene relevante Dateien

### Auth-Oberfläche und clientseitiger Zustand

- `src/app/layout.tsx` bindet den globalen `AuthProvider` ein.
- `src/app/auth/page.tsx` rendert Login und Registrierung.
- `src/components/auth/AuthProvider.tsx` beobachtet die Supabase-Browsersession und stellt `loading`, `guest` oder `authenticated` bereit.
- `src/components/auth/AuthForm.tsx` steuert Login und Registrierung.
- `src/components/auth/OnlineAccessGate.tsx` trennt eingeloggten Zugang und den lokalen `?access=guest`-Lobbyzugang.
- `src/components/auth/OnlineAccountBar.tsx` zeigt Konto- oder Gaststatus und bietet Logout beziehungsweise Zugangswechsel an.
- `src/components/auth/ProfileForm.tsx` bearbeitet das Profil eines eingeloggten Nutzers.
- `src/components/auth/OnlineProfileOverview.tsx` zeigt Profil- und Shop-Platzhalterdaten.
- `src/lib/auth/client.ts` kapselt browserseitiges Login, Registrierung, Logout und Profil-API-Aufrufe.

### Supabase-Clients und Konfiguration

- `src/lib/supabase/browser.ts` erstellt den Browserclient ausschließlich mit öffentlicher Supabase-Konfiguration.
- `src/lib/supabase/server.ts` erstellt einen cookiegebundenen Serverclient mit Publishable Key.
- `src/lib/supabase/admin.ts` enthält den Adminclient mit Secret Key und einer Laufzeitprüfung gegen Browserverwendung.
- `src/lib/supabase/config.ts` trennt Memory-, Supabase- und Auto-Modus sowie öffentliche und geheime Konfiguration.
- `src/lib/supabase/safe-error.ts` reduziert Supabase-Fehler auf sichere, protokollierbare Felder.
- `proxy.ts` aktualisiert serverseitig die cookiegebundene Supabase-Auth-Sitzung durch `auth.getUser()`.

### Serverseitige Online-Identität und Profile

- `src/online/server/http.ts` stellt `getIdentityFromRequest()` bereit.
- `src/app/api/online/profiles/route.ts` liest und speichert Profile anhand der serverseitig ermittelten Identität.
- `src/app/api/online/fallback-identity/route.ts` erzeugt je nach Modus eine lokale Entwicklungsidentität oder eine anonyme Supabase-Sitzung.
- `src/app/api/online/dev-identity/route.ts` erzeugt signierte lokale Entwicklungsidentitäten.
- `src/online/server/dev-identity.ts` implementiert Ausgabe und Prüfung dieser lokalen Tokens.
- `src/online/client/online-auth-client.ts` wählt zwischen Memory-Identität und anonymer Supabase-Sitzung.
- `src/online/client/dev-identity-client.ts` verwaltet die lokale Entwicklungsidentität im Browser und sendet sie als Bearer-Token.

### Bereits vorhandene Purchase-Grenzen

- `src/online/shop/shop-purchase-session-resolver.ts` mappt nur übergebene Session-Snapshots.
- `src/online/shop/shop-purchase-session.ts` übersetzt Session-Kontext in Purchase-Auth-Input.
- `src/online/shop/shop-purchase-auth.ts` lehnt Anonymous und Gäste ab und akzeptiert nur Nutzer mit gültiger ID.
- `src/online/shop/shop-purchase-use-case.ts` validiert den Request und ruft nur für einen akzeptierten Nutzer das Repository auf.
- `src/app/api/online/shop/purchase/route.ts` verwendet aktuell weiterhin bewusst einen anonymen Snapshot und ein deaktiviertes Repository.

### Relevante Tests und Sicherheitsdokumente

- `src/tests/auth-client.test.ts`
- `src/tests/online-identity.test.ts`
- `src/tests/online-profile-route.test.ts`
- `src/tests/online-profile-client.test.ts`
- `src/tests/supabase-config.test.ts`
- `src/tests/supabase-security.test.ts`
- `src/tests/online-shop-purchase-session-resolver.test.ts`
- `src/tests/online-shop-purchase-session.test.ts`
- `src/tests/online-shop-purchase-auth.test.ts`
- `src/tests/online-shop-purchase-use-case.test.ts`
- `src/tests/online-shop-purchase-api-skeleton.test.ts`
- `THREAT_MODEL.md`
- `SUPABASE_SECURITY_AUDIT.md`

## 3. Aktueller Auth-Fluss

### Login und Registrierung

`AuthForm` ruft Funktionen aus `src/lib/auth/client.ts` auf. Login verwendet browserseitig `supabase.auth.signInWithPassword()`. Registrierung verwendet `signUp()` und legt den Anzeigenamen zunächst in den User-Metadaten ab. Falls vor der Registrierung eine anonyme Supabase-Sitzung besteht, wird diese zuerst abgemeldet. Entsteht sofort eine bestätigte Sitzung, wird danach das Profil über die Profil-API gespeichert.

`AuthProvider` liest im Browser `auth.getSession()` und beobachtet `onAuthStateChange()`. Fehlende und anonyme Supabase-User werden als `guest` behandelt. Nur nicht-anonyme User werden als `authenticated` in den React-Kontext übernommen. Dieser Zustand ist für die Darstellung hilfreich, aber keine ausreichende Sicherheitsgrenze für einen Kauf.

### Profilfluss

Browsercode liest und speichert den Anzeigenamen über `GET` beziehungsweise `POST /api/online/profiles`. Die Profilroute verwendet `getIdentityFromRequest()` und leitet die `user_id` aus der serverseitig geprüften Identität ab. Ein vom Browser mitgesendetes `userId`-Feld wird nicht als Identitätsquelle verwendet. Tests decken dieses Verhalten ausdrücklich ab.

Im Supabase-Modus schreibt die Profilroute mit dem cookiegebundenen Serverclient in `profiles`. Im Memory-Modus bleibt die Antwort lokal und es erfolgt kein Supabase-Profilwrite.

### Serverseitige User-Erkennung

Eine serverseitige User-Erkennung existiert bereits in `getIdentityFromRequest()`:

- Im Supabase-Modus erstellt sie `createCookieSupabaseServerClient()` und validiert den Nutzer mit `supabase.auth.getUser()`.
- Die User-ID stammt aus `data.user.id`, nicht aus dem Request-Body.
- Für den Anzeigenamen wird optional `profiles(user_id)` gelesen; andernfalls dienen Auth-Metadaten oder `Spieler` als Fallback.
- Im Memory-Modus wird ein signiertes Development-Token aus Authorization- oder `x-dev-token`-Header verifiziert.

Wichtige Grenze: `getIdentityFromRequest()` ist für Online-Spielidentitäten ausgelegt. Es prüft aktuell nicht `user.is_anonymous` und akzeptiert daher auch anonyme Supabase-User als gültige Spielidentität. Für Purchases muss ein eigener Resolver anonyme Supabase-User ausdrücklich als Gast klassifizieren. Die bestehende Funktion darf nicht unverändert als Kaufberechtigung verwendet werden.

### Gastbehandlung

Es bestehen mehrere bewusst unterschiedliche Gastkonzepte:

- `?access=guest` ist ein clientseitiger Lobbyzugang im `OnlineAccessGate`; er ist keine serverseitig geprüfte Kaufidentität.
- Im Supabase-Online-Modus kann `ensureOnlineIdentity()` beziehungsweise die Fallback-Identity-Route `signInAnonymously()` ausführen. Ein solcher User besitzt eine Supabase-ID, bleibt für Purchases aber ein Gast.
- Im Memory-Modus werden signierte Development-Tokens verwendet. Sie sind Online-Testidentitäten, aber keine dauerhaften Kaufkonten.

Ein vorhandener User-Identifier allein beweist daher nicht, dass ein Nutzer kaufen darf. Der anonyme Status der serverseitig validierten Auth-Identität ist entscheidend.

## 4. Relevanz für die Purchase-API

Folgende Bausteine sind für die spätere Anbindung geeignet:

- `createCookieSupabaseServerClient()` ist die vorhandene serverseitige Cookie-/Auth-Client-Grenze.
- `supabase.auth.getUser()` ist bereits das verwendete Muster zur serverseitigen User-Validierung.
- `user.id` liefert die vertrauenswürdige Supabase-User-ID, die mit `profiles.user_id` und späteren Shop-Tabellen korrespondiert.
- `user.is_anonymous` kann zwischen dauerhaft eingeloggtem Nutzer und anonymem Supabase-Gast unterscheiden.
- `shop-purchase-session-resolver.ts`, `shop-purchase-session.ts` und `shop-purchase-auth.ts` bilden bereits die nachgelagerte, frameworkfreie Klassifizierungs- und Entscheidungsstrecke.
- `shop-purchase-use-case.ts` stellt sicher, dass nur ein akzeptierter User das Repository erreicht.

Nicht direkt geeignet sind:

- der clientseitige `AuthProvider` als Sicherheitsnachweis
- `?access=guest` als serverseitige Gastidentität
- eine User-ID aus dem Request-Body
- der Memory-Development-Token als dauerhaftes Kaufkonto
- der Adminclient zur bloßen Session-Ermittlung

Für die Purchase-API ist kein Profillookup erforderlich, um Kaufberechtigung festzustellen. Auth-User-ID und `is_anonymous` genügen für den Session-Kontext; Profil- und Shopdaten gehören in getrennte Read-/Repository-Schritte.

## 5. Sicherheitsregeln

- Die Purchase-API darf eine User-ID niemals ungeprüft vom Frontend übernehmen.
- Der Nutzer muss serverseitig aus der Auth-Sitzung ermittelt werden.
- `user.is_anonymous === true` muss zu `guest` und damit zu `GUEST_NOT_ALLOWED` führen.
- Eine fehlende oder ungültige Sitzung muss `UNAUTHENTICATED` ergeben.
- Ein Memory-/Development-Token darf nicht automatisch dieselben dauerhaften Kaufrechte wie ein echtes Konto erhalten.
- Supabase-Service-Role-Zugangsdaten dürfen niemals im Browser landen.
- Der Browser darf Wallet, Besitz oder Kauftransaktionen nicht direkt schreiben.
- RLS und/oder atomare RPC-/Repository-Logik müssen Fremdzugriffe, doppelte Abbuchungen und Teilzustände verhindern.
- Remote-Supabase darf nur nach ausdrücklicher Freigabe beschrieben oder für schreibende Tests verwendet werden.
- Fehlerprotokolle dürfen keine Tokens, Cookies oder geheimen Schlüssel enthalten.

## 6. Empfehlung für den nächsten Schritt

Als nächster sicherer Schritt sollte eine dedizierte, ausschließlich serverseitige Session-Funktion geplant und mit gemockten Abhängigkeiten getestet werden, beispielsweise `resolveShopPurchaseSessionFromRequest()`.

Empfohlenes Verhalten:

1. Cookiegebundenen Serverclient über die bestehende Server-Adaptergrenze beziehen.
2. `auth.getUser()` serverseitig ausführen.
3. Bei Fehler oder fehlendem User einen `anonymous` Snapshot erzeugen.
4. Bei `user.is_anonymous === true` einen `guest` Snapshot mit optionaler Gast-ID erzeugen.
5. Sonst einen `authenticated` Snapshot mit `user.id` erzeugen.
6. Snapshot durch den bestehenden Resolver und das Auth-Mapping leiten.
7. Purchase-API zunächst weiterhin mit deaktiviertem Repository betreiben.

Die Tests sollten fehlende Sitzung, Auth-Fehler, anonymen Supabase-User und regulären User abdecken und sicherstellen, dass keine Client-User-ID berücksichtigt wird. Erst danach darf die Purchase-Route an diesen Resolver angeschlossen werden. Das echte Purchase-Repository bleibt deaktiviert, bis Migration, RLS und atomare Kaufoperation separat geprüft und freigegeben sind.

Eine direkte Wiederverwendung von `getIdentityFromRequest()` ist nur nach einer bewussten Aufteilung oder Erweiterung sinnvoll, weil die aktuelle Funktion Online-Spielgäste akzeptiert und zusätzlich Profildaten liest. Ein kleiner Purchase-spezifischer Resolver ist klarer und reduziert unnötige Datenbankzugriffe.

## 7. In dieser Review nicht gemacht

- keine API geändert oder erstellt
- keine echte Session angeschlossen
- keine Supabase-Abfrage ausgeführt
- keine Migration geändert oder ausgeführt
- keine Remote-Datenbank geändert
- keine UI geändert
- keine Browserprüfung durchgeführt
- keine Bot-, Engine-, Timer- oder Workerdatei geändert
