import { InvalidVisibleWinningArrangementError } from '@/game-engine/visible-winning';
import { discardTile, discardTileAndDeclareVisibleWin, drawTileFromPile, takePreviousDiscard } from '@/game-engine/state';
import { getTakeablePreviousDiscard } from '@/game-engine/player-order';
import type { GameState, Tile } from '@/types/game';
import { insertTileIntoRack, moveTileInRack, removeTileFromRack, type RackLayout, type RackPosition } from './rack-layout';

export type DragSourceType = 'rackTile' | 'drawPile' | 'previousDiscard';

export type PointerPosition = Readonly<{
  x: number;
  y: number;
}>;

export type DraggedTile = Readonly<{
  sourceType: DragSourceType;
  tileId: string | null;
  tile: Tile | null;
  originRackPosition: RackPosition | null;
  isFaceDown: boolean;
}>;

export type TableDropTarget =
  | Readonly<{ type: 'rack'; position: RackPosition }>
  | Readonly<{ type: 'discard' }>
  | Readonly<{ type: 'declareWin' }>
  | Readonly<{ type: 'none' }>;

export type PendingTableAction = 'drawToRack' | 'takeDiscardToRack' | 'discardFromRack' | 'declareWinFromRack' | 'reorderRack' | 'cancel';

export type TileMovementKind = 'human' | 'bot' | 'return';

export type TileMovement = Readonly<{
  id: string;
  kind: TileMovementKind;
  sourceType: DragSourceType | 'botHand';
  targetType: TableDropTarget['type'] | 'botSeat';
  tile: Tile | null;
  isFaceDown: boolean;
  durationMs: number;
  revealsAtEnd: boolean;
}>;

export type TableActionResult =
  | Readonly<{
      applied: true;
      action: PendingTableAction;
      game: GameState;
      rackLayout: RackLayout;
      tileId: string | null;
      movement: TileMovement;
      showWinDialog: boolean;
      message: string | null;
    }>
  | Readonly<{
      applied: false;
      action: 'cancel';
      game: GameState;
      rackLayout: RackLayout;
      tileId: string | null;
      movement: TileMovement | null;
      showWinDialog: false;
      message: string;
      invalidTileIds?: readonly string[];
    }>;

export type ResolveTableDropInput = Readonly<{
  state: GameState;
  humanPlayerId: string;
  rackLayout: RackLayout;
  source: DraggedTile;
  target: TableDropTarget;
  reducedMotion?: boolean;
}>;

export const DEFAULT_DRAG_THRESHOLD_PX = 7;

export function areTableDropTargetsEqual(left: TableDropTarget, right: TableDropTarget): boolean {
  if (left.type !== right.type) {
    return false;
  }

  if (left.type === 'rack' && right.type === 'rack') {
    return left.position.row === right.position.row && left.position.index === right.position.index;
  }

  return true;
}

export function hasPassedDragThreshold(
  start: PointerPosition,
  current: PointerPosition,
  thresholdPx = DEFAULT_DRAG_THRESHOLD_PX,
): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) >= thresholdPx;
}

export function resolveTableDrop(input: ResolveTableDropInput): TableActionResult {
  const durationMs = getHumanMovementDuration(input.reducedMotion);

  try {
    if (input.source.sourceType === 'drawPile') {
      if (input.target.type !== 'rack') {
        return createRejectedResult(input, 'Lege den verdeckten Stein auf deinem Brett ab.');
      }

      const drawnTile = input.state.drawPile[0] ?? null;
      const game = drawTileFromPile(input.state, input.humanPlayerId);
      const tileId = findNewHandTileId(input.state, game, input.humanPlayerId) ?? drawnTile?.id ?? null;

      return {
        applied: true,
        action: 'drawToRack',
        game,
        rackLayout: tileId ? insertTileIntoRack(input.rackLayout, tileId, input.target.position) : input.rackLayout,
        tileId,
        movement: createMovement('human', 'drawPile', 'rack', null, true, durationMs, true),
        showWinDialog: false,
        message: null,
      };
    }

    if (input.source.sourceType === 'previousDiscard') {
      if (input.target.type !== 'rack') {
        return createRejectedResult(input, 'Lege den Ablagestein auf deinem Brett ab.');
      }

      const previousDiscard = getTakeablePreviousDiscard(input.state, input.humanPlayerId);

      if (!previousDiscard.canTake || !previousDiscard.topTile || input.source.tileId !== previousDiscard.topTile.id) {
        return createRejectedResult(input, 'Nur der oberste Stein des linken Ablagestapels darf aufgenommen werden.');
      }

      const game = takePreviousDiscard(input.state, input.humanPlayerId);
      const tileId = input.source.tileId ?? findNewHandTileId(input.state, game, input.humanPlayerId);

      return {
        applied: true,
        action: 'takeDiscardToRack',
        game,
        rackLayout: tileId ? insertTileIntoRack(input.rackLayout, tileId, input.target.position) : input.rackLayout,
        tileId,
        movement: createMovement('human', 'previousDiscard', 'rack', input.source.tile, false, durationMs, false),
        showWinDialog: false,
        message: null,
      };
    }

    if (!input.source.tileId) {
      return createRejectedResult(input, 'Dieser Stein kann nicht bewegt werden.');
    }

    if (input.target.type === 'rack') {
      return {
        applied: true,
        action: 'reorderRack',
        game: input.state,
        rackLayout: moveTileInRack(input.rackLayout, input.source.tileId, input.target.position),
        tileId: input.source.tileId,
        movement: createMovement('human', 'rackTile', 'rack', input.source.tile, false, durationMs, false),
        showWinDialog: false,
        message: null,
      };
    }

    if (input.target.type === 'discard') {
      const game = discardTile(input.state, input.humanPlayerId, input.source.tileId);

      return {
        applied: true,
        action: 'discardFromRack',
        game,
        rackLayout: removeTileFromRack(input.rackLayout, input.source.tileId),
        tileId: input.source.tileId,
        movement: createMovement('human', 'rackTile', 'discard', input.source.tile, false, durationMs, false),
        showWinDialog: false,
        message: null,
      };
    }

    if (input.target.type === 'declareWin') {
      const winningRackLayout = removeTileFromRack(input.rackLayout, input.source.tileId);
      const game = discardTileAndDeclareVisibleWin(input.state, input.humanPlayerId, input.source.tileId, winningRackLayout);

      return {
        applied: true,
        action: 'declareWinFromRack',
        game,
        rackLayout: winningRackLayout,
        tileId: input.source.tileId,
        movement: createMovement('human', 'rackTile', 'declareWin', input.source.tile, false, durationMs, false),
        showWinDialog: true,
        message: null,
      };
    }

    return createRejectedResult(input, 'Lege den Stein auf ein gültiges Ziel.');
  } catch (error) {
    const invalidTileIds =
      error instanceof InvalidVisibleWinningArrangementError
        ? error.validation.invalidGroups.flatMap((group) => group.group.tileIds)
        : [];

    return {
      applied: false,
      action: 'cancel',
      game: input.state,
      rackLayout: input.rackLayout,
      tileId: input.source.tileId,
      movement: createMovement('return', input.source.sourceType, 'none', input.source.tile, input.source.isFaceDown, getReturnDuration(input.reducedMotion), false),
      showWinDialog: false,
      message: error instanceof Error ? error.message : 'Die Aktion konnte nicht ausgeführt werden.',
      invalidTileIds,
    };
  }
}

export function createBotMovementSequence(
  options: Readonly<{
    drawSource: 'drawPile' | 'previousDiscard' | null;
    takenTile: Tile | null;
    discardTile: Tile | null;
    declaresWin: boolean;
    reducedMotion?: boolean;
  }>,
): readonly TileMovement[] {
  const durationMs = options.reducedMotion ? 80 : 440;
  const movements: TileMovement[] = [];

  if (options.drawSource === 'drawPile') {
    movements.push(createMovement('bot', 'drawPile', 'botSeat', null, true, durationMs, false));
  }

  if (options.drawSource === 'previousDiscard') {
    movements.push(createMovement('bot', 'previousDiscard', 'botSeat', options.takenTile, false, durationMs, false));
  }

  if (options.discardTile) {
    movements.push(createMovement('bot', 'botHand', options.declaresWin ? 'declareWin' : 'discard', null, true, durationMs, true));
  }

  return movements;
}

export function getHumanMovementDuration(reducedMotion = false): number {
  return reducedMotion ? 70 : 240;
}

export function getReturnDuration(reducedMotion = false): number {
  return reducedMotion ? 60 : 210;
}

function createRejectedResult(input: ResolveTableDropInput, message: string): TableActionResult {
  return {
    applied: false,
    action: 'cancel',
    game: input.state,
    rackLayout: input.rackLayout,
    tileId: input.source.tileId,
    movement: createMovement('return', input.source.sourceType, 'none', input.source.tile, input.source.isFaceDown, getReturnDuration(input.reducedMotion), false),
    showWinDialog: false,
    message,
  };
}

function createMovement(
  kind: TileMovementKind,
  sourceType: TileMovement['sourceType'],
  targetType: TileMovement['targetType'],
  tile: Tile | null,
  isFaceDown: boolean,
  durationMs: number,
  revealsAtEnd: boolean,
): TileMovement {
  return {
    id: kind + '-' + sourceType + '-' + targetType + '-' + Math.random().toString(36).slice(2),
    kind,
    sourceType,
    targetType,
    tile,
    isFaceDown,
    durationMs,
    revealsAtEnd,
  };
}

function findNewHandTileId(previous: GameState, next: GameState, playerId: string): string | null {
  const previousIds = new Set(previous.players.find((player) => player.id === playerId)?.hand.map((tile) => tile.id) ?? []);
  const nextHand = next.players.find((player) => player.id === playerId)?.hand ?? [];

  return nextHand.find((tile) => !previousIds.has(tile.id))?.id ?? null;
}
