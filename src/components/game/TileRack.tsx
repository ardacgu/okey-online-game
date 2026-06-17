import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';

type TileRackProps = Readonly<{
  tiles: readonly Tile[];
  selectedTileId: string | null;
  disabled: boolean;
  onSelect: (tileId: string) => void;
}>;

export function TileRack({ tiles, selectedTileId, disabled, onSelect }: TileRackProps) {
  const firstRow = tiles.slice(0, Math.ceil(tiles.length / 2));
  const secondRow = tiles.slice(Math.ceil(tiles.length / 2));

  return (
    <section className="rounded-xl border border-[#8f5f2c] bg-[#b98746] p-3 shadow-xl" aria-label={de.game.yourRack}>
      <div className="mb-2 flex items-center justify-between gap-3 text-white">
        <h2 className="text-sm font-bold">{de.game.yourRack}</h2>
        <span className="text-xs text-white/80">{tiles.length} Steine</span>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-max gap-2">
          <div className="flex gap-2">
            {firstRow.map((tile) => (
              <TileView
                key={tile.id}
                tile={tile}
                selected={tile.id === selectedTileId}
                disabled={disabled}
                interactive
                onSelect={onSelect}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {secondRow.map((tile) => (
              <TileView
                key={tile.id}
                tile={tile}
                selected={tile.id === selectedTileId}
                disabled={disabled}
                interactive
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
