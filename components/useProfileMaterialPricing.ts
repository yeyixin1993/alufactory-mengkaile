import { useSyncExternalStore } from 'react';
import { getProfileMaterialPricing, subscribeProfileMaterialPricing } from '../data/profileMaterialPricing';

export function useProfileMaterialPricing() {
  return useSyncExternalStore(subscribeProfileMaterialPricing, getProfileMaterialPricing, getProfileMaterialPricing);
}
