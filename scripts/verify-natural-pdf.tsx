import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
import FactorySheet from '../components/FactorySheet';
import { INITIAL_PRODUCTS, TRANSLATIONS, PROFILE_VARIANTS } from '../constants';
import { profileSnapshotFinishLabel } from '../utils/profileSurfaceSnapshot';

const product = INITIAL_PRODUCTS.find(p => p.id === 'p2')!;
const cart = [['3030',1210],['3030',1030],['3060',650],['3060',210]].map(([variantId,length],i) => ({
  id: String(i), product, quantity: 10, totalPrice: 100,
  config: { variantId, length, finish:'oxidized', colorId:'natural', holes:[], tapping:{left:[],right:[]},
    ...(i%2 ? {surfaceProcess:'anodized', surfaceProcessName:'喷砂阳极氧化', surfaceCutEnd:'natural'} : {}) }
}));
for (const language of ['cn','en','jp'] as const) {
  const t = TRANSLATIONS[language];
  const html = renderToStaticMarkup(<FactorySheet cart={cart} language={language} user={null} orderRef="TEST" dateStr="2026-12-16" />);
  const summary = html.split(t.qq_profileMetersByModelColor)[1].split('</ul>')[0];
  assert.equal(summary.split(t.finishOxidized).length-1,2);
  assert.match(summary,/22\.4m/);
  assert.match(summary,/8\.6m/);
  assert.notEqual(profileSnapshotFinishLabel({colorId:'black',surfaceProcess:'anodized',surfaceCutEnd:'natural'},language),t.finishOxidized);
}

for (const { id } of PROFILE_VARIANTS) {
  const mixed = cart.slice(0, 2).map(item => ({
    ...item, config: { ...item.config, variantId: id },
  }));
  for (const language of ['cn','en','jp'] as const) {
    const t = TRANSLATIONS[language];
    const html = renderToStaticMarkup(<FactorySheet cart={mixed} language={language} user={null} orderRef="TEST" dateStr="2026-12-16" />);
    const summary = html.split(t.qq_profileMetersByModelColor)[1].split('</ul>')[0];
    assert.equal(summary.match(/<li /g)?.length, 1, id + '/' + language);
    assert.ok(summary.includes(t.finishOxidized) && summary.includes('22.4m'), id + '/' + language);
  }
}
console.log(PROFILE_VARIANTS.length, 'models passed in all three languages');
