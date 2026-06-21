import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileLobbyFallback } from '@/components/online/MobileLobbyFallback';

describe('mobile lobby fallback', () => {
  it('stays hidden until hydration fails and uses the existing room endpoints', () => {
    const markup = renderToStaticMarkup(createElement(MobileLobbyFallback));

    expect(markup).toContain('id="okey-mobile-lobby-fallback"');
    expect(markup).toContain('hidden=""');
    expect(markup).toContain('/api/online/rooms');
    expect(markup).toContain('/api/online/rooms/join');
    expect(markup).toContain('/api/online/fallback-identity');
    expect(markup).toContain('okey-mobile-fallback-token');
  });
});
