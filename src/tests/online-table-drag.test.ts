import { describe, expect, it } from 'vitest';
import { hasPassedDragThreshold, type DraggedTile, type TableDropTarget } from '@/lib/table-interaction';
import {
  hasRequiredOnlineCommandTileId,
  resolveOnlineDragCommand,
  resolveOnlineMobileSourceTapCommand,
  resolveOnlineRackTileDragAction,
  resolveOnlineRackTileDragCommand,
  shouldDeferOnlineRefetchDuringDrag,
  shouldSuppressClickAfterOnlineDrag,
} from '@/online/client/online-table-drag';
import type { Tile } from '@/types/game';

const topTile: Tile = { id: 'public-top-tile', kind: 'number', color: 'red', number: 8, copy: 1 };
const rackTarget: TableDropTarget = { type: 'rack', position: { row: 1, index: 3 } };

describe('online table drag command resolution', () => {
  it('registers the online previous discard as a previousDiscard drag source with the public tile id', () => {
    const source = previousDiscardSource(topTile);

    expect(source.sourceType).toBe('previousDiscard');
    expect(source.tileId).toBe(topTile.id);
    expect(source.tile?.id).toBe(topTile.id);
  });

  it('does not send a command on pointerdown alone', () => {
    expect(resolveOnlineDragCommand(previousDiscardSource(topTile), { type: 'none' }, topTile.id)).toBeNull();
  });

  it('keeps movement below the drag threshold as a click path', () => {
    expect(hasPassedDragThreshold({ x: 10, y: 10 }, { x: 13, y: 13 })).toBe(false);
  });

  it('starts drag after movement above the threshold', () => {
    expect(hasPassedDragThreshold({ x: 10, y: 10 }, { x: 30, y: 12 })).toBe(true);
  });

  it('recognizes the rack as the valid drop target for taking previous discard', () => {
    expect(resolveOnlineDragCommand(previousDiscardSource(topTile), rackTarget, topTile.id)).toBe('takePreviousDiscard');
  });

  it('sends no command for drops outside the rack', () => {
    expect(resolveOnlineDragCommand(previousDiscardSource(topTile), { type: 'discard' }, topTile.id)).toBeNull();
  });

  it('sends no command for pointercancel', () => {
    expect(resolveOnlineDragCommand(previousDiscardSource(topTile), { type: 'none' }, topTile.id)).toBeNull();
  });

  it('rejects a previous discard source whose tile is not the current public top tile', () => {
    expect(resolveOnlineDragCommand(previousDiscardSource(topTile), rackTarget, 'different-top-tile')).toBeNull();
  });

  it('maps draw pile rack drops to draw commands without hidden tile data', () => {
    expect(resolveOnlineDragCommand(drawPileSource(), rackTarget, topTile.id)).toBe('drawFromPile');
    expect(drawPileSource().tile).toBeNull();
  });

  it('uses a mobile source tap fallback only for draw sources', () => {
    expect(resolveOnlineMobileSourceTapCommand(drawPileSource(), true)).toBe('drawFromPile');
    expect(resolveOnlineMobileSourceTapCommand(previousDiscardSource(topTile), true)).toBe('takePreviousDiscard');
    expect(resolveOnlineMobileSourceTapCommand(rackTileSource(topTile), true)).toBeNull();
    expect(resolveOnlineMobileSourceTapCommand(drawPileSource(), false)).toBeNull();
  });

  it('suppresses the follow-up click after a real drag', () => {
    expect(shouldSuppressClickAfterOnlineDrag(true)).toBe(true);
    expect(shouldSuppressClickAfterOnlineDrag(false)).toBe(false);
  });

  it('defers refetch while the drag is active', () => {
    expect(shouldDeferOnlineRefetchDuringDrag(true)).toBe(true);
    expect(shouldDeferOnlineRefetchDuringDrag(false)).toBe(false);
  });

  it('registers rack tiles as rackTile drag sources with the physical tile id', () => {
    const source = rackTileSource(topTile);

    expect(source.sourceType).toBe('rackTile');
    expect(source.tileId).toBe(topTile.id);
    expect(source.tile?.id).toBe(topTile.id);
  });

  it('does not treat rack pointerdown alone as an online command', () => {
    expect(resolveOnlineRackTileDragCommand(rackTileSource(topTile), { type: 'none' })).toBeNull();
  });

  it('uses rack drops only for visual rack reordering', () => {
    expect(resolveOnlineRackTileDragCommand(rackTileSource(topTile), rackTarget)).toBe('reorderRack');
  });

  it('uses discardTile for rack drops on the own discard target', () => {
    expect(resolveOnlineRackTileDragCommand(rackTileSource(topTile), { type: 'discard' })).toBe('discardTile');
  });

  it('uses discardAndDeclareWin for rack drops on the win target', () => {
    expect(resolveOnlineRackTileDragCommand(rackTileSource(topTile), { type: 'declareWin' })).toBe('discardAndDeclareWin');
  });

  it('keeps the dragged tile id with the online win action', () => {
    expect(resolveOnlineRackTileDragAction(rackTileSource(topTile), { type: 'declareWin' })).toEqual({
      command: 'discardAndDeclareWin',
      tileId: topTile.id,
    });
  });

  it('prevents discard and win commands without a tile id', () => {
    expect(hasRequiredOnlineCommandTileId('discardTile', undefined)).toBe(false);
    expect(hasRequiredOnlineCommandTileId('discardAndDeclareWin', '')).toBe(false);
    expect(hasRequiredOnlineCommandTileId('discardAndDeclareWin', topTile.id)).toBe(true);
  });

  it('sends no rack command for invalid drops or cancelled pointers', () => {
    expect(resolveOnlineRackTileDragCommand(rackTileSource(topTile), { type: 'none' })).toBeNull();
  });
});

function previousDiscardSource(tile: Tile): DraggedTile {
  return {
    sourceType: 'previousDiscard',
    tileId: tile.id,
    tile,
    originRackPosition: null,
    isFaceDown: false,
  };
}

function drawPileSource(): DraggedTile {
  return {
    sourceType: 'drawPile',
    tileId: null,
    tile: null,
    originRackPosition: null,
    isFaceDown: true,
  };
}

function rackTileSource(tile: Tile): DraggedTile {
  return {
    sourceType: 'rackTile',
    tileId: tile.id,
    tile,
    originRackPosition: { row: 0, index: 0 },
    isFaceDown: false,
  };
}
