import { DISPLAY_RACK_COMPONENT_CATALOG } from '../data/displayRackComponentCatalog';
import { MARINE_BOARD_MAX_WIDTH_MM } from '../data/boardPricing';
import { lightColumnLayers, type LightColumn } from './lightCustomColumns';
import type { LightCustomConfig } from './lightCustomPresets';
import {
  appendDrawerBoxes, BOTTOM_DRAWER_CLEARANCE_MM, CABINET_DOOR_DEPTH_MM, CABINET_DOOR_FACE_GAP_MM, DRAWER_MIN_PITCH_MM,
  planDrawerCompartment, selectDrawerSlideOption, wardrobe20Bracket,
  type ParametricSceneItem, type ParametricTemplatePayload,
} from './parametricFurniture';

const minSlide = Math.min(...DISPLAY_RACK_COMPONENT_CATALOG.DRAWER_SLIDE_PAIR.lengthOptions.map(o => o.lengthMm));
const rodSpace = 230;
const bracketSpace = 32;
const frontSetback = (bay: LightColumn, config: LightCustomConfig) =>
  !bay.layers && bay.door && config.doorOverlay === 'inset' ? CABINET_DOOR_DEPTH_MM + CABINET_DOOR_FACE_GAP_MM : 0;

/** The same clearance checks drive the editor and template generation. */
export function maxLightColumnDrawers(bay: LightColumn, config: LightCustomConfig) {
  // 160 mm face with 3 mm gaps, and a stock slide (no cut-down slides).
  const frontWidth = Math.floor(bay.right - bay.left - bay.postWidth + 0.001) - 6;
  if (frontWidth < 160 || frontWidth > MARINE_BOARD_MAX_WIDTH_MM || bay.depth - frontSetback(bay, config) < minSlide + 70) return 0;
  const available = bay.drawerTop - bay.clearBottom - 2 * bracketSpace - (bay.rod && !bay.layers ? rodSpace : 0);
  return Math.max(0, Math.min(4, Math.floor(available / DRAWER_MIN_PITCH_MM)));
}

export function canFitLightColumnRod(bay: LightColumn) {
  const drawerSpace = !bay.layers && bay.drawers ? 2 * bracketSpace + DRAWER_MIN_PITCH_MM * bay.drawers : 0;
  return bay.clearTop - bay.rodBottom >= rodSpace + drawerSpace && bay.right - bay.left - bay.postWidth >= 100;
}

/** Remove only replaced boxes. Defer shared bottom carriers until drawer
 * counts on both sides of each post are known. Keep the original boxes and
 * slides of untouched bays, including their IDs, cuts and prices. */
function removeReplacedDrawers(payload: ParametricTemplatePayload, replaced: LightColumn[]) {
  const carriers: ParametricSceneItem[] = [];
  const retained: ParametricSceneItem[] = [];
  if (!replaced.length) return { carriers, retained };
  const originalSlides = payload.items.filter(i => i.shelfSupportType === 'drawer_slide_pair');
  const owns = (item: ParametricSceneItem, c: LightColumn) =>
    item.position[0] > c.left && item.position[0] < c.right && item.position[1] > c.bottom && item.position[1] < c.top;
  payload.items = payload.items.filter(item => {
    if (item.id.includes('-drawer-') && replaced.some(c => owns(item, c))) return false;
    if (item.shelfSupportType === 'drawer_slide_pair') retained.push(item);
    if (item.kind !== 'profile' || item.rotation[1] !== 90 || item.rotation[2] !== 0 ||
      !originalSlides.some(i => i.position[1] === item.position[1])) return true;
    carriers.push(item);
    return false;
  });
  return { carriers, retained };
}

/** Called before surface selection and before the 3030 connection solver.
 * Its wardrobe-3030- profiles automatically receive the checked No.1 seats.
 * The 20-series path specifies each attached pair explicitly instead. */
export function applyLightCustomFittings(payload: ParametricTemplatePayload, config: LightCustomConfig, columns: LightColumn[]) {
  if (!config.columnOptions || config.kind !== 'wardrobe') return;
  const independentLevels = !!lightColumnLayers(config);
  const edited = columns.filter(c => config.columnOptions?.[c.key]?.drawers !== undefined ||
    (c.drawers > 0 && (independentLevels || frontSetback(c, config) || (!c.layers && c.rod))));
  if (!edited.length && !columns.some(c => c.rod)) return;
  const { carriers, retained } = removeReplacedDrawers(payload, edited);
  const items = payload.items;
  const series = config.frameOption === '3030' ? '3030' : '2020';
  const postDepth = config.frameOption === '2047_2020' ? 47 : config.frameOption === '2040_2020' ? 40 : columns[0].postWidth;
  const posts = items.filter(i => i.kind === 'profile' && i.rotation[2] === 90);
  const rails = items.filter(i => i.kind === 'profile' && i.rotation[1] === 90 && !i.rotation[2]);
  const idPrefix = `wardrobe-${series}-bay-`;
  let index = 0;
  const id = (part: string) => idPrefix + part + '-' + ++index;
  const addMember = (part: string, x: number, y: number, length: number, joints: ParametricSceneItem[], remark: string) => {
    const rail: ParametricSceneItem = {
      id: id(part), kind: 'profile', name: series, variantId: series, quantity: 1, colorId: 'natural',
      position: [x, y, 0], rotation: [0, part === 'rod' ? 0 : 90, 0], length, holes: [],
      cabinetFrameLevel: 'storage', remark,
    };
    items.push(rail);
    if (series === '2020') {
      for (const other of joints) items.push(wardrobe20Bracket(id('connector'), rail, other, remark + ' · 1号角码'));
    }
    return rail;
  };

  // Slide holes can move up/down within the face. Where adjacent columns use
  // different counts, avoid duplicate or overlapping depth rails and leave
  // one bracket leg between consecutive stations.
  const stations = (bay: LightColumn) => rails.filter(r => Math.abs(r.position[0] - bay.left) < 0.01
    || Math.abs(r.position[0] - bay.right) < 0.01).map(r => r.position[1]);
  const findSeat = (existing: number[], bay: LightColumn, target: number, tolerance: number) => {
    const canSeat = (y: number) => existing.every(h => h === y || Math.abs(h - y) >= bay.postWidth + 30);
    if (canSeat(target)) return target;
    // Join an existing station where possible before creating a new one.
    let y = existing.filter(h => Math.abs(h - target) <= tolerance && canSeat(h))
      .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0] ?? target;
    for (let offset = 1; !canSeat(y); ++offset) {
      if (offset > tolerance) return undefined;
      y = canSeat(target - offset) ? target - offset : target + offset;
    }
    return y;
  };
  const support = (bay: LightColumn, y: number, label: string, reuseOriginal = false) =>
    [bay.left, bay.right].map(x => {
      const existing = rails.find(r => Math.abs(r.position[0] - x) < 0.01 && r.position[1] === y);
      if (existing) return existing;
      const original = reuseOriginal && carriers.find(r => Math.abs(r.position[0] - x) < 0.01 && r.position[1] === y);
      if (original) {
        items.push(original);
        rails.push(original);
        return original;
      }
      const ends = posts.filter(p => Math.abs(p.position[0] - x) < 0.01);
      if (ends.length !== 2) throw new Error(`${label}缺少承载梁立柱`);
      const rail = addMember('carrier', x, y, bay.depth - 2 * postDepth, ends, label + '承载深度梁');
      rails.push(rail);
      return rail;
    });

  // Fit the least flexible drawer stacks first. Do not move a box or change
  // any finished cabinet dimension to make an invalid combination fit.
  const seatError = (label: string) => new Error(`${label}与相邻列的承载梁过近，请减少抽屉数或增加层间距`);
  for (const bay of edited.sort((a, b) => b.drawers - a.drawers)) {
    const location = `第${bay.column + 1}列`;
    if (bay.rod && !canFitLightColumnRod(bay)) throw new Error(location + '挂衣杆空间不足，请减少抽屉或调整层板数');
    if (!bay.drawers) continue;
    const front = frontSetback(bay, config);
    const { slideCatalog, slideOption, slideLength } = selectDrawerSlideOption(bay.depth - front);
    // Staggered frames have no factory drawer row. Recreate unchanged bays
    // with the original cuts, even if a neighbouring column has fewer shelves.
    const standard = bay.layers === config.layers && config.columnOptions?.[bay.key]?.drawers === undefined &&
      !front && (bay.layers > 0 || !bay.rod);
    if (!standard && bay.drawers > maxLightColumnDrawers(bay, config)) throw new Error(location + '抽屉净空不足，请减少抽屉或调整层板数');
    const lift = bay.bottom - bay.postWidth / 2;
    const originalFirstShelf = 20 + (bay.top - bay.bottom - 20) / (bay.layers + 1);
    const firstShelf = bay.drawerTop + bay.postWidth / 2 - lift;
    const factoryTop = series === '2020' && Math.abs(firstShelf - originalFirstShelf) <= 0.5 ? originalFirstShelf : firstShelf;
    const inset = BOTTOM_DRAWER_CLEARANCE_MM;
    const bottom = standard ? lift + inset : bay.clearBottom + bracketSpace;
    const top = standard ? lift + factoryTop - inset
      : Math.min(bay.drawerTop - bracketSpace - (bay.rod && !bay.layers ? rodSpace : 0), bottom + bay.drawers * 320);
    // Prefer equal faces filling the requested space. If e.g. three drawers
    // abut a four-drawer stack, also try its first three mounting levels.
    let layout: ReturnType<typeof planDrawerCompartment> | undefined;
    const maxLevels = standard ? bay.drawers : Math.floor((top - bottom) / DRAWER_MIN_PITCH_MM);
    for (let levels = bay.drawers; levels <= maxLevels; levels++) {
      const trial = planDrawerCompartment(bottom, top, levels);
      const tolerance = Math.floor((trial.drawerFaceHeight - slideCatalog.railHeightMm) / 2);
      const existing = stations(bay);
      const drawerRailYs: number[] = [];
      for (const target of trial.drawerRailYs.slice(0, bay.drawers)) {
        const y = findSeat(existing, bay, target, tolerance);
        if (y === undefined) break;
        drawerRailYs.push(y);
        existing.push(y);
      }
      if (drawerRailYs.length === bay.drawers) {
        layout = { drawerRailYs, drawerCenterYs: trial.drawerCenterYs.slice(0, bay.drawers), drawerFaceHeight: trial.drawerFaceHeight };
        break;
      }
    }
    if (!layout) throw seatError(location + '抽屉');
    layout.drawerRailYs.forEach(y => support(bay, y, location + '抽屉'));
    appendDrawerBoxes({
      items, id, boundaryXs: [bay.left, bay.right], depthMm: bay.depth, ...layout, slideLength,
      slideUnitPriceCny: slideOption.unitPriceCny, railHeightMm: slideCatalog.railHeightMm,
      accessoryProfileSize: series, namePrefix: standard ? '开放架底部' : '底部', columnOffset: bay.column,
      fittedBay: standard ? undefined : { postWidth: bay.postWidth, frontSetback: front },
    });
  }
  for (const bay of columns.filter(c => c.rod)) {
    const label = `第${bay.column + 1}列挂衣杆`;
    if (!canFitLightColumnRod(bay)) throw new Error(label + '空间不足，请减少层板或抽屉');
    const y = findSeat(stations(bay), bay, bay.clearTop - 110, 45);
    if (y === undefined) throw seatError(label);
    const pair = support(bay, y, label);
    addMember('rod', (bay.left + bay.right) / 2, y, bay.right - bay.left - bay.postWidth, pair, label);
  }
  for (const slide of retained) {
    const [x, center] = slide.position;
    const bay = columns.find(c => x > c.left && x < c.right)!;
    const face = items.find(i => i.id.includes('-drawer-front-') && i.position[0] === x && i.position[1] === center);
    const tolerance = Math.floor(((face?.height || 0) - slide.height!) / 2);
    const y = findSeat(stations(bay), bay, center, tolerance);
    if (y === undefined) throw seatError('底部抽屉');
    slide.position[1] = y;
    support(bay, y, '底部抽屉', true);
  }
  payload.summary.profileCount = items.filter(i => i.kind === 'profile').length;
  if (series === '2020') payload.summary.connectorCount = items.filter(i => i.kind === 'connector').length;
  payload.summary.drawerCount = items.filter(i => i.shelfSupportType === 'drawer_slide_pair').length;
  payload.summary.rodCount = columns.filter(c => c.rod).length;
}
