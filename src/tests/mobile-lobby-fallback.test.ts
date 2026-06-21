import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileLobbyFallback } from '@/components/online/MobileLobbyFallback';

describe('mobile lobby fallback', () => {
  it('waits for the real OnlineLobby readiness signal and uses the existing room endpoints', () => {
    const markup = renderToStaticMarkup(createElement(MobileLobbyFallback));

    expect(markup).toContain('id="okey-mobile-lobby-fallback"');
    expect(markup).toContain('hidden=""');
    expect(markup).toContain('id="okey-mobile-fallback-toggle"');
    expect(markup).toContain('Mobile-Notfallbedienung oeffnen');
    expect(markup).toContain('/api/online/rooms');
    expect(markup).toContain('/api/online/rooms/join');
    expect(markup).toContain('/api/online/fallback-identity');
    expect(markup).toContain('okey-mobile-fallback-token');
    expect(markup).toContain('__okeyOnlineLobbyReady');
    expect(markup).toContain('okey-online-lobby-ready');
    expect(markup).not.toContain('__okeyClientHydrated');
  });
});
