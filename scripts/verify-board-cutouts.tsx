import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Mesh, Raycaster, Vector3 } from 'three';
import { buildProductionData, createBoardObject, inspectDesignerSurfaceSelections, type DIYSceneItem } from '../components/DIYDesigner';
import FactorySheet from '../components/FactorySheet';
import { INITIAL_PRODUCTS } from '../constants';
import { type CartItem, ProductType } from '../types';
import { boardCutoutBoardGeometryKey, boardCutoutSourceGeometryKey } from '../utils/boardCutouts';
import { boardPatternPatch, designerPegError } from '../utils/designerPegboard';
import { groupIdenticalFactoryPanelCartItems } from '../utils/cartAccessories';
import { buildMaterialList } from '../utils/materialList';
import { assemblySolids } from '../utils/stepGeometry';

const shelf: DIYSceneItem = {
  id: 'shelf', name: '全盖层板', kind: 'marine_board', quantity: 1, colorId: 'wood_natural',
  width: 600, height: 400, thickness: 12, rotation: [90,0,0], position: [0,511,0],
  attachmentKey: 'PANEL:AUTO-SHELF:full:frame:BOARD',
};
const posts = [[-285,-185], [0,-185], [0,0]].map(([x,z], i): DIYSceneItem => ({
  id: 'post' + i, name: '3030', variantId: '3030', kind: 'profile', quantity: 1,
  colorId: 'natural', rotation: [0,0,90], position: [x,400,z], length: 800,
}));
// Two adjoining reliefs in a corner, one rear-edge notch and one inner cutout.
const cuts = [[0,0,0], [30,0,0], [285,0,1], [285,185,2]].map(([xMm,yMm,i]) => ({
  xMm, yMm, widthMm: 30, heightMm: 30, reason: '全盖层板避让立柱', sourceId: posts[i].id,
  boardGeometryKey: boardCutoutBoardGeometryKey(shelf), sourceGeometryKey: boardCutoutSourceGeometryKey(posts[i]),
}));
shelf.boardCutouts = cuts;
assert.deepEqual(inspectDesignerSurfaceSelections([shelf,...posts]), []);
assert.deepEqual(inspectDesignerSurfaceSelections([shelf,...posts.slice(1)]), [shelf]);
assert.deepEqual(boardPatternPatch(shelf, 'round'), {});
assert.match(designerPegError({ ...shelf, pegHolePattern: 'round' })!, /切口/);
const boardMesh = createBoardObject(shelf, false).children[0];
assert.ok(boardMesh instanceof Mesh);
for (const [x,y,solid] of [[15,15,false],[45,15,false],[300,15,false],[300,200,false],[61,15,true],[300,31,true],[200,200,true]] as const) {
  const ray = new Raycaster(new Vector3((x-300)/100,(y-200)/100,1), new Vector3(0,0,-1));
  assert.equal(ray.intersectObject(boardMesh, false).length > 0, solid, `board at ${x},${y}`);
}
const [step] = assemblySolids([shelf], () => { throw new Error('Not a profile'); }, {});
const signedArea = (loop: [number, number][]) => loop.reduce((s,[x,y],i) => {
  const [nx,ny] = loop[(i+1)%loop.length];
  return s + (x*ny-y*nx)/2;
}, 0);
assert.equal(step.cutouts?.length, 1);
assert.equal(signedArea(step.outline), 600*400 - 3*30*30);
assert.equal(signedArea(step.cutouts![0]), -30*30);
const production = buildProductionData([shelf], 'cn');
assert.deepEqual(production.parts[0].boardCutouts, cuts);
const notes = buildMaterialList(production).sections.flatMap(section => section.rows.flatMap(row => row.machiningNotes)).join(' ');
assert.match(notes, /贯穿切口.*30 × 30.*\(285, 185\)/);
const cart: CartItem = {
  id: 'cart', product: INITIAL_PRODUCTS.find(p => p.type === ProductType.MARINE_BOARD)!,
  quantity: 1, totalPrice: 40, config: { width: 600, height: 400, thickness: 12, boardCutouts: cuts, remark: '客户备注' },
};
const sameCuts = cuts.map(cut => ({...cut, sourceId: 'other-' + cut.sourceId})).reverse();
const groups = groupIdenticalFactoryPanelCartItems([cart,
  { ...cart, id: 'same', config: { ...cart.config, boardCutouts: sameCuts } },
  { ...cart, id: 'different', config: { ...cart.config, boardCutouts: cuts.slice(1) } },
  { ...cart, id: 'solid', config: { ...cart.config, boardCutouts: undefined } },
]);
assert.deepEqual(groups.map(group => group.quantity), [2,1,1]);
const html = renderToStaticMarkup(<FactorySheet cart={[cart]} user={null} language="cn" showPrice={false}
  orderRef="BOARD" dateStr="2026-12-22" shippingFee={0} include304Screws={false} />);
assert.match(html, /客户备注/);
assert.match(html, /贯穿切口.*30 × 30.*\(285, 185\)/);

// Merged multi-bay shelves in FactorySheet print ONE consolidated manufacturing remark instead of N duplicate positional remarks
const multiShelfCart: CartItem[] = [1, 2, 3].map((col) => ({
  ...cart,
  id: `shelf-col-${col}`,
  config: {
    ...cart.config,
    boardCutouts: undefined,
    remark: `3030衣柜第1层第${col}列18mm海洋板；18mm板全部内嵌四边框，四周各留1mm，板顶与框顶齐平`,
  },
}));
const multiShelfHtml = renderToStaticMarkup(
  <FactorySheet cart={multiShelfCart} user={null} language="cn" showPrice={false} orderRef="SHELF3" dateStr="2026-12-27" shippingFee={0} include304Screws={false} />,
);
const consolidatedMatches = multiShelfHtml.match(/3030衣柜18mm海洋板；18mm板全部内嵌四边框/g) || [];
assert.equal(consolidatedMatches.length, 1, `expected 1 consolidated shelf remark in PDF, got ${consolidatedMatches.length}`);
assert.doesNotMatch(multiShelfHtml, /第1层第2列/);

console.log('Notched shelf geometry, STEP outline, cut list and factory PDF checks passed.');
