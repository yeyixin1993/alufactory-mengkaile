import {
  LightEuler as Euler,
  LightMathUtils as MathUtils,
  LightVector3 as Vector3,
} from './lightMath3d';
import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';
import type { DIYSceneItem } from './stoolDesignerEngine';

type PanelGrid = { columns: number; rows: number };
export type PanelCut = PanelGrid & {
  index: number; width: number; height: number; dx: number; dy: number;
};
export type PanelSplit = PanelGrid & {
  cuts: PanelCut[];
  sizes: { width: number; height: number; quantity: number }[];
};

const { maxWidthMm: longEdge, maxHeightMm: shortEdge } = BOARD_PRODUCT_RULES.marineBoard;
export const withinMarineSheet = (w: number, h: number) => Math.max(w, h) <= longEdge && Math.min(w, h) <= shortEdge;

/** Round cumulative cut lines, so odd millimetres never leave a gap or overlap. */
export function panelCut(w: number, h: number, { columns, rows }: PanelGrid, index: number): PanelCut {
  const x = index % columns, z = Math.floor(index / columns);
  const left = Math.round(w * x / columns), right = Math.round(w * (x + 1) / columns);
  const back = Math.round(h * z / rows), front = Math.round(h * (z + 1) / rows);
  const width = right - left, height = front - back;
  return { columns, rows, index, width, height, dx: (left + right - w) / 2, dy: (back + front - h) / 2 };
}

/** Try both stock orientations. Prefer one cut direction and then continuous height on ties. */
export function planMarineSplit(width: number, height: number): PanelSplit | undefined {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) || withinMarineSheet(width, height)) return;
  const grid = [[shortEdge, longEdge], [longEdge, shortEdge]]
    .map(([w, h]) => ({ columns: Math.ceil(width / w), rows: Math.ceil(height / h) }))
    .sort((a, b) => a.columns * a.rows - b.columns * b.rows
      || Math.min(a.columns, a.rows) - Math.min(b.columns, b.rows) || a.rows - b.rows)[0];
  // A malformed file or an exponent typed into a dimension must not allocate an unbounded scene.
  if (grid.columns * grid.rows > 1000) return;
  const counts = new Map<string, PanelSplit['sizes'][number]>();
  const cuts = Array.from({ length: grid.columns * grid.rows }, (_, index) => {
    const cut = panelCut(width, height, grid, index);
    const key = `${cut.width}x${cut.height}`;
    const size = counts.get(key) || { width: cut.width, height: cut.height, quantity: 0 };
    size.quantity++;
    counts.set(key, size);
    return cut;
  });
  return { ...grid, cuts, sizes: [...counts.values()] };
}

// A loose board uses its own local XY axes. Preserve its finish, machining, quantity and remarks.
export function splitLoosePanel<T extends DIYSceneItem>(item: T, split: PanelSplit, id: () => string): T[] {
  const rotation = new Euler(...item.rotation.map(MathUtils.degToRad) as [number, number, number]);
  return split.cuts.map(({ index, width, height, dx, dy }) => {
    const offset = new Vector3(dx, dy, 0).applyEuler(rotation);
    const position = offset.add(new Vector3(...item.position)).toArray().map(v => Number(v.toFixed(8))) as [number, number, number];
    return { ...item, id: index ? id() : item.id, width, height, position };
  });
}
