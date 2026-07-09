export type OnlineErrorContext = 'profile' | 'roomCreate' | 'roomJoin' | 'roomLoad' | 'roomAction' | 'roomLeave' | 'gameStart' | 'gameAction' | 'gameLoad';

export function formatOnlineErrorMessage(error: unknown, context: OnlineErrorContext): string {
  const message = error instanceof Error ? error.message : '';
  const normalized = message.toLowerCase();

  if (/pgrst|schema cache|supabase|persistente|storage|speicher|fetch|network|netzwerk|abort/.test(normalized)) {
    return 'Online-Verbindung ist gerade langsam. Bitte warte kurz und versuche es erneut.';
  }

  if (/anonymous sign-ins are disabled|anonymous.*disabled|anonyme anmeldung/.test(normalized)) {
    return 'Gast-Anmeldung ist in der lokalen Supabase-Konfiguration deaktiviert. Aktiviere Anonymous Sign-ins und starte Supabase lokal neu.';
  }

  if (/account_banned|gesperrt/.test(normalized)) {
    return formatAccountBanMessage(message);
  }

  if (/bitte melde dich anonym an|unauthorized/.test(normalized)) {
    return 'Gast-Anmeldung fehlt. Bitte starte den Gastmodus erneut und prüfe die lokale Supabase-Auth-Konfiguration.';
  }

  if (/nicht gefunden|room_not_found|invalid_room_code/.test(normalized)) {
    return context === 'roomJoin' ? 'Raum wurde nicht gefunden. Prüfe den Code.' : 'Der Raum wurde nicht gefunden.';
  }

  if (/voll|room_full/.test(normalized)) {
    return 'Der Raum ist bereits voll.';
  }

  if (/raumleitung|not_room_host/.test(normalized)) {
    return context === 'gameStart' ? 'Nur der Host kann das Spiel starten.' : 'Nur der Host kann diese Aktion ausführen.';
  }

  if (/nicht am zug|nur die aktive person|not_active_player/.test(normalized)) {
    return 'Du bist gerade nicht am Zug.';
  }

  if (/bereits beendet|game_already_finished/.test(normalized)) {
    return 'Das Spiel ist bereits beendet.';
  }

  if (/ungültige gruppen|ungueltige gruppen|hand.*gültig|hand.*gueltig/.test(normalized)) {
    return 'Diese Hand ist noch nicht gültig.';
  }

  if (/ungültig|ungueltig|invalid_command|validation/.test(normalized)) {
    return context === 'gameAction' ? 'Dieser Zug ist nicht möglich.' : fallbackMessage(context);
  }

  return fallbackMessage(context);
}

export function formatAccountBanMessage(message: string): string {
  const trimmedMessage = message.trim();

  if (!trimmedMessage || trimmedMessage === 'ACCOUNT_BANNED') {
    return 'Sie sind dauerhaft gesperrt.';
  }

  const legacyUntilMatch = trimmedMessage.match(/gesperrt bis\s+(.+?)\.?$/i);

  if (legacyUntilMatch?.[1]) {
    return `Sie sind bis zum ${legacyUntilMatch[1]} gesperrt.`;
  }

  if (/dein konto ist gesperrt/i.test(trimmedMessage)) {
    return trimmedMessage.replace(/dein konto ist gesperrt/i, 'Sie sind dauerhaft gesperrt');
  }

  return trimmedMessage;
}

function fallbackMessage(context: OnlineErrorContext): string {
  switch (context) {
    case 'profile':
      return 'Name konnte nicht gespeichert werden. Das Spiel funktioniert trotzdem.';
    case 'roomCreate':
      return 'Raum konnte nicht erstellt werden. Bitte versuche es gleich nochmal.';
    case 'roomJoin':
      return 'Raum konnte nicht betreten werden. Bitte versuche es gleich nochmal.';
    case 'roomLeave':
      return 'Raum konnte nicht verlassen werden. Bitte versuche es gleich nochmal.';
    case 'gameStart':
      return 'Spiel konnte nicht gestartet werden. Bitte versuche es erneut.';
    case 'gameAction':
      return 'Dieser Zug ist nicht möglich.';
    case 'roomLoad':
      return 'Raum konnte gerade nicht geladen werden. Bitte versuche es erneut.';
    case 'roomAction':
      return 'Aktion konnte nicht ausgeführt werden. Bitte versuche es erneut.';
    case 'gameLoad':
      return 'Spiel konnte gerade nicht geladen werden. Bitte versuche es erneut.';
  }
}
