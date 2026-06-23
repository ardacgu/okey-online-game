import type { DraggedTile, TableDropTarget } from '@/lib/table-interaction';

export type OnlineDragCommand = 'drawFromPile' | 'takePreviousDiscard';
export type OnlineRackTileDragCommand = 'reorderRack' | 'discardTile' | 'discardAndDeclareWin';
export type OnlineRackTileDragAction = Readonly<{
  command: OnlineRackTileDragCommand;
  tileId: string;
}>;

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

export function resolveOnlineMobileSourceTapCommand(
  source: DraggedTile,
  mobileLandscapeMode: boolean,
): OnlineDragCommand | null {
  if (!mobileLandscapeMode) {
    return null;
  }

  if (source.sourceType === 'drawPile') {
    return 'drawFromPile';
  }

  if (source.sourceType === 'previousDiscard') {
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

export function resolveOnlineRackTileDragCommand(source: DraggedTile, target: TableDropTarget): OnlineRackTileDragCommand | null {
  if (source.sourceType !== 'rackTile' || !source.tileId) {
    return null;
  }

  if (target.type === 'rack') {
    return 'reorderRack';
  }

  if (target.type === 'discard') {
    return 'discardTile';
  }

  if (target.type === 'declareWin') {
    return 'discardAndDeclareWin';
  }

  return null;
}

export function resolveOnlineRackTileDragAction(source: DraggedTile, target: TableDropTarget): OnlineRackTileDragAction | null {
  const command = resolveOnlineRackTileDragCommand(source, target);
  const tileId = source.tileId?.trim();

  return command && tileId ? { command, tileId } : null;
}

export function hasRequiredOnlineCommandTileId(_type: 'discardTile' | 'discardAndDeclareWin', tileId: string | undefined): tileId is string {
  return Boolean(tileId?.trim());
}
