import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:`export * from './utils/frameSimulation'; export * from './utils/framePricing'; export {groupFactoryDisplayCartItems} from './utils/cartAccessories'; export {prepareCartAdditions,preserveCartEntryMetadata} from './utils/cartState'; export {default as Details} from './components/FrameSimulationDetails'; export {default as FactorySheet} from './components/FactorySheet'; export {createElement} from 'react'; export {renderToStaticMarkup} from 'react-dom/server';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',write:false,define:{'import.meta.env':'{}'},logLevel:'error'});
const module={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);const a=module.exports;
assert.equal(a.photoRatio(3024,4032),'3:4');assert.equal(a.photoRatio(4032,3024),'4:3');assert.equal(a.photoRatio(4000,4000),'1:1');
assert.deepEqual(a.sizeForPhoto(3024,4032),{width:300,height:400});assert.deepEqual(a.sizeForPhoto(4032,3024,200),{width:267,height:200});
assert.equal(a.croppedAreaFraction(3/4,1),.25);
const s={version:1,artworkWidth:300,artworkHeight:400,ratioLocked:true,fit:'contain',positionX:50,positionY:50,material:'aluminum',styleId:'slim',profileId:'zhizhen-gd350',profileModel:'GD350',mat:{enabled:false,colorId:'warm-white',top:40,right:40,bottom:60,left:20},previewRimMm:8,previewOnly:true};
assert.deepEqual(a.frameInnerSize(s),{width:300,height:400});assert.equal(a.calculateFrameUnitPrice(300,400),70);
const m={...s,mat:{...s.mat,enabled:true}};assert.deepEqual(a.frameInnerSize(m),{width:360,height:500});assert.equal(a.calculateFrameUnitPrice(360,500),86);
assert.equal(a.validateFrameSimulation({...s,artworkWidth:150,artworkHeight:150}),null);assert(a.validateFrameSimulation({...s,artworkWidth:149}));assert(a.validateFrameSimulation({...m,mat:{...m.mat,left:-1}}));assert(a.validateFrameSimulation({...m,mat:{...m.mat,left:301}}));
const item={id:'frame',product:{id:'p4',type:'FRAME',name:{cn:'相框',en:'Frame',jp:'額縁'}},quantity:2,totalPrice:172,config:{frameType:'aluminum',frameProfileId:m.profileId,frameProfileModel:'GD350',frameSimulation:m,dimensionBasis:'inner',width:360,height:500,unitPrice:86}};
const [added]=a.prepareCartAdditions([item],'2026-12-06T00:00:00Z');const restored=JSON.parse(JSON.stringify(added));assert.deepEqual(restored.config.frameSimulation,m);
const edited=a.preserveCartEntryMetadata(restored,{...restored,quantity:3,totalPrice:258});assert.equal(edited.config.cartAddedAt,'2026-12-06T00:00:00Z');assert.equal(edited.config.frameSimulation.mat.bottom,60);
const separate={...added,id:'different-art',config:{...added.config,frameSimulation:{...m,fit:'cover'}}};assert.equal(a.groupFactoryDisplayCartItems([added,separate]).length,2,'Different compositions must remain independent production rows');
const html=a.renderToStaticMarkup(a.createElement(a.Details,{config:item.config,language:'cn',production:true}));assert(html.includes('GD350'));assert(html.includes('300'));assert(html.includes('40/40/60/20'));assert(html.includes('待生产核对'));
const fullSheet=a.renderToStaticMarkup(a.createElement(a.FactorySheet,{cart:[item],user:null,language:'cn',orderRef:'TEST-FRAME',dateStr:'2026-12-06'}));assert(fullSheet.includes('GD350'));assert(fullSheet.includes('40/40/60/20'));
console.log('PASS: photo ratios, suggested sizes, crop fractions, mat/price dimensions, limits, cart round-trip and production details.');

for (const [selection, expected] of [
  [{material:'alu_wood',wrapId:'veneer-26'},'26号木皮'],
  [{material:'alu_wood',wrapId:'film-grey'},'肤感膜 · 雾灰'],
  [{material:'wood',woodSection:'30×35 mm'},'30×35 mm'],
  [{material:'aluminum',chamferBeforeAnodizing:true},'先磨角，再阳极氧化上色'],
]) {
  const config={...item.config,frameType:selection.material,frameProfileModel:'508',frameSimulation:{...m,...selection}};
  const [row]=a.prepareCartAdditions([{...item,config}],'2026-12-12T00:00:00Z');
  const sheet=a.renderToStaticMarkup(a.createElement(a.FactorySheet,{cart:[JSON.parse(JSON.stringify(row))],user:null,language:'cn',orderRef:'FRAME',dateStr:'2026-12-12'}));
  assert(sheet.includes(expected),expected);
}
