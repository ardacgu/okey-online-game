import { describe, expect, it } from 'vitest';
import { formatOnlineErrorMessage } from '@/online/client/online-error-message';

describe('online user-facing error messages', () => {
  it('hides Supabase and schema-cache details behind a connection message', () => {
    const message = formatOnlineErrorMessage(new Error('PGRST002: schema cache could not be loaded from Supabase storage'), 'roomCreate');

    expect(message).toBe('Online-Verbindung ist gerade langsam. Bitte warte kurz und versuche es erneut.');
    expect(message).not.toMatch(/pgrst|schema|supabase|storage/i);
  });

  it('uses short room-specific messages', () => {
    expect(formatOnlineErrorMessage(new Error('Dieser Raum wurde nicht gefunden.'), 'roomJoin')).toBe('Raum wurde nicht gefunden. Prüfe den Code.');
    expect(formatOnlineErrorMessage(new Error('Der Raum ist voll.'), 'roomJoin')).toBe('Der Raum ist bereits voll.');
    expect(formatOnlineErrorMessage(new Error('Nur die Raumleitung darf diese Aktion ausfuehren.'), 'gameStart')).toBe('Nur der Host kann das Spiel starten.');
  });

  it('maps game state errors without exposing server terminology', () => {
    expect(formatOnlineErrorMessage(new Error('Nur die aktive Person darf handeln.'), 'gameAction')).toBe('Du bist gerade nicht am Zug.');
    expect(formatOnlineErrorMessage(new Error('Das Spiel ist bereits beendet.'), 'gameAction')).toBe('Das Spiel ist bereits beendet.');
    expect(formatOnlineErrorMessage(new Error('Deine Hand enthält ungültige Gruppen.'), 'gameAction')).toBe('Diese Hand ist noch nicht gültig.');
  });

  it('uses a friendly profile fallback', () => {
    expect(formatOnlineErrorMessage(new Error('AbortError'), 'profile')).toBe('Online-Verbindung ist gerade langsam. Bitte warte kurz und versuche es erneut.');
  });

  it('explains disabled local anonymous auth instead of hiding it behind a generic room error', () => {
    expect(formatOnlineErrorMessage(new Error('Anonymous sign-ins are disabled'), 'roomCreate')).toBe(
      'Gast-Anmeldung ist in der lokalen Supabase-Konfiguration deaktiviert. Aktiviere Anonymous Sign-ins und starte Supabase lokal neu.',
    );
  });

  it('shows a clear permanent ban message while creating or joining rooms', () => {
    const message = 'Sie sind dauerhaft gesperrt. Grund: Wiederholter Regelverstoß';

    expect(formatOnlineErrorMessage(new Error(message), 'roomCreate')).toBe(message);
    expect(formatOnlineErrorMessage(new Error(message), 'roomJoin')).toBe(message);
  });

  it('shows a clear temporary ban message with date and reason', () => {
    const message = 'Sie sind bis zum 11.7.2026, 10:00:00 gesperrt. Grund: Test';

    expect(formatOnlineErrorMessage(new Error(message), 'roomCreate')).toBe(message);
    expect(formatOnlineErrorMessage(new Error(message), 'roomJoin')).toBe(message);
  });

  it('keeps normal room fallbacks unchanged', () => {
    expect(formatOnlineErrorMessage(new Error('Unbekannter Serverfehler'), 'roomCreate')).toBe(
      'Raum konnte nicht erstellt werden. Bitte versuche es gleich nochmal.',
    );
    expect(formatOnlineErrorMessage(new Error('Unbekannter Serverfehler'), 'roomJoin')).toBe(
      'Raum konnte nicht betreten werden. Bitte versuche es gleich nochmal.',
    );
  });
});
