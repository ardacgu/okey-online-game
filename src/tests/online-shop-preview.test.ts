import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineShopPreview } from '@/online/client/OnlineShopPreview';

describe('online shop preview', () => {
  it('shows a non-interactive preview of planned cosmetic categories', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopPreview));

    expect(markup).toContain('Shop kommt später');
    expect(markup).toContain('Hier kannst du später Avatare, Rahmen und Designs freischalten.');
    expect(markup).toContain('Avatare');
    expect(markup).toContain('Rahmen');
    expect(markup).toContain('Tischdesigns');
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('href=');
  });
});
