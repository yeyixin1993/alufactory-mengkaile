import { PROFILE_COLORS, TRANSLATIONS } from '../constants';
import { SURFACE_PROCESSES } from '../data/profileColorProcesses';
import type { Language } from '../types';

export interface SurfaceSnapshot {
  colorId?: string;
  colorNames?: Partial<Record<Language, string>>;
  colorName?: unknown;
  colorHex?: string;
  colorImageUrl?: string;
  surfaceProcess?: string;
  surfaceCutEnd?: 'natural' | 'colored';
  surfaceProcessName?: string;
  finish?: string;
}

/** Saved manufacturing labels take precedence over a renamed/retired catalog. */
export const profileSnapshotColorLabel = (value: SurfaceSnapshot, language: Language): string =>
  value.colorNames?.[language] || value.colorNames?.cn
  || (typeof value.colorName === 'string' ? value.colorName : '')
  || PROFILE_COLORS.find(color => color.id === value.colorId)?.name[language]
  || value.colorId || '-';

export const profileSnapshotFinishLabel = (value: SurfaceSnapshot, language: Language): string => {
  // Legacy and process-tagged silver profiles share one PDF summary label.
  if (value.colorId === 'natural' && value.surfaceProcess === 'anodized'
    && value.surfaceCutEnd !== 'colored' && value.finish !== 'powder') {
    return TRANSLATIONS[language].finishOxidized;
  }
  if (value.surfaceProcess) {
    const definition = SURFACE_PROCESSES.find(process => process.id === value.surfaceProcess);
    const process = (language === 'cn' ? value.surfaceProcessName : definition?.name[language])
      || value.surfaceProcessName || definition?.name[language] || value.surfaceProcess;
    const cutEnd = (value.surfaceCutEnd || (value.finish === 'powder' ? 'colored' : 'natural')) === 'colored'
      ? { cn: '截面彩色', en: 'Colored cut ends', jp: 'カラー断面' }[language]
      : { cn: '截面本色', en: 'Natural cut ends', jp: '素地断面' }[language];
    return `${process} · ${cutEnd}`;
  }
  const t = TRANSLATIONS[language];
  return value.finish === 'oxidized' ? t.finishOxidized : value.finish === 'powder' ? t.finishPowder
    : value.finish === 'electrophoretic' ? t.finishElectrophoretic : value.finish || '-';
};

/** Shared manufacturing metadata only; never copy geometry or pricing into a color edit. */
export const surfaceSnapshotFields = (value: SurfaceSnapshot) => ({
  surfaceProcess: value.surfaceProcess as import('../data/profileColorProcesses').SurfaceProcess | undefined,
  surfaceProcessName: value.surfaceProcessName,
  surfaceCutEnd: value.surfaceCutEnd,
  colorNames: value.colorNames as Record<Language, string> | undefined,
  colorHex: value.colorHex,
  colorImageUrl: value.colorImageUrl,
});

/** Non-profile products have no inferred cut-end treatment. */
export const productSnapshotProcessLabel = (value: SurfaceSnapshot, language: Language, hasCutEnds = false): string => {
  if (!value.surfaceProcess) return '';
  if (hasCutEnds) return profileSnapshotFinishLabel(value, language);
  if (value.surfaceProcessName === '水性漆') return {cn:'水性漆',en:'Water-based paint',jp:'水性塗装'}[language];
  const definition = SURFACE_PROCESSES.find(process => process.id === value.surfaceProcess);
  return (language === 'cn' ? value.surfaceProcessName : definition?.name[language])
    || value.surfaceProcessName || definition?.name[language] || value.surfaceProcess;
};
