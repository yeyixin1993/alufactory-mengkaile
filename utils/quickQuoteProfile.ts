import { PROFILE_MACHINING_RATES as fees, DANGER_FEE_THRESHOLD_MM, DANGER_FEE_PER_PIECE } from '../data/profilePricing';
import { COLOR_ONLY_COLORED_SECTION_IDS, PROFILE_VARIANTS, PROFILE_WEIGHTS } from '../constants';
import { getAPillarMillingSpec, normalizeAPillarMilling, type APillarMillingOption } from '../data/aPillarMilling';
import { getProfilePricePerMeter } from './profileMaterialPricing';
import { getColorProcessCatalog, getSurfaceMaxLength, validateSurfaceSelection, type SurfaceProcess } from '../data/profileColorProcesses';

export interface QuickProfileRow {id:string;model:string;colorId:string;section:'natural'|'colored';surfaceProcess?:SurfaceProcess;surfaceCutEnd?:'natural'|'colored';surfaceProcessName?:string;length:number;quantity:number;tappingCount:number;throughHoleCount:number;countersunkHoleCount:number;threadedHoleCount:number;miter45CutCount:number;aPillarMilling?:APillarMillingOption;}
const safe = (v:number) => Number.isFinite(v) ? Math.max(0,v) : 0;
const round = (v:number) => Number(v.toFixed(1));

/** Apply the same machining/finish constraints for editing and for pricing. */
export function normalizeQuickProfileRow<T extends QuickProfileRow>(row: T): T {
  const aPillarMilling = normalizeAPillarMilling(row.model, row.aPillarMilling);
  const section = row.surfaceProcess ? (row.surfaceCutEnd || row.section) : row.colorId === 'natural'
    ? 'natural'
    : aPillarMilling !== 'none' || (!row.surfaceProcess && COLOR_ONLY_COLORED_SECTION_IDS.includes(row.colorId as any))
      ? 'colored'
      : row.section;
  return { ...row, aPillarMilling, section };
}

export function calculateQuickProfileRow<T extends QuickProfileRow>(input:T, legacyDiscount = 0, membership:string = legacyDiscount === 4 ? 'vip_plus' : legacyDiscount === 2 ? 'vip' : 'standard') {
  const row = normalizeQuickProfileRow(input);
  const variant = PROFILE_VARIANTS.find(v=>v.id===row.model)||PROFILE_VARIANTS[0];
  const finish = row.colorId==='natural'?'oxidized':row.section==='natural'?'electrophoretic':'powder';
  const length = Math.min(3000,safe(row.length));
  const incomplete = !row.length || !row.quantity;
  const surfaceUnavailable = (getColorProcessCatalog().enabled && !row.surfaceProcess) || !!row.surfaceProcess && !validateSurfaceSelection({ surfaceProcess: row.surfaceProcess, surfaceCutEnd: row.surfaceCutEnd, colorId: row.colorId, finish }, row.aPillarMilling !== 'none');
  const maximumLength = getSurfaceMaxLength(row);
  const invalidLength = !!row.length && (!Number.isFinite(row.length) || row.length <= 20 || row.length > maximumLength);
  const invalidQuantity = !!row.quantity && (!Number.isInteger(row.quantity) || row.quantity < 1);
  const pricingUnavailable = incomplete || surfaceUnavailable || invalidLength || invalidQuantity;
  const validationMessage = incomplete ? '' : surfaceUnavailable ? '此颜色、工艺与截面组合不可用，请重新选择。'
    : invalidLength ? `长度须大于20mm，且不超过${maximumLength}mm，请调整长度。`
    : invalidQuantity ? '数量须为大于0的整数。' : '';
  const rate = getProfilePricePerMeter(variant.id, finish, membership);
  const aPillarMillingRate = getAPillarMillingSpec(row.model, row.aPillarMilling)?.feePerMeter || 0;
  const process = safe(row.tappingCount)*fees.end_tapping+safe(row.throughHoleCount)*fees.through_hole_count+safe(row.countersunkHoleCount)*fees.countersunk_count+safe(row.threadedHoleCount)*fees.threaded_hole_count+safe(row.miter45CutCount)*fees.miter45_count;
  const unitPrice=round(length/1000*(rate+aPillarMillingRate)+process+(membership!=='vip_plus'&&row.length>0&&row.length<=DANGER_FEE_THRESHOLD_MM?DANGER_FEE_PER_PIECE:0));
  const qty=safe(row.quantity||0);
  return {row,pricingUnavailable,incomplete,validationMessage,unitPrice:pricingUnavailable?0:unitPrice,subtotal:pricingUnavailable?0:round(unitPrice*qty),aPillarMillingRate,aPillarMillingFee:pricingUnavailable?0:round(length/1000*qty*aPillarMillingRate),totalWeightKg:pricingUnavailable?0:(PROFILE_WEIGHTS[row.model]||0.6)*length/1000*qty};
}
