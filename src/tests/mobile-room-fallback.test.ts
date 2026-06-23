import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileRoomFallback } from '@/components/online/MobileRoomFallback';

describe('mobile room fallback', () => {
  it('does not render any emergency controls by default', () => {
    expect(renderToStaticMarkup(createElement(MobileRoomFallback))).toBe('');
  });

  it('renders an in-flow development notice without an inline script when explicitly enabled', () => {
    const markup = renderToStaticMarkup(createElement(MobileRoomFallback, { enabled: true }));

    expect(markup).toContain('data-testid="mobile-emergency-controls"');
    expect(markup).toContain('normalen React-Buttons');
    expect(markup).not.toContain('<script');
    expect(markup).not.toContain('hidden=');
    expect(markup).not.toContain('fixed');
  });
});
