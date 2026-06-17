import { useRef } from 'react';
import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';
import { createRackLayout, getRackTiles, moveTileInRack, type RackLayout, type RackPosition, type RackRow } from '@/lib/rack-layout';

type TileRackProps = Readonly<{
  tiles: readonly Tile[];
  selectedTileId: string | null;
  disabled: boolean;
  layout?: RackLayout;
  onSelect: (tileId: string) => void;
  onLayoutChange?: (layout: RackLayout) => void;
  onStartTileDrag?: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile, position: RackPosition) => void;
}>;

export function TileRack({ tiles, selectedTileId, disabled, layout, onSelect, onLayoutChange, onStartTileDrag }: TileRackProps) {
  const rackLayout = createRackLayout(tiles, layout);
  const rows = getRackTiles(rackLayout, tiles);
  const draggedTileId = useRef<string | null>(null);

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, tileId: string) => {
    if (disabled || !onLayoutChange) {
      return;
    }

    const tile = tiles.find((candidate) => candidate.id === tileId);
    const position = findTilePosition(rackLayout, tileId);

    if (tile && position && onStartTileDrag) {
      onStartTileDrag(event, tile, position);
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

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, tileId: string) => {
    if (disabled || !onLayoutChange) {
      return;
    }

    const position = findTilePosition(rackLayout, tileId);

    if (!position) {
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onLayoutChange(moveTileInRack(rackLayout, tileId, { row: position.row, index: position.index - 1 }));
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onLayoutChange(moveTileInRack(rackLayout, tileId, { row: position.row, index: position.index + 1 }));
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      onLayoutChange(moveTileInRack(rackLayout, tileId, { row: position.row === 0 ? 1 : 0, index: position.index }));
    }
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
              data-drop-target="rack"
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
                  onKeyDown={handleKeyDown}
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
