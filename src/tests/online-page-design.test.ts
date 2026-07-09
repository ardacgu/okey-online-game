import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const lobbySource = readFileSync(join(process.cwd(), 'src/online/client/OnlineLobby.tsx'), 'utf8');

describe('online page design content', () => {
  it('links back to the unchanged start page and uses current product copy', () => {
    expect(lobbySource).toContain('href="/"');
    expect(lobbySource).toContain('Zurück zur Startseite');
    expect(lobbySource).toContain('Erstelle Räume, spiele mit Freunden oder Bots');
    expect(lobbySource).not.toContain('Lokaler Online-Prototyp');
  });

  it('keeps both room actions available', () => {
    expect(lobbySource).toContain('Raum erstellen');
    expect(lobbySource).toContain('Raum beitreten');
    expect(lobbySource).toContain("onClick={createRoom}");
    expect(lobbySource).toContain("onClick={joinRoom}");
  });

  it('keeps guest and profile names read-only during room actions', () => {
    expect(lobbySource).toContain('Gäste erhalten automatisch einen Namen für diese Sitzung.');
    expect(lobbySource).toContain('Eingeloggte Spieler verwenden ihren gespeicherten Profilnamen.');
    expect(lobbySource).toContain('readOnly');
    expect(lobbySource).toContain('disabled');
    expect(lobbySource).not.toContain('body: JSON.stringify({ displayName');
  });
});
