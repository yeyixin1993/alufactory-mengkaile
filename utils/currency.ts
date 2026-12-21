import type { Language } from '../types';

/**
 * Storefront prices are always denominated in RMB/CNY across all UI locales.
 * Never display '$' in English or Japanese views without FX conversion.
 */
export const getCurrency = (lang: Language): string => (lang === 'cn' ? '￥' : '¥');
