import type { CartItem } from '../types';
import { cartPegboardSpec, isPegboardPart } from './cartBoards';
import { buildPegboardPlan, type PegSpec } from './pegboardPlan';

export type DrawingRow = {
  item_index: number;
  production_index: number | null;
  quantity: number;
  spec: PegSpec;
};
export type PegboardPart = DrawingRow & { item: CartItem };
type DrawingFiles = { dwg_base64: string; pdf_base64: string };
export type PegboardUpload = DrawingRow & { confirmed: true } & (DrawingFiles | { drawing_index: number });
export type ReviewedOrder = { items: CartItem[]; drawings: PegboardUpload[] };

/** Retain original indices even for duplicate parts or nested furniture BOM rows. */
export function orderPegboards(cart: CartItem[]): PegboardPart[] {
  const rows: PegboardPart[] = [];
  cart.forEach((parent, item_index) => {
    const collect = (item: CartItem, production_index: number | null) => {
      if (!isPegboardPart(item)) return;
      const quantity = item.quantity * (production_index === null ? 1 : parent.quantity);
      rows.push({ item, item_index, production_index, quantity, spec: cartPegboardSpec(item) });
    };
    collect(parent, null);
    const parts = parent.config?.productionItems;
    if (Array.isArray(parts)) parts.forEach(collect);
  });
  return rows;
}

export function drawingKey({ item, spec, quantity }: PegboardPart) {
  const { colorId, surfaceProcess, anodizedFinish, marineSpecId, colorName, colorNames, surfaceProcessName, marineSpecName } = item.config || {};
  return JSON.stringify([spec, quantity, colorId, surfaceProcess, anodizedFinish, marineSpecId, colorName, colorNames, surfaceProcessName, marineSpecName]);
}

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Keep exact preview bytes local to a single review. Never put files into cart config. */
export async function generateDrawing({ spec, item, quantity }: PegboardPart) {
  const plan = buildPegboardPlan(spec);
  const [{ createPegboardDwg }, { createPegboardPdf }] = await Promise.all([
    import('./pegboardDwg'), import('./pegboardPdf'), document.fonts.ready,
  ]);
  const cfg = item.config || {};
  const finish = [cfg.colorNames?.cn || cfg.colorName, cfg.surfaceProcessName, cfg.marineSpecName].filter(Boolean).join(' · ');
  return {
    dwg: new Blob([new Uint8Array(createPegboardDwg(plan))], { type: 'image/vnd.dwg' }),
    pdf: createPegboardPdf(plan, { quantity, finish }),
  };
}

export async function prepareReviewedOrder(cart: CartItem[], rows: PegboardPart[],
  getFiles: (row: PegboardPart) => ReturnType<typeof generateDrawing>,
): Promise<ReviewedOrder> {
  const items = cart.slice();
  const drawings: PegboardUpload[] = [];
  const originals = new Map<string, number>();
  let bytes = 0;
  for (const row of rows) {
    const { item, item_index, production_index, spec, quantity } = row;
    const reviewed = { ...item, config: { ...item.config, pegMount: spec.mount } };
    if (production_index === null) items[item_index] = reviewed;
    else {
      if (items[item_index].config.productionItems === cart[item_index].config.productionItems) {
        const parent = items[item_index];
        items[item_index] = { ...parent, config: { ...parent.config, productionItems: parent.config.productionItems.slice() } };
      }
      items[item_index].config.productionItems[production_index] = reviewed;
    }
    const entry = { item_index, production_index, spec, quantity, confirmed: true as const };
    const key = drawingKey(row);
    const ref = originals.get(key);
    if (ref !== undefined) {
      drawings.push({ ...entry, drawing_index: ref });
      continue;
    }
    const { dwg, pdf } = await getFiles(row);
    bytes += dwg.size + pdf.size;
    if (bytes > 25 * 1024 * 1024) throw new RangeError('drawing_limit');
    originals.set(key, drawings.length);
    drawings.push({ ...entry, dwg_base64: await base64(dwg), pdf_base64: await base64(pdf) });
  }
  return { items, drawings };
}
