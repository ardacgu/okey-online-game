import type { DraggedTile, TableDropTarget } from '@/lib/table-interaction';

export type OnlineDragCommand = 'drawFromPile' | 'takePreviousDiscard';

export function resolveOnlineDragCommand(
  source: DraggedTile,
  target: TableDropTarget,
  takeablePreviousDiscardTileId: string | null,
): OnlineDragCommand | null {
  if (target.type !== 'rack') {
    return null;
  }

  if (source.sourceType === 'drawPile') {
    return 'drawFromPile';
  }

  if (source.sourceType === 'previousDiscard' && source.tileId && source.tileId === takeablePreviousDiscardTileId) {
    return 'takePreviousDiscard';
  }

  return null;
}

export function shouldDeferOnlineRefetchDuringDrag(isDragActive: boolean): boolean {
  return isDragActive;
}

export function shouldSuppressClickAfterOnlineDrag(wasDragActive: boolean): boolean {
  return wasDragActive;
}
