import { buildFittedPanelSolidCells, type FittedPanelSolidCell } from './fittedPanelPlanner';
import type { Language } from '../types';

/**
 * Native rectangular through-cut in a board's unrotated local XY plane.
 * xMm/yMm are measured from its left/bottom edges (0,0); widthMm/heightMm
 * extend toward local +X/+Y through the entire recorded board thickness.
 * Rotation and position are applied to the resulting solid, never to these
 * cut dimensions. These are design geometry, not toolpath or cutter approval.
 */
export interface BoardCutoutMm {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  sourceId: string;
  reason: string;
  /** Captured geometry, not an approval token; any later edit invalidates the cut. */
  sourceGeometryKey: string;
  boardGeometryKey: string;
}

export interface BoardCutoutSceneItem {
  id: string;
  kind: string;
  position: readonly number[];
  rotation: readonly number[];
  width?: number;
  height?: number;
  thickness?: number;
  length?: number;
  variantId?: string;
  quantity?: number;
  lockedPosition?: boolean;
  boardCutouts?: unknown;
}

const geometryNumbers = (values: readonly number[]) => values.map((value) => round(value));
export const boardCutoutBoardGeometryKey = (board: BoardCutoutSceneItem) => JSON.stringify([
  board.kind, geometryNumbers(board.position), geometryNumbers(board.rotation),
  round(board.width || 0), round(board.height || 0), round(board.thickness || 0), round(board.quantity || 1),
]);
export const boardCutoutSourceGeometryKey = (source: BoardCutoutSceneItem) => JSON.stringify([
  source.kind, source.variantId || '', geometryNumbers(source.position),
  geometryNumbers(source.rotation), round(source.length || 0), round(source.quantity || 1),
]);

export const inspectBoardCutoutDependencies = (
  board: BoardCutoutSceneItem,
  scene: readonly BoardCutoutSceneItem[],
): { valid: boolean; issues: string[] } => {
  if (!hasBoardCutouts(board)) return { valid: true, issues: [] };
  const cutouts = readBoardCutouts(board.boardCutouts, board.width || 0, board.height || 0);
  if (!cutouts) return { valid: false, issues: [`板件 ${board.id} 的切口记录无效，旧切口不得显示为实体。`] };
  const issues: string[] = [];
  const currentBoardKey = boardCutoutBoardGeometryKey(board);
  cutouts.forEach((cutout) => {
    if (cutout.boardGeometryKey !== currentBoardKey) {
      issues.push(`板件 ${board.id} 的位置、旋转或尺寸已变化，切口需重新生成。`);
    }
    const source = scene.find((item) => item.id === cutout.sourceId && item.kind === 'profile');
    if (!source) {
      issues.push(`板件 ${board.id} 的切口来源立柱 ${cutout.sourceId} 已不存在，切口需重新生成。`);
    } else if (cutout.sourceGeometryKey !== boardCutoutSourceGeometryKey(source)) {
      issues.push(`板件 ${board.id} 的切口来源立柱 ${cutout.sourceId} 已变更，切口需重新生成。`);
    }
  });
  return { valid: issues.length === 0, issues: [...new Set(issues)] };
};

/** Ordinary editing may remove a board, but cannot silently reshape/unlock it. */
export const isProtectedBoardCutoutMutation = (
  before: readonly BoardCutoutSceneItem[],
  after: readonly BoardCutoutSceneItem[],
): boolean => before.some((board) => {
  if (!hasBoardCutouts(board) || !board.lockedPosition) return false;
  const candidate = after.find((item) => item.id === board.id);
  if (!candidate) return false;
  return !hasBoardCutouts(candidate)
    || boardCutoutBoardGeometryKey(candidate) !== boardCutoutBoardGeometryKey(board)
    || candidate.quantity !== board.quantity
    || candidate.lockedPosition !== board.lockedPosition
    || JSON.stringify(candidate.boardCutouts) !== JSON.stringify(board.boardCutouts);
}) || after.some((candidate) => hasBoardCutouts(candidate)
  && !before.some((item) => item.id === candidate.id)
  && before.some((board) => hasBoardCutouts(board)
    && JSON.stringify(board.boardCutouts) === JSON.stringify(candidate.boardCutouts)));

export const BOARD_CUTOUT_MANUFACTURING_HOLD = '异形板切口已作为真实板件几何保存，但最小余料、刀具半径、装配间隙与固定方式尚未实物校核；当前不能直接生成生产资料。';

const round = (value: number) => Number(value.toFixed(3));
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export const hasBoardCutouts = (item: unknown): boolean => Boolean(
  item && typeof item === 'object' && Object.prototype.hasOwnProperty.call(item, 'boardCutouts'),
);

/** Reject, rather than clip, edited/imported cuts outside the current stock. */
export const readBoardCutouts = (
  raw: unknown,
  widthMm: number,
  heightMm: number,
): BoardCutoutMm[] | null => {
  if (!finite(widthMm) || !finite(heightMm) || widthMm <= 0 || heightMm <= 0
    || !Array.isArray(raw) || raw.length < 1 || raw.length > 32) return null;
  const parsed: BoardCutoutMm[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const cutout = entry as Partial<BoardCutoutMm>;
    if (![cutout.xMm, cutout.yMm, cutout.widthMm, cutout.heightMm].every(finite)
      || cutout.xMm! < 0 || cutout.yMm! < 0
      || cutout.widthMm! < 0.1 || cutout.heightMm! < 0.1
      || cutout.xMm! + cutout.widthMm! > widthMm + 0.001
      || cutout.yMm! + cutout.heightMm! > heightMm + 0.001
      || typeof cutout.sourceId !== 'string' || !cutout.sourceId.trim()
      || typeof cutout.reason !== 'string' || !cutout.reason.trim()
      || typeof cutout.sourceGeometryKey !== 'string' || !cutout.sourceGeometryKey.trim()
      || typeof cutout.boardGeometryKey !== 'string' || !cutout.boardGeometryKey.trim()) return null;
    parsed.push({
      xMm: round(cutout.xMm!),
      yMm: round(cutout.yMm!),
      widthMm: round(cutout.widthMm!),
      heightMm: round(cutout.heightMm!),
      sourceId: cutout.sourceId.trim(),
      reason: cutout.reason.trim(),
      sourceGeometryKey: cutout.sourceGeometryKey,
      boardGeometryKey: cutout.boardGeometryKey,
    });
  }
  const solid = buildBoardSolidCells(widthMm, heightMm, parsed);
  return solid.cells.length && solid.componentCount === 1 ? parsed : null;
};

export const buildBoardSolidCells = (
  widthMm: number,
  heightMm: number,
  cutouts: readonly BoardCutoutMm[],
): { cells: FittedPanelSolidCell[]; componentCount: number; solidAreaRatio: number } => (
  buildFittedPanelSolidCells(widthMm, heightMm, cutouts.map((cutout) => ({
    ...cutout,
    sourceLabel: cutout.reason,
    sourceKind: 'profile',
    touchesEdge: cutout.xMm <= 0.001 || cutout.yMm <= 0.001
      || cutout.xMm + cutout.widthMm >= widthMm - 0.001
      || cutout.yMm + cutout.heightMm >= heightMm - 0.001,
  })))
);

/** Source IDs and world positions do not affect whether two blanks are machined alike. */
export function boardCutoutSignature(cuts?: BoardCutoutMm[]) {
  if (!Array.isArray(cuts)) return cuts === undefined ? null : 'invalid';
  return cuts.map(cut => [cut?.xMm, cut?.yMm, cut?.widthMm, cut?.heightMm]).sort();
}

export function boardCutoutNotes(cuts: BoardCutoutMm[], language: Language) {
  const positions = new Map<string, string[]>();
  for (const c of cuts) {
    if (!c || ![c.xMm, c.yMm, c.widthMm, c.heightMm].every(finite)) continue;
    const size = `${c.widthMm} × ${c.heightMm}`;
    if (!positions.has(size)) positions.set(size, []);
    positions.get(size)!.push(`(${c.xMm}, ${c.yMm})`);
  }
  const title = {
    cn: '贯穿切口（mm）｜宽 × 深，坐标从板面左后角向右、向前量至切口左后角。相接切口连通。',
    en: 'Through cutouts (mm) · Width × depth, offsets right and forward from the rear left of the board to the rear left of each cut. Join adjacent cuts.',
    jp: '貫通切欠き（mm）｜幅 × 奥行。板の左奥から切欠きの左奥まで右・手前方向の距離。隣接する切欠きはつなげます。',
  }[language];
  return [title, ...Array.from(positions, ([size, offsets]) => `${size}　${offsets.join(' ')}`)];
}

type Point = [number, number];

/**
 * Trace the same through-cuts for Three.js, order diagrams and STEP.
 * A notch touching the stock edge must be part of the outer contour. A
 * hole loop touching the outline would make an invalid extrusion in CAD.
 * Coordinates are relative to the board centre, with local +Y forward.
 */
export function boardCutoutContours(width: number, height: number, raw: unknown) {
  const cuts = readBoardCutouts(raw, width, height);
  if (!cuts) return null;
  const stations = (length: number, edges: number[]) =>
    [...new Set([0, length, ...edges.map(v => Math.min(length, round(v)))])].sort((a,b) => a-b);
  const xs = stations(width, cuts.flatMap(c => [c.xMm, c.xMm + c.widthMm]));
  const ys = stations(height, cuts.flatMap(c => [c.yMm, c.yMm + c.heightMm]));
  const points: Point[] = ys.flatMap(y => xs.map((x): Point => [round(x - width / 2), round(y - height / 2)]));
  const boundary = new Map<number, number>();
  const solid = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const x = (xs[i] + xs[i+1]) / 2, y = (ys[j] + ys[j+1]) / 2;
    return !cuts.some(c => x > c.xMm && x < c.xMm+c.widthMm && y > c.yMm && y < c.yMm+c.heightMm);
  };
  for (let j = 0; j < ys.length-1; j++) for (let i = 0; i < xs.length-1; i++) {
    if (!solid(i, j)) continue;
    const a = j * xs.length + i, b = a + xs.length;
    if (!solid(i, j-1)) boundary.set(a, a+1);
    if (!solid(i+1, j)) boundary.set(a+1, b+1);
    if (!solid(i, j+1)) boundary.set(b+1, b);
    if (!solid(i-1, j)) boundary.set(b, a);
  }
  // The first occupied row starts on the outside. All remaining loops
  // enclose internal openings, as readBoardCutouts requires a single solid.
  const loops: Point[][] = [];
  while (boundary.size) {
    const start = boundary.keys().next().value!;
    let k = start;
    const loop: Point[] = [];
    do {
      const next = boundary.get(k);
      if (next === undefined) return null;
      loop.push(points[k]);
      boundary.delete(k);
      k = next;
    } while (k !== start);
    loops.push(loop.filter(([x], idx) => {
      const prev = loop[(idx+loop.length-1)%loop.length], next = loop[(idx+1)%loop.length];
      return (prev[0] === x) !== (next[0] === x);
    }));
  }
  const [outline, ...cutouts] = loops;
  return { outline, cutouts };
}
