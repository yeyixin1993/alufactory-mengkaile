import { PROFILE_VARIANTS } from '../constants';
import { calculateProfileMaterialRate, PROFILE_PRICING_WEIGHTS, getProfileMaterialPricing } from '../data/profileMaterialPricing';
import type { ProfileFinish } from '../types';
import { normalizeMembershipLevel } from './membership';

// Profile quotes round positive yuan amounts to jiao, matching the backend's
// ROUND_HALF_UP even at binary boundaries such as 0.3 m × 11.5 yuan/m.
export const roundProfilePrice = (amount: number) => Math.round(amount * 10 + 1e-10) / 10;

export const hasProfilePricingWeight = (variantId: string) => Object.hasOwn(PROFILE_PRICING_WEIGHTS, variantId);

export function getProfilePricePerMeter(variantId: string, finish: ProfileFinish, membership = 'standard') {
  const tier = normalizeMembershipLevel(membership);
  if (hasProfilePricingWeight(variantId)) {
    return calculateProfileMaterialRate(PROFILE_PRICING_WEIGHTS[variantId], finish, tier);
  }
  // The workbook does not specify every catalog model. Never substitute shipping
  // estimates or another section's weight; preserve its existing tariff for now.
  const variant = PROFILE_VARIANTS.find(entry => entry.id === variantId);
  if (!variant) throw new Error(`Unknown profile model: ${variantId}`);
  return Math.max(0, variant.price[finish] - (tier === 'vip_plus' ? 4 : tier === 'vip' ? 2 : 0));
}

export function getProfileCatalogPricingSnapshot() {
  return {
    pricing: getProfileMaterialPricing(),
    profiles: PROFILE_VARIANTS.map(variant => ({
      ...variant,
      pricingWeightKgPerM: PROFILE_PRICING_WEIGHTS[variant.id] ?? null,
      pricingPending: !hasProfilePricingWeight(variant.id),
      price: Object.fromEntries((['oxidized', 'electrophoretic', 'powder'] as const)
        .map(finish => [finish, getProfilePricePerMeter(variant.id, finish)])),
      memberPrices: Object.fromEntries((['vip', 'vip_plus'] as const).map(tier => [tier,
        Object.fromEntries((['oxidized', 'electrophoretic', 'powder'] as const)
          .map(finish => [finish, getProfilePricePerMeter(variant.id, finish, tier)])),
      ])),
    })),
  };
}
