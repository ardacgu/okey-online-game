import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  getNextRulesSlideIndex,
  getPreviousRulesSlideIndex,
  HowToPlayModalView,
  rulesSlides,
} from '@/components/home/HowToPlayModal';

const homeSource = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8');
const modalSource = readFileSync(join(process.cwd(), 'src/components/home/HowToPlayModal.tsx'), 'utf8');

describe('how to play modal', () => {
  it('mounts the rules button from the start page', () => {
    expect(homeSource).toContain('HowToPlayModal');
  });

  it('renders the opened dialog through a body portal in the real client component', () => {
    expect(modalSource).toContain("import { createPortal } from 'react-dom'");
    expect(modalSource).toContain('createPortal(dialog, document.body)');
    expect(modalSource).toContain('okey-rules-open');
  });

  it('renders the Spielregeln button on the start page action surface', () => {
    const markup = renderToStaticMarkup(createElementView({ open: false }));

    expect(markup).toContain('Spielregeln');
    expect(markup).not.toContain('role="dialog"');
  });

  it('renders the modal with progress and close controls when opened', () => {
    const markup = renderToStaticMarkup(createElementView({ open: true, slideIndex: 0 }));

    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('Wie spielt man Okey?');
    expect(markup).toContain('Ziel des Spiels');
    expect(markup).toContain('1 / 6');
    expect(markup).toContain('Schließen');
  });

  it('moves forward and backward through slides without overflowing the bounds', () => {
    expect(getNextRulesSlideIndex(0)).toBe(1);
    expect(getNextRulesSlideIndex(rulesSlides.length - 1)).toBe(rulesSlides.length - 1);
    expect(getPreviousRulesSlideIndex(2)).toBe(1);
    expect(getPreviousRulesSlideIndex(0)).toBe(0);
  });

  it('renders the sequence example tiles on the run slide', () => {
    const runSlideIndex = rulesSlides.findIndex((slide) => slide.kind === 'run');
    const markup = renderToStaticMarkup(createElementView({ open: true, slideIndex: runSlideIndex }));

    expect(markup).toContain('Beispielreihe 5, 6, 7 in Blau');
    expect(markup).toContain('5 · 6 · 7 in gleicher Farbe');
    expect(markup).toContain('5');
    expect(markup).toContain('6');
    expect(markup).toContain('7');
  });

  it('renders the group example tiles on the group slide', () => {
    const groupSlideIndex = rulesSlides.findIndex((slide) => slide.kind === 'group');
    const markup = renderToStaticMarkup(createElementView({ open: true, slideIndex: groupSlideIndex }));

    expect(markup).toContain('Beispielgruppe drei Achten in verschiedenen Farben');
    expect(markup).toContain('8 · 8 · 8 in verschiedenen Farben');
  });
});

function createElementView({ open, slideIndex = 0 }: Readonly<{ open: boolean; slideIndex?: number }>) {
  return createElement(HowToPlayModalView, {
    onClose: vi.fn(),
    onNext: vi.fn(),
    onOpen: vi.fn(),
    onPrevious: vi.fn(),
    open,
    slideIndex,
  });
}
