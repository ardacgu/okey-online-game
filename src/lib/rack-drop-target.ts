import type { RackPosition, RackRow } from './rack-layout';

export type Point = Readonly<{
  x: number;
  y: number;
}>;

export type RectLike = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

export type RackSlotGeometry = Readonly<{
  row: RackRow;
  index: number;
  rect: RectLike;
}>;

export type RackRowGeometry = Readonly<{
  row: RackRow;
  rect: RectLike;
  slots: readonly RackSlotGeometry[];
}>;

export const RACK_DROP_TOLERANCE_PX = 42;

export function findNearestRackPosition(
  point: Point,
  rows: readonly RackRowGeometry[],
  tolerancePx = RACK_DROP_TOLERANCE_PX,
): RackPosition | null {
  const candidates = rows
    .filter((row) => row.slots.length > 0)
    .map((row) => ({
      row,
      distance: distanceToRect(point, row.rect),
      centerDistance: Math.abs(point.y - rectCenterY(row.rect)),
    }))
    .filter((candidate) => candidate.distance <= tolerancePx)
    .sort((left, right) => left.distance - right.distance || left.centerDistance - right.centerDistance);

  const nearestRow = candidates[0]?.row;

  if (!nearestRow) {
    return null;
  }

  const nearestSlot = nearestRow.slots
    .map((slot) => ({
      slot,
      distance: distanceToRect(point, slot.rect),
      centerDistance: Math.abs(point.x - rectCenterX(slot.rect)),
    }))
    .sort((left, right) => left.distance - right.distance || left.centerDistance - right.centerDistance)[0]?.slot;

  if (!nearestSlot) {
    return null;
  }

  return {
    row: nearestRow.row,
    index: nearestSlot.index,
  };
}

function distanceToRect(point: Point, rect: RectLike): number {
  const dx = point.x < rect.left ? rect.left - point.x : point.x > rect.right ? point.x - rect.right : 0;
  const dy = point.y < rect.top ? rect.top - point.y : point.y > rect.bottom ? point.y - rect.bottom : 0;

  return Math.hypot(dx, dy);
}

function rectCenterX(rect: RectLike): number {
  return rect.left + (rect.right - rect.left) / 2;
}

function rectCenterY(rect: RectLike): number {
  return rect.top + (rect.bottom - rect.top) / 2;
}
