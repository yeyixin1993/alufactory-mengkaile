import assert from 'node:assert/strict';
import {calculateQuickProfileRow} from '../utils/quickQuoteProfile';
import {calculatePrice} from '../components/DIYDesigner';
import {getProfilePricePerMeter} from '../utils/profileMaterialPricing';
for(const membership of ['standard','vip','vip_plus']){
 const rate=getProfilePricePerMeter('2020','oxidized',membership);
 const discount=membership==='vip_plus'?4:membership==='vip'?2:0;
 for(const length of [21,99,100,101]){
  const fee=length<=100&&membership!=='vip_plus'?5:0;
  const row={id:'fee-test',model:'2020',colorId:'natural',section:'natural' as const,length,quantity:3,tappingCount:0,throughHoleCount:0,countersunkHoleCount:0,threadedHoleCount:0,miter45CutCount:0};
  // The catalog rate is in tenths of a yuan per metre. Round each cut before multiplying.
  const unitJiao = Math.round(length * Math.round(rate * 10) / 1000) + fee * 10;
  const quote = calculateQuickProfileRow(row,discount,membership);
  assert.equal(quote.unitPrice,unitJiao / 10);
  assert.equal(quote.subtotal,unitJiao * row.quantity / 10);
  assert.equal(calculatePrice({id:'fee-test',kind:'profile',variantId:'2020',length,quantity:3,colorId:'natural',position:[0,0,0],rotation:[0,0,0]} as any,{membershipLevel:membership} as any),unitJiao * row.quantity / 10);
 }
}
console.log('VIP+ fee waiver and retained standard/VIP fees pass at 21/99/100/101mm.');
