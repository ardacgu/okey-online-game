'use client';

import { useEffect, useRef, useState } from 'react';
import { canCreateBrowserSupabaseClient, createBrowserSupabaseClient } from '@/lib/supabase/browser';
import { getOnlineClientMode } from './online-auth-client';

export type OnlineRealtimeStatus = 'connected' | 'connecting' | 'disconnected' | 'refreshing';

export type UseOnlineRealtimeOptions = Readonly<{
  roomId?: string | null;
  gameId?: string | null;
  currentVersion?: number | null;
  onRefetch: () => Promise<void>;
}>;

export type OnlineRealtimeState = Readonly<{
  status: OnlineRealtimeStatus;
  pollingIntervalMs: number;
}>;

export function useOnlineRealtime(options: UseOnlineRealtimeOptions): OnlineRealtimeState {
  const { roomId, gameId, currentVersion, onRefetch } = options;
  const [status, setStatus] = useState<OnlineRealtimeStatus>('connecting');
  const latestVersionRef = useRef(currentVersion ?? 0);
  const onRefetchRef = useRef(onRefetch);
  const refetchTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);

  useEffect(() => {
    onRefetchRef.current = onRefetch;
  }, [onRefetch]);

  useEffect(() => {
    latestVersionRef.current = Math.max(latestVersionRef.current, currentVersion ?? 0);
  }, [currentVersion]);

  useEffect(() => {
    let disposed = false;
    let channel: ReturnType<ReturnType<typeof createBrowserSupabaseClient>['channel']> | null = null;

    async function connect() {
      const mode = await getOnlineClientMode();

      if (disposed) {
        return;
      }

      if (mode !== 'supabase' || !canCreateBrowserSupabaseClient()) {
        setStatus('disconnected');
        return;
      }

      const topic = getRealtimeTopic({ roomId, gameId });

      if (!topic) {
        setStatus('disconnected');
        return;
      }

      setStatus('connecting');
      const supabase = createBrowserSupabaseClient();
      const { data } = await supabase.auth.getSession();

      if (data.session?.access_token) {
        supabase.realtime.setAuth(data.session.access_token);
      }

      channel = supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'online_update' }, (payload) => {
          const version = readRealtimeVersion(payload.payload);

          if (version !== null && version < latestVersionRef.current) {
            return;
          }

          scheduleRefetch();
        })
        .subscribe((nextStatus) => {
          if (disposed) {
            return;
          }

          if (nextStatus === 'SUBSCRIBED') {
            reconnectAttemptRef.current = 0;
            setStatus('connected');
            return;
          }

          if (nextStatus === 'CHANNEL_ERROR' || nextStatus === 'TIMED_OUT' || nextStatus === 'CLOSED') {
            setStatus('disconnected');
            scheduleReconnect(connect);
          }
        });
    }

    function scheduleRefetch() {
      if (refetchTimerRef.current !== null) {
        window.clearTimeout(refetchTimerRef.current);
      }

      refetchTimerRef.current = window.setTimeout(() => {
        void onRefetchRef.current().finally(() => {
          if (!disposed) {
            setStatus(channel ? 'connected' : 'disconnected');
          }
        });
      }, document.visibilityState === 'hidden' ? 900 : 120);
    }

    function scheduleReconnect(run: () => Promise<void>) {
      const attempt = Math.min(reconnectAttemptRef.current + 1, 6);
      reconnectAttemptRef.current = attempt;
      const delayMs = Math.min(30_000, 500 * 2 ** attempt);

      window.setTimeout(() => {
        if (!disposed) {
          void run();
        }
      }, delayMs);
    }

    void connect();

    return () => {
      disposed = true;

      if (refetchTimerRef.current !== null) {
        window.clearTimeout(refetchTimerRef.current);
      }

      if (channel) {
        void createBrowserSupabaseClient().removeChannel(channel);
      }
    };
  }, [roomId, gameId]);

  return {
    status,
    pollingIntervalMs: status === 'connected' || status === 'refreshing' ? 8000 : 2000,
  };
}

export function getRealtimeTopic(options: Pick<UseOnlineRealtimeOptions, 'roomId' | 'gameId'>): string | null {
  if (options.gameId) {
    return 'game:' + options.gameId;
  }

  if (options.roomId) {
    return 'room:' + options.roomId;
  }

  return null;
}

export function readRealtimeVersion(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object' || !('version' in payload)) {
    return null;
  }

  const version = (payload as { version?: unknown }).version;

  return typeof version === 'number' ? version : null;
}
