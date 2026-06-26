# Schulabgabe Checkliste

Projekt: **Okey Online Game**  
Kurs/Projektkennung: **FSKI1-GPG-2526**  
Abgabedatum: **30.06.2026**

## Vor der Abgabe prüfen

- [ ] Projekt ist auf GitHub veröffentlicht.
- [ ] `README.md` ist vorhanden und beschreibt Projekt, Start, Struktur und Qualitätssicherung.
- [ ] Projekt startet lokal mit `npm install` und `npm run dev`.
- [ ] Lokales Spiel ist über `/play/local` erreichbar.
- [ ] Online-Modus ist über `/online` erreichbar.
- [ ] GUI ist sichtbar vorhanden.
- [ ] Code-Namen wie Variablen, Funktionen, Klassen, Typen, Dateien und Ordner sind englisch.
- [ ] Exception Handling und Fehlerbehandlung sind in der README dokumentiert.
- [ ] Modularisierung ist in der README dokumentiert.
- [ ] `.env.local` ist nicht committed.
- [ ] `.env.example` enthält nur Platzhalter und keine echten Secrets.
- [ ] Tests laufen erfolgreich.
- [ ] Lint läuft erfolgreich.
- [ ] Typecheck läuft erfolgreich.
- [ ] Build läuft erfolgreich.
- [ ] `git diff --check` zeigt keine Whitespace-Fehler.

## Empfohlene Befehle

```bash
git ls-files .env.local
git status --short
npm run test -- src/tests/local-bot-thinking.test.ts
npm run lint
npm run typecheck
npm run build
git diff --check
```

## Hinweis zu Secrets

Echte Zugangsdaten dürfen nicht ins Repository. Lokale Werte gehören in `.env.local`. Für die Abgabe reicht eine sichere `.env.example` mit leeren Werten oder Platzhaltern.
