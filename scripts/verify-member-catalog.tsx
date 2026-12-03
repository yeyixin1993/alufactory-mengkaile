import assert from 'node:assert/strict';
import {writeFileSync, readFileSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {CatalogPages} from '../components/PrintableCatalog';
import {PROFILE_VARIANTS} from '../constants';
import {getProfilePricePerMeter} from '../utils/profileMaterialPricing';
for (const language of ['cn','en','jp'] as const) {
 for (const membershipLevel of ['standard','vip','vip_plus'] as const) {
  const markup=renderToStaticMarkup(<CatalogPages language={language} user={{id:'uuid-not-phone',phone:'13912345678',name:'test',role:'customer',addresses:[],membershipLevel}}/>);
  if(membershipLevel==='vip_plus') {
   const benefits=markup.match(/<section[^>]*id="catalog-vip-plus"[\s\S]*?<\/footer><\/section>/)?.[0];
   writeFileSync(`/tmp/benefits-${language}.html`,`<html><head><style>${readFileSync('components/PrintableCatalog.css','utf8')}</style></head><body style="margin:0"><main class="mkl-catalog" lang="${language==='jp'?'ja':language==='cn'?'zh-CN':'en'}">${benefits}</main></body></html>`);
  }
  const member=markup.match(/<section[^>]*id="catalog-member-profiles"[\s\S]*?<\/footer><\/section>/)?.[0];
  assert.equal(Boolean(member),membershipLevel!=='standard');
  assert(!markup.includes('uuid-not-phone'));
  if(member){
   assert(member.includes('13912345678'));
   assert.equal((member.match(/<tr>/g)||[]).length,PROFILE_VARIANTS.length+1);
   for(const profile of PROFILE_VARIANTS) for(const finish of ['oxidized','electrophoretic','powder'] as const) assert(member.includes(`¥${getProfilePricePerMeter(profile.id,finish,membershipLevel)}`));
   assert.equal(markup.includes('id="catalog-vip-plus"'),membershipLevel==='vip_plus');
   writeFileSync(`/tmp/member-${language}-${membershipLevel}.html`,`<html><head><base href="http://localhost:3000/"><style>${readFileSync('components/PrintableCatalog.css','utf8')}</style></head><body style="margin:0"><main class="mkl-catalog" lang="${language==='jp'?'ja':language==='cn'?'zh-CN':'en'}">${member}</main></body></html>`);
  }
 }
}
console.log('PASS: all member models/rates, tier visibility, phone, three languages');
