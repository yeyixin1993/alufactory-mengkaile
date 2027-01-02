import assert from 'node:assert/strict';
import { Box3, Euler, MathUtils, Matrix4, Vector3 } from 'three';
import {
  buildShelfAssembly, detectShelfFrames, detectSideFrames, expandAutoShelfRemovalIds, getShelfPlan,
  syncAutoShelves, type ShelfFrame, type ShelfMode, type ShelfSceneItem,
} from '../utils/designerShelves';
import { CORNER_DEFAULTS, planCornerWardrobe } from '../utils/parametricCornerWardrobe';

type Point = [number, number, number];
type Side = NonNullable<ShelfFrame['side']>;
const sides: Side[] = ['left', 'right', 'back'];
let serial = 0;
const id = () => `panel-part-${++serial}`;
const width = 640, depth = 440, height = 800;

// Four continuous posts. All horizontal rails terminate against their inner faces.
function cabinet(series: '2020' | '3030', middle = false, widthMm = width, heightMm = height): ShelfSceneItem[] {
  const s = Number(series.slice(0, 2));
  const x = (widthMm - s) / 2, z = (depth - s) / 2;
  const parts: ShelfSceneItem[] = [];
  function rail(id: string, length: number, position: Point, rotation: Point) {
    parts.push({ id, kind: 'profile', name: series, variantId: series, colorId: 'natural',
      quantity: 1, length, position, rotation });
  }
  for (const px of [-x, x]) for (const pz of [-z, z]) {
    rail(`post-${px}-${pz}`, heightMm, [px, heightMm / 2, pz], [0, 0, 90]);
  }
  for (const y of [s / 2, ...(middle ? [heightMm / 2] : []), heightMm - s / 2]) {
    rail(`back-${y}`, widthMm - s * 2, [0, y, -z], [0, 0, 0]);
    rail(`front-${y}`, widthMm - s * 2, [0, y, z], [0, 180, 0]);
    rail(`left-${y}`, depth - s * 2, [-x, y, 0], [0, 90, 0]);
    rail(`right-${y}`, depth - s * 2, [x, y, 0], [0, -90, 0]);
  }
  return parts;
}

// Check the physical extents after rotation independently of the detector's local axes.
function box(item: ShelfSceneItem) {
  const size = item.kind === 'profile'
    ? new Vector3(item.length!, Number(item.variantId!.slice(2, 4)), Number(item.variantId!.slice(0, 2)))
    : new Vector3(item.width!, item.height!, item.thickness!);
  const orientation = new Euler(...item.rotation.map(MathUtils.degToRad) as Point);
  return new Box3().setFromCenterAndSize(new Vector3(), size)
    .applyMatrix4(new Matrix4().makeRotationFromEuler(orientation)).translate(new Vector3(...item.position));
}

function disjoint(board: ShelfSceneItem, others: ShelfSceneItem[]) {
  const body = box(board).expandByScalar(-1e-5);
  for (const other of others) {
    assert.ok(!body.intersectsBox(box(other)), `${board.id} penetrates ${other.id}`);
  }
}

function assemble(frame: ShelfFrame, mode: ShelfMode) {
  const thickness = frame.series === '3030' ? 18 : 12;
  const plan = getShelfPlan(frame, { mode, thickness });
  assert.equal(plan.error, undefined);
  const { items, error } = buildShelfAssembly(frame, { mode, thickness, id });
  assert.equal(error, undefined);
  const [board, ...fittings] = items;
  assert.equal(board.kind, 'marine_board');
  assert.deepEqual(new Set(board.attachedProfileIds), new Set(frame.profileIds));
  assert.equal(fittings.length, plan.hardwareCount);
  if (mode === 'full') {
    const longerEdge = Math.max(board.width!, board.height!);
    assert.equal(fittings.length, longerEdge <= 800 ? 4 : longerEdge <= 1600 ? 6 : 8);
    assert.ok(fittings.every(part => part.variantId === 'catalog-no3'));
  } else {
    assert.equal(fittings.length, 8);
    assert.ok(fittings.every(part => part.shelfSupportType === `board_${thickness}mm`));
  }
  for (const fitting of fittings) {
    const [owner, host] = fitting.attachedProfileIds!;
    assert.equal(owner, board.id);
    assert.ok(frame.profileIds.includes(host));
  }
  return items;
}

for (const [size, count] of [[800, 4], [801, 6], [1600, 6], [1601, 8]]) {
  const wide = cabinet('2020', false, size);
  const tall = cabinet('2020', false, width, size);
  for (const frame of [
    detectShelfFrames(wide).find(f => f.topY === height)!,
    detectSideFrames(wide).find(f => f.side === 'back')!,
    detectSideFrames(tall).find(f => f.side === 'left')!,
  ]) {
    const [board, ...fittings] = assemble(frame, 'full');
    assert.equal(Math.max(board.width!, board.height!), size);
    assert.equal(fittings.length, count, `${size} mm finished panel`);
    assert.equal(new Set(fittings.map(i => i.position.join(','))).size, count, 'fitting seats are distinct');
  }
}

for (const series of ['2020', '3030'] as const) {
  const source = cabinet(series);
  const s = Number(series.slice(0, 2)), thickness = series === '3030' ? 18 : 12;
  const faces = detectSideFrames(source);
  assert.deepEqual(faces.map(f => f.side).sort(), [...sides].sort());
  for (const face of faces) {
    assert.deepEqual([face.outer.back, face.outer.front], [0, height]);
    const selected = detectSideFrames(source, new Set(face.profileIds));
    assert.deepEqual(selected.map(f => f.key), [face.key]);
    assert.equal(getShelfPlan(face, { mode: 'inset', thickness: thickness === 12 ? 18 : 12 }).error, 'support_thickness');
    const normal = face.side === 'left' || face.side === 'right' ? 'x' : 'z';
    const along = normal === 'x' ? 'z' : 'x';
    const sign = face.side === 'left' || face.side === 'back' ? -1 : 1;
    const outward = (normal === 'x' ? width : depth) / 2;
    const span = normal === 'x' ? depth : width;
    for (const mode of ['full', 'inset'] as const) {
      const assembly = assemble(face, mode);
      const [panel] = assembly;
      const gap = mode === 'inset' ? s + 1 : 0;
      const bounds = box(panel);
      assert.deepEqual([panel.width, panel.height, panel.thickness], [span - gap * 2, height - gap * 2, thickness]);
      assert.equal(panel.position[normal === 'x' ? 0 : 2], sign * (outward + (mode === 'full' ? 1 : -1) * thickness / 2));
      assert.ok(Math.abs(bounds.max[normal] - bounds.min[normal] - thickness) < 1e-6);
      assert.ok(Math.abs(bounds.min[along] + span / 2 - gap) < 1e-6);
      assert.ok(Math.abs(bounds.max[along] - span / 2 + gap) < 1e-6);
      assert.ok(Math.abs(bounds.min.y - gap) < 1e-6 && Math.abs(bounds.max.y - height + gap) < 1e-6);
      disjoint(panel, source);
      const occupied = detectSideFrames([...source, ...assembly]).filter(f => f.occupied);
      assert.deepEqual(occupied.map(f => f.key), [face.key]);
      assert.equal(buildShelfAssembly(occupied[0], { mode, thickness, id }).error, 'occupied');
    }
  }
}

const stacked = cabinet('2020', true);
const faces = detectSideFrames(stacked, undefined, 'inset');
assert.equal(faces.length, 6, 'each horizontal divider splits an inset opening');
assert.equal(detectSideFrames(stacked, new Set(['back-400']), 'inset').length, 2);
assert.equal(detectSideFrames(stacked).length, 3, 'one overlay per side, irrespective of the middle rail');
assert.equal(detectSideFrames(stacked, new Set(['back-400'])).length, 1);
const frontSelection = new Set(['front-400']);
assert.deepEqual(detectSideFrames(stacked, frontSelection).map(f => f.side), ['front']);
const selectedBays = detectSideFrames(stacked, frontSelection, 'inset');
assert.equal(selectedBays.length, 2);
const filledFront = [...stacked, ...selectedBays.flatMap(face => assemble(face, 'inset'))];
assert.ok(detectSideFrames(filledFront, frontSelection, 'inset').every(face => face.occupied));
assert.ok(!detectSideFrames(stacked).some(face => face.side === 'front'));
for (const side of sides) {
  const bays = faces.filter(f => f.side === side).sort((a, b) => a.outer.back - b.outer.back);
  assert.equal(bays.length, 2);
  const inset = bays.map(bay => assemble(bay, 'inset')[0]);
  assert.ok(inset.every(board => board.height === 368));
  const selected = detectSideFrames(stacked, new Set(bays[0].profileIds));
  assert.deepEqual(selected.map(f => f.side), [side]);
  const full = assemble(selected[0], 'full');
  assert.equal(full[0].height, height);
  assert.equal(full[0].position[1], height / 2);
  assert.ok(!full[0].attachedProfileIds?.includes(side + '-400'), 'a secondary rail does not own the overlay');
  assert.ok(detectSideFrames([...stacked, ...full], undefined, 'inset').filter(f => f.side === side).every(f => f.occupied));
  assert.ok(detectSideFrames([...stacked, inset[0]]).find(f => f.side === side)?.occupied);
  // Legacy files may already contain two independent overlays. Preserve user
  // data on reopen; only newly added overlays switch to a single cut.
  const legacy = [...stacked, ...bays.flatMap(bay => assemble(bay, 'full'))];
  assert.deepEqual(syncAutoShelves(legacy), legacy);
}

// The customer's 440 mm side has six openings bounded by seven crossbars.
const tall = cabinet('2020', false, width, 2280);
const mid = stacked.find(item => item.id === 'left-400')!;
for (const y of [245, 625, 1050, 1470, 1850]) {
  tall.push({ ...mid, id: 'level-' + y, position: [mid.position[0], y, 0] });
}
const [longFace] = detectSideFrames(tall, new Set(['level-1050']));
const longBoard = assemble(longFace, 'full');
assert.deepEqual([longBoard[0].width, longBoard[0].height, longBoard.length - 1], [440, 2280, 8]);
assert.equal(detectSideFrames(tall, undefined, 'inset').filter(face => face.side === 'left').length, 6);
assert.deepEqual(syncAutoShelves([...tall, ...longBoard]), [...tall, ...longBoard]);
const shifted = syncAutoShelves([...tall.map(item => item.id === 'level-625'
  ? { ...item, position: [mid.position[0], 456, 0] as Point } : item), ...longBoard]);
assert.equal(shifted.find(i => i.id === longBoard[0].id)?.height, 2280);
assert.ok(shifted.filter(i => i.variantId === 'catalog-no3').every(i => Math.abs(i.position[1] - 456) >= 20),
  'a horizontal rail at a nominal fixing position moves the bracket clear of that rail');
const oversize = detectSideFrames(cabinet('2020', true, width, 2441));
assert.equal(oversize.length, 3);
assert.ok(oversize.every(f => getShelfPlan(f, { mode: 'full', thickness: 12 }).error === 'board_size'));

// A sheet may rotate. Crossing either physical boundary by even 1 mm requires consent.
const fullOptions = { mode: 'full', thickness: 12, id } as const;
for (const [w, h] of [[2440, 1220], [1220, 2440], [1210, 2410], [440, 2280]]) {
  const back = detectSideFrames(cabinet('2020', true, w, h)).find(f => f.side === 'back')!;
  assert.equal(getShelfPlan(back, fullOptions).split, undefined);
  assert.equal(buildShelfAssembly(back, fullOptions).items.filter(i => i.kind === 'marine_board').length, 1);
}
for (const [w, h, columns, rows] of [[1540, 2280, 2, 1], [2440, 1221, 2, 1], [2441, 1220, 2, 1],
  [440, 2441, 1, 2], [3001, 1500, 3, 1], [1500, 3001, 1, 3], [3000, 3000, 3, 2]]) {
  const parts = cabinet('2020', true, w, h);
  const back = detectSideFrames(parts).find(f => f.side === 'back')!;
  const plan = getShelfPlan(back, fullOptions);
  assert.deepEqual([plan.split?.columns, plan.split?.rows], [columns, rows]);
  assert.deepEqual(buildShelfAssembly(back, fullOptions), { items: [], error: 'board_size' });
  const result = buildShelfAssembly(back, { ...fullOptions, confirmSplit: true });
  assert.equal(result.error, undefined);
  const boards = result.items.filter(i => i.kind === 'marine_board');
  assert.equal(boards.length, columns * rows);
  assert.equal(result.items.length - boards.length, plan.hardwareCount);
  assert.equal(boards.reduce((area, b) => area + b.width! * b.height!, 0), w * h);
  for (const board of boards) {
    assert.ok(Math.min(board.width!, board.height!) <= 1220 && Math.max(board.width!, board.height!) <= 2440);
    assert.ok(Math.abs(board.width! - w / columns) < 1 && Math.abs(board.height! - h / rows) < 1);
    const bounds = box(board);
    assert.ok(bounds.min.x >= -w / 2 - 1e-5 && bounds.max.x <= w / 2 + 1e-5 && bounds.min.y >= -1e-5 && bounds.max.y <= h + 1e-5);
    disjoint(board, [...parts, ...boards.filter(other => other !== board)]);
    const hardware = result.items.filter(i => i.attachedProfileIds?.includes(board.id));
    assert.equal(hardware.length, Math.max(board.width!, board.height!) > 1600 ? 8 : 6);
    for (const part of hardware) {
      assert.equal(part.variantId, 'catalog-no3');
      const host = parts.find(i => i.id === part.attachedProfileIds![1])!;
      const point = new Vector3(...part.position);
      assert.ok(box(host).expandByScalar(0.01).containsPoint(point), 'a seam must not be used as a rail');
      assert.ok(bounds.expandByScalar(0.01).containsPoint(point));
    }
  }
  const scene = [...parts, ...result.items];
  assert.ok(detectSideFrames(scene).find(f => f.side === 'back')?.occupied);
  assert.deepEqual(syncAutoShelves(scene), scene);
  const removed = expandAutoShelfRemovalIds(scene, new Set([boards[0].id]));
  const rest = scene.filter(i => !removed.has(i.id));
  assert.equal(rest.filter(i => i.kind === 'marine_board').length, boards.length - 1);
  assert.deepEqual(syncAutoShelves(rest), rest);
  const movedSplit = syncAutoShelves(scene.map(i => i.kind === 'profile'
    ? { ...i, position: [i.position[0] + 90, i.position[1] + 10, i.position[2]] as Point } : i));
  for (const part of result.items) {
    const next = movedSplit.find(i => i.id === part.id)!;
    assert.deepEqual(next.position, [part.position[0] + 90, part.position[1] + 10, part.position[2]]);
  }
}

// Segmented posts butt against a through rail. A true gap must not be bridged.
const segmented = stacked.flatMap<ShelfSceneItem>(item => {
  if (item.id === 'left-400') return [{ ...item, length: depth }];
  if (!item.id.startsWith('post-') || item.position[0] > 0) return [item];
  return [195, 605].map(y => ({ ...item, id: item.id + '-' + y, position: [item.position[0], y, item.position[2]] as Point, length: 390 }));
});
const continuous = detectSideFrames(segmented).filter(f => f.side === 'left');
assert.equal(continuous.length, 1);
assert.equal(assemble(continuous[0], 'full')[0].height, 800);
const broken = segmented.map(item => item.id.endsWith('-195') ? { ...item, length: 386 } : item);
assert.ok(!detectSideFrames(broken).some(f => f.side === 'left' && f.outer.front - f.outer.back === 800));

const frame = cabinet('2020');
const open = frame.map(item => item.id === 'right-790' ? { ...item, length: item.length! - 2 } : item);
assert.ok(!detectSideFrames(open).some(f => f.side === 'right'), 'a 1 mm air gap at each end breaks the frame');
const blocked = detectSideFrames([...frame, { ...frame[0], id: 'external-post', length: 500,
  position: [width / 2 + 10, height / 2, 0] }]).find(f => f.side === 'right')!;
assert.equal(getShelfPlan(blocked, { mode: 'full', thickness: 12 }).error, 'obstructed');
assert.equal(getShelfPlan(blocked, { mode: 'inset', thickness: 12 }).error, undefined);
const sidePanel = assemble(detectSideFrames(frame).find(f => f.side === 'right')!, 'inset');
const shelves = detectShelfFrames(frame).flatMap(f => assemble(f, 'inset'));
const mixed = [...frame, ...sidePanel, ...shelves];
assert.equal(detectSideFrames(mixed).filter(f => f.occupied).length, 1);
assert.equal(detectShelfFrames(mixed).filter(f => f.occupied).length, 2);
disjoint(sidePanel[0], shelves.filter(item => item.kind === 'marine_board'));
assert.deepEqual(expandAutoShelfRemovalIds(mixed, new Set([sidePanel[0].id])), new Set(sidePanel.map(i => i.id)));
assert.deepEqual(expandAutoShelfRemovalIds(mixed, new Set([sidePanel[1].id])), new Set([sidePanel[1].id]));
const post = sidePanel[0].attachedProfileIds!.find(host => host.startsWith('post-'))!;
assert.deepEqual(expandAutoShelfRemovalIds(mixed, new Set([post])), new Set([post, ...sidePanel.map(i => i.id)]));
const tallerFrame = cabinet('2020', false, width, height + 100).map((part, i) => ({ ...part, id: frame[i].id }));
const taller = syncAutoShelves([...tallerFrame, ...sidePanel]);
const resized = taller.find(item => item.id === sidePanel[0].id)!;
assert.equal(resized.height, sidePanel[0].height! + 100);
assert.equal(resized.position[1], sidePanel[0].position[1] + 50);
const moved = syncAutoShelves(mixed.map(item => item.kind !== 'profile' ? item : {
  ...item, position: [item.position[0] + 75, item.position[1] + 55, item.position[2] - 35] as Point,
}));
for (const old of [...sidePanel, ...shelves]) {
  const part = moved.find(item => item.id === old.id)!;
  assert.deepEqual(part.position, [old.position[0] + 75, old.position[1] + 55, old.position[2] - 35]);
  assert.deepEqual(part.attachedProfileIds, old.attachedProfileIds);
}
assert.deepEqual(syncAutoShelves(moved), moved);
assert.equal(syncAutoShelves(moved.filter(i => i.id !== sidePanel[1].id)).length, moved.length - 1);

// The two outside runs of the L meet at a shared post. The elbow is internal,
// and neither the main opening nor the rotated opening may become a side panel.
for (const frame of ['2020', '2040_2020', '2047_2020', '3030'] as const) for (const side of ['left', 'right'] as const) {
  const thickness = frame === '3030' ? 18 : 12;
  const corner = planCornerWardrobe({ ...CORNER_DEFAULTS, frame, side, shelfTops: [1100] });
  assert.ok(corner.payload);
  const parts: ShelfSceneItem[] = corner.payload.items;
  const solids = parts.filter(i => i.kind === 'marine_board' || i.kind === 'profile');
  const { length, depth, mainDepth } = CORNER_DEFAULTS;
  const join = mainDepth - depth / 2;
  const outside = (side === 'right' ? 1 : -1) * length / 2;
  const elbowPosts = solids.filter(item => {
    if (item.kind !== 'profile') return false;
    const bounds = box(item);
    return bounds.max.y - bounds.min.y > 2000 && bounds.min.x <= outside + 1e-5 && bounds.max.x >= outside - 1e-5
      && bounds.min.z <= join + 1e-5 && bounds.max.z >= join - 1e-5;
  });
  assert.equal(elbowPosts.length, 1, `${frame}/${side}: a single outside elbow post`);
  const post = elbowPosts[0];
  const fronts = new Set(parts.filter(item => item.wardrobeFrontSetbackMm === 0).map(item => item.id));
  const installed: Record<ShelfMode, ShelfSceneItem[]> = { full: [], inset: [] };
  for (const mode of ['inset', 'full'] as const) {
    const panels = detectSideFrames(parts, undefined, mode);
    const rows = mode === 'full' ? 1 : 2;
    assert.equal(panels.length, 4 * rows, `${frame}/${side}: only exterior faces can be panelled`);
    assert.ok(fronts.size > 0 && panels.every(panel => panel.profileIds.every(id => !fronts.has(id))));
    const rear = panels.filter(f => f.side === 'back');
    assert.equal(rear.length, rows);
    assert.ok(rear.every(f => Math.abs(f.topY - depth / 2) < 1e-5), 'no back panel inside the elbow');
    const outer = panels.filter(f => f.side === side);
    assert.equal(outer.length, 2 * rows);
    assert.ok(outer.every(f => f.profileIds.includes(post.id)), `${frame}/${side}: both runs use the same post`);
    assert.ok(panels.filter(f => f.side !== 'back').every(f => Math.abs(f.topY - length / 2) < 1e-5),
      'the rotated front remains open');
    for (const panel of panels) {
      if (mode === 'full' && panel.side === 'back') {
        const plan = getShelfPlan(panel, { mode, thickness });
        assert.deepEqual([plan.width, plan.height, plan.error], [1540, 2280, 'board_size']);
        assert.deepEqual(plan.split?.sizes, [{ width: 770, height: 2280, quantity: 2 }]);
        const split = buildShelfAssembly(panel, { mode, thickness, id, confirmSplit: true });
        assert.equal(split.items.length, 18);
        for (const board of split.items.filter(item => item.kind === 'marine_board')) {
          disjoint(board, [...solids, ...installed[mode]]);
          installed[mode].push(board);
        }
        continue;
      }
      const [board] = assemble(panel, mode);
      disjoint(board, [...solids, ...installed[mode]]);
      installed[mode].push(board);
    }
  }
}

// Compact clear openings (such as TROFAST's 55 mm top row and bays above a
// full-overlay horizontal shelf) still receive inset panels and 8 non-overlapping supports.
{
  const compact = cabinet('2020', false, 340, 235);
  const rearMid = compact.find(i => i.id === 'back-10')!;
  compact.push({ ...rearMid, id: 'back-150', position: [0, 150, rearMid.position[2]] });
  const rearBays = detectSideFrames(compact, undefined, 'inset').filter(f => f.side === 'back');
  assert.equal(rearBays.length, 2, 'both 120 mm bottom bay and 55 mm top bay are detected');
  for (const bay of rearBays) {
    const installed = assemble(bay, 'inset');
    assert.equal(installed[0].height, Math.round(bay.inner.front - bay.inner.back - 2));
    disjoint(installed[0], compact);
  }

  const compactOverlay = cabinet('3030', false, 640, 210);
  const midY = 105;
  for (const [prefix, len, pos, rot] of [
    ['back', 580, [0, midY, -205], [0, 0, 0]],
    ['front', 580, [0, midY, 205], [0, 180, 0]],
    ['left', 380, [-305, midY, 0], [0, 90, 0]],
    ['right', 380, [305, midY, 0], [0, -90, 0]],
  ] as const) {
    compactOverlay.push({ id: `${prefix}-${midY}`, kind: 'profile', name: '3030', variantId: '3030',
      colorId: 'natural', quantity: 1, length: len, position: [...pos], rotation: [...rot] });
  }
  const fullShelves = detectShelfFrames(compactOverlay, undefined, 'full').slice(0, 2)
    .flatMap(f => buildShelfAssembly(f, { mode: 'full', thickness: 18, id }).items);
  const withShelves = [...compactOverlay, ...fullShelves];
  const coveredRearBays = detectSideFrames(withShelves, undefined, 'inset').filter(f => f.side === 'back');
  assert.equal(coveredRearBays.length, 2, '42 mm clear bays above 18 mm full shelves remain fillable');
  const rearInstalled = coveredRearBays.flatMap(f => assemble(f, 'inset'));
  assert.deepEqual(syncAutoShelves([...withShelves, ...rearInstalled]).slice(withShelves.length), rearInstalled);
}

console.log('Side panel orientation, seams, fittings, occupancy, editing and L-corner checks passed.');
