# Deployment-Runbook: Supabase Cloud + Vercel

Dieses Runbook beschreibt die sichere Veröffentlichung von **Okey Online** mit Supabase Cloud und Vercel.

Wichtig:

- Keine echten Secrets in Git speichern.
- `.env.local` niemals committen.
- Keine lokalen Network-IPs in Production verwenden.
- Keine Cloud-Datenbank mit `db reset` zurücksetzen.
- Service-Role-Key nur serverseitig in Vercel speichern.

## 1. Voraussetzungen

- GitHub-Account mit Zugriff auf das Repository.
- Vercel-Account.
- Supabase-Cloud-Projekt oder Berechtigung, eines zu erstellen.
- Node.js und npm lokal installiert.
- Supabase CLI lokal installiert.
- Projekt lokal geprüft:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## 2. Supabase Cloud Setup

### 2.1 Neues Supabase-Projekt erstellen

1. In Supabase Cloud ein neues Projekt erstellen.
2. Region und Projektname festlegen.
3. Datenbank-Passwort sicher speichern, aber nicht in Git ablegen.

Empfehlung: Migrationen zuerst auf einem frischen Cloud-Projekt testen, bevor irgendeine bestehende Produktivdatenbank verwendet wird.

### 2.2 Migrationen anwenden

Die Migrationen liegen in `supabase/migrations` und müssen in Dateinamen-Reihenfolge angewendet werden. Sie enthalten unter anderem:

- Online-Räume, Mitglieder, Spiele, Commands, Events und Realtime-Signale.
- Profile und Profilrechte.
- Shop-Items, Wallets, Inventar, Auswahl und Purchase-Transaktionen.
- Purchase-/Selection-RPCs.
- öffentliche Shop-Auswahl für Lobby/Spiel.
- Win-Rewards.
- Admin-Coin-Anpassungen.
- User-Bans.
- Account-Löschung/Anonymisierung.
- feste eindeutige Profilnamen.
- Online-Runtime-Cleanup.

Warnung zu `20260710150000_enforce_unique_profile_names.sql`:

- Auf einem frischen Cloud-Projekt ist die Migration unkritisch.
- Auf einer bestehenden Datenbank kann sie doppelte aktive Profilnamen bereinigen und betroffene Namen ändern.
- Vor Anwendung auf bestehende Daten: Backup erstellen und Duplicate-Check durchführen.

Keinen Migration-Fehler mit `supabase db reset` auf einer Cloud-/Produktivdatenbank lösen.

### 2.3 Auth einstellen

Im Supabase Dashboard:

1. **Anonymous Sign-ins** aktivieren, damit der Gastmodus funktioniert.
2. **Site URL** auf die echte Vercel-/Domain-URL setzen, z. B.:

```text
https://deine-domain.example
```

3. **Redirect URLs** auf die echte Domain setzen. Falls Vercel Preview Deployments genutzt werden sollen, diese bewusst zusätzlich eintragen.
4. Keine lokale LAN-IP als Cloud-Redirect eintragen.

### 2.4 Realtime prüfen

- Realtime muss für die Online-Signale verfügbar sein.
- Die App verwendet Realtime nur als Signal; Clients laden danach sanitisierte API-Views nach.

### 2.5 Service Role Key sicher behandeln

- Service Role Key niemals in Client-Code oder `NEXT_PUBLIC_*` Variablen speichern.
- Service Role Key nur als Vercel Server Environment Variable setzen:

```env
SUPABASE_SECRET_KEY=<service-role-key>
```

### 2.6 Admin User ID finden

Nach Erstellung des Admin-Accounts:

1. In Supabase Auth den User öffnen.
2. Die User-ID kopieren.
3. Später in Vercel eintragen:

```env
ADMIN_USER_IDS=<supabase-user-id>
```

Mehrere Admins werden kommagetrennt eingetragen.

### 2.7 Cleanup-RPC / Scheduled Job

Die Cleanup-Funktion `public.cleanup_online_runtime_data(...)` ist für alte Online-Runtime-Daten vorgesehen.

Sie löscht nur volatile Online-Daten wie alte Räume, beendete Spiele, private Game States, Commands und Events. Sie löscht nicht:

- Profile
- Wallets/Coins
- Shop-Käufe/Inventar
- aktive Shop-Auswahl
- Admin-Coin-Audit-Logs
- Ban-Logs
- Account-Deletion-Audit-Logs

Für Production später entweder:

- Supabase Scheduled Job/Cron einrichten, oder
- die geschützte Admin-Cleanup-API bewusst manuell nutzen.

## 3. Vercel Setup

### 3.1 Projekt importieren

1. In Vercel das GitHub-Repository importieren.
2. Framework: **Next.js**.
3. Build Command:

```bash
npm run build
```

4. Install Command normalerweise:

```bash
npm install
```

### 3.2 Environment Variables

In Vercel setzen:

```env
NEXT_PUBLIC_SUPABASE_URL=<supabase-cloud-url>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-oder-anon-key>
SUPABASE_SECRET_KEY=<supabase-service-role-key>
ONLINE_REPOSITORY_MODE=supabase
ADMIN_USER_IDS=<kommagetrennte-supabase-user-ids>
NEXT_PUBLIC_SITE_URL=<https://deine-domain.example>
ENABLE_DEBUG_ROUTES=
```

Nicht für Production setzen:

```env
NEXT_ALLOWED_DEV_ORIGINS=
```

Hinweise:

- `NEXT_PUBLIC_SITE_URL` muss zur echten Deployment-Domain passen.
- `ENABLE_DEBUG_ROUTES` in Production leer lassen.
- Keine lokale Network-IP verwenden.
- `.env.local` bleibt lokal und wird nicht committed.

## 4. Migrationen: Reihenfolge und Vorsicht

Migrationen werden in der Reihenfolge ihrer Dateinamen angewendet.

Sicherer Ablauf:

1. Neues/frisches Supabase-Cloud-Projekt verwenden.
2. Migrationen vollständig anwenden.
3. Supabase Dashboard auf Tabellen, Functions, Grants und RLS prüfen.
4. Erst danach Vercel gegen dieses Projekt konfigurieren.

Für bestehende Produktivdaten:

1. Backup erstellen.
2. Profilnamen-Duplikate prüfen.
3. Migration `20260710150000_enforce_unique_profile_names.sql` besonders beachten.
4. Keine destruktive Reparatur ohne Datenprüfung ausführen.

## 5. Production Smoke-Test Checkliste

Nach dem ersten Vercel Deploy prüfen:

- [ ] Startseite öffnet.
- [ ] Spielregeln-Modal öffnet und blättert.
- [ ] Registrierung mit eindeutigem Namen funktioniert.
- [ ] Duplicate Name wird blockiert.
- [ ] Login funktioniert.
- [ ] Gastmodus funktioniert.
- [ ] Online-Raum erstellen funktioniert.
- [ ] Online-Raum beitreten funktioniert.
- [ ] Online-Spiel starten funktioniert.
- [ ] Bot-Timing online ist stabil.
- [ ] Gewinn zeigt Ergebnis und Coins korrekt.
- [ ] Unentschieden zeigt Ergebnisfenster.
- [ ] Shop lädt Items.
- [ ] Shop-Kauf funktioniert serverseitig.
- [ ] Profil zeigt Inventar.
- [ ] Avatar-Auswahl funktioniert.
- [ ] Admin kann Coins geben/abziehen.
- [ ] Admin kann Nutzer sperren.
- [ ] Admin kann Nutzer entsperren.
- [ ] Account-Löschung/Anonymisierung funktioniert.
- [ ] Admin-Cleanup funktioniert.
- [ ] Mobile Safari funktioniert.
- [ ] PWA/Homebildschirm-Start funktioniert.

## 6. Sicherheit

- Service Role Key niemals im Client verwenden.
- Keine Secret-Werte in Logs, README, Screenshots oder Git speichern.
- Admin-Seite ist nicht öffentlich verlinkt und APIs prüfen Adminrechte serverseitig.
- `ADMIN_USER_IDS` nur für echte Admin-Accounts setzen.
- `ENABLE_DEBUG_ROUTES` in Production leer lassen.
- Debug-Routen sind ohne Freigabe in Production nicht nutzbar.
- Supabase Dashboard User nicht hart löschen, wenn App-Historie erhalten bleiben soll.
- Stattdessen die App-Löschung/Anonymisierung verwenden.
- Cleanup löscht keine Profile, Coins, Shop-Daten oder Admin-/Ban-/Deletion-Audit-Logs.

## 7. Rollback und Fehlerfall

Wenn das Deployment nicht funktioniert:

1. Vercel Build- und Runtime-Logs prüfen.
2. Vercel Environment Variables prüfen.
3. Supabase Auth Site URL und Redirect URLs prüfen.
4. Supabase API URL und Keys prüfen.
5. Prüfen, ob `ONLINE_REPOSITORY_MODE=supabase` gesetzt ist.
6. Prüfen, ob Migrationen vollständig angewendet wurden.
7. Bei Migration-Problemen kein Cloud-`db reset` verwenden.
8. Falls nötig Vercel auf das vorherige Deployment zurückrollen.

Bei unklaren Datenbankfehlern zuerst Logs und konkrete SQL-Fehler sichern, dann gezielt eine neue Migration planen.
