import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CylinderGeometry, Euler, MathUtils, Mesh, Vector3 } from 'three';
import { buildProductionData, createAccessoryObject, createLinkedScrew, itemsFromProductionWorkbook, normalizeDesignItems,
  synchronizeDesignerSceneItems, withAutoFilledScrews, type DIYSceneItem as Item } from '../components/DIYDesigner';
import { planAssistantCommand, validateAssistantPlan, type AssistantContext } from '../utils/designerAssistant';
import { scanPhysicalConnectionNodes } from '../utils/connectionDecisionEngine';
import { detachAssistantJoints } from '../utils/designerDrillTap';
import type { DrillHole } from '../types';

const auto = '自动打孔攻丝';
const allThrough = auto + ' 全部通孔';
let index = 0;
const id = () => 'part-' + ++index;
const profile = (variantId: string, length: number, position: Item['position'] = [0, 0, 0], rotation: Item['rotation'] = [0, 0, 0]): Item => ({
  id: id(), kind: 'profile', name: variantId, variantId, length, quantity: 1, position, rotation, colorId: 'natural', holes: [],
});

function preview(items: Item[], input = auto, selectedIds: string[] = []) {
  const ctx: AssistantContext = {
    items, selectedIds, id, profile, screw: createLinkedScrew, synchronize: synchronizeDesignerSceneItems,
    color: () => null, remove: () => assert.fail('Drilling must not delete parts'),
  };
  const before = structuredClone(items);
  const proposal = planAssistantCommand(ctx, input);
  const plan = proposal && validateAssistantPlan(ctx, proposal);
  assert.deepEqual(items, before, 'Preview must not change the scene');
  return plan;
}

function apply(items: Item[], input = auto, selectedIds: string[] = []) {
  const plan = preview(items, input, selectedIds);
  assert.ok(plan?.items && plan.requiresConfirm, input + ' — ' + plan?.message);
  const next = synchronizeDesignerSceneItems(plan.items);
  assert.equal(new Set(next.map(i => i.id)).size, next.length);
  const repeated = preview(next, input, selectedIds);
  assert.ok(repeated && !repeated.items, 'Repeated command generated another change for ' + input);
  return { items: next, review: plan.review || [] };
}

const screws = (items: Item[]) => items.filter(i => i.kind === 'screw');
const links = (items: Item[]) => items.flatMap(i => i.holes || []).filter(h => h.jointKey);
const orientation = (item: Item) => new Euler(...item.rotation.map(MathUtils.degToRad) as Item['rotation']);
// Measure the actual translucent viewport shaft, not just the saved Euler angles.
function renderedTip(item: Item) {
  const group = createAccessoryObject(item, false, true, 'through');
  group.position.fromArray(item.position).multiplyScalar(0.01);
  group.rotation.copy(orientation(item));
  const shaft = group.children.find(child => child instanceof Mesh && child.geometry instanceof CylinderGeometry
    && child.geometry.parameters.height === item.height! / 100);
  assert.ok(shaft);
  return shaft.localToWorld(new Vector3(0,-item.height! / 200,0)).multiplyScalar(100);
}
function checkConnections(items: Item[], countersunk: number, through: number) {
  const holes = links(items);
  assert.equal(holes.filter(h => h.type === 'countersunk').length, countersunk);
  assert.equal(holes.filter(h => h.type === 'through').length, through);
  assert.equal(new Set(holes.map(h => h.jointKey)).size, countersunk + through);
  assert.equal(screws(items).length, countersunk + through);
  const production = buildProductionData(items,'cn');
  const bores = production.holes.filter(h=>h.jointKey);
  assert.equal(bores.length, countersunk + through);
  assert.equal(bores.filter(h=>h.holeType === 'through' && h.fastenerHead === 'button_socket' && h.fastenerLengthMm === 20).length, through);
  assert.equal(bores.filter(h=>h.holeType === 'countersunk' && h.fastenerHead === 'socket_cylinder').length, countersunk);
  const joints = new Map(scanPhysicalConnectionNodes(items).map(n => [n.jointKey + ':DRILL-TAP', n]));
  for (const hole of holes) {
    const node = joints.get(hole.jointKey!)!;
    assert.equal(hole.positionMm, node.carrierStationMm);
    const branch = items.find(i => i.id === node.branchProfileId)!;
    assert.ok(node.branchEnd === -1 ? branch.tappingLeft : branch.tappingRight);
    const fastening = screws(items).filter(i => i.linkedProfileId === node.carrierProfileId && i.linkedHoleId === hole.id);
    assert.equal(fastening.length, 1);
    const screw = fastening[0];
    assert.equal(screw.screwHead, hole.type === 'through' ? 'button_socket' : 'socket_cylinder');
    assert.equal(screw.height, hole.type === 'through' ? 20 : node.series === '2020' ? 30 : 45);
    // The shank points down local -Y and must reach the tapped end, even when the
    // through hole was originally marked on the opposite manufacturing face.
    const shank = new Vector3(0, -1, 0).applyEuler(orientation(screw));
    const intoEnd = new Vector3(-node.branchEnd, 0, 0).applyEuler(orientation(branch));
    assert.ok(shank.dot(intoEnd) > 0.9999, 'Wrong screw direction for ' + hole.jointKey);
  }
}

for (const variant of ['2020', '3030']) {
  const half = variant === '2020' ? 10 : 15;
  const carrier = profile(variant, 600);
  const below = profile(variant, 200, [half - 300, -100 - half, 0], [0, 0, -90]);
  const rear = profile(variant, 200, [half - 300, 0, -100 - half], [0, -90, 0]);
  const right = profile(variant, 200, [300 - half, -100 - half, 0], [0, 0, 90]);
  const source = [carrier, below, rear, right];
  const normal = apply(source).items;
  checkConnections(normal, 2, 1);
  assert.deepEqual(links(normal).map(h => h.positionMm).sort((a,b) => a-b), [half, half, 600-half]);
  assert.ok(links(normal).every(h => h.threadSize === (variant === '2020' ? 'M6' : 'M8')));
  assert.deepEqual(normal.slice(0, 4).map(i => [!!i.tappingLeft, !!i.tappingRight]),
    [[false, false], [true, false], [false, true], [false, true]]);
  const switched = apply(normal, allThrough).items;
  checkConnections(switched, 0, 3);
  assert.deepEqual(links(switched).map(h => h.id), links(normal).map(h => h.id));
  assert.equal(preview(switched)?.items, undefined, 'A rerun must preserve a deliberate double-through joint');
  checkConnections(apply(switched, auto + ' 一沉一通').items, 2, 1);
  checkConnections(apply(source, allThrough).items, 0, 3);
  checkConnections(apply(source, auto + ' 双通孔').items, 0, 3);
  checkConnections(apply([carrier,right], allThrough).items, 0, 1);
  checkConnections(apply(source, '选中型材自动打孔攻丝 全部通孔', [right.id]).items, 0, 1);
  const selected = apply(source, '选中型材自动打孔攻丝', [right.id]).items;
  checkConnections(selected, 1, 0);
  assert.equal(links(selected)[0].positionMm, 600-half);
  assert.ok(!selected[1].tappingLeft && !selected[2].tappingRight);
  const frame = preview([], '生成' + variant + '框架 宽1000 深500 高800')!.items!;
  assert.equal(frame.length, 12);
  checkConnections(apply(frame).items, 8, 8);
  checkConnections(apply(frame, allThrough).items, 0, 16);
}

const rail = profile('3030', 600);
const lower = profile('3030', 200, [0, -115, 0], [0, 0, -90]);
const upper = profile('3030', 200, [0, 115, 0], [0, 0, 90]);
const rear = profile('3030', 200, [0, 0, -115], [0, -90, 0]);
const opposed = apply([rail, upper, lower, rear]);
checkConnections(opposed.items, 1, 1);
assert.deepEqual(opposed.review.map(r => r.ids), [[rail.id, upper.id]]);
assert.ok(opposed.items[2].tappingLeft && !opposed.items[1].tappingLeft);

const manual: DrillHole = { id: id(), positionMm: 300, side: 'C', type: 'through', physicalGrooveIndex: 0 };
const unrelated: DrillHole = { ...manual, id: id(), positionMm: 100 };
const original = [{ ...rail, holes: [manual, unrelated] }, { ...lower, tappingLeft: true }, rear];
const handDrawn = withAutoFilledScrews(original);
const lowerScrew = screws(handDrawn).find(i=>i.linkedHoleId===manual.id)!;
assert.ok(renderedTip(lowerScrew).y < -15);
assert.equal(handDrawn[0].holes![0].side,'C');
const stale = handDrawn.map(i=>i.id===lowerScrew.id ? {...i,rotation:[180,0,0] as Item['rotation']} : i);
assert.ok(renderedTip(synchronizeDesignerSceneItems(stale).find(i=>i.id===lowerScrew.id)!).y < -15);
for (const autoGenerated of [undefined,false]) {
  const saved = stale.map(i => i.id === lowerScrew.id ? {...i,autoGenerated} : i);
  const restored = synchronizeDesignerSceneItems(saved).find(i => i.id === lowerScrew.id)!;
  if (autoGenerated === false) assert.deepEqual(restored.rotation,[180,0,0]);
  else assert.ok(renderedTip(restored).y < -15);
}
const reused = apply(original).items;
checkConnections(reused, 1, 1);
assert.equal(reused[0].holes![0].id, manual.id);
assert.equal(reused[0].holes![0].side, manual.side);
const detached = detachAssistantJoints(reused, new Set(links(reused).map(h => h.jointKey!))).items;
assert.deepEqual(detached[0].holes, original[0].holes);
assert.ok(detached[1].tappingLeft && !detached[2].tappingRight);
assert.equal(screws(detached).length, 0);
for (const hole of [{ ...manual, suppressAutoFastener: true }, { ...manual, diameterMm: 12 },
  { ...manual, type: 'threaded' as const }, { ...manual, type: 'countersunk' as const }]) {
  assert.equal(preview([{ ...rail, holes: [hole] }, lower])?.items, undefined);
}
const bracket: Item = { ...profile('3030', 30), kind: 'connector', attachedProfileIds: [rail.id, lower.id] };
assert.equal(preview([rail, lower, bracket])?.items, undefined);
for (const offset of [profile('3030', 200, [0, -116, 0], [0, 0, -90]),
  profile('3030', 200, [0, -115, 1], [0, 0, -90]), { ...lower, variantId: '2020' }]) {
  assert.equal(preview([rail, offset])?.items, undefined);
}
for (const input of ['不要自动打孔攻丝', '选中型材自动打孔攻丝', '怎么自动打孔攻丝', '自动打孔攻丝多少钱', '打孔攻丝然后缩短5mm']) {
  assert.equal(preview([rail, lower], input)?.items, undefined, input);
}

// Optionally exercise the original design without storing private customer data here.
if (process.argv[2]) {
  const source = normalizeDesignItems(JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '')).items);
  assert.equal(source.length, 37);
  assert.equal(scanPhysicalConnectionNodes(source).length, 66);
  const mixed = apply(source).items;
  const manualOnly = withAutoFilledScrews(source);
  const workbook = synchronizeDesignerSceneItems(itemsFromProductionWorkbook(buildProductionData(mixed,'cn')));
  for (const scene of [manualOnly,mixed,workbook]) {
    const beam = scene.find(item=>item.id===source[10].id)!;
    const ends = beam.holes!.filter(h=>h.side === 'B' && [15,1115].includes(h.positionMm));
    assert.equal(ends.length,2);
    for (const end of ends) {
      const screw = screws(scene).find(i=>i.linkedHoleId===end.id)!;
      const tip = renderedTip(screw);
      assert.ok(tip.y < 650 && tip.y > 620 && Math.abs(tip.x + 255) < 0.01);
      assert.ok(Math.abs(tip.z - (end.positionMm === 15 ? 750 : -350)) < 0.01);
    }
  }
  const switched = apply(mixed, allThrough).items;
  checkConnections(switched, 0, 64);
  assert.deepEqual(screws(switched).map(i=>i.id),screws(mixed).map(i=>i.id));
  checkConnections(apply(switched,auto+' 一沉一通').items,42,22);
  for (const [input, countersunk, through] of [[auto, 42, 22], [allThrough, 0, 64]] as const) {
    const { items, review } = apply(source, input);
    assert.equal(review.length, 2);
    checkConnections(items, countersunk, through);
    for (const old of source) {
      const next = items.find(i => i.id === old.id)!;
      assert.deepEqual([next.position, next.rotation, next.length, next.tappingLeft, next.tappingRight],
        [old.position, old.rotation, old.length, old.tappingLeft, old.tappingRight]);
      for (const hole of old.holes || []) {
        const saved = next.holes!.find(h => h.id === hole.id)!;
        assert.deepEqual([saved.positionMm, saved.side], [hole.positionMm, hole.side]);
      }
    }
    console.log(input, { countersunk, through, skipped: review.length });
  }
}
console.log('Designer drill/tap verification passed');
