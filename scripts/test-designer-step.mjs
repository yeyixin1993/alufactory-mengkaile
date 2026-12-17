import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { contents: `
    export { stepProfileSection, calculatePrice, synchronizeDesignerSceneItems, buildProductionData } from './components/DIYDesigner';
    export { PROFILE_VARIANTS } from './constants';
    export { assemblySolids, reviewStepPart, stepBores, stepItem } from './utils/stepGeometry';
    export { inspectDesignerImportItems } from './utils/designerImportPreflight';
  `, resolveDir: process.cwd() },
  bundle:true, platform:'node',format:'cjs',write:false,
  define:{'import.meta.env.BASE_URL':'"/"'},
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
const parts = api.assemblySolids(members,api.stepProfileSection,{natural:'#edf2f5'});
const python = process.env.STEP_PYTHON || 'python3';
const parsed = JSON.parse(execFileSync(python, ['-c', `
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
assert.equal(parsed.parts.length,members.length);
let count=0;
const id=()=> 'part'+(++count);
const mapped=parsed.parts.map(part=>{
  const row=api.reviewStepPart(part);
  const index=Number(part.name.split(':').at(-1))-1;
  const original=members[index];
  assert.equal(row.model,original.variantId||original.kind,JSON.stringify(part));
  assert.equal(row.quantity,original.quantity);
  assert.equal(row.useBores,false);
  if(original.holes?.length) {
    assert.equal(api.stepBores(row).length,1,JSON.stringify(part));
    row.useBores=true;
  }
  const item=api.stepItem(row,id);
  for (let n=0;n<3;n++) assert.ok(Math.abs(item.position[n]-original.position[n])<0.01,JSON.stringify(part));
  if(original.kind==='profile'){
    assert.equal(item.length,original.length);
    assert.ok(item.tappingLeft && item.tappingRight,JSON.stringify(part));
    for(let n=0;n<3;n++)assert.ok(Math.abs(item.rotation[n]-original.rotation[n])<0.001,part.name);
    assert.equal(item.holes.length,original.holes.length);
    if(item.holes.length)assert.equal(item.holes[0].positionMm,30);
  }
  assert.equal(api.calculatePrice(item),api.calculatePrice(original));
  return item;
});
assert.ok(api.inspectDesignerImportItems(mapped).valid);
const external={...parsed.parts[0],name:'External part',size:[890,40,20],basis:undefined,rectangular:true};
const suggested=api.reviewStepPart(external);
assert.equal(suggested.model,'2040');
assert.equal(suggested.tapping,0);
assert.equal(suggested.named,false);
assert.equal(api.reviewStepPart({...external,size:[200,67,61]}).model,'');
assert.equal(api.reviewStepPart({...external,name:'MKL:REF:connector'}).model,'');
assert.throws(()=>api.stepItem({...suggested,length:3200},id));
assert.throws(()=>api.stepItem({...suggested,quantity:-1},id));
console.log('PASS: real STEP solids for',members.length-1,'catalog profiles plus a board, rotations, bores, tapping hints, quantity, prices and unmapped cases.');
