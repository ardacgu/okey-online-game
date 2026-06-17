import { useRef } from 'react';
import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';
import { createRackLayout, getRackTiles, moveTileInRack, type RackLayout, type RackRow } from '@/lib/rack-layout';

type TileRackProps = Readonly<{
  tiles: readonly Tile[];
  selectedTileId: string | null;
  disabled: boolean;
  layout?: RackLayout;
  onSelect: (tileId: string) => void;
  onLayoutChange?: (layout: RackLayout) => void;
}>;

export function TileRack({ tiles, selectedTileId, disabled, layout, onSelect, onLayoutChange }: TileRackProps) {
  const rackLayout = createRackLayout(tiles, layout);
  const rows = getRackTiles(rackLayout, tiles);
  const draggedTileId = useRef<string | null>(null);

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, tileId: string) => {
    if (disabled || !onLayoutChange) {
      return;
    }

    draggedTileId.current = tileId;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerEnter = (_event: React.PointerEvent<HTMLButtonElement>, targetTileId: string) => {
    if (!draggedTileId.current || draggedTileId.current === targetTileId || !onLayoutChange) {
      return;
    }

    const target = findTilePosition(rackLayout, targetTileId);

    if (target) {
      onLayoutChange(moveTileInRack(rackLayout, draggedTileId.current, target));
    }
  };

  const handlePointerUp = () => {
    draggedTileId.current = null;
  };

  return (
    <section className="rounded-xl border border-[#8f5f2c] bg-[#b98746] p-3 shadow-xl" aria-label={de.game.yourRack}>
      <div className="mb-2 flex items-center justify-between gap-3 text-white">
        <h2 className="text-sm font-bold">{de.game.yourRack}</h2>
        <span className="text-xs text-white/80">{tiles.length} Steine</span>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-max gap-2">
          {rows.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className="flex min-h-16 gap-2 sm:min-h-20"
              data-rack-row={rowIndex}
              onPointerUp={handlePointerUp}
            >
              {row.map((tile) => (
                <TileView
                  key={tile.id}
                  tile={tile}
                  selected={tile.id === selectedTileId}
                  disabled={disabled}
                  interactive
                  draggable={!disabled}
                  onSelect={onSelect}
                  onPointerDown={handlePointerDown}
                  onPointerEnter={handlePointerEnter}
                  onPointerUp={handlePointerUp}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function findTilePosition(layout: RackLayout, tileId: string): { row: RackRow; index: number } | null {
  for (const [rowIndex, row] of layout.rows.entries()) {
    const index = row.indexOf(tileId);

    if (index !== -1) {
      return { row: rowIndex as RackRow, index };
    }
  }

  return null;
}
