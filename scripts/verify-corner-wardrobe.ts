import assert from 'node:assert/strict';
import { Box3, Euler, Matrix4, Vector3 } from 'three';
import {
  buildDesignDocument, buildProductionData, completeParametricFurnitureTemplate,
  normalizeDesignItems, synchronizeDesignerSceneItems,
} from '../components/DIYDesigner';
import { inspectDesignerImportItems } from '../utils/designerImportPreflight';
import { inspectInterference } from '../utils/designerInterference';
import { createDesignSourceInfo } from '../utils/designSource';
import { buildShelfAssembly, detectShelfFrames } from '../utils/designerShelves';
import { MAX_FURNITURE_PROFILE_MM } from '../utils/parametricFurniture';
import { CORNER_DEFAULTS, evenlySpacedShelfTops, planCornerWardrobe, type CornerWardrobeOptions } from '../utils/parametricCornerWardrobe';

type SceneItem = ReturnType<typeof normalizeDesignItems>[number];
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 0.001, `${value} ≠ ${expected}`);

// Measure physical extents after rotation, independently of the summary and
// shelf detector. All template members are axis-aligned in world space.
function bounds(item: SceneItem) {
  const half = item.kind === 'profile'
    ? new Vector3(item.length!, Number(item.variantId!.slice(2, 4)), Number(item.variantId!.slice(0, 2)))
    : new Vector3(item.width!, item.height!, item.thickness!);
  half.multiplyScalar(0.5);
  const angles = item.rotation.map(angle => angle * Math.PI / 180) as [number, number, number];
  const pose = new Matrix4().makeRotationFromEuler(new Euler(...angles)).setPosition(...item.position);
  return new Box3(half.clone().negate(), half).applyMatrix4(pose);
}

function checkTemplate(o: CornerWardrobeOptions) {
  const label = `${o.frame} ${o.side}`;
  const plan = planCornerWardrobe(o);
  assert.ok(plan.payload, `${label}: ${plan.error}`);
  const { payload } = plan;
  assert.equal(payload.source, 'wardrobe');
  assert.equal(payload.finishedFurniture?.productId, 'p8');
  assert.equal(payload.finishedFurniture?.pricingModel, 'component_total');
  assert.deepEqual(payload.finishedFurniture?.parameters, payload.summary);
  assert.equal(payload.summary.returnSide, o.side);
  assert.equal(payload.summary.jointGapMm, 0);
  assert.equal(payload.summary.cornerConnection, 'shared');
  assert.equal(payload.summary.returnLengthMm, o.depth - o.mainDepth);

  const { items, check } = completeParametricFurnitureTemplate(payload);
  assert.ok(check.valid, `${label}: ${check.issues.join(', ')}`);
  assert.deepEqual(inspectInterference(items), []);
  assert.equal(inspectDesignerImportItems(items).valid, true);
  const byId = new Map(items.map(item => [item.id, item]));
  assert.equal(byId.size, items.length, 'Every part needs its own ID');
  const profiles = items.filter(item => item.kind === 'profile');
  assert.ok(profiles.every(item => Number.isInteger(item.length) && !item.wardrobeDoorClearance));
  assert.ok(payload.items.every(item => item.holes?.every(hole => Number.isInteger(hole.positionMm)) ?? true));
  const boards = items.filter(item => item.kind === 'marine_board');
  const supports = items.filter(item => item.kind === 'shelf_support');
  const boxes = [...profiles, ...boards].map(bounds);
  const envelope = new Box3();
  const join = o.mainDepth - o.depth / 2;
  const size = o.frame === '3030' ? 30 : 20;
  const sign = o.side === 'right' ? 1 : -1;
  const elbowX = sign * (o.length/2 - o.returnDepth + size/2);
  const sealed2040 = o.edgeOption === 'sealed' && o.frame === '2040_2020';
  if (sealed2040) {
    const armCenterX = sign * (o.length - o.returnDepth) / 2;
    const mainCenterZ = (o.mainDepth - o.depth) / 2;
    const sealed = profiles.filter(p => p.variantId?.includes('N1'));
    assert.ok(sealed.some(p => p.variantId === '2040-N1-20' && p.position[2] > join));
    for (const p of sealed) {
      const face = new Vector3(0, 1, 0).applyEuler(new Euler(...p.rotation.map(v => v*Math.PI/180) as [number,number,number]));
      const outward = Math.abs(face.x) > 0.999
        ? face.x * Math.sign(p.position[0] - armCenterX)
        : face.z * Math.sign(p.position[2] - mainCenterZ);
      near(outward, 1);
      for (const h of p.holes || []) {
        assert.notEqual(h.side, 'A', 'Never enter through the trim');
        if (h.side !== 'C') continue;
        // Only the tapped end of the inner return may cover a bore exit.
        near(p.position[2], join - size/2);
        near(p.position[0] - p.length!/2 + h.positionMm, elbowX);
      }
    }
  }
  const at = (item: SceneItem, x: number, y: number, z: number) => bounds(item).containsPoint(new Vector3(x,y,z));
  for (const [index, box] of boxes.entries()) {
    if (box.max.z > join + 0.001) {
      if (sign > 0) assert.ok(box.min.x >= o.length / 2 - o.returnDepth - 0.001);
      else assert.ok(box.max.x <= o.returnDepth - o.length / 2 + 0.001);
    }
    if (index < profiles.length) envelope.union(box);
    for (const other of boxes.slice(0, index)) {
      const overlap = box.clone().intersect(other).getSize(new Vector3());
      assert.ok(Math.min(overlap.x, overlap.y, overlap.z) < 0.001, label + ': solid interference');
    }
  }
  near(envelope.min.x, -o.length/2);
  near(envelope.max.x, o.length/2);
  near(envelope.min.z, -o.depth/2);
  near(envelope.max.z, o.depth/2);
  near(envelope.min.y, 0);
  near(envelope.max.y, o.height);
  const posts = profiles.filter(p => bounds(p).getSize(new Vector3()).y > 50);
  assert.equal(posts.filter(p => at(p, sign*(o.length/2-size/2), o.height/2, join-size/2)).length, 1);
  assert.equal(posts.filter(p => at(p, elbowX, o.height/2, join-size/2)).length, size === 30 ? 1 : 0);
  assert.ok(posts.every(p => Math.abs(p.position[2] - join - size/2) > 0.01), 'No second row of posts immediately beyond the elbow');
  const thickness = o.frame === '3030' ? 18 : 12;
  const tops = [o.frame === '3030' ? 30 : 20, ...o.shelfTops, o.height];
  const count = tops.length * (o.mainColumns + o.returnColumns);
  assert.equal(boards.length, count);
  assert.equal(supports.length, 8 * count);
  assert.equal(payload.summary.shelfBoardCount, count);
  assert.equal(payload.summary.boardShelfSupportCount, 8 * count);
  assert.equal(payload.summary.profileCount, profiles.length);
  const frames = detectShelfFrames(payload.items);
  assert.equal(frames.length, count, 'No duplicate or phantom bays across the corner');
  assert.ok(frames.every(frame => frame.occupied), 'Cover every bay including both bottom frames');
  for (const y of tops) {
    const row = boards.filter(board => board.position[1] + thickness / 2 === y);
    assert.equal(row.filter(board => board.position[2] < join).length, o.mainColumns, `${label}: main at ${y}`);
    assert.equal(row.filter(board => board.position[2] > join).length, o.returnColumns, `${label}: return at ${y}`);
  }
  // Each level shares a real rail between both bays. The return can be
  // detected and filled again after removing its board and the supports.
  const emptyFrames = detectShelfFrames(profiles);
  assert.equal(emptyFrames.length, count);
  let serial = 0;
  for (const y of tops) {
    const level = emptyFrames.filter(f => f.topY === y);
    const firstReturn = level.find(f => f.inner.back === join)!;
    assert.ok(firstReturn, label + ': no bay flush against the front rail');
    const shared = firstReturn.mountSegments![3].map(s => s.profileId);
    if (sealed2040) {
      const visibleMain = profiles.filter(p => p.position[1] === y-size/2 && p.position[2] === join-size/2
        && p.wardrobeFrontSetbackMm === 0 && sign * (p.position[0]-elbowX) - p.length!/2 < -size/2);
      assert.ok(visibleMain.length, 'Every level has an exposed main front');
      for (const p of visibleMain) {
        assert.equal(p.variantId, '2020-N1', 'Seal the main front all the way to the inside turn');
        assert.deepEqual(p.rotation, [90, 0, 0]);
      }
      assert.ok(shared.some(id => visibleMain.some(p => p.id === id)));
    }
    assert.ok(level.some(f => f.inner.front === join - size && f.mountSegments![2].some(s => shared.includes(s.profileId))));
    const inset = buildShelfAssembly(firstReturn, {mode:'inset', thickness, id: () => String(++serial)});
    assert.ok(!inset.error && inset.items.length === 9);
    const seats = inset.items.filter(i => i.kind === 'shelf_support');
    assert.equal(seats.some(i => shared.includes(i.attachedProfileIds![1])), !sealed2040);
    if (sealed2040) {
      for (const side of firstReturn.mountSegments!.slice(0,2)) {
        const stations = seats.filter(i => side.some(s => s.profileId === i.attachedProfileIds![1]))
          .map(i => i.position[2]).sort((a,b) => a-b);
        assert.equal(stations.length, 3);
        assert.ok(stations.slice(1).every((v,i) => v - stations[i] >= 18 - 0.001));
      }
      const overlay = buildShelfAssembly(firstReturn, {mode:'full', thickness, id: () => String(++serial)});
      assert.ok(!overlay.error && !overlay.items.slice(1).some(i => shared.includes(i.attachedProfileIds![1])));
    }
    if (size === 20) {
      const entry = sealed2040 ? 'C' : 'D';
      const carriers = profiles.filter(p => shared.includes(p.id) && p.holes?.some(h =>
        h.type === 'countersunk' && h.side === entry && p.position[0] - p.length!/2 + h.positionMm === elbowX));
      assert.equal(carriers.length, 1, label + ': one rear countersink at the inside turn');
      const receiver = profiles.find(p => at(p,elbowX,y-size/2,join+1))!;
      near(bounds(receiver).min.z, join);
      if (sealed2040) assert.equal(receiver.variantId, '2020-N1', 'Seal the return front too');
      assert.ok(receiver.tappingLeft, 'The actual meeting end must be tapped');
    }
  }
  if (o.frame === '2020' && o.mainColumns === 1 && o.returnColumns === 1 && o.length === 1540 && o.depth === 1500) {
    assert.equal(posts.length, 6);
    for (const b of boards) assert.deepEqual([b.width,b.height], b.position[2] > join ? [458,1038] : [1498,398]);
  }
  const overlay = emptyFrames.filter(f => f.topY === o.height).map(frame => {
    const assembly = buildShelfAssembly(frame, {mode:'full', thickness, id: () => String(++serial)});
    assert.ok(!assembly.error, label + ': ' + assembly.error);
    return bounds(assembly.items[0] as SceneItem);
  });
  overlay.forEach((b,i) => overlay.slice(0,i).forEach(a =>
    assert.ok(!a.intersectsBox(b), 'Top overlay boards must not overlap on a shared edge')));
  for (const board of boards) {
    assert.equal(board.thickness, thickness);
    assert.ok(Number.isInteger(board.width) && Number.isInteger(board.height));
    const fittings = supports.filter(s => s.attachedProfileIds?.[0] === board.id);
    assert.equal(fittings.length, 8);
    for (const support of fittings) {
      const rail = support.attachedProfileIds![1];
      assert.ok(board.attachedProfileIds?.includes(rail));
      assert.equal(byId.get(rail)?.kind, 'profile');
      assert.equal(support.shelfSupportType, thickness === 18 ? 'board_18mm' : 'board_12mm');
      near(support.position[1] + support.height! / 2, board.position[1] - thickness / 2);
    }
  }
  const brackets = items.filter(i => i.kind === 'connector' || i.kind === 'hidden_connector');
  assert.equal(brackets.length > 0, o.shelfTops.length > 0 || o.frame === '3030' || o.frame === '2047_2020');
  for (const bracket of brackets) {
    assert.ok(bracket.position[0] || bracket.position[2], label + ': unplaced bracket');
    assert.ok(bracket.lockedPosition && bracket.attachmentKey, `${label}: unresolved bracket ${bracket.id}`);
    assert.equal(bracket.attachedProfileIds?.length, 2);
    const pair = bracket.attachedProfileIds!.map(id => byId.get(id)!);
    assert.ok(pair.every(item => item.kind === 'profile'));
    assert.ok(bounds(pair[0]).expandByScalar(0.001).intersectsBox(bounds(pair[1])), 'Bracket must join touching parts');
  }
  const screws = items.filter(i => i.kind === 'screw');
  const holes = profiles.flatMap(profile => (profile.holes || []).map(hole => ({ profile, hole })));
  assert.equal(new Set(holes.map(({ hole }) => hole.id)).size, holes.length);
  assert.equal(holes.length, screws.length);
  assert.equal(holes.length === 0, o.frame === '3030', '3030 uses adjustable brackets only');
  for (const { profile, hole } of holes) {
    const linked = screws.filter(i => i.linkedProfileId === profile.id && i.linkedHoleId === hole.id);
    assert.equal(linked.length, 1, 'Each hole needs its own installed screw on the correct member');
    assert.ok(hole.positionMm > 0 && hole.positionMm < profile.length!);
    const axis = 'AC'.includes(hole.side) ? 'AC' : 'BD';
    assert.equal(profile.holes!.filter(h => h.positionMm === hole.positionMm && axis.includes(h.side)).length, 1, 'No opposing screws in one bore');
    const q = new Euler(...profile.rotation.map(v => v*Math.PI/180) as [number,number,number]);
    const normal = {A: new Vector3(0,1,0), B: new Vector3(0,0,1), C: new Vector3(0,-1,0), D: new Vector3(0,0,-1)}[hole.side];
    const direction = normal.applyEuler(q).multiplyScalar(hole.fastenerDirection === 'outward' ? 1 : -1);
    const seat = new Vector3(hole.positionMm - profile.length!/2, 0, 0).applyEuler(q)
      .add(new Vector3(...profile.position)).addScaledVector(direction, 10);
    const tapped = profiles.filter(part => {
      const local = seat.clone().sub(new Vector3(...part.position)).applyMatrix4(new Matrix4().makeRotationFromEuler(
        new Euler(...part.rotation.map(v => v*Math.PI/180) as [number,number,number])).invert());
      const offset = part.variantId === '2047' ? 13.5 : part.variantId?.startsWith('2040') ? 10 : 0;
      return Math.abs(Math.abs(local.x) - part.length!/2) < 0.001 && Math.abs(local.z) < 0.001
        && Math.abs(Math.abs(local.y) - offset) < 0.001 && (local.x < 0 ? part.tappingLeft : part.tappingRight);
    });
    assert.equal(tapped.length, 1, label + ': tapped port at ' + seat.toArray() + ' for ' + profile.id + ' ' + hole.side);
  }

  const saved = JSON.parse(JSON.stringify(buildDesignDocument(
    items, 'cn', createDesignSourceInfo('parametric_template'), payload.finishedFurniture,
  )));
  assert.deepEqual(saved.finishedFurniture.parameters, payload.summary);
  const reopened = synchronizeDesignerSceneItems(normalizeDesignItems(saved.items));
  assert.equal(reopened.length, items.length);
  assert.deepEqual(JSON.parse(JSON.stringify(buildProductionData(reopened, 'cn'))), saved.production,
    `${label}: reopening changed manufacture, placement or linked fittings`);
}

assert.deepEqual([CORNER_DEFAULTS.length, CORNER_DEFAULTS.depth, CORNER_DEFAULTS.height], [1540, 1500, 2280]);
assert.deepEqual(CORNER_DEFAULTS.shelfTops, [585, 1150, 1715]);
assert.ok(planCornerWardrobe({ ...CORNER_DEFAULTS, length: 3150, mainColumns: 2 }).payload);
assert.deepEqual(evenlySpacedShelfTops(2280, 3, '3030'), [593, 1155, 1718]);
for (const frame of ['2020', '2040_2020', '2047_2020', '3030'] as const) {
  checkTemplate({ ...CORNER_DEFAULTS, frame, side: 'right', shelfTops: evenlySpacedShelfTops(2280, 3, frame) });
  checkTemplate({
    ...CORNER_DEFAULTS, frame, side: 'left', height: 1800, length: 1401, mainColumns: 2,
    returnColumns: 3, shelfTops: [811],
  });
}
for (const frame of ['2020','3030','2040_2020','2047_2020'] as const) {
  checkTemplate({ ...CORNER_DEFAULTS, frame, mainColumns: 4, returnColumns: 2, shelfTops: [760] });
  checkTemplate({ ...CORNER_DEFAULTS, frame, mainColumns: 2, returnDepth: frame === '3030' ? 785 : 780, shelfTops: [] });
}
for (const side of ['left', 'right'] as const) {
  checkTemplate({ ...CORNER_DEFAULTS, frame: '2040_2020', side, edgeOption: 'sealed',
    length: 1600, depth: 1400, mainDepth: 400, returnDepth: 400 });
  checkTemplate({ ...CORNER_DEFAULTS, frame: '2040_2020', side, edgeOption: 'sealed', mainColumns: 2, returnColumns: 2 });
  checkTemplate({ ...CORNER_DEFAULTS, frame: '2040_2020', side, edgeOption: 'sealed', mainColumns: 4, returnColumns: 2, shelfTops: [750] });
  const narrow = planCornerWardrobe({ ...CORNER_DEFAULTS, side, frame: '2047_2020',
    mainColumns: 8, returnColumns: 3, length: 720, mainDepth: 351, depth: 675, returnDepth: 180, shelfTops: [960] });
  assert.ok(narrow.payload, 'Both 18 mm supports fit the short rail at the rotated wide post');
  const supports = narrow.payload.items.filter(item => item.kind === 'shelf_support');
  for (const [i, a] of supports.entries()) for (const b of supports.slice(i + 1)) {
    if (a.attachedProfileIds![0] === b.attachedProfileIds![0] && a.attachedProfileIds![1] === b.attachedProfileIds![1])
      assert.ok(new Vector3(...a.position).distanceTo(new Vector3(...b.position)) >= 17.999);
  }
}
const noMiddle = planCornerWardrobe({ ...CORNER_DEFAULTS, shelfTops: [] });
assert.equal(noMiddle.payload?.summary.shelfBoardCount, 4, 'Two top and two bottom boards remain at zero intermediate levels');
for (const [patch, reason] of [
  [{ length: 360, returnDepth: 180, mainColumns: 4 }, 'columns'],
  [{ length: MAX_FURNITURE_PROFILE_MM + 1 }, 'dimensions'], [{ height: 1280.5 }, 'dimensions'], [{ depth: 500 }, 'return'],
  [{ returnDepth: 1500 }, 'return'], [{ mainColumns: 0 }, 'columns'], [{ returnColumns: 10 }, 'columns'],
  [{ shelfTops: [300, 300] }, 'levels'], [{ shelfTops: [900, 600] }, 'levels'],
  [{ shelfTops: [50] }, 'levels'], [{ shelfTops: [2260] }, 'levels'], [{ length: 2800 }, 'board_size'],
] as const) {
  const input = { ...CORNER_DEFAULTS, ...patch, shelfTops: [...('shelfTops' in patch ? patch.shelfTops : CORNER_DEFAULTS.shelfTops)] };
  assert.equal(planCornerWardrobe(input).error, reason, JSON.stringify(patch));
}
console.log('PASS: 4 L-wardrobe frames on both sides, continuous shared corner, full shelves, machining, fittings, reopen and invalid dimensions.');
