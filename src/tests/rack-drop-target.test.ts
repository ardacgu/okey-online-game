import { describe, expect, it } from 'vitest';
import { findNearestRackPosition, type RackRowGeometry } from '@/lib/rack-drop-target';

describe('rack drop target geometry', () => {
  it('selects the exact slot under the pointer', () => {
    expect(findNearestRackPosition({ x: 125, y: 25 }, createRows())).toEqual({ row: 0, index: 2 });
  });

  it('keeps top and bottom rows distinct', () => {
    expect(findNearestRackPosition({ x: 125, y: 25 }, createRows())).toEqual({ row: 0, index: 2 });
    expect(findNearestRackPosition({ x: 125, y: 95 }, createRows())).toEqual({ row: 1, index: 2 });
  });

  it('chooses the nearest useful slot between two slots', () => {
    expect(findNearestRackPosition({ x: 98, y: 25 }, createRows())).toEqual({ row: 0, index: 2 });
    expect(findNearestRackPosition({ x: 92, y: 25 }, createRows())).toEqual({ row: 0, index: 1 });
  });

  it('can target free slots in the second row through the same geometry', () => {
    expect(findNearestRackPosition({ x: 425, y: 95 }, createRows())).toEqual({ row: 1, index: 8 });
  });

  it('uses vertical proximity when the pointer sits between the two rack rows', () => {
    expect(findNearestRackPosition({ x: 425, y: 62 }, createRows())).toEqual({ row: 1, index: 8 });
    expect(findNearestRackPosition({ x: 425, y: 58 }, createRows())).toEqual({ row: 0, index: 8 });
  });

  it('returns null outside the rack tolerance', () => {
    expect(findNearestRackPosition({ x: 900, y: 300 }, createRows())).toBeNull();
  });
});

function createRows(): RackRowGeometry[] {
  return [0, 1].map((row) => {
    const top = row === 0 ? 0 : 70;
    const bottom = top + 50;

    return {
      row: row as 0 | 1,
      rect: { left: 0, right: 700, top, bottom },
      slots: Array.from({ length: 14 }, (_, index) => ({
        row: row as 0 | 1,
        index,
        rect: {
          left: index * 50,
          right: index * 50 + 40,
          top,
          bottom,
        },
      })),
    };
  });
}
