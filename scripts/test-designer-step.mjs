import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { contents: `
    export { stepProfileSection, calculatePrice, fitDesignerColor, buildDesignDocument } from './components/DIYDesigner';
    export { createNo3ShelfBracket } from './utils/designerShelfBracket';
    export { PROFILE_VARIANTS } from './constants';
    export { assemblySolids, reviewStepPart, stepBores, stepItem } from './utils/stepGeometry';
    export { inspectDesignerImportItems } from './utils/designerImportPreflight';
  `, resolveDir: process.cwd() },
  bundle:true, platform:'node',format:'cjs',write:false,
  define:{'import.meta.env.VITE_API_URL':'"/api"','import.meta.env.DEV':'false','import.meta.env.BASE_URL':'"/"'},
});
const mod = {exports:{}};
new Function('require','module','exports',outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
const api = mod.exports;
const members = api.PROFILE_VARIANTS.map(({id},i)=>({
  id:'p'+i,kind:'profile',variantId:id, name:id, length:600+i,position:[i*55,123,34],rotation:[10,20,30],
  colorId:'natural',quantity:1, tappingLeft:true,tappingRight:true,
  holes:['2020','3030'].includes(id)?[{id:'b'+i,positionMm:30,type:'through',side:'A',diameterMm:5}]:[],
}));
members.push({id:'marine',kind:'marine_board',width:430,height:210,thickness:12,
  position:[0,650,10],rotation:[90,0,0],quantity:2,colorId:'wood_natural'});
members.push({id:'vertical',kind:'plate',width:400,height:900,thickness:5,
  position:[300,750,40],rotation:[12,-35,71],quantity:1,colorId:'natural'});
const partial = {...members.find(item=>item.variantId==='2040'), id:'partial',position:[0,950,0],
  originalCartItem:{config:{tapping:{left:[true,false],right:[true,true]}}}};
members.push(partial);
const sample = members.find(item=>item.variantId==='2020');
for (const colorId of ['cream_white','orange','anodized_coffee','textured_brown','black']) {
  const surface = api.fitDesignerColor(sample,{colorId,
    ...(colorId==='black' ? {surfaceProcess:'anodized',surfaceCutEnd:'natural',anodizedFinish:'gloss'} : {})});
  assert.ok(surface.surfaceProcess,colorId);
  members.push({...sample,...surface,id:colorId,holes:[],position:[0,1000+members.length*30,0]});
}
const brackets=['2020','3030'].map(series=>api.createNo3ShelfBracket(series,'mount'+series));
brackets[1].rotation=[0,90,0];
const parts = api.assemblySolids([...members,...brackets],api.stepProfileSection,{natural:'#edf2f5'});
const python = process.env.STEP_PYTHON || 'python3';
const exchange = parts => JSON.parse(execFileSync(python, ['-c', `
import json,sys,os
from flask import Flask
sys.path.insert(0,os.path.abspath('alufactory-backend'))
from app.routes.designer_step import step_bp
app=Flask(__name__)
app.register_blueprint(step_bp)
client=app.test_client()
exported=client.post('/api/designer/step/export',json={'parts':json.load(sys.stdin)})
assert exported.status_code==200,exported.data[:400].decode()
assert exported.data.startswith(b'ISO-10303-21;')
response=client.post('/api/designer/step/import',data=exported.data,content_type='model/step')
assert response.status_code==200,response.data[:400].decode()
print(json.dumps(response.get_json()))
`], {input:JSON.stringify(parts),maxBuffer:5e6, encoding:'utf8'}));
const parsed = exchange(parts);
assert.equal(parsed.parts.length,members.length+brackets.length);
const symbols=parsed.parts.filter(p=>p.name.startsWith('MKL:REF:catalog-no3:')).sort((a,b)=>a.size[0]-b.size[0]);
assert.deepEqual(symbols.map(p=>p.size),[[20,20,18],[30,30,27]]);
assert.deepEqual(symbols.map(p=>p.center.map(n=>n+0)),[[0,-10,-10],[15,0,-15]]);
for (const part of symbols) assert.deepEqual(api.reviewStepPart(part).models,[]);
for (const bracket of brackets) assert.equal(bracket.width,undefined);
let count=0;
const id=()=> 'part'+(++count);
const mapped=parsed.parts.filter(p=>!p.name.startsWith('MKL:REF:')).map(part=>{
  const row=api.reviewStepPart(part);
  const index=Number(part.name.split(':').at(-1))-1;
  const original=members[index];
  assert.equal(row.model,original.variantId||original.kind,JSON.stringify(part));
  assert.equal(row.quantity,original.quantity);
  assert.equal(row.useBores,!!original.holes?.length);
  if(original.holes?.length) {
    assert.equal(api.stepBores(row).length,1,JSON.stringify(part));
    row.useBores=true;
  }
  const item=api.stepItem(row,id);
  assert.equal(item.colorId,original.colorId);
  if (original.surfaceProcess) {
    Object.assign(item,api.fitDesignerColor(item,{colorId:item.colorId,surfaceProcess:item.surfaceProcess}));
    assert.equal(item.surfaceProcess,original.surfaceProcess);
    assert.equal(item.surfaceCutEnd,original.surfaceCutEnd);
    assert.equal(item.anodizedFinish,original.anodizedFinish);
  }
  for (let n=0;n<3;n++) assert.ok(Math.abs(item.position[n]-original.position[n])<0.01,JSON.stringify(part));
  if(original.kind==='profile'){
    assert.equal(item.length,original.length);
    assert.equal(row.partialTapping,original===partial ? 1 : 0);
    assert.equal(item.tappingLeft,original!==partial);
    assert.equal(item.tappingRight,true);
    assert.equal(item.holes.length,original.holes.length);
    if(item.holes.length)assert.equal(item.holes[0].positionMm,30);
  } else {
    assert.deepEqual([item.width,item.height,item.thickness],[original.width,original.height,original.thickness]);
  }
  for(let n=0;n<3;n++)assert.ok(Math.abs(item.rotation[n]-original.rotation[n])<0.001,part.name);
  const expected=original===partial ? {...original,tappingLeft:false,originalCartItem:undefined} : original;
  assert.equal(api.calculatePrice(item),api.calculatePrice(expected));
  return item;
});
assert.ok(api.inspectDesignerImportItems(mapped).valid);
const external={...parsed.parts[0],name:'External part',size:[890,40,20],basis:undefined,rectangular:true};
const suggested=api.reviewStepPart(external);
assert.equal(suggested.model,'2040');
assert.equal(suggested.tapping,0);
assert.equal(suggested.named,false);
assert.equal(api.reviewStepPart({...external,size:[200,67,61]}).model,'');
assert.deepEqual(api.reviewStepPart({...external,name:'MKL:REF:connector'}).models,[]);
for(const thickness of [1,2,3,4])assert.equal(api.reviewStepPart({...external,size:[800,400,thickness]}).model,'plate');
const ambiguous=api.reviewStepPart({...external,size:[800,400,5]});
assert.equal(ambiguous.model,'');
assert.deepEqual(ambiguous.models,['plate','marine_board']);
const warned=api.reviewStepPart({...parsed.parts.find(p=>p.name.startsWith('MKL:P:3030:')),warnings:['Unreliable axes']});
assert.equal(warned.model,'');
assert.equal(warned.tapping,0);
const drilled=parsed.parts.find(p=>p.name.startsWith('MKL:P:2020:'));
const invalidColor=api.reviewStepPart({...drilled,name:'MKL:P:2020:retired_color:1:0:1'});
assert.throws(()=>api.stepItem(invalidColor,id),/原颜色/);
const pilot=drilled.bores[0];
for(const diameter of [8,12]){
  const counterbore={...pilot,diameter};
  for(const bores of [[pilot,counterbore],[counterbore,pilot]]){
    assert.deepEqual(api.stepBores(api.reviewStepPart({...drilled,bores})),[]);
  }
}
assert.throws(()=>api.stepItem({...suggested,length:3200},id));
assert.throws(()=>api.stepItem({...suggested,quantity:-1},id));
console.log('PASS: real STEP solids for',api.PROFILE_VARIANTS.length,'catalog profiles, catalog colors, No.3 mounting symbols, oriented boards, stepped bores, partial tapping, quantity, prices and unmapped cases.');

// Geometry must survive actual B-rep exchange, not just a JSON round trip.
function compareDrills(input) {
  const {items,production} = api.buildDesignDocument(input,'cn',{channel:'step_assembly'});
  const returned = exchange(api.assemblySolids(items,api.stepProfileSection,{})).parts;
  const holes = [];
  for (const original of items) {
    const after = returned.map(p=>api.stepItem(api.reviewStepPart(p),id)).find(item =>
      original.position.every((v,j)=>Math.abs(item.position[j]-v)<.001));
    assert.equal(after.variantId,original.variantId);
    assert.equal(after.holes.length,original.holes.length);
    for (const hole of original.holes) {
      const actual = after.holes.find(h=>h.side===hole.side && h.positionMm===hole.positionMm && h.offsetMm===hole.offsetMm);
      assert.ok(actual,JSON.stringify(hole));
      for (const key of ['type','diameterMm','depthMm','headType','headDepthMm','headDiameterMm','threadSize']) {
        assert.equal(actual[key],hole[key],key+' '+JSON.stringify(hole));
      }
      assert.equal(actual.suppressAutoFastener,true);
      holes.push(actual);
    }
  }
  assert.equal(holes.length,production.holes.length);
  return holes;
}
const custom = {...sample,variantId:'3030-N2',name:'3030-N2',holes:[
  {id:'a',side:'A',type:'threaded',threadSize:'M6',diameterMm:5,positionMm:20.5,depthMm:11,offsetMm:0},
  {id:'b',side:'B',type:'countersunk',diameterMm:5,headType:'cone',headDiameterMm:10,headDepthMm:2.5,positionMm:80.75,offsetMm:0},
  {id:'c',side:'C',type:'custom',diameterMm:6,positionMm:123.45,depthMm:10.2,offsetMm:0},
  {id:'d',side:'D',type:'custom',diameterMm:8,positionMm:240.25,depthMm:10.2,offsetMm:0},
  {id:'e',side:'A',type:'custom',diameterMm:4.25,positionMm:400,depthMm:6,offsetMm:-7.5},
]};
compareDrills([custom]);
console.log('PASS: four-face machining, fractional stations, blind cuts in slots, cone and thread.');
if (process.env.DESIGNER_STEP_SAMPLE_DIR) {
  const all = [];
  for (const [name,n] of [['一',11],['两',28],['三',30],['四',34]]) {
    const file = process.env.DESIGNER_STEP_SAMPLE_DIR+'/'+name+'面开孔.stp';
    const result = JSON.parse(execFileSync(python,['-c',`
import json,sys
sys.path.insert(0,'alufactory-backend/app')
from step_recognition import read_step
print(json.dumps(read_step(sys.argv[1])))
`,file],{encoding:'utf8'}));
    const items = result.parts.map(part=>api.stepItem(api.reviewStepPart(part),id));
    assert.ok(items.every(item=>item.variantId==='3030-N2'));
    assert.equal(api.inspectDesignerImportItems(items).valid,true);
    const holes = compareDrills(items);
    assert.equal(holes.length,n);
    all.push(...holes);
  }
  assert.equal(all.filter(h=>h.depthMm===10.2).length,89);
  assert.equal(all.filter(h=>h.headType==='flat' && h.headDiameterMm===12 && h.headDepthMm===9.2).length,9);
  assert.equal(all.filter(h=>h.type==='through').length,5);
  console.log('PASS: 103 measured drills across four real STEP files, designer JSON and B-rep re-import.');
}
