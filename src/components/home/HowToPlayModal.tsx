'use client';

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { TileView } from '@/components/game/TileView';
import { de } from '@/i18n/de';
import type { Tile, TileColor, TileNumber } from '@/types/game';

type RulesSlideKind = 'goal' | 'tiles' | 'run' | 'group' | 'turn' | 'result';

export type RulesSlide = Readonly<{
  kind: RulesSlideKind;
  title: string;
  text: string;
}>;

export const rulesSlides: readonly RulesSlide[] = de.home.rulesSlides.map((slide, index) => ({
  ...slide,
  kind: ['goal', 'tiles', 'run', 'group', 'turn', 'result'][index] as RulesSlideKind,
}));

export function getNextRulesSlideIndex(current: number, total = rulesSlides.length): number {
  return Math.min(current + 1, total - 1);
}

export function getPreviousRulesSlideIndex(current: number): number {
  return Math.max(current - 1, 0);
}

export function HowToPlayModal() {
  const [open, setOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    window.addEventListener('keydown', closeOnEscape);
    document.documentElement.classList.add('okey-rules-open');
    document.body.classList.add('okey-rules-open');

    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.documentElement.classList.remove('okey-rules-open');
      document.body.classList.remove('okey-rules-open');
    };
  }, [open]);

  function openRules() {
    setSlideIndex(0);
    setOpen(true);
  }

  const dialog = open ? (
    <HowToPlayDialog
      onClose={() => setOpen(false)}
      onNext={() => setSlideIndex((current) => getNextRulesSlideIndex(current))}
      onPrevious={() => setSlideIndex((current) => getPreviousRulesSlideIndex(current))}
      slideIndex={slideIndex}
    />
  ) : null;

  return (
    <>
      <RulesOpenButton onOpen={openRules} />
      {dialog && typeof document !== 'undefined' ? createPortal(dialog, document.body) : null}
    </>
  );
}

export function HowToPlayModalView({
  open,
  slideIndex,
  onOpen,
  onClose,
  onNext,
  onPrevious,
}: Readonly<{
  open: boolean;
  slideIndex: number;
  onOpen: () => void;
  onClose: () => void;
  onNext: () => void;
  onPrevious: () => void;
}>) {
  const titleId = useId();

  return (
    <>
      <RulesOpenButton onOpen={onOpen} />
      {open ? <HowToPlayDialog onClose={onClose} onNext={onNext} onPrevious={onPrevious} slideIndex={slideIndex} titleId={titleId} /> : null}
    </>
  );
}

function RulesOpenButton({ onOpen }: Readonly<{ onOpen: () => void }>) {
  return (
    <button className="okey-home-button okey-home-button-rules" type="button" onClick={onOpen}>
      {de.home.rulesButton}
    </button>
  );
}

function HowToPlayDialog({
  slideIndex,
  titleId,
  onClose,
  onNext,
  onPrevious,
}: Readonly<{
  slideIndex: number;
  titleId?: string;
  onClose: () => void;
  onNext: () => void;
  onPrevious: () => void;
}>) {
  const generatedTitleId = useId();
  const resolvedTitleId = titleId ?? generatedTitleId;
  const slide = rulesSlides[slideIndex] ?? rulesSlides[0];
  const isFirstSlide = slideIndex === 0;
  const isLastSlide = slideIndex === rulesSlides.length - 1;

  return (
    <div
      className="okey-rules-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section className="okey-rules-modal" role="dialog" aria-modal="true" aria-labelledby={resolvedTitleId}>
        <header className="okey-rules-header">
          <div>
            <p className="okey-eyebrow">{de.home.rulesModalTitle}</p>
            <h2 id={resolvedTitleId}>{slide.title}</h2>
          </div>
          <button className="okey-rules-close" type="button" aria-label={de.home.rulesClose} onClick={onClose}>
            ×
          </button>
        </header>

        <div className="okey-rules-slide" data-slide-kind={slide.kind}>
          <RulesVisual kind={slide.kind} />
          <p>{slide.text}</p>
        </div>

        <footer className="okey-rules-footer">
          <span aria-label="Regel-Fortschritt">{de.home.rulesProgress(slideIndex + 1, rulesSlides.length)}</span>
          <div className="okey-rules-actions">
            <button className="okey-rules-nav-button" type="button" disabled={isFirstSlide} onClick={onPrevious}>
              {de.home.rulesPrevious}
            </button>
            <button className="okey-rules-nav-button okey-rules-nav-button-primary" type="button" disabled={isLastSlide} onClick={onNext}>
              {de.home.rulesNext}
            </button>
            <button className="okey-rules-nav-button" type="button" onClick={onClose}>
              {de.home.rulesClose}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function RulesVisual({ kind }: Readonly<{ kind: RulesSlideKind }>) {
  switch (kind) {
    case 'tiles':
      return (
        <div className="okey-rules-visual" aria-label="Okey-Steine von 1 bis 13, Farben, Okey und falscher Joker">
          <div className="okey-rules-mini-sequence">
            {([1, 7, 13] as const).map((number, index) => (
              <TileView key={number} tile={numberTile('rules-number-' + number, ['red', 'blue', 'yellow'][index] as TileColor, number)} />
            ))}
            <TileView tile={numberTile('rules-okey', 'black', 13)} selected />
            <TileView tile={{ id: 'rules-false-joker', kind: 'false-joker', copy: 1 }} />
          </div>
          <small>1–13 · Farben · Okey · falscher Joker</small>
        </div>
      );
    case 'run':
      return (
        <div className="okey-rules-visual" aria-label="Beispielreihe 5, 6, 7 in Blau">
          <div className="okey-rules-mini-sequence">
            <TileView tile={numberTile('rules-run-5', 'blue', 5)} />
            <TileView tile={numberTile('rules-run-6', 'blue', 6)} />
            <TileView tile={numberTile('rules-run-7', 'blue', 7)} />
          </div>
          <small>5 · 6 · 7 in gleicher Farbe</small>
        </div>
      );
    case 'group':
      return (
        <div className="okey-rules-visual" aria-label="Beispielgruppe drei Achten in verschiedenen Farben">
          <div className="okey-rules-mini-sequence">
            <TileView tile={numberTile('rules-group-red-8', 'red', 8)} />
            <TileView tile={numberTile('rules-group-blue-8', 'blue', 8)} />
            <TileView tile={numberTile('rules-group-black-8', 'black', 8)} />
          </div>
          <small>8 · 8 · 8 in verschiedenen Farben</small>
        </div>
      );
    case 'turn':
      return (
        <ol className="okey-rules-steps" aria-label="Zugablauf">
          <li><span>1</span>Stein ziehen</li>
          <li><span>2</span>Hand verbessern</li>
          <li><span>3</span>Stein ablegen</li>
        </ol>
      );
    case 'result':
      return (
        <div className="okey-rules-result-card" aria-label="Gewinnen oder Unentschieden">
          <strong>Gewinn</strong>
          <span>gültige Kombinationen</span>
          <strong>Unentschieden</strong>
          <span>Stapel leer</span>
        </div>
      );
    case 'goal':
      return (
        <div className="okey-rules-goal-card" aria-label="Ziel des Spiels">
          <span>✓</span>
          <strong>Hand vollständig</strong>
          <small>Dann beenden und gewinnen.</small>
        </div>
      );
  }
}

function numberTile(id: string, color: TileColor, number: TileNumber): Tile {
  return { id, kind: 'number', color, number, copy: 1 };
}
