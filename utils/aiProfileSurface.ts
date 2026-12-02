import type { ProfileConfig } from '../types';

/** The AI spec and manufacturing config share these canonical saved fields. */
export const aiProfileSurfaceMetadata = (spec: Partial<ProfileConfig>) => ({
  surfaceProcess: spec.surfaceProcess,
  surfaceProcessName: spec.surfaceProcessName,
  surfaceCutEnd: spec.surfaceCutEnd,
  colorNames: spec.colorNames,
  colorHex: spec.colorHex,
  colorImageUrl: spec.colorImageUrl,
});
