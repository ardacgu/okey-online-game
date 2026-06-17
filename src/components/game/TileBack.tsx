import { de } from '@/i18n/de';

export function TileBack() {
  return (
    <div
      className="h-12 w-8 shrink-0 rounded border border-emerald-950/30 bg-[repeating-linear-gradient(135deg,#0f5138,#0f5138_5px,#123f32_5px,#123f32_10px)] shadow-sm"
      aria-label={de.game.tileBack}
    />
  );
}
