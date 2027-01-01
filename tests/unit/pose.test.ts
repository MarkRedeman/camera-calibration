import { describe, expect, test } from '@rstest/core';
import { coverageCounts, meanCornerDistance, summarizePoses } from '@/features/capture/pose';
import { makeImage, quadCorners } from './helpers';
import type { CheckerboardSpec } from '@/features/targets/target';

const SPEC: CheckerboardSpec = { kind: 'checkerboard', innerCols: 8, innerRows: 5, squareSizeMm: 20 };

function poseImage(
  id: string,
  quad: { tl: [number, number]; tr: [number, number]; bl: [number, number]; br: [number, number] },
  width = 1600,
  height = 1200,
) {
  const corners = quadCorners(SPEC.innerCols, SPEC.innerRows, quad.tl, quad.tr, quad.bl, quad.br);
  return makeImage({
    id,
    workingWidth: width,
    workingHeight: height,
    detection: { corners, cornerCount: SPEC.innerCols * SPEC.innerRows },
  });
}

function centered(width: number, height: number, cx = 800, cy = 600) {
  return {
    tl: [cx - width / 2, cy - height / 2] as [number, number],
    tr: [cx + width / 2, cy - height / 2] as [number, number],
    bl: [cx - width / 2, cy + height / 2] as [number, number],
    br: [cx + width / 2, cy + height / 2] as [number, number],
  };
}

describe('capture coverage and poses', () => {
  test('coverage counts board centres in a 3 x 3 frame grid', () => {
    const centre = poseImage('centre', centered(400, 250));
    const topLeft = poseImage('tl', centered(320, 200, 300, 240));
    const bottomRight = poseImage('br', centered(320, 200, 1300, 960));
    const cells = coverageCounts([centre, centre, topLeft, bottomRight]);
    expect(cells[4]?.count).toBe(2);
    expect(cells[0]?.count).toBe(1);
    expect(cells[8]?.count).toBe(1);
    expect(cells.reduce((sum, cell) => sum + cell.count, 0)).toBe(4);
  });

  test('frontal centered views are recognised as frontal', () => {
    const summary = summarizePoses([poseImage('front', centered(400, 250))], SPEC);
    expect(summary.frontal).toBe(1);
    expect(summary.tiltedLeft + summary.tiltedRight + summary.tiltedUp + summary.tiltedDown).toBe(0);
  });

  test('left/right and up/down tilts are detected from trapezoids', () => {
    const tiltedLeft = poseImage('left', {
      tl: [500, 450], tr: [1100, 450], bl: [600, 750], br: [1000, 750],
    });
    const tiltedRight = poseImage('right', {
      tl: [600, 450], tr: [1000, 450], bl: [500, 750], br: [1100, 750],
    });
    // The proxy uses left-vs-right edge height: left taller = up, right taller = down.
    const tiltedUp = poseImage('up', {
      tl: [500, 430], tr: [1100, 500], bl: [500, 720], br: [1100, 760],
    });
    const tiltedDown = poseImage('down', {
      tl: [500, 430], tr: [1100, 430], bl: [500, 760], br: [1100, 800],
    });
    expect(summarizePoses([tiltedLeft], SPEC).tiltedLeft).toBe(1);
    expect(summarizePoses([tiltedRight], SPEC).tiltedRight).toBe(1);
    expect(summarizePoses([tiltedUp], SPEC).tiltedUp).toBe(1);
    expect(summarizePoses([tiltedDown], SPEC).tiltedDown).toBe(1);
  });

  test('rotation, close-up and distant shots are measured', () => {
    const rotated = poseImage('rot', {
      tl: [590, 330], tr: [1045, 450], bl: [420, 885], br: [875, 1005],
    });
    const close = poseImage('close', centered(900, 520));
    const far = poseImage('far', centered(300, 180));
    expect(summarizePoses([rotated], SPEC).rotated).toBe(1);
    expect(summarizePoses([close], SPEC).closeUp).toBe(1);
    expect(summarizePoses([far], SPEC).distant).toBe(1);
  });

  test('corner distance normalises frames before comparing', () => {
    const corners = [100, 100, 300, 100, 100, 200, 300, 200];
    expect(meanCornerDistance(corners, { width: 1600, height: 1200 }, corners, { width: 1600, height: 1200 })).toBe(0);
    const scaled = corners.map((v, index) => (index % 2 === 0 ? v * 0.5 : v * 0.5));
    expect(meanCornerDistance(corners, { width: 1600, height: 1200 }, scaled, { width: 800, height: 600 })).toBe(0);
    expect(meanCornerDistance(corners, { width: 1600, height: 1200 }, [110, 100, 310, 100, 110, 200, 310, 200], { width: 1600, height: 1200 })).toBe(10);
  });
});
