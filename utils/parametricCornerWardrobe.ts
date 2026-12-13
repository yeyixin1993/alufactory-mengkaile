import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import {
  buildOpenWardrobeFrame, getWardrobeColumnLimit, getWardrobeStorageLayerLimit, MAX_FURNITURE_PROFILE_MM,
  WARDROBE_MIN_STORAGE_CLEARANCE_MM,
  type ParametricSceneItem, type ParametricTemplatePayload, type WardrobeFrameOption,
} from './parametricFurniture';
import { buildShelfAssembly, detectShelfFrames } from './designerShelves';

export interface CornerWardrobeOptions {
  length: number;
  depth: number;
  height: number;
  mainDepth: number;
  returnDepth: number;
  mainColumns: number;
  returnColumns: number;
  side: 'left' | 'right';
  frame: WardrobeFrameOption;
  shelfTops: number[];
}

export function evenlySpacedShelfTops(height: number, count: number, frame: WardrobeFrameOption) {
  const base = frame === '3030' ? 30 : 20;
  return Array.from({ length: count }, (_, i) => Math.round(base + (height - base) * (i + 1) / (count + 1)));
}

export const CORNER_DEFAULTS: CornerWardrobeOptions = {
  length: 1540, depth: 1500, height: 2280, mainDepth: 440, returnDepth: 500,
  mainColumns: 1, returnColumns: 1, side: 'right', frame: '2020',
  shelfTops: evenlySpacedShelfTops(2280, 3, '2020'),
};

// Independent modules must not be treated as one joint by the 1.5 mm snap tolerance.
export const CORNER_SEAM_MM = 2;
export const CORNER_MIN_DEPTH_MM = 180;
export const cornerReturnLength = (options: CornerWardrobeOptions) =>
  options.depth - options.mainDepth - CORNER_SEAM_MM;

export type CornerIssue = 'dimensions' | 'return' | 'columns' | 'levels' | 'board_size' | 'frame';
export type CornerPlan = { payload: ParametricTemplatePayload; error?: never } | { error: CornerIssue; payload?: never };

type Triplet = [number, number, number];

// Keep local machining faces and distances unchanged. Rotate the entire return
// in world space before the designer resolves the actual bracket and screw seats.
function moduleFrame(options: CornerWardrobeOptions, isReturn: boolean): ParametricSceneItem[] {
  const length = isReturn ? cornerReturnLength(options) : options.length;
  const depth = isReturn ? options.returnDepth : options.mainDepth;
  const columns = isReturn ? options.returnColumns : options.mainColumns;
  const items = buildOpenWardrobeFrame(length, depth, options.height, columns, options.frame, options.shelfTops);
  const moduleId = isReturn ? 'return' : 'main';
  const namespace = (id: string) => id + '-' + moduleId;
  const side = options.side === 'right' ? 1 : -1;
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -side * Math.PI / 2);
  return items.map(item => {
    const [x, y, z] = item.position;
    const position: Triplet = isReturn
      ? [side * ((options.length - depth) / 2 - z), y, (options.depth - length) / 2 + side * x]
      : [x, y, z - (options.depth - depth) / 2];
    const worldAngles = new Euler().setFromQuaternion(new Quaternion()
      .setFromEuler(new Euler(...item.rotation.map(MathUtils.degToRad) as Triplet)).premultiply(rotation));
    const attachedProfileIds = item.attachedProfileIds?.map(namespace);
    const frontRail = item.kind === 'profile' && item.rotation[1] === 0 && item.rotation[2] === 0 && z > 0;
    return {
      ...item, id: namespace(item.id), position,
      // Record the actual flush front before rotating the return. The existing
      // setback field survives JSON, the cart and production workbook imports.
      ...(frontRail ? { wardrobeFrontSetbackMm: 0 } : {}),
      rotation: isReturn ? [worldAngles.x, worldAngles.y, worldAngles.z].map(r => Math.round(MathUtils.radToDeg(r))) as Triplet : item.rotation,
      holes: item.holes?.map(hole => ({ ...hole, id: namespace(hole.id) })),
      attachedProfileIds, attachmentKey: attachedProfileIds?.slice().sort().join(':JOINT:'),
      remark: (isReturn ? 'L型八百库·转角柜' : 'L型八百库·主柜') + (item.remark ? '｜' + item.remark : ''),
    };
  });
}

export function planCornerWardrobe(options: CornerWardrobeOptions): CornerPlan {
  const { length, depth, height, mainDepth, returnDepth, mainColumns, returnColumns, frame, shelfTops } = options;
  const returnLength = cornerReturnLength(options);
  if (![length, depth, height, mainDepth, returnDepth].every(n => Number.isInteger(n)
    && n >= CORNER_MIN_DEPTH_MM && n <= MAX_FURNITURE_PROFILE_MM)) return { error: 'dimensions' };
  if (returnLength < CORNER_MIN_DEPTH_MM || length - returnDepth < CORNER_MIN_DEPTH_MM) return { error: 'return' };
  if (!Number.isInteger(mainColumns) || !Number.isInteger(returnColumns) || mainColumns < 1 || returnColumns < 1
    || mainColumns > getWardrobeColumnLimit(length, frame) || returnColumns > getWardrobeColumnLimit(returnLength, frame)) return { error: 'columns' };
  const size = frame === '3030' ? 30 : 20;
  const thickness = frame === '3030' ? 18 : 12;
  const tops = [size, ...shelfTops, height];
  if (shelfTops.length > getWardrobeStorageLayerLimit(height)
    || tops.some((top, i) => !Number.isInteger(top) || (i > 0 && top - tops[i - 1] < WARDROBE_MIN_STORAGE_CLEARANCE_MM))) return { error: 'levels' };

  const items: ParametricSceneItem[] = [];
  let serial = 0;
  for (const isReturn of [false, true]) {
    const profiles = moduleFrame(options, isReturn);
    const frames = detectShelfFrames(profiles);
    const expected = isReturn ? returnColumns : mainColumns;
    if (frames.length !== expected * tops.length
      || tops.some(y => frames.filter(f => f.topY === y).length !== expected)) return { error: 'frame' };
    items.push(...profiles);
    for (const bay of frames) {
      const assembly = buildShelfAssembly(bay, { mode: 'inset', thickness, id: () => 'wardrobe-l-shelf-' + ++serial });
      if (assembly.error) return { error: assembly.error === 'board_size' ? 'board_size' : 'frame' };
      items.push(...assembly.items as ParametricSceneItem[]);
    }
  }
  const summary = {
    layout: 'corner', returnSide: options.side, mainDepthMm: mainDepth, returnDepthMm: returnDepth,
    returnLengthMm: returnLength, jointGapMm: CORNER_SEAM_MM, lengthMm: length, widthMm: depth, heightMm: height,
    mainColumns, returnColumns, columns: mainColumns + returnColumns, storageLayers: shelfTops.length,
    shelfTopsMm: shelfTops.join(', '), bottomBoard: 1, panelThicknessMm: thickness,
    frameOption: frame, edgeOption: frame === '2047_2020' ? 'sealed' : 'open', baseOption: 'none',
    profileCount: items.filter(item => item.kind === 'profile').length,
    shelfBoardCount: items.filter(item => item.kind === 'marine_board').length,
    boardShelfSupportCount: items.filter(item => item.kind === 'shelf_support').length,
  };
  const payload: ParametricTemplatePayload = {
    schemaVersion: 1, source: 'wardrobe', createdAt: new Date().toISOString(), summary, items,
    finishedFurniture: { category: 'finished_furniture', source: 'wardrobe', productId: 'p8', pricingModel: 'component_total', parameters: summary },
  };
  return { payload };
}
