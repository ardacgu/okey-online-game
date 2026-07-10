import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OnlineShopPreview } from '@/online/client/OnlineShopPreview';

describe('online shop preview', () => {
  it('presents the active avatar shop and links to it', () => {
    const markup = renderToStaticMarkup(createElement(OnlineShopPreview));

    expect(markup).toContain('Avatar-Shop');
    expect(markup).toContain('Kaufe Avatare mit deinen Münzen');
    expect(markup).toContain('Avatare kaufen');
    expect(markup).toContain('Im Profil auswählen');
    expect(markup).toContain('Online zeigen');
    expect(markup).not.toContain('Shop kommt später');
    expect(markup).toContain('Zum Shop');
    expect(markup).toContain('href="/online/shop"');
  });
});
