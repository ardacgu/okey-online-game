import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MobileLobbyFallback } from '@/components/online/MobileLobbyFallback';

describe('mobile lobby fallback', () => {
  it('does not render any emergency controls by default', () => {
    expect(renderToStaticMarkup(createElement(MobileLobbyFallback))).toBe('');
  });

  it('renders an in-flow development notice without an inline script when explicitly enabled', () => {
    const markup = renderToStaticMarkup(createElement(MobileLobbyFallback, { enabled: true }));

    expect(markup).toContain('data-testid="mobile-emergency-controls"');
    expect(markup).toContain('normalen React-Buttons');
    expect(markup).not.toContain('<script');
    expect(markup).not.toContain('hidden=');
    expect(markup).not.toContain('fixed');
  });
});
