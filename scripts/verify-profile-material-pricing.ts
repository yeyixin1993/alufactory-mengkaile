import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_PROFILE_MATERIAL_PRICING, PROFILE_PRICING_WEIGHTS, calculateProfileMaterialRate, getProfileMaterialPricing, roundAluminumPrice, setProfileMaterialPricing, subscribeProfileMaterialPricing } from '../data/profileMaterialPricing';
import { getProfileCatalogPricingSnapshot, getProfilePricePerMeter } from '../utils/profileMaterialPricing';
import { calculateQuickProfileRow } from '../utils/quickQuoteProfile';
import { selectProfileSurface } from '../data/profileColorProcesses';
import { calculatePrice } from '../components/DIYDesigner';
import PrintableCatalog from '../components/PrintableCatalog';
import { PROFILE_VARIANTS, PROFILE_WEIGHTS } from '../constants';

for (const [input, expected] of [[22960,23000],[23000,23000],[23460,23500],[23500,23500],[23501,24000]]) {
  assert.equal(roundAluminumPrice(input), expected);
}
// Workbook examples, including separate accounting and packaged shipping weights.
assert.equal(getProfilePricePerMeter('2020', 'oxidized', 'standard'), 13.3);
assert.equal(getProfilePricePerMeter('2020', 'oxidized', 'vip'), 12.4);
assert.equal(getProfilePricePerMeter('2020', 'oxidized', 'vip_plus'), 11.5);
assert.equal(getProfilePricePerMeter('2020', 'powder', 'vip_plus'), 14.7);
assert.equal(PROFILE_PRICING_WEIGHTS['2020'], .431);
assert.equal(PROFILE_WEIGHTS['2020'], .6);
assert.equal(getProfilePricePerMeter('2020-N2-OPP', 'oxidized'), getProfilePricePerMeter('2020-N2', 'oxidized'));
assert.equal(calculateProfileMaterialRate(1, 'oxidized', 'vip_plus'), 26.5, 'exact tenths do not round twice');

// 300 mm × 11.5 yuan/m = 3.45, charged as 3.5 per bar before quantity.
assert.equal(calculatePrice({ id: 'half-jiao', kind: 'profile', variantId: '2020',
  colorId: 'natural', length: 300, quantity: 22 } as any, { membershipLevel: 'vip_plus' } as any), 77);

const oldPrices = JSON.stringify(PROFILE_VARIANTS);
let notifications = 0;
const unsubscribe = subscribeProfileMaterialPricing(() => notifications++);
const changed = structuredClone(DEFAULT_PROFILE_MATERIAL_PRICING);
changed.mode = 'manual';
changed.effectivePrice = 23501;
changed.manualPrice = 23501;
changed.constants.vip_plus.oxidized = 3000;
setProfileMaterialPricing(changed);
assert.equal(notifications, 1);
assert.equal(getProfileMaterialPricing().roundedPrice, 24000);
assert.equal(getProfilePricePerMeter('2020', 'oxidized', 'vip_plus'), 12.4);
setProfileMaterialPricing(changed);
assert.equal(notifications, 1, 'an unchanged polling response does not rerender');
assert.throws(() => setProfileMaterialPricing({ ...changed, effectivePrice: NaN }));
assert.equal(getProfilePricePerMeter('2020', 'oxidized', 'vip_plus'), 12.4, 'failed refresh preserves current tariff');
unsubscribe();

for (const membership of ['standard', 'vip', 'vip_plus']) {
  for (const variant of PROFILE_VARIANTS) {
    for (const [colorId, section, finish] of [['natural','natural','oxidized'], ['black','colored','powder']] as const) {
      const surface = selectProfileSurface(colorId, colorId === 'natural' ? 'anodized' : 'water_based')!;
      const row = { id: 'test', model: variant.id, colorId, section,
        surfaceProcess: surface.surfaceProcess, surfaceCutEnd: section, length: 1000, quantity: 2,
        tappingCount: 0, throughHoleCount: 0, countersunkHoleCount: 0, threadedHoleCount: 0, miter45CutCount: 0 };
      const rate = getProfilePricePerMeter(variant.id, finish, membership);
      const quote = calculateQuickProfileRow(row, 0, membership);
      assert.equal(quote.subtotal, Number((rate * 2).toFixed(1)));
      assert.equal(quote.totalWeightKg, PROFILE_WEIGHTS[variant.id] * 2);
      const designer = calculatePrice({ id: 'test', kind: 'profile', variantId: variant.id, colorId,
        length: 1000, quantity: 2, position: [0,0,0], rotation: [0,0,0] } as any, { membershipLevel: membership } as any);
      assert.equal(designer, quote.subtotal, `${variant.id}/${membership}/${finish}: quote and designer agree`);
    }
  }
}
const snapshot = getProfileCatalogPricingSnapshot();
assert.equal(snapshot.profiles.find(p => p.id === '2020')!.memberPrices.vip_plus.oxidized, 12.4);
assert.equal(JSON.stringify(PROFILE_VARIANTS), oldPrices, 'changing the tariff never mutates historical catalog fallback');
setProfileMaterialPricing(DEFAULT_PROFILE_MATERIAL_PRICING);
for (const language of ['cn', 'en', 'jp'] as const) {
  const catalog = renderToStaticMarkup(createElement(PrintableCatalog, { language }));
  assert(catalog.includes('¥13.3'), 'exported standard price uses current material formula');
  assert(!catalog.includes('/images/profile_2020.png'), 'price table has no section drawings');
  assert(catalog.includes('<td>0.44</td>'), 'pricing weight included in catalog (2-decimal rounded up from 0.431)');
  assert(!catalog.includes('id="catalog-marine-furniture"'), 'marine furniture catalog section hidden');
  const profilePage = catalog.split('id="catalog-profiles"')[1]?.split('id="catalog-color-guide"')[0] || '';
  assert.equal((profilePage.match(/<tr>/g) || []).length, PROFILE_VARIANTS.length + 1, 'one profile table with every catalog model and one header row');
  assert(!profilePage.includes('23000'), 'catalog describes aluminum adjustments without exposing the benchmark');
  if (language === 'cn') {
    assert(profilePage.includes('<th>型号</th><th>喷砂氧化银白</th><th>彩色截面本色</th><th>彩色截面同色</th><th>壁厚 mm</th><th>米重 kg/m</th>'));
    assert(profilePage.includes('价格根据铝价调整'));
  }
  const memberCatalog = renderToStaticMarkup(createElement(PrintableCatalog, { language, user: { id: 'catalog-test', membershipLevel: 'vip_plus' } as any }));
  assert(memberCatalog.includes('id="catalog-vip-plus"'), 'VIP+ entitlement page remains');
  assert(!memberCatalog.includes('id="catalog-marine-vip"'), 'marine furniture VIP+ page is hidden');
  assert(!memberCatalog.includes('每米减 ¥4'), 'membership prices no longer claim a fixed discount');
}
console.log('PASS: aluminum rounding, workbook rates, updates/failure retention, all model/tier quote-designer parity, shipping independence and catalog exports.');
