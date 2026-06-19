import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createInitialGameState } from '@/game-engine';
import { createPersistedGameState, parsePersistedGameState } from '@/online/persistence/persisted-game-state';
import { getRealtimeTopic, readRealtimeVersion } from '@/online/client/useOnlineRealtime';

const projectRoot = '/Users/student/Documents/Codex/okey-online-game';

describe('Supabase persistence and realtime safety', () => {
  it('wraps private GameState with a schema version', () => {
    const state = createInitialGameState({ random: () => 0.5 });
    const persisted = createPersistedGameState(state, 3);

    expect(persisted.schemaVersion).toBe(1);
    expect(persisted.version).toBe(3);
    expect(parsePersistedGameState(persisted).state.activePlayerId).toBe(state.activePlayerId);
  });

  it('loads legacy persisted GameState values without a turn timer', () => {
    const state = createInitialGameState({ random: () => 0.5 });
    const persisted = createPersistedGameState(state, 3);
    const legacyPersisted = {
      schemaVersion: persisted.schemaVersion,
      version: persisted.version,
      state: persisted.state,
    };

    expect(parsePersistedGameState(legacyPersisted).turnTimer).toBeNull();
  });

  it('sanitizes invalid persisted turn timers instead of crashing old games', () => {
    const state = createInitialGameState({ random: () => 0.5 });
    const persisted = {
      ...createPersistedGameState(state, 3),
      turnTimer: { activePlayerId: state.activePlayerId, kind: 'human', deadlineAt: 'broken' },
    };

    expect(parsePersistedGameState(persisted).turnTimer).toBeNull();
  });

  it('rejects unsupported persisted GameState versions', () => {
    const state = createInitialGameState({ random: () => 0.5 });
    const persisted = { ...createPersistedGameState(state, 3), schemaVersion: 99 };

    expect(() => parsePersistedGameState(persisted)).toThrow(/Unsupported/);
  });

  it('creates private realtime topics without secrets', () => {
    expect(getRealtimeTopic({ roomId: 'room-1' })).toBe('room:room-1');
    expect(getRealtimeTopic({ gameId: 'game-1', roomId: 'room-1' })).toBe('game:game-1');
    expect(getRealtimeTopic({ gameId: 'SUPABASE_SECRET_KEY' })).not.toContain('secret-value');
  });

  it('reads realtime versions defensively', () => {
    expect(readRealtimeVersion({ version: 4 })).toBe(4);
    expect(readRealtimeVersion({ version: '4' })).toBeNull();
    expect(readRealtimeVersion(null)).toBeNull();
  });

  it('keeps Supabase admin imports out of client modules', () => {
    const clientFiles = [
      'src/online/client/OnlineLobby.tsx',
      'src/online/client/OnlineRoomClient.tsx',
      'src/online/client/OnlineGameClient.tsx',
      'src/online/client/online-auth-client.ts',
      'src/online/client/useOnlineRealtime.ts',
      'src/lib/supabase/browser.ts',
    ];

    for (const file of clientFiles) {
      const content = readFileSync(join(projectRoot, file), 'utf8');

      expect(content).not.toContain('@/lib/supabase/admin');
      expect(content).not.toContain('SUPABASE_SECRET_KEY');
      expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    }
  });

  it('keeps private state RLS closed to browser reads in the migration', () => {
    const migration = readFileSync(join(projectRoot, 'supabase/migrations/20260617193000_online_persistence_auth_realtime.sql'), 'utf8');

    expect(migration).toContain('alter table public.online_game_private_states enable row level security');
    expect(migration).toContain('using (false)');
    expect(migration).not.toContain('online_game_private_states for select\n  to authenticated\n  using (true)');
  });

  it('grants the service role only the app storage privileges needed by server routes', () => {
    const migration = readFileSync(join(projectRoot, 'supabase/migrations/20260617202000_service_role_online_storage_privileges.sql'), 'utf8');

    expect(migration).toContain('grant select, insert, update on table public.profiles to service_role');
    expect(migration).toContain('grant select, insert, update, delete on table public.online_rooms to service_role');
    expect(migration).toContain('grant execute on function public.persist_online_game_command');
    expect(migration).not.toMatch(/to authenticated/i);
    expect(migration).not.toMatch(/create policy|alter table .*row level security/i);
  });

  it('replaces realtime broadcast trigger functions with private signal-only sends', () => {
    const migration = readFileSync(join(projectRoot, 'supabase/migrations/20260617210000_fix_realtime_broadcast_signal.sql'), 'utf8');

    expect(migration).toContain('create or replace function public.broadcast_room_signal()');
    expect(migration).toContain('create or replace function public.broadcast_game_signal()');
    expect(migration).toContain('create or replace function public.broadcast_game_event_signal()');
    expect(migration).toContain('perform realtime.send');
    expect(migration).toContain("'room:' ||");
    expect(migration).toContain("'game:' ||");
    expect(migration).toContain("'online_update'");
    expect(migration).toContain('true');
    expect(migration).not.toContain('realtime.broadcast_changes');
    expect(migration).not.toMatch(/grant|create policy|row level security/i);
    expect(migration).not.toMatch(/hand|draw_pile|drawpile|private_state/i);
  });
});
