import { PROFILE_MACHINING_RATES as fees, DANGER_FEE_THRESHOLD_MM, DANGER_FEE_PER_PIECE } from '../data/profilePricing';
import { COLOR_ONLY_COLORED_SECTION_IDS, PROFILE_VARIANTS, PROFILE_WEIGHTS } from '../constants';
import { getAPillarMillingSpec, normalizeAPillarMilling, type APillarMillingOption } from '../data/aPillarMilling';
import { getProfilePricePerMeter } from './profileMaterialPricing';

export interface QuickProfileRow {id:string;model:string;colorId:string;section:'natural'|'colored';length:number;quantity:number;tappingCount:number;throughHoleCount:number;countersunkHoleCount:number;threadedHoleCount:number;miter45CutCount:number;aPillarMilling?:APillarMillingOption;}
const safe = (v:number) => Number.isFinite(v) ? Math.max(0,v) : 0;
const round = (v:number) => Number(v.toFixed(1));

/** Apply the same machining/finish constraints for editing and for pricing. */
export function normalizeQuickProfileRow<T extends QuickProfileRow>(row: T): T {
  const aPillarMilling = normalizeAPillarMilling(row.model, row.aPillarMilling);
  const section = row.colorId === 'natural'
    ? 'natural'
    : aPillarMilling !== 'none' || COLOR_ONLY_COLORED_SECTION_IDS.includes(row.colorId as any)
      ? 'colored'
      : row.section;
  return { ...row, aPillarMilling, section };
}

export function calculateQuickProfileRow<T extends QuickProfileRow>(input:T, legacyDiscount = 0, membership:string = legacyDiscount === 4 ? 'vip_plus' : legacyDiscount === 2 ? 'vip' : 'standard') {
  const row = normalizeQuickProfileRow(input);
  const variant = PROFILE_VARIANTS.find(v=>v.id===row.model)||PROFILE_VARIANTS[0];
  const finish = row.colorId==='natural'?'oxidized':row.section==='natural'?'electrophoretic':'powder';
  const length = Math.min(3000,safe(row.length));
  const rate = getProfilePricePerMeter(variant.id, finish, membership);
  const aPillarMillingRate = getAPillarMillingSpec(row.model, row.aPillarMilling)?.feePerMeter || 0;
  const process = safe(row.tappingCount)*fees.end_tapping+safe(row.throughHoleCount)*fees.through_hole_count+safe(row.countersunkHoleCount)*fees.countersunk_count+safe(row.threadedHoleCount)*fees.threaded_hole_count+safe(row.miter45CutCount)*fees.miter45_count;
  const unitPrice=round(length/1000*(rate+aPillarMillingRate)+process+(membership!=='vip_plus'&&row.length>0&&row.length<=DANGER_FEE_THRESHOLD_MM?DANGER_FEE_PER_PIECE:0));
  const qty=safe(row.quantity||0);
  return {row,unitPrice,subtotal:round(unitPrice*qty),aPillarMillingRate,aPillarMillingFee:round(length/1000*qty*aPillarMillingRate),totalWeightKg:(PROFILE_WEIGHTS[row.model]||0.6)*length/1000*qty};
}
