import assert from 'node:assert/strict';
import { Euler, MathUtils, Vector3 } from 'three';
import {
  applyAutoEndCaps, buildProductionData, getDesignerKitLines, materializeLightCustomScene, type DIYSceneItem as Item,
  itemsFromProductionWorkbook, synchronizeDesignerSceneItems,
} from '../components/DIYDesigner';
import { getLightCustomPreset, LIGHT_CUSTOM_PRESETS, type LightCustomConfig } from '../utils/lightCustomPresets';
import { inspectInterference, planInterferenceRepair } from '../utils/designerInterference';
import { profileSize } from '../utils/stepGeometry';

const profile = (id: string, changes: Partial<Item> = {}): Item => ({
  id, kind: 'profile', name: id, variantId: '2020', colorId: 'natural', quantity: 1,
  position: [0, 0, 0], rotation: [0, 0, 0], length: 600, holes: [], ...changes,
});
const capsOf = (items: Item[], owner?: Item) => items.filter(i =>
  i.kind === 'end_cap' && (!owner || i.attachedProfileIds?.[0] === owner.id));
const ends = (items: Item[]) => capsOf(items).map(c => c.attachedProfileIds![0] + ':' + c.attachedEnd).sort();
const holesOf = (item: Item) => item.holes!.map(h => h.positionMm);

function checkGeometry(items: Item[], label: string) {
  const auto = capsOf(items).filter(c => c.autoEndCap);
  const capIds = new Set(auto.map(c => c.id));
  assert.equal(new Set(ends(items)).size, capsOf(items).length, label + ' duplicate end');
  assert.ok(!items.some(i => i.kind === 'screw' && i.autoEndCap), label + ' packing screws stay out of the scene');
  for (const cap of auto) {
    const owner = items.find(i => i.kind === 'profile' && i.id === cap.attachedProfileIds?.[0]);
    assert.ok(owner && cap.attachedEnd, label + ' cap needs an owner and end');
    const [width, height] = profileSize(owner.variantId);
    assert.ok(width === height && (width === 20 || width === 30), label + ' only 2020/3030 square profiles');
    assert.deepEqual([cap.width, cap.height, cap.thickness], [width, height, 4], label);
    assert.equal(cap.variantId, owner.variantId);
    assert.deepEqual(cap.rotation, owner.rotation);
    assert.ok(cap.attachedEnd === 'left' ? owner.tappingLeft : owner.tappingRight, label + ' missing tapping');
    const axis = new Vector3(1, 0, 0).applyEuler(new Euler(...owner.rotation.map(MathUtils.degToRad)));
    const center = new Vector3(...owner.position).addScaledVector(axis,
      (cap.attachedEnd === 'left' ? -1 : 1) * (owner.length! / 2 + 2));
    // Accessory positions round each world coordinate to 0.1 mm.
    assert.ok(center.distanceTo(new Vector3(...cap.position)) < 0.09, label + ' cap must sit flush on the cut face');
  }
  // Check the actual face plate independently of any hardware exclusions in the
  // interference engine. Its thickness follows the local X axis of the extrusion.
  const solids = items.map((i): Item => capIds.has(i.id)
    ? { ...i, kind: 'plate', width: i.thickness, thickness: i.width } : i);
  const collisions = inspectInterference(solids);
  // Rack 3.0 has existing panel/profile intersections unrelated to the caps.
  assert.deepEqual(label === 'display-rack-3'
    ? collisions.filter(h => capIds.has(h.a) || capIds.has(h.b)) : collisions, [], label + ' interference');
}

function scene(id: string, changes: Partial<LightCustomConfig> = {}) {
  const result = materializeLightCustomScene({ ...getLightCustomPreset(id).defaults, ...changes });
  assert.ok(result.check.valid && result.items.length, id + ' ' + result.check.issues.join(', '));
  if (id !== 'mirror') checkGeometry(result.items, id);
  return result;
}

// Repeatedly add and remove flush end covers on a tapped member. A board along
// its side does not cover either end. Hole coordinates always refer to the cut left end.
{
  const rail = profile('rail', {
    tappingLeft: true,
    holes: [{ id: 'bore', side: 'A', type: 'through', positionMm: 57 }],
  });
  const side: Item = {
    id: 'side', kind: 'marine_board', name: 'side', colorId: 'wood_natural', quantity: 1,
    width: 600, height: 120, thickness: 12, position: [0, 0, 16], rotation: [0, 0, 0],
  };
  const left: Item = { ...side, id: 'left', width: 120, rotation: [0, 90, 0], position: [-306, 0, 0] };
  const right: Item = { ...left, id: 'right', position: [306, 0, 0] };
  let items = [rail, side];
  function cover(boards: Item[], leftCap: boolean, rightCap: boolean) {
    items = applyAutoEndCaps([...items.filter(i => i.id !== left.id && i.id !== right.id), ...boards]);
    const cut = items.find(i => i.id === rail.id)!;
    const trimL = leftCap ? 4 : 0;
    const trimR = rightCap ? 4 : 0;
    assert.deepEqual(ends(items), [...(leftCap ? ['rail:left'] : []), ...(rightCap ? ['rail:right'] : [])]);
    assert.equal(cut.length, 600 - trimL - trimR);
    assert.deepEqual(cut.position, [(trimL - trimR) / 2, 0, 0]);
    assert.deepEqual(holesOf(cut), [57 - trimL]);
    assert.ok(cut.tappingLeft, 'manual tapping survives removal of its cap');
    assert.equal(Boolean(cut.tappingRight), rightCap, 'only cap-owned tapping is rolled back');
    assert.deepEqual(applyAutoEndCaps(items), items, 'a second pass must preserve ids, machining and placement');
    checkGeometry(items, 'end cover');
  }
  for (let repeat = 0; repeat < 3; repeat++) {
    cover([], true, true);
    cover([left], false, true);
    cover([left, right], false, false);
    cover([right], true, false);
  }
  cover([], true, true);
  const occupied = applyAutoEndCaps(items.map(i => i.id === rail.id ? { ...i, autoConnectionTappingRight: true } : i));
  assert.deepEqual(ends(occupied), ['rail:left']);
  assert.ok(occupied.find(i => i.id === rail.id)!.tappingRight, 'a new connection still needs its tapping');
}

// A joint occupies the connected tips only. A support on the bottom of a rotated
// post leaves the top available, with the original floor contact preserved.
{
  const bracket: Item = {
    id: 'c1', kind: 'connector', name: '角码', position: [0, 0, 0], rotation: [0, 0, 0],
    attachedProfileIds: ['A', 'B'], colorId: 'natural', quantity: 1, accessoryProfileSize: '2020', lockedPosition: true,
  };
  const joined = applyAutoEndCaps([
    profile('A', { position: [-300, 0, 0] }), profile('B', { position: [300, 0, 0] }), bracket,
  ]);
  assert.deepEqual(ends(joined), ['A:left', 'B:right']);
  for (const kind of ['foot', 'caster'] as const) {
    const post = profile('post', { position: [0, 380, 0], rotation: [0, 0, 90] });
    const out = applyAutoEndCaps([post, { ...bracket, kind, attachedProfileIds: [post.id], height: 80 }]);
    assert.deepEqual(ends(out), ['post:right']);
    const cut = out.find(i => i.id === post.id)!;
    assert.equal(cut.length, 596);
    assert.equal(cut.position[1] - cut.length / 2, 80);
    checkGeometry(out, kind);
  }
  for (const variantId of ['1515', '2040', '2047', '3060', '4040']) {
    assert.deepEqual(ends(applyAutoEndCaps([profile('other', { variantId })])), [], variantId);
  }
}

// Isolated joint data must still reserve the correct end when no solid is at
// the mating station (imported drill/tap records, a seated connector, or a foot).
{
  const rail = profile('rail');
  const tee: Item = { id: 'tee', kind: 'tee_connector', name: 'tee', colorId: 'natural', quantity: 1,
    position: [-320, 0, 0], rotation: [0, 0, 0], attachedProfileIds: ['rail'], lockedPosition: true, autoTappedEnds: ['left'] };
  assert.deepEqual(ends(applyAutoEndCaps([rail, tee])), ['rail:right']);
  const carrier = profile('carrier', {
    position: [0, 500, 0],
    holes: [{ id: 'drill', side: 'A', type: 'through', positionMm: 12, jointKey: 'carrier:JOINT:rail:DRILL-TAP',
      drillTapLink: { tappedEnd: 'right', addedTapping: true, addedScrew: true, reusedHole: false, reverseThrough: false } }],
  });
  const out = applyAutoEndCaps([{ ...rail, tappingRight: true }, carrier]);
  assert.deepEqual(capsOf(out, rail).map(c => c.attachedEnd), ['left']);
  const corner = { ...tee, kind: 'connector' as const, position: [289, 0, 0] as Item['position'] };
  assert.deepEqual(ends(applyAutoEndCaps([rail, corner])), ['rail:left']);
  assert.deepEqual(ends(applyAutoEndCaps([rail, { ...corner, position: [50, 0, 0] }])), ['rail:left', 'rail:right']);
  // Ordinary butt joints are occupied even when no separate hardware is required.
  const butt = applyAutoEndCaps([rail, profile('other', { position: [600,0,0] })]);
  assert.deepEqual(ends(butt), ['other:right', 'rail:left']);
  const blocked = applyAutoEndCaps([rail]);
  const collision = { ...blocked[1], position: [-296,0,0] as Item['position'] };
  assert.equal(inspectInterference([blocked[0], collision]).length, 1, 'the real cap body must be checked');
}

// A derived cap follows its own member during a repair and cannot freeze it.
{
  const capped = applyAutoEndCaps([profile('movable')]);
  const obstacle = profile('fixed', { rotation: [0,0,90], position: [308,0,0] });
  const repaired = planInterferenceRepair([...capped, obstacle], new Set(['movable']));
  assert.equal(repaired.error, undefined);
  assert.deepEqual(repaired.moves, [{ id: 'movable', delta: [-2,0,0] }]);
  assert.deepEqual(inspectInterference(repaired.items), []);
  assert.deepEqual(capsOf(repaired.items).map(i => i.position[0]), [-300,296]);
}

// Saving the actual cut must not make the next edit cut off another 4 mm.
{
  const before = applyAutoEndCaps([profile('beam', {
    holes: [{ id:'hole', side:'A', type:'through', positionMm:50 }],
  })]);
  const cover: Item = { id:'panel', name:'panel', kind:'plate', colorId:'natural', quantity:1,
    position:[301,0,0], rotation:[0,90,0], width:80, height:80, thickness:2 };
  for (const loaded of [JSON.parse(JSON.stringify(before)), itemsFromProductionWorkbook(buildProductionData(before, 'cn'))]) {
    const sync = synchronizeDesignerSceneItems(loaded);
    assert.deepEqual(ends(sync), ends(before));
    assert.deepEqual(capsOf(sync).map(i => i.id), capsOf(before).map(i => i.id));
    const covered = synchronizeDesignerSceneItems([...sync, cover]);
    assert.deepEqual(ends(covered), ['beam:left']);
    assert.equal(covered[0].length,596);
    assert.deepEqual(holesOf(covered[0]),[46]);
    assert.ok(!covered[0].tappingRight);
    const reopened = synchronizeDesignerSceneItems(covered.filter(i => i.id !== cover.id));
    assert.deepEqual(ends(reopened), ends(before));
    assert.equal(reopened[0].length,592);
    assert.deepEqual(holesOf(reopened[0]),[46]);
  }
}

// Both cap series supply one free countersunk screw per cap in the packing list.
for (const [variantId, screw] of [['2020', 'm6x8'], ['3030', 'm8x10']]) {
  const items = applyAutoEndCaps([profile('free', { variantId })]);
  assert.deepEqual(ends(items), ['free:left', 'free:right']);
  checkGeometry(items, variantId);
  assert.deepEqual(inspectInterference(items), []);
  const inside = items.map(i => i.kind === 'profile' ? { ...i, length: 600 } : i);
  assert.deepEqual(inspectInterference(inside).map(h => h.depth), [4, 4],
    'the interference engine must catch caps buried in the uncut extrusion');
  for (const cap of capsOf(items)) {
    const kit = getDesignerKitLines(cap, 'cn');
    assert.equal(kit.length, 1);
    assert.ok(kit[0].id.includes(screw));
    assert.match(kit[0].name, /沉头/);
    assert.deepEqual([kit[0].quantity, kit[0].unitPrice], [1, 0]);
  }
}

function topFrontRail({ items, normalized }: ReturnType<typeof scene>) {
  const rail = items.find(i => i.kind === 'profile' && i.position[0] === 0
    && i.position[1] === normalized.heightMm - 10 && i.position[2] > 0 && i.variantId === '2020-N1');
  assert.ok(rail, normalized.presetId + ' top front rail');
  return rail;
}

// A real 1800 mm open rack with two 4 mm caps still spans 1800 mm. The workshop
// must receive the same shorter blank and shifted hole distances as the scene.
{
  const open = scene('open-rack', { frameOption: '2047_2020' });
  const rail = topFrontRail(open);
  assert.equal(rail.length, 1792);
  assert.deepEqual(capsOf(open.items, rail).map(c => c.position[0]).sort((a, b) => a - b), [-898, 898]);
  assert.deepEqual(holesOf(rail), [6, 599, 1193, 1786]);
  const production = buildProductionData(open.items, 'cn');
  assert.equal(production.parts.find(p => p.id === rail.id)!.lengthMm, 1792);
  assert.deepEqual(production.holes.filter(h => h.partId === rail.id).map(h => [h.leftDistanceMm, h.rightDistanceMm]),
    [[6, 1786], [599, 1193], [1193, 599], [1786, 6]]);
  const covered = scene('open-rack', { frameOption: '2047_2020', sidePanels: { left: true, right: true } });
  const coveredRail = topFrontRail(covered);
  assert.equal(capsOf(covered.items, coveredRail).length, 0);
  assert.equal(coveredRail.length, 1800 - 2 * 12, 'only the two 12 mm panels consume the width');
  assert.deepEqual(holesOf(coveredRail), [10, 595, 1181, 1766]);
}

// A full top replaces the upper caps. A foot or caster already occupies
// the opposite end, whereas a floor-standing upright also needs a bottom cap.
for (const baseOption of ['foot', 'caster', 'none'] as const) {
  for (const shelfOverlayMode of ['inset', 'full'] as const) {
    const rack = scene('open-rack', { frameOption: '3030', baseOption, shelfOverlayMode, columns: 1 });
    const posts = rack.items.filter(i => i.kind === 'profile' && i.rotation[2] === 90);
    assert.equal(posts.length, 4);
    const topBoard = shelfOverlayMode === 'full' ? 18 : 0;
    for (const post of posts) {
      const caps = capsOf(rack.items, post);
      const base = rack.items.find(i => (i.kind === 'foot' || i.kind === 'caster') && i.attachedProfileIds?.includes(post.id));
      assert.equal(caps.some(c => c.attachedEnd === 'left'), !base);
      assert.equal(caps.some(c => c.attachedEnd === 'right'), !topBoard);
      const low = post.position[1] - post.length! / 2 - (base ? 0 : 4);
      const high = post.position[1] + post.length! / 2 + (topBoard || 4);
      assert.equal(low, base?.height ?? 0);
      assert.equal(high, rack.normalized.heightMm, 'the finished height includes the top board or the cap');
    }
  }
}

// Wrapped equipment keeps the full usable bay. Switching to on-top placement
// moves both caps back inside the requested width without moving the hole axes.
for (const id of ['tv-stand', 'printer-rack']) {
  for (const placement of ['wrapped', 'on_top'] as const) {
    const rack = scene(id, {
      frameOption: '2047_2020', heightMm: 1700,
      ...(id === 'tv-stand' ? { tvPlacement: placement } : { printerPlacement: placement }),
    });
    const rail = topFrontRail(rack);
    const trim = placement === 'wrapped' ? 0 : 4;
    assert.equal(capsOf(rack.items, rail).length, 2, id + ' ' + placement);
    assert.equal(rail.length, rack.normalized.widthMm - 2 * trim);
    assert.equal(holesOf(rail)[0], 10 - trim);
  }
}

for (const preset of LIGHT_CUSTOM_PRESETS) {
  const { items, normalized } = scene(preset.id);
  const caps = capsOf(items);
  const synced = synchronizeDesignerSceneItems(JSON.parse(JSON.stringify(items)));
  assert.deepEqual(ends(synced), ends(items), preset.id + ' restored cap seats');
  assert.deepEqual(synced.filter(i => i.kind === 'profile').map(i => [i.id, i.length, i.position, holesOf(i)]),
    items.filter(i => i.kind === 'profile').map(i => [i.id, i.length, i.position, holesOf(i)]), preset.id + ' restored cuts');
  if (preset.id === 'mirror') {
    assert.equal(caps.length, 4);
    assert.equal(new Set(ends(items)).size, 4);
    assert.ok(caps.every(c => !c.autoEndCap), 'mirror keeps its four original caps');
  }
  if (preset.id === 'trofast-cabinet') {
    const rail = items.find(i => i.kind === 'profile' && i.position[1] === 10 && i.position[2] > 0 && i.position[0] === 0)!;
    assert.equal(capsOf(items, rail).length, 2);
    assert.equal(rail.length, normalized.widthMm, 'TROFAST keeps the full bin opening');
    assert.equal(holesOf(rail)[0], 10);
  }
  if (preset.id === 'display-rack-3') {
    const beams = items.filter(i => i.kind === 'profile' && i.rotation[1] === 90 && i.position[1] > 1000);
    assert.equal(beams.length, 6);
    for (const beam of beams) {
      assert.deepEqual(capsOf(items, beam).map(c => c.attachedEnd), ['left'], '3.0 only the exposed front end');
      assert.equal(beam.length, 86);
      assert.deepEqual(holesOf(beam), [11]);
    }
    const rear = items.find(i => i.kind === 'profile' && i.position[1] === normalized.heightMm - 15)!;
    assert.equal(capsOf(items, rear).length, 0, 'top rear crossbar abuts the uprights');
    assert.equal(rear.length, 740);
    assert.deepEqual(holesOf(rear), [5, 735]);
  }
  if (preset.id === 'wardrobe-closet') {
    assert.ok(caps.some(c => c.autoEndCap));
    const packed = buildProductionData(items, 'cn').parts.filter(p => p.type === 'end_cap');
    assert.equal(packed.length, caps.length);
    for (const part of packed) {
      assert.equal(part.installationKitLines.length, 1);
      assert.match(part.installationKitLines[0].name, /端盖随件/);
    }
  }
}

console.log('PASS: default end caps, cut lengths and drilling, envelope, panel changes, tapping, joints, mirror, 3.0, clearance and screw BOM.');
