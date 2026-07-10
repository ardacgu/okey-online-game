import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const realtimeSource = readFileSync(join(process.cwd(), 'src/online/client/useOnlineRealtime.ts'), 'utf8');

describe('online realtime stability', () => {
  it('keeps the realtime subscription stable when the refetch callback identity changes', () => {
    expect(realtimeSource).toContain('const onRefetchRef = useRef(onRefetch)');
    expect(realtimeSource).toContain('onRefetchRef.current = onRefetch');
    expect(realtimeSource).toContain('onRefetchRef.current()');
    expect(realtimeSource).toContain('}, [roomId, gameId]);');
    expect(realtimeSource).not.toContain('}, [roomId, gameId, onRefetch]);');
  });

  it('does not flicker the visible connection status during ordinary realtime refetches', () => {
    expect(realtimeSource).not.toContain("setStatus('refreshing')");
  });
});
