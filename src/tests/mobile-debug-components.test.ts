import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClientHydrationProbe } from '@/components/debug/ClientHydrationProbe';
import { ClientSmokeProbe } from '@/components/debug/ClientSmokeProbe';
import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';

describe('mobile debug components', () => {
  it('renders the pre-hydration diagnostics only when enabled', () => {
    const enabled = renderToStaticMarkup(createElement(MobileDebugBootstrap, { enabled: true }));
    const disabled = renderToStaticMarkup(createElement(MobileDebugBootstrap, { enabled: false }));

    expect(enabled).toContain('DEBUG MOBILE ACTIVE');
    expect(enabled).toContain('React probe mounted: no');
    expect(enabled).toContain('Client smoke mounted: no');
    expect(enabled).toContain('Inline debug script: waiting');
    expect(enabled).toContain('Input: waiting');
    expect(enabled).toContain('Viewport: waiting');
    expect(enabled).toContain('Native scripts: pending');
    expect(enabled).toContain('First chunk fetch: pending');
    expect(enabled).toContain('Window errors: none | Resource errors: none');
    expect(disabled).toBe('');
  });

  it('keeps the client probe visually isolated from the page', () => {
    expect(renderToStaticMarkup(createElement(ClientHydrationProbe))).toBe('');
    expect(renderToStaticMarkup(createElement(ClientSmokeProbe))).toBe('');
  });
});
