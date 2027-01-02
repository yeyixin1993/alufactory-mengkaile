import type { LightCustomConfig } from './lightCustomPresets';
import { WARDROBE_MAX_STORAGE_LAYERS } from './parametricFurniture';

/** Only store changes to the preset, indexed by the column's position from the left. */
export interface LightColumnOptions {
  door?: boolean;
  drawers?: number;
  rod?: boolean;
  layers?: number;
}
export type LightColumnMap = Record<string, LightColumnOptions>;
export interface LightColumn {
  key: string;
  column: number;
  left: number;
  right: number;
  bottom: number;
  top: number;
  depth: number;
  postWidth: number;
  clearBottom: number;
  clearTop: number;
  drawerTop: number;
  rodBottom: number;
  drawers: number;
  layers: number;
  rod: boolean;
  door: boolean;
}

export function readLightColumns(
  raw: unknown,
  columns: number,
  maxLayers = WARDROBE_MAX_STORAGE_LAYERS,
  allowDrawers = true,
): LightColumnMap | undefined {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { return undefined; }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const result: LightColumnMap = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= columns || !value || typeof value !== 'object') continue;
    const clean: LightColumnOptions = {};
    if (typeof value.door === 'boolean') clean.door = value.door;
    if (value.rod === true) clean.rod = true;
    if (allowDrawers && Number.isInteger(value.drawers) && value.drawers >= 0) clean.drawers = Math.min(4, value.drawers);
    if (Number.isInteger(value.layers) && value.layers >= 0) clean.layers = Math.min(maxLayers, value.layers);
    if (Object.keys(clean).length) result[key] = clean;
  }
  return Object.keys(result).length ? result : undefined;
}

export function lightColumnDoor(config: LightCustomConfig, column: number) {
  return config.columnOptions?.[column]?.door ?? !!config.withDoors;
}

export function defaultLightColumnDrawers(config: LightCustomConfig) {
  return config.presetId === 'inset-drawer-sample' ? 1 : 0;
}

/** Reserve the door depth once across the frame, until the last overlay door is removed. */
export function lightHasDoors(config: LightCustomConfig) {
  if (!config.columnOptions || config.kind !== 'wardrobe') return !!config.withDoors;
  const options = Object.entries(config.columnOptions).filter(([key]) => Number(key) < config.columns);
  return options.some(([, o]) => o.door) ||
    (!!config.withDoors && options.filter(([, o]) => o.door === false).length < config.columns);
}

export function lightColumnLayers(config: LightCustomConfig) {
  if (config.kind !== 'wardrobe' || !config.columnOptions) return;
  const counts = Array.from({ length: config.columns }, (_, i) => config.columnOptions?.[i]?.layers ?? config.layers);
  return counts.some(n => n !== config.layers) ? counts : undefined;
}

type Member = { kind: string; position: number[]; rotation: number[]; length?: number };

/** Resolve front openings from real post and rail positions. The bottom and top
 * spaces belong to the same column even when adjacent shelves are staggered. */
export function lightColumnsFromFrame(config: LightCustomConfig, items: readonly Member[]): LightColumn[] {
  if (config.kind !== 'wardrobe') return [];
  const profiles = items.filter(p => p.kind === 'profile' && p.position[2] > 0);
  const posts = profiles.filter(p => Math.abs(p.rotation[2]) === 90).sort((a, b) => a.position[0] - b.position[0]);
  if (posts.length !== config.columns + 1) return [];
  const postWidth = config.frameOption === '3030' ? 30 : 20;
  const half = postWidth / 2;
  const rails = profiles.filter(p => !p.rotation[2] && !p.rotation[1]);
  const front = Math.max(...rails.map(p => p.position[2]));
  const overlay = config.shelfOverlayMode === 'full' ? (postWidth === 30 ? 18 : 12) : 0;
  const columns: LightColumn[] = [];
  for (let column = 0; column < config.columns; column++) {
    const left = posts[column].position[0], right = posts[column + 1].position[0];
    const levels = rails.filter(p => front - p.position[2] <= 30.01 &&
      p.position[0] - p.length! / 2 <= left + half + 0.05 &&
      p.position[0] + p.length! / 2 >= right - half - 0.05).map(p => p.position[1]).sort((a, b) => a - b);
    const option = config.columnOptions?.[column];
    const layers = option?.layers ?? config.layers;
    if (levels.length !== layers + 2) return [];
    const bottom = levels[0], top = levels[layers + 1];
    columns.push({
      key: String(column), column, left, right, bottom, top, depth: (front + half) * 2, postWidth,
      clearBottom: bottom + half + overlay, clearTop: top - half,
      drawerTop: levels[1] - half, rodBottom: levels[layers] + half + overlay,
      layers,
      drawers: config.presetId === 'open-rack' ? 0 : (option?.drawers ?? defaultLightColumnDrawers(config)),
      rod: !!option?.rod,
      door: lightColumnDoor(config, column),
    });
  }
  return columns;
}
