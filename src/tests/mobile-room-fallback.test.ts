import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileRoomFallback } from '@/components/online/MobileRoomFallback';

describe('mobile room fallback', () => {
  it('stays hidden until hydration fails and uses the existing room actions', () => {
    const markup = renderToStaticMarkup(createElement(MobileRoomFallback, { roomCode: 'ABCD1234' }));

    expect(markup).toContain('hidden=""');
    expect(markup).toContain("'/api/online/rooms/' + roomCode + '/bots'");
    expect(markup).toContain("'/api/online/rooms/' + roomCode + '/start'");
    expect(markup).toContain('okey-mobile-fallback-token');
  });
});
