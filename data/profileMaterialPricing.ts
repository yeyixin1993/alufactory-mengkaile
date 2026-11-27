import configuration from './profileMaterialPricing.json';
import type { ProfileFinish } from '../types';
import type { CanonicalMembershipLevel } from '../utils/membership';

export type ProfilePriceConstants = Record<CanonicalMembershipLevel, Record<ProfileFinish, number>>;
export interface ProfileMaterialPricing {
  mode: 'auto' | 'manual';
  manualPrice: number;
  effectivePrice: number;
  roundedPrice: number;
  lossRate: number;
  constants: ProfilePriceConstants;
  marketAverage?: number | null;
  marketQuotes?: Array<{ date: string; average: number }>;
  sourceUrl?: string;
  marketAsOf?: string | null;
  lastAttemptAt?: string | null;
  lastSuccessAt?: string | null;
  lastError?: string | null;
}

/** Pricing weights from the owner's workbook. Shipping weights stay independent. */
export const PROFILE_PRICING_WEIGHTS: Record<string, number> = configuration.weights;
export const DEFAULT_PROFILE_MATERIAL_PRICING = configuration.defaults as ProfileMaterialPricing;
let currentPricing: ProfileMaterialPricing = DEFAULT_PROFILE_MATERIAL_PRICING;
const listeners = new Set<() => void>();

export const getProfileMaterialPricing = () => currentPricing;
export const subscribeProfileMaterialPricing = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const roundAluminumPrice = (price: number) => Math.ceil(price / 500) * 500;

export function setProfileMaterialPricing(value: ProfileMaterialPricing) {
  // Keep the last valid quote if the API returns a partial or malformed response.
  if (!value || !['auto', 'manual'].includes(value.mode)
      || !Number.isFinite(value.effectivePrice) || value.effectivePrice <= 0
      || !Number.isFinite(value.lossRate) || value.lossRate < 0 || value.lossRate > 1
      || !(['standard', 'vip', 'vip_plus'] as const).every(tier =>
        (['oxidized', 'electrophoretic', 'powder'] as const).every(finish =>
          Number.isFinite(value.constants?.[tier]?.[finish]) && value.constants[tier][finish] >= 0))) {
    throw new Error('Invalid profile pricing response');
  }
  const next = { ...value, roundedPrice: roundAluminumPrice(value.effectivePrice) };
  if (JSON.stringify(currentPricing) === JSON.stringify(next)) return;
  currentPricing = next;
  listeners.forEach(listener => listener());
}

export function calculateProfileMaterialRate(weight: number, finish: ProfileFinish, membership: CanonicalMembershipLevel, pricing = currentPricing) {
  const raw = (roundAluminumPrice(pricing.effectivePrice) + pricing.constants[membership][finish]) / 1000
    * (1 + pricing.lossRate) * weight;
  // Excel ROUNDUP(value, 1): suppress only binary floating-point noise at exact tenths.
  return Math.ceil(raw * 10 - 1e-10) / 10;
}
