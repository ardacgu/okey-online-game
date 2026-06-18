import { Fragment, useRef } from 'react';
import type { Tile } from '@/types/game';
import { de } from '@/i18n/de';
import { TileView } from './TileView';
import { createRackLayout, getRackTiles, moveTileInRack, toggleRackGroupBoundary, type RackLayout, type RackPosition, type RackRow } from '@/lib/rack-layout';

type TileRackProps = Readonly<{
  tiles: readonly Tile[];
  selectedTileId: string | null;
  disabled: boolean;
  invalidTileIds?: readonly string[];
  layout?: RackLayout;
  onSelect: (tileId: string) => void;
  onLayoutChange?: (layout: RackLayout) => void;
  onStartTileDrag?: (event: React.PointerEvent<HTMLButtonElement>, tile: Tile, position: RackPosition) => void;
}>;

export function TileRack({ tiles, selectedTileId, disabled, invalidTileIds = [], layout, onSelect, onLayoutChange, onStartTileDrag }: TileRackProps) {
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
    <section className="okey-player-rack okey-wood rounded-[1.35rem] border border-[#4a2a19]/35 p-3 shadow-xl" aria-label={de.game.yourRack}>
      <div className="mb-2 flex items-center justify-between gap-3 text-[#fff8ea]">
        <h2 className="text-sm font-black tracking-wide">{de.game.yourRack}</h2>
        <span className="rounded-full bg-[#fff8ea]/16 px-2.5 py-1 text-xs font-bold text-[#fff8ea]/90">{tiles.length} Steine</span>
      </div>
      <div className="okey-rack-bed overflow-x-auto rounded-[1rem] border border-[#3e2112]/25 p-2 pb-1 shadow-inner">
        <div className="grid min-w-max gap-2">
          {rows.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className="okey-rack-row flex min-h-16 gap-2 rounded-lg p-1 sm:min-h-20"
              data-drop-target="rack"
              data-rack-row={rowIndex}
              onPointerUp={handlePointerUp}
            >
              {row.map((tile, index) => (
                <Fragment key={tile.id}>
                  <TileView
                    tile={tile}
                    selected={tile.id === selectedTileId}
                    invalid={invalidTileIds.includes(tile.id)}
                    disabled={disabled}
                    interactive
                    draggable={!disabled}
                    onSelect={onSelect}
                    onPointerDown={handlePointerDown}
                    onPointerEnter={handlePointerEnter}
                    onPointerUp={handlePointerUp}
                    onKeyDown={handleKeyDown}
                  />
                  {index < row.length - 1 ? (
                    <button
                      type="button"
                      className={[
                        'my-1 w-3 shrink-0 rounded-full border outline-none transition focus-visible:ring-4 focus-visible:ring-[#20b9a7]/35',
                        rackLayout.groupBoundaries?.[rowIndex as RackRow]?.includes(index + 1)
                          ? 'border-[#073d33] bg-[#20b9a7]'
                          : 'border-[#3e2112]/30 bg-[#3e2112]/20 hover:bg-[#fff8ea]/[0.36]',
                      ].join(' ')}
                      aria-label={'Gruppengrenze nach Stein ' + (index + 1) + ' in Reihe ' + (rowIndex + 1)}
                      disabled={disabled}
                      onClick={() => onLayoutChange?.(toggleRackGroupBoundary(rackLayout, rowIndex as RackRow, index + 1))}
                    />
                  ) : null}
                </Fragment>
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
