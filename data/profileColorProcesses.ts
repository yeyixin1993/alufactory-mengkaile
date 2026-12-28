import colorSeeds from '../alufactory-backend/app/profile_colors_seed.json';
import type { Language, ProfileFinish } from '../types';

export type SurfaceProcess = 'anodized' | 'water_based' | 'textured';
export type AnodizedFinish = 'matte' | 'gloss';
export type CutEnd = 'natural' | 'colored';
type Names = Record<Language, string>;
export interface SurfaceProcessDefinition { id: SurfaceProcess; name: Names; description: Names; allowedCutEnds: CutEnd[]; defaultCutEnd: CutEnd; maxLengthMm?: number; }
export interface SurfaceColor { id: string; name: Names; hex?: string; imageUrl?: string; active: boolean; allowedProcesses: SurfaceProcess[]; allowedCutEndsByProcess?: Partial<Record<SurfaceProcess, CutEnd[]>>; maxLengthMmByProcess?: Partial<Record<SurfaceProcess, number>>; anodizedFinishes?: AnodizedFinish[] | null; glossSurcharge?: number; mappingStatus: 'confirmed' | 'pending'; }
export interface ColorProcessCatalog { enabled: boolean; processes: SurfaceProcessDefinition[]; colors: SurfaceColor[]; legacyColors: SurfaceColor[]; retiredColors: SurfaceColor[]; }
export interface SurfaceSelection { surfaceProcess?: SurfaceProcess; surfaceProcessName?: string; surfaceCutEnd?: CutEnd; anodizedFinish?: AnodizedFinish; length?: number; colorId: string; colorNames?: Names; colorHex?: string; colorImageUrl?: string; finish: ProfileFinish; }

export const SURFACE_PROCESSES: SurfaceProcessDefinition[] = [
  { id: 'anodized', name: { cn: '喷砂阳极氧化', en: 'Sandblasted anodizing', jp: 'サンドブラスト・アルマイト' }, description: { cn: '金属哑光/亮光质感，耐磨性好', en: 'Metallic matte/gloss finish, wear-resistant', jp: '金属質感・優れた耐摩耗性' }, allowedCutEnds: ['natural', 'colored'], defaultCutEnd: 'natural' },
  { id: 'water_based', name: { cn: '喷砂高定水性漆', en: 'Sandblasted custom water-based paint', jp: 'サンドブラスト・水性塗装' }, description: { cn: '色彩饱和稳定，截面同色，最长3150mm', en: 'Rich consistent color, colored ends, up to 3150mm', jp: '発色安定・同色断面・最長3150mm' }, allowedCutEnds: ['colored'], defaultCutEnd: 'colored' },
  { id: 'textured', name: { cn: '喷涂砂纹', en: 'Textured powder coating', jp: '砂目粉体塗装' }, description: { cn: '细密砂纹表面，仅支持截面本色', en: 'Fine textured surface, natural cut ends only', jp: '砂目仕上げ・素地断面のみ' }, allowedCutEnds: ['natural'], defaultCutEnd: 'natural' },
];
let catalog: ColorProcessCatalog = { enabled: true, processes: SURFACE_PROCESSES, colors: colorSeeds.map(color => ({ ...color, active: true })) as SurfaceColor[], legacyColors: [], retiredColors: [] };
const listeners = new Set<() => void>();
export const getColorProcessCatalog = () => catalog;
export const subscribeColorProcessCatalog = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function setColorProcessCatalog(value: ColorProcessCatalog) {
  if (!value || !Array.isArray(value.processes) || !Array.isArray(value.colors)) throw new Error('Invalid color/process catalog');
  catalog = { ...value, legacyColors: value.legacyColors || [], retiredColors: value.retiredColors || [] };
  listeners.forEach(listener => listener());
}
export const isSurfaceProcess = (value: unknown): value is SurfaceProcess => SURFACE_PROCESSES.some(p => p.id === value);
export const finishForCutEnd = (colorId: string, cutEnd: CutEnd): ProfileFinish => colorId === 'natural' ? 'oxidized' : cutEnd === 'natural' ? 'electrophoretic' : 'powder';
export const cutEndForFinish = (finish?: ProfileFinish): CutEnd => finish === 'powder' ? 'colored' : 'natural';
export function availableProcessColors(process: SurfaceProcess, source = catalog) {
  return source.colors.filter(c => c.active && c.mappingStatus === 'confirmed' && c.allowedProcesses.includes(process));
}
export const availableSurfaceColors = (source = catalog) => source.colors.filter(color => color.active && color.mappingStatus === 'confirmed');

/** Anodizing defaults to matte; gloss is only available when the owner has published it. */
export function anodizedFinishesFor(colorId: string, source = catalog): AnodizedFinish[] {
  const color = availableSurfaceColors(source).find(c => c.id === colorId);
  if (!color || !color.allowedProcesses.includes('anodized')) return [];
  const finishes = color.anodizedFinishes;
  if (Array.isArray(finishes) && finishes.length) return finishes.filter(f => f === 'matte' || f === 'gloss');
  return ['matte'];
}

export const defaultAnodizedFinish = (colorId: string, source = catalog): AnodizedFinish => {
  const finishes = anodizedFinishesFor(colorId, source);
  return finishes.includes('matte') ? 'matte' : finishes[0];
};

export function selectProfileSurface(colorId: string, preferredProcess?: SurfaceProcess, previous?: SurfaceSelection, milled = false, source = catalog): SurfaceSelection | null {
  if (!source.enabled) return null;
  const color = availableSurfaceColors(source).find(candidate => candidate.id === colorId);
  if (!color) return null;
  const processes = SURFACE_PROCESSES.filter(process => color.allowedProcesses.includes(process.id) && allowedProcessCutEnds(process.id, colorId, milled, source).length);
  const process = processes.find(candidate => candidate.id === preferredProcess) || processes[0];
  if (!process) return null;
  const ends = allowedProcessCutEnds(process.id, colorId, milled, source);
  const oldEnd = previous?.surfaceCutEnd || cutEndForFinish(previous?.finish);
  const end = previous?.colorId === colorId && previous.surfaceProcess === process.id && ends.includes(oldEnd) ? oldEnd : ends[0];
  const definition = source.processes.find(candidate => candidate.id === process.id) || process;
  const finishes = process.id === 'anodized' ? anodizedFinishesFor(colorId, source) : [];
  const oldFinish = previous?.anodizedFinish;
  const anodizedFinish: AnodizedFinish | undefined = finishes.length
    ? (oldFinish && finishes.includes(oldFinish) ? oldFinish : defaultAnodizedFinish(colorId, source))
    : undefined;
  return { colorId, surfaceProcess: process.id, surfaceProcessName: definition.name.cn, surfaceCutEnd: end, anodizedFinish,
    finish: finishForCutEnd(colorId, end), colorNames: color.name, colorHex: color.hex, colorImageUrl: color.imageUrl };
}

export function selectProfileSurfaceForLength(
  colorId: string,
  lengthMm: number | undefined,
  preferredProcess?: SurfaceProcess,
  previous?: SurfaceSelection,
  milled = false,
  source = catalog,
): SurfaceSelection | null {
  if (!source.enabled) return null;
  const color = availableSurfaceColors(source).find(candidate => candidate.id === colorId);
  if (!color) return null;
  const processes = SURFACE_PROCESSES.filter(
    process => color.allowedProcesses.includes(process.id) && allowedProcessCutEnds(process.id, colorId, milled, source).length,
  );
  if (!processes.length) return null;
  const validLength = typeof lengthMm === 'number' && Number.isFinite(lengthMm) && lengthMm > 0 ? lengthMm : 0;
  const fitting = validLength > 0
    ? processes.filter(p => getSurfaceMaxLength({ colorId, surfaceProcess: p.id }, source) >= validLength)
    : processes;
  const pool = fitting.length ? fitting : processes;
  const chosen =
    pool.find(p => p.id === preferredProcess)
    || (validLength > 1500 ? pool.find(p => p.id === 'water_based') : undefined)
    || pool[0];
  return selectProfileSurface(colorId, chosen.id, previous, milled, source);
}
export function allowedProcessCutEnds(process: SurfaceProcess, colorId: string, milled = false, source = catalog): CutEnd[] {
  const definition = SURFACE_PROCESSES.find(p => p.id === process);
  const color = availableProcessColors(process, source).find(c => c.id === colorId);
  if (!definition || !color) return [];
  // The published per-color sales options can narrow the process's physical capabilities.
  const fallback: CutEnd[] = process !== 'anodized' ? definition.allowedCutEnds
    : colorId === 'natural' ? ['natural']
    : ['black', 'apple_gold', 'british_grey', 'silver'].includes(colorId) ? ['natural', 'colored'] : ['colored'];
  const configured = color.allowedCutEndsByProcess?.[process] ?? fallback;
  return definition.allowedCutEnds.filter(end => configured.includes(end) && (!milled || colorId === 'natural' || end === 'colored'));
}
export function getSurfaceMaxLength(selection: Pick<SurfaceSelection, 'surfaceProcess' | 'colorId'>, source = catalog) {
  if (!selection.surfaceProcess) return 3150;
  const color = source.colors.find(c => c.id === selection.colorId);
  const configured = color?.maxLengthMmByProcess?.[selection.surfaceProcess];
  const fallback = selection.surfaceProcess === 'anodized' ? 1500 : 3150;
  return typeof configured === 'number' && Number.isFinite(configured) && configured > 0 ? Math.min(3150, configured) : fallback;
}
export function getColorMaxProfileLengthMm(colorId: string, milled = false, source = catalog): number {
  if (!source.enabled) return 3150;
  const color = availableSurfaceColors(source).find(candidate => candidate.id === colorId);
  if (!color) return 3150;
  const processes = SURFACE_PROCESSES.filter(
    process => color.allowedProcesses.includes(process.id) && allowedProcessCutEnds(process.id, colorId, milled, source).length > 0,
  );
  if (!processes.length) return 3150;
  return Math.max(...processes.map(p => getSurfaceMaxLength({ colorId, surfaceProcess: p.id }, source)));
}
export function validateSurfaceSelection(selection: SurfaceSelection, milled = false, source = catalog) {
  if (!selection.surfaceProcess) return true; // Historical records retain their original semantics.
  const end = selection.surfaceCutEnd || cutEndForFinish(selection.finish);
  const finishOk = selection.anodizedFinish === undefined
    || (selection.surfaceProcess === 'anodized' && anodizedFinishesFor(selection.colorId, source).includes(selection.anodizedFinish));
  return source.enabled && allowedProcessCutEnds(selection.surfaceProcess, selection.colorId, milled, source).includes(end)
    && finishOk
    && selection.finish === finishForCutEnd(selection.colorId, end)
    && (selection.length === undefined || (Number.isFinite(selection.length) && selection.length > 20 && selection.length <= getSurfaceMaxLength(selection, source)));
}

/** Reject explicit unknown manufacturing metadata before any legacy normalization. */
export function assertSurfaceIdentity(value: { surfaceProcess?: unknown; surfaceCutEnd?: unknown }) {
  if (value.surfaceProcess !== undefined && !isSurfaceProcess(value.surfaceProcess)) throw new Error('不支持的表面工艺，不能将其转成旧颜色配置。');
  if (value.surfaceCutEnd !== undefined && value.surfaceCutEnd !== 'natural' && value.surfaceCutEnd !== 'colored') throw new Error('不支持的截面选项，不能自动替换。');
}
