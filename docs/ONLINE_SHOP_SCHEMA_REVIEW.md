# Online-Shop Schema-Review

## Status und Abgrenzung

Dieses Dokument ist eine rein lesende Prüfung der bestehenden Supabase-/Profile-Struktur für eine spätere Shop-Persistenz. Es erstellt keine Migration, führt kein SQL aus und ändert keine API-, UI-, Auth-, Spiel- oder Shop-Logik.

## Geprüfte Dateien

- `supabase/migrations/20260617193000_online_persistence_auth_realtime.sql`
- `supabase/migrations/20260617202000_service_role_online_storage_privileges.sql`
- `src/types/supabase.ts`
- `src/app/api/online/profiles/route.ts`
- `src/app/api/online/fallback-identity/route.ts`
- `src/app/api/online/config/route.ts`
- `src/online/server/http.ts`
- `src/lib/supabase/browser.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/admin.ts`
- `src/lib/supabase/config.ts`
- `src/components/auth/AuthProvider.tsx`
- `docs/ONLINE_SHOP_MIGRATION_DRAFT.sql`

## Aktueller Aufbau von `profiles`

Die bestehende Migration definiert `public.profiles` aktuell so:

```sql
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
```

Damit gilt aktuell:

- `user_id` ist der Primary Key.
- `user_id` referenziert `auth.users(id)`.
- Es gibt kein separates `id`-Feld in `profiles`.
- `display_name`, `created_at` und `updated_at` sind die einzigen weiteren Profilspalten.

Diese Struktur wird auch in `src/types/supabase.ts` bestätigt: Der `profiles.Row`-Typ enthält `user_id`, `display_name`, `created_at` und `updated_at`, aber kein `id`.

## Relevante Auth-/Profile-API

`src/online/server/http.ts` ermittelt in Supabase-Modi die Identität über den Cookie-Server-Client:

- `createCookieSupabaseServerClient()`
- `supabase.auth.getUser()`
- `user.id` wird als `playerId` verwendet.
- Profilnamen werden über `profiles.display_name` mit `.eq('user_id', userId)` gelesen.

`src/app/api/online/profiles/route.ts` verwendet dieselbe Identität:

- `GET` gibt `identity.playerId` als `profile.userId` zurück.
- `POST` speichert Profilnamen per `upsert` in `profiles`.
- Der Upsert nutzt `user_id: identity.playerId`.
- Der Konfliktschlüssel ist `onConflict: 'user_id'`.
- Der Browser kann keine fremde User-ID vorgeben; die ID kommt aus der Session.

`src/app/api/online/fallback-identity/route.ts` zeigt zusätzlich:

- Im Memory-Modus wird eine lokale Entwicklungsidentität erzeugt.
- Im Supabase-Modus wird bei Bedarf anonym angemeldet.

`src/components/auth/AuthProvider.tsx` behandelt Supabase-Nutzer mit `sessionUser.is_anonymous` als `guest`. Für spätere Shop-Käufe ist das wichtig: Eine anonyme Supabase-Session kann technisch eine `auth.uid()` haben, soll aber kein dauerhaftes Shop-Wallet/Kaufrecht erhalten.

## Supabase-Clients

Die vorhandenen Clients sind sauber getrennt:

- `src/lib/supabase/browser.ts`
  - Browser-Client mit `NEXT_PUBLIC_SUPABASE_URL` und `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` beziehungsweise Fallback auf `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- `src/lib/supabase/server.ts`
  - Cookie-basierter Server-Client für Route Handler und serverseitige Session-Nutzung.
- `src/lib/supabase/admin.ts`
  - Admin-Client mit Secret Key, ausdrücklich nur serverseitig.
- `src/lib/supabase/config.ts`
  - Umschaltung zwischen `memory`, `supabase` und `auto`.
  - Secret Keys bleiben serverseitig.

Für spätere Shop-Tabellen bedeutet das: Lesemodelle können serverseitig oder über RLS abgesichert geladen werden; sensible Änderungen wie Coins, Käufe und Besitz dürfen nicht über den Browser-Client direkt geschrieben werden.

## Bestehende RLS-Regeln

`profiles` hat RLS aktiviert und drei Self-Policies:

- `profiles self read`
  - `select to authenticated`
  - `using (user_id = auth.uid())`
- `profiles self write`
  - `insert to authenticated`
  - `with check (user_id = auth.uid())`
- `profiles self update`
  - `update to authenticated`
  - `using (user_id = auth.uid())`
  - `with check (user_id = auth.uid())`

Die Online-Raumtabellen nutzen Mitgliedschaftsprüfungen über Security-Definer-Hilfsfunktionen:

- `public.is_room_member(target_room_id uuid)`
- `public.is_game_member(target_game_id uuid)`

Private Spielzustände und Command-Reads sind für Browser explizit geschlossen:

- `online_game_private_states`: `using (false)`
- `online_game_commands`: `using (false)`

Dieses Muster ist für den Shop relevant: Coins, Besitz und Kauftransaktionen sollten ähnlich restriktiv behandelt werden, mit direkten Browser-Schreibrechten geschlossen und validierenden Server-/RPC-Pfaden für Änderungen.

## Bestehende RPC-Struktur

Es existiert bereits `public.persist_online_game_command(...)` als `security definer`-RPC mit festem `search_path = public`.

Die Funktion zeigt wichtige Muster für spätere Shop-RPCs:

- Idempotenz über bereits vorhandene Commands.
- Zeilensperre mit `for update`.
- Versionsprüfung.
- mehrere zusammengehörige Schreibvorgänge in einer Funktion.
- Rückgabe eines sanitizten Ergebnisses.

Für spätere Shop-Käufe ist das konzeptionell passend: Coin-Abzug, Besitz-Eintrag und Transaktionsprotokoll sollten in einer atomaren serverseitigen Operation passieren.

## Korrekte Foreign-Key-Referenz für spätere Shop-Tabellen

Nach aktuellem Schema sollten spätere Shop-Tabellen auf `public.profiles(user_id)` referenzieren, nicht auf `public.profiles(id)`.

Beispiel:

```sql
profile_id uuid references public.profiles(user_id) on delete cascade
```

Alternativ wäre auch eine direkte Referenz auf `auth.users(id)` technisch möglich. Für den Shop ist `profiles(user_id)` aber die bessere fachliche Referenz, weil der Shop zur bestehenden Profil-/Online-Identität der Anwendung gehört und dieselbe Profilebene wie Displayname und Online-Identität nutzen soll.

## Warum `profiles(user_id)` korrekt ist

`profiles(user_id)` ist korrekt, weil:

- `user_id` aktuell der Primary Key von `profiles` ist.
- `profiles` kein `id`-Feld besitzt.
- bestehende Profile-Reads mit `.eq('user_id', userId)` arbeiten.
- bestehende Profile-Writes per `upsert(..., { onConflict: 'user_id' })` arbeiten.
- RLS auf `profiles` ebenfalls `user_id = auth.uid()` nutzt.
- die handgeschriebenen Supabase-Typen kein `profiles.id` kennen.
- `user_id` bereits die stabile Verbindung zu `auth.users(id)` ist.

Damit passt `profile_id uuid references public.profiles(user_id)` zum aktuellen Datenmodell. Der Name `profile_id` wäre dabei semantisch etwas ungenau, weil der Wert identisch mit `auth.users.id` ist. Falls maximale Klarheit gewünscht ist, könnte eine spätere echte Migration stattdessen Spaltennamen wie `user_id` verwenden. Inhaltlich müsste die Referenz aber weiterhin auf `profiles(user_id)` oder direkt auf `auth.users(id)` zeigen.

## Risiken bei Referenz auf die falsche Spalte

Eine spätere Migration mit `references public.profiles(id)` würde im aktuellen Schema fehlschlagen, weil `profiles.id` nicht existiert.

Weitere Risiken:

- Eine Migration könnte unnötig versuchen, ein neues `id`-Feld in `profiles` einzuführen.
- Shop-Daten könnten von der bestehenden Auth-/Profile-API entkoppelt werden.
- RLS-Regeln mit `auth.uid()` würden nicht mehr direkt zur referenzierten Spalte passen.
- Bestehende Profile-Upserts über `user_id` würden keine passenden Shop-Fremdschlüssel bedienen.
- Es könnten doppelte Identitätskonzepte entstehen: `profiles.id` gegen `profiles.user_id`.
- Spätere Serverfunktionen müssten zusätzliche Lookups ausführen und würden anfälliger für falsche User-Zuordnung.

## Bewertung des SQL-Drafts

`docs/ONLINE_SHOP_MIGRATION_DRAFT.sql` verwendet aktuell bereits Referenzen auf `public.profiles(user_id)`, zum Beispiel:

```sql
profile_id uuid primary key references public.profiles(user_id) on delete cascade
```

Das passt zum aktuell geprüften Schema. Der Draft muss in diesem Punkt nicht auf `profiles(id)` angepasst werden.

Was später vor einer echten Migration trotzdem geprüft oder angepasst werden sollte:

- Ob die Shop-Spalten lieber `user_id` statt `profile_id` heißen sollen, weil sie denselben UUID-Wert wie `auth.users.id` und `profiles.user_id` speichern.
- Ob alle Shop-RLS-Policies konsequent `profile_id = auth.uid()` beziehungsweise bei Umbenennung `user_id = auth.uid()` nutzen.
- Ob anonyme Supabase-Nutzer in Shop-RPCs zuverlässig abgelehnt werden.
- Ob `shop_items` öffentlich lesbar sein soll oder nur über ein serverseitiges Read-Modell geladen wird.
- Ob direkte Auswahl-Writes vollständig geschlossen bleiben und ausschließlich über RPC laufen.

## Empfehlung für die spätere echte Migration

Für eine spätere echte Shop-Migration wird empfohlen:

1. Die bestehende Profilstruktur nicht unnötig ändern.
2. Shop-Tabellen separat anlegen.
3. Nutzerbezogene Shop-Tabellen gegen `public.profiles(user_id)` referenzieren.
4. In RLS und RPCs `auth.uid()` als autoritative Identität verwenden.
5. Direkte Browser-Schreibrechte für Wallet, Besitz und Käufe nicht erlauben.
6. Käufe und Auswahländerungen ausschließlich über validierende serverseitige RPC/API-Pfade erlauben.
7. Anonymous-/Gastnutzer explizit von dauerhaften Shop-Schreibvorgängen ausschließen.
8. Vor Ausführung einer Migration die Supabase-Typen generieren oder aktualisieren und RLS-/RPC-Tests ergänzen.

## Offene Punkte vor einer echten Migration

- Die konkrete Supabase-Anonymous-Erkennung für RPCs muss geprüft werden, weil anonyme Nutzer trotzdem `auth.uid()` haben können.
- Es muss entschieden werden, ob Shop-FK-Spalten `profile_id` oder `user_id` heißen sollen.
- Grants und Default-Privileges müssen in der lokalen Supabase-Instanz geprüft werden.
- RLS-Tests für fremde Wallets, fremde Items, fremde Auswahl und Transaktionen fehlen noch.
- Idempotenz- und Parallelitätsfälle für spätere Käufe müssen getestet werden.
- Der Umgang mit später deaktivierten, aber bereits besessenen Items muss fachlich entschieden werden.
- Vor einer echten Migration sollte geprüft werden, ob die manuell gepflegten Supabase-Typen weiter manuell bleiben oder per `supabase gen types` aktualisiert werden.
