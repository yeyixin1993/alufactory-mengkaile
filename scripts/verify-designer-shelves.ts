import assert from 'node:assert/strict';
import { Euler, MathUtils, Quaternion } from 'three';
import { inspectBoardCutoutDependencies } from '../utils/boardCutouts';
import { inspectInterference } from '../utils/designerInterference';
import { planMarineSplit, splitLoosePanel } from '../utils/marinePanelSplit';
import { buildWardrobeTemplate, WARDROBE_12MM_BOARD_SUPPORT_PRICE, WARDROBE_18MM_BOARD_SUPPORT_PRICE } from '../utils/parametricFurniture';
import { buildShelfAssembly, detectShelfFrames, expandAutoShelfRemovalIds, getShelfPlan, syncAutoShelves, type ShelfSceneItem } from '../utils/designerShelves';

let counter = 0;
const id = () => `generated-${++counter}`;
const profile = (id: string, series: '2020' | '3030', length: number, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): ShelfSceneItem => ({
  id, kind: 'profile', variantId: series, name: series, colorId: 'natural', quantity: 1, length, position, rotation,
});
const rectangle = (series: '2020' | '3030' = '2020', width = 600, depth = 400, y = 300): ShelfSceneItem[] => {
  const s = Number(series.slice(0, 2));
  return [
    profile('left', series, depth, [-(width - s) / 2, y, 0], [0, 90, 0]),
    profile('right', series, depth, [(width - s) / 2, y, 0], [0, -90, 0]),
    profile('front', series, width - 2 * s, [0, y, (depth - s) / 2]),
    profile('back', series, width - 2 * s, [0, y, -(depth - s) / 2], [0, 180, 0]),
  ];
};
const source = rectangle();
const [frame] = detectShelfFrames(source);
assert.equal(detectShelfFrames(source).length, 1);
assert.deepEqual(frame.outer, { left: -300, right: 300, front: 200, back: -200 });
assert.deepEqual(getShelfPlan(frame, { mode: 'inset', thickness: 12 }), { width: 558, height: 358, boardY: 304, hardwareCount: 8 });
const inset = buildShelfAssembly(frame, { mode: 'inset', thickness: 12, id }).items;
assert.equal(inset.length, 9);
assert.equal(inset.filter(item => item.shelfSupportType === 'board_12mm' && item.accessoryPrice === WARDROBE_12MM_BOARD_SUPPORT_PRICE).length, 8);
assert.ok(inset.slice(1).every(item => item.position[1] + item.height! / 2 === inset[0].position[1] - 6));
assert.ok(inset.slice(1).every(item => item.attachedProfileIds?.includes(inset[0].id)));
assert.equal(getShelfPlan(frame, { mode: 'inset', thickness: 18 }).error, 'support_thickness');
const full = buildShelfAssembly(frame, { mode: 'full', thickness: 18, id }).items;
assert.equal(full.length, 5);
assert.equal(full[0].width, 600);
assert.equal(full[0].height, 400);
assert.equal(full[0].position[1], 319);
assert.ok(full.slice(1).every(item => item.kind === 'imported_component' && item.variantId === 'catalog-no3' && item.accessoryProfileSize === '2020'));
assert.ok(full.slice(1).every(item => item.remark?.includes('示意')));
assert.equal(getShelfPlan(detectShelfFrames([...source, ...inset])[0], { mode: 'inset', thickness: 12 }).error, 'occupied');
assert.equal(detectShelfFrames([...source, ...inset], new Set([inset[0].id])).length, 1, 'board selection does not hide frames');
assert.equal(buildShelfAssembly(detectShelfFrames([...source, ...full])[0], { mode: 'full', thickness: 12, id }).items.length, 0, 'repeated add never duplicates');
assert.equal(detectShelfFrames(source.slice(1)).length, 0, 'incomplete frame');
assert.equal(detectShelfFrames(source.map(item => item.id === 'front' ? { ...item, length: 558 } : item)).length, 0, '1mm connection gap');
assert.equal(detectShelfFrames(source.map(item => item.id === 'front' ? { ...item, length: 600 } : item)).length, 0, 'interfering rails');
assert.equal(detectShelfFrames(source.map(item => item.id === 'front' ? { ...item, position: [0, 301, 190] } : item)).length, 0, 'non-coplanar rails');
const [large] = detectShelfFrames(rectangle('2020', 2500));
assert.equal(getShelfPlan(large, { mode: 'full', thickness: 12 }).error, 'board_size');
for (const series of ['2020', '3030'] as const) {
  const rails = rectangle(series, 3103, 1650);
  const [frame] = detectShelfFrames(rails);
  const thickness = series === '2020' ? 12 : 18;
  const options = { mode: 'inset', thickness, id, confirmSplit: true } as const;
  const split = buildShelfAssembly(frame, options);
  assert.equal(split.error, undefined);
  const panels = split.items.filter(i => i.kind === 'marine_board');
  assert.equal(panels.length, 3);
  assert.equal(panels.reduce((w, i) => w + i.width!, 0), 3103 - (series === '2020' ? 42 : 62));
  for (const piece of panels) {
    const supports = split.items.filter(i => i.attachedProfileIds?.includes(piece.id));
    assert.equal(supports.length, 8);
    assert.ok(supports.every(i => i.shelfSupportType === `board_${thickness}mm` && ['front','back'].includes(i.attachedProfileIds![1])));
  }
  assert.deepEqual(syncAutoShelves([...rails, ...split.items]), [...rails, ...split.items]);
  assert.equal(buildShelfAssembly(frame, { ...options, thickness: 5 }).error, 'support_thickness');
}
const original = { ...full[0], position: [10, 20, 30], rotation: [0, 90, 0], remark: '定制', quantity: 2 } as ShelfSceneItem;
const loose = splitLoosePanel(original, planMarineSplit(2441, 600)!, id);
assert.deepEqual(loose.map(i => [i.width, i.position, i.quantity, i.remark]), [
  [1221, [10, 20, 640], 2, '定制'], [1220, [10, 20, -580.5], 2, '定制'],
]);
assert.equal(loose[0].id, original.id);
assert.notEqual(loose[1].id, original.id);
assert.equal(planMarineSplit(1220, 2440), undefined);
assert.equal(planMarineSplit(Infinity, 1000), undefined);

for (const w of [1220, 1540]) {
  const rails = rectangle('2020', w, 2280);
  const assembly = buildShelfAssembly(detectShelfFrames(rails)[0], { mode: 'full', thickness: 5, id, confirmSplit: true });
  const oldBoards = assembly.items.filter(i => i.kind === 'marine_board');
  const enlarged = rectangle('2020', w === 1220 ? 1221 : 2441, 2280);
  const invalid = syncAutoShelves([...enlarged, ...assembly.items]);
  const held = invalid.filter(i => i.kind === 'marine_board');
  assert.equal(held.length, w === 1220 ? 1 : 2);
  assert.ok(held.every(i => i.panelFitError === 'board_size'));
  assert.deepEqual(held.map(i => [i.position, i.width]), oldBoards.map(i => [i.position, i.width]));
  assert.deepEqual(syncAutoShelves([...rails, ...invalid.slice(rails.length)]), [...rails, ...assembly.items]);
}
const [rotated] = detectShelfFrames(rectangle('2020', 600, 1800));
assert.equal(getShelfPlan(rotated, { mode: 'full', thickness: 12 }).error, undefined, 'sheet rotates within2440x1220');
const [frame30] = detectShelfFrames(rectangle('3030'));
const inset30 = buildShelfAssembly(frame30, { mode: 'inset', thickness: 18, id }).items;
assert.equal(inset30[0].width, 538);
assert.equal(inset30[0].height, 338);
assert.equal(inset30[0].position[1], 306);
assert.ok(inset30.slice(1).every(item => item.shelfSupportType === 'board_18mm' && item.accessoryPrice === WARDROBE_18MM_BOARD_SUPPORT_PRICE));

let resized = full;
for (const [w, h, count] of [[801, 400, 6], [800, 1601, 8], [800, 800, 4]]) {
  const rails = rectangle('2020', w, h);
  const rebuilt = syncAutoShelves([...rails, ...resized]);
  assert.deepEqual(syncAutoShelves(rebuilt), rebuilt);
  resized = rebuilt.slice(rails.length);
  assert.equal(resized[0].id, full[0].id);
  assert.equal(resized.length, 1 + count);
  assert.equal(new Set(rebuilt.map(item => item.id)).size, rebuilt.length);
  assert.ok(resized.slice(1).every(item => item.attachedProfileIds![0] === full[0].id));
}
assert.equal(syncAutoShelves([...rectangle('2020', 801, 400), ...full.slice(0, -1)]).length, 8, 'preserve manual removals');
const obstruction = profile('pillar', '2020', 400, [0, 400, 0], [0, 0, 90]);
assert.equal(getShelfPlan(detectShelfFrames([...source, obstruction])[0], { mode: 'inset', thickness: 12 }).error, 'obstructed');

// A rotated return and a straight cabinet may meet or have a narrow installation
// seam. In both cases each opening uses the nearest rail, never one from the other
// cabinet. Wide 2040/2047 posts complete the short depth rails at storage levels.
for (const [frame, edge] of [
  ['2020', 'open'], ['2040_2020', 'open'], ['2040_2020', 'sealed'],
  ['2047_2020', 'sealed'], ['3030', 'open'], ['3030', 'sealed'],
] as const) {
  const thickness = frame === '3030' ? 18 : 12;
  const empty = buildWardrobeTemplate(1540, 440, 2280, 0, 2, frame, 'none', edge).items.filter(i => i.kind === 'profile');
  const ends = detectShelfFrames(empty as ShelfSceneItem[]);
  assert.equal(ends.length, 4, `${frame}/${edge}: both columns accept top and bottom shelves without intermediate rails`);
  for (const bay of ends) assert.equal(getShelfPlan(bay, { mode: 'inset', thickness }).error, undefined);
  const main = buildWardrobeTemplate(1540, 440, 2280, 1, 2, frame, 'none', edge).items.filter(i => i.kind === 'profile');
  const turning = buildWardrobeTemplate(1058, 500, 2280, 1, 2, frame, 'none', edge).items.filter(i => i.kind === 'profile');
  for (const side of [-1, 1]) for (const gap of [0, 2]) {
    const spin = new Quaternion().setFromEuler(new Euler(0, -side * Math.PI / 2, 0));
    const rotated = turning.map(item => {
      const [x, y, z] = item.position;
      const angles = new Euler().setFromQuaternion(new Quaternion()
        .setFromEuler(new Euler(...item.rotation.map(MathUtils.degToRad) as [number, number, number])).premultiply(spin));
      return { ...item, id: 'return-' + item.id,
        position: [side * (520 - z), y, 220 + gap + 529 + side * x] as [number, number, number],
        rotation: [angles.x, angles.y, angles.z].map(v => Math.round(MathUtils.radToDeg(v))) as [number, number, number] };
    });
    const joined = [...main, ...rotated] as ShelfSceneItem[];
    const bays = detectShelfFrames(joined);
    assert.equal(bays.length, 12, `${frame}/${edge}: two columns in each arm at top, middle and bottom`);
    for (const bay of bays) {
      assert.equal(new Set(bay.profileIds.map(host => host.startsWith('return-'))).size, 1, 'no cross-module opening');
      const assembly = buildShelfAssembly(bay, { mode: 'inset', thickness, id });
      assert.equal(assembly.items.length, 9);
      assert.equal(assembly.items[0].position[1] + thickness / 2, bay.topY);
      assert.ok(assembly.items.slice(1).every(part => {
        const rail = joined.find(i => i.id === part.attachedProfileIds![1]);
        return rail && !['2040', '2040-N1-20', '2047'].includes(rail.variantId!);
      }), 'a wide upright may bridge a boundary but is never a shelf-support rail');
    }
  }
}

const n1 = source.map(item => item.id === 'front'
  ? { ...item, variantId: '2020-N1', rotation: [90, 0, 0] as [number, number, number] }
  : item);
assert.equal(detectShelfFrames(n1).length, 1, 'sealed A face points out of the bay');
assert.equal(detectShelfFrames(n1.map(i => i.id === 'front' ? { ...i, rotation: [-90, 0, 0] } : i)).length, 0,
  'a sealed inward face cannot receive shelf fittings');

// Existing per-bay overlays keep their original centre seam when reopened.
const adjacent: ShelfSceneItem[] = [
  profile('L', '2020', 400, [-590, 300, 0], [0, 90, 0]),
  profile('M', '2020', 400, [0, 300, 0], [0, 90, 0]),
  profile('R', '2020', 400, [590, 300, 0], [0, 90, 0]),
  profile('FL', '2020', 570, [-295, 300, 190]), profile('BL', '2020', 570, [-295, 300, -190]),
  profile('FR', '2020', 570, [295, 300, 190]), profile('BR', '2020', 570, [295, 300, -190]),
];
const bays = detectShelfFrames(adjacent);
assert.equal(bays.length, 2);
const bayBoards = bays.map(bay => buildShelfAssembly(bay, { mode: 'full', thickness: 12, id }).items[0]);
assert.ok(bayBoards[0].position[0] + bayBoards[0].width! / 2 <= bayBoards[1].position[0] - bayBoards[1].width! / 2 - 1);
assert.deepEqual(detectShelfFrames(adjacent, new Set(['FL']))[0].cover, bays[0].cover, 'selection must not change shared divider limits');
const overlay = { mode: 'full', thickness: 12, id } as const;
const oldOverlays = [...adjacent, ...bays.flatMap(bay => buildShelfAssembly(bay, overlay).items)];
assert.deepEqual(syncAutoShelves(oldOverlays), oldOverlays);

// New full shelves span the physical divider even when only one bay was selected.
for (const selected of [undefined, new Set(['FL']), new Set(['M']), new Set(bays[0].profileIds)]) {
  const spans = detectShelfFrames(adjacent, selected, 'full');
  assert.equal(spans.length, 1);
  const [board, ...brackets] = buildShelfAssembly(spans[0], overlay).items;
  assert.deepEqual([board.width, board.height, brackets.length], [1200, 400, 6]);
  assert.ok(brackets.every(i => i.variantId === 'catalog-no3' && !i.attachedProfileIds!.includes('M')));
}
// Continuous front/back rails allow a middle bracket to be centered over
// the divider. Require it to move by the full seat width onto a clear span.
const continuous = [...rectangle('2020', 1200), profile('mid', '2020', 360, [0, 300, 0], [0, 90, 0])];
const [span] = detectShelfFrames(continuous, undefined, 'full');
const assembled = buildShelfAssembly(span, overlay);
assert.equal(assembled.items.length, 7);
assert.ok(assembled.items.slice(1).every(i => Math.abs(i.position[0]) >= 20));
const bothInsets = bays.flatMap(bay => buildShelfAssembly(bay, { mode: 'inset', thickness: 12, id, colorId: 'wood_oak' }).items);
const replace = buildShelfAssembly(detectShelfFrames([...adjacent, ...bothInsets], undefined, 'full')[0], overlay);
assert.equal(replace.items[0].colorId, 'wood_oak');
assert.deepEqual(new Set(replace.replaceIds), new Set(bothInsets.map(i => i.id)));
for (const patch of [{ autoGenerated: false }, { lockedPosition: false }, { quantity: 2 }, { pegHolePattern: 'round' as const }]) {
  const protectedBay = [...adjacent, ...bothInsets.map(i => i === bothInsets[0] ? { ...i, ...patch } : i)];
  const blocked = buildShelfAssembly(detectShelfFrames(protectedBay, undefined, 'full')[0], overlay);
  assert.deepEqual(blocked, { error: 'occupied', items: [] }, 'no partial replacement when one board must be preserved');
}
const independent = [...source, ...source.map(i => ({ ...i, id: 'next-' + i.id,
  position: [i.position[0] + 600, 300, i.position[2]] as [number, number, number] }))];
assert.deepEqual(detectShelfFrames(independent, undefined, 'full').map(f => getShelfPlan(f, overlay).width),
  [600, 600], 'touching cabinets without a common rail remain independent');

// Legacy 3030 template insets have only the support-to-board link. Merge first,
// then ask about stock limits. A split through a divider post clips both cuts.
for (const [width, columns] of [[2440, 3], [2600, 2]]) {
  const rack = buildWardrobeTemplate(width, 450, 900, 1, columns, '3030', 'caster', 'open').items as ShelfSceneItem[];
  assert.equal(detectShelfFrames(rack).length, 3 * columns);
  const spans = detectShelfFrames(rack, undefined, 'full');
  assert.deepEqual(spans.map(f => f.topY), [110, 505, 900]);
  const middle = spans[1];
  const plan = getShelfPlan(middle, overlay);
  assert.deepEqual([plan.width, plan.height, plan.reliefs?.length], [width, 450, (columns + 1) * 2]);
  const split = width > 2440;
  if (split) assert.deepEqual(buildShelfAssembly(middle, overlay), { items: [], error: 'board_size' }, 'no replacement before split confirmation');
  const assembly = buildShelfAssembly(middle, { ...overlay, confirmSplit: split });
  assert.equal(assembly.error, undefined);
  const old = rack.filter(i => assembly.replaceIds?.includes(i.id));
  const oldBoards = old.filter(i => i.kind === 'marine_board');
  assert.equal(oldBoards.length, columns);
  assert.ok(oldBoards.every(b => b.position[1] + b.thickness! / 2 === 505
    && old.filter(i => i.kind === 'shelf_support' && i.attachedProfileIds?.[0] === b.id).length === 8));
  assert.equal(old.length, 9 * columns);
  const next = [...rack.filter(i => !old.includes(i)), ...assembly.items];
  const boards = assembly.items.filter(i => i.kind === 'marine_board');
  assert.deepEqual(boards.map(b => b.width), split ? [1300, 1300] : [2440]);
  for (const board of boards) {
    assert.equal(assembly.items.filter(i => i.variantId === 'catalog-no3' && i.attachedProfileIds?.[0] === board.id).length, split ? 6 : 8);
    assert.equal(board.boardCutouts?.length, split ? 4 : 8);
    if (split) assert.equal(board.boardCutouts!.filter(c => c.widthMm === 15 && c.heightMm === 30).length, 2);
    assert.deepEqual(inspectBoardCutoutDependencies(board, next).issues, []);
  }
  assert.deepEqual(inspectInterference(next), []);
  assert.deepEqual(syncAutoShelves(next), next);
  assert.equal(buildShelfAssembly(detectShelfFrames(next, undefined, 'full')[1], overlay).error, 'occupied');
}

// An L uses two supported rectangular cuts, not a bounding rectangle over its void.
const lFrame: ShelfSceneItem[] = [
  profile('long-side', '2020', 900, [290, 300, 250], [0, 90, 0]),
  profile('long-left', '2020', 400, [-290, 300, 0], [0, 90, 0]),
  profile('long-back', '2020', 560, [0, 300, -190]),
  profile('elbow', '2020', 560, [0, 300, 190]),
  profile('return-left', '2020', 500, [110, 300, 450], [0, 90, 0]),
  profile('return-front', '2020', 160, [200, 300, 690]),
];
const lFrames = detectShelfFrames(lFrame);
assert.equal(lFrames.length, 2);
const lFull = detectShelfFrames(lFrame, undefined, 'full').map(frame => buildShelfAssembly(frame, overlay).items);
assert.equal(lFull.length, 2);
assert.ok(lFull.every(parts => parts.length === 5));
const longBoard = lFull[0][0], returnBoard = lFull[1][0];
assert.equal(longBoard.width, 600);
assert.equal(longBoard.height, 400);
assert.equal(returnBoard.width, 200);
assert.equal(returnBoard.position[2] - returnBoard.height! / 2, 201, 'return starts beyond entire shared rail');
assert.equal(returnBoard.position[2] - returnBoard.height! / 2 - (longBoard.position[2] + longBoard.height! / 2), 1, '1mm supported L seam');
assert.ok(returnBoard.position[0] - returnBoard.width! / 2 >= 100, 'return never covers the L void');
const rearBrackets = lFull[1].filter(part => part.attachmentKey?.includes(':back:'));
assert.equal(rearBrackets.length, 2);
assert.ok(rearBrackets.every(part => part.position[2] === 200 && returnBoard.position[2] - returnBoard.height! / 2 < part.position[2] + 20), 'No3 projects under the return beyond its1mm gap');
assert.equal(detectShelfFrames([...lFrame, ...lFull.flat()]).filter(frame => frame.occupied).length, 2);
const lInset = lFrames.map(frame => buildShelfAssembly(frame, { mode: 'inset', thickness: 12, id }).items[0]);
assert.equal(lInset[0].width, 558);
assert.equal(lInset[1].width, 158);
assert.ok(lInset[0].position[2] + lInset[0].height! / 2 < lInset[1].position[2] - lInset[1].height! / 2);
const stackedL = [...lFrame, ...lFrame.map(item => ({ ...item, id: `${item.id}-upper`, position: [item.position[0], 600, item.position[2]] as [number, number, number] }))];
const allLBoards = detectShelfFrames(stackedL).map(frame => buildShelfAssembly(frame, { mode: 'full', thickness: 12, id }).items[0]);
assert.equal(allLBoards.length, 4);
allLBoards.forEach((a, index) => allLBoards.slice(index + 1).forEach(b => {
  const penetrates = Math.abs(a.position[0] - b.position[0]) < (a.width! + b.width!) / 2 - 1e-6
    && Math.abs(a.position[1] - b.position[1]) < (a.thickness! + b.thickness!) / 2 - 1e-6
    && Math.abs(a.position[2] - b.position[2]) < (a.height! + b.height!) / 2 - 1e-6;
  assert.equal(penetrates, false, 'no full-board interior intersections across L bays or levels');
}));

// A complete elbow divider can split the long arm without breaking L ownership.
const threeBays = detectShelfFrames([...lFrame, profile('elbow-divider', '2020', 360, [110, 300, 0], [0, 90, 0])]);
assert.equal(threeBays.length, 3);
const threeBoards = threeBays.map(frame => buildShelfAssembly(frame, { mode: 'full', thickness: 12, id }).items[0]);
assert.equal(threeBoards[2].position[2] - threeBoards[2].height! / 2, 201);

// Reduced real customer1860mm plane: the return's right edge is400+post20+1040,
// while its left edge is one1460mm rail. There is no crossbar across the L void.
const customer1860: ShelfSceneItem[] = [
  profile('customer-front-return', '2020', 460, [-280, 1850, 1025], [-90, 0, 180]),
  profile('customer-back', '2020', 1500, [-800, 1850, -455], [180, 0, 0]),
  profile('customer-left', '2020', 400, [-1560, 1850, -245], [180, -90, 0]),
  profile('customer-front-left', '2020', 1020, [-1040, 1850, -35], [180, 0, 0]),
  profile('customer-elbow', '2020', 1460, [-520, 1850, 285], [0, -90, 0]),
  profile('customer-right-front', '2020', 1040, [-40, 1850, 495], [-90, 0, -90]),
  profile('customer-right-back', '2020', 400, [-40, 1850, -245], [180, -90, 0]),
  profile('customer-bridge-post', '2020', 2240, [-40, 1140, -35], [0, 0, -90]),
];
const customerFrames = detectShelfFrames(customer1860);
assert.equal(customerFrames.length, 2, 'both actual supported L bays are detected');
assert.ok(customerFrames.every(frame => frame.topY === 1860));
assert.deepEqual(customerFrames[1].inner, { left: -510, right: -50, back: -445, front: 1015 });
assert.deepEqual(getShelfPlan(customerFrames[1], { mode: 'inset', thickness: 12 }), { width: 458, height: 1458, boardY: 1854, hardwareCount: 8 });
assert.equal(customerFrames[1].profileIds.length, 6, 'four roles plus second rail and real bridge post, without unrelated hosts');
const customerAssemblies = customerFrames.map(frame => buildShelfAssembly(frame, { mode: 'inset', thickness: 12, id }).items);
assert.deepEqual(customerAssemblies.map(items => [items[0].width, items[0].height]), [[1018, 398], [458, 1458]]);
assert.ok(customerAssemblies.every(items => items.length === 9));
const customerRightBoard = customerAssemblies[1][0];
const customerRightSupports = customerAssemblies[1].filter(item => item.attachmentKey?.includes(':right:'));
assert.deepEqual(new Set(customerRightSupports.map(item => item.attachedProfileIds![1])), new Set(['customer-right-back', 'customer-right-front']), 'each support binds its true segment rather than the first rail');
for (const items of customerAssemblies) for (const support of items.slice(1)) {
  const host = customer1860.find(item => item.id === support.attachedProfileIds![1]);
  assert.ok(host && host.id !== 'customer-bridge-post', 'hardware has a real horizontal host');
  assert.equal(support.position[1] + 3, items[0].position[1] - 6, 'support top touches board underside');
  const alongZ = /customer-(left|elbow|right)/.test(host.id);
  const coordinate = support.position[alongZ ? 2 : 0];
  assert.ok(coordinate - 9 >= host.position[alongZ ? 2 : 0] - host.length! / 2 - 1e-6);
  assert.ok(coordinate + 9 <= host.position[alongZ ? 2 : 0] + host.length! / 2 + 1e-6, 'whole support footprint remains on its host rail');
}
const customerOverlay = detectShelfFrames(customer1860, undefined, 'full')[1];
assert.deepEqual(getShelfPlan(customerOverlay, overlay).reliefs?.map(box => box.post?.id), ['customer-bridge-post']);
const notched = buildShelfAssembly(customerOverlay, overlay).items[0];
assert.deepEqual(notched.boardCutouts?.map(c => [c.sourceId, c.xMm, c.yMm, c.widthMm, c.heightMm]),
  [['customer-bridge-post', 480, 420, 20, 20]], 'actual through-cut at the bridge post');
assert.deepEqual(inspectBoardCutoutDependencies(notched, customer1860).issues, []);
assert.deepEqual(inspectInterference([...customer1860, notched]), []);
assert.equal(inspectInterference([...customer1860, { ...notched, boardCutouts: undefined }]).length, 1, 'a solid board still collides');
assert.equal(detectShelfFrames(customer1860.filter(item => item.id !== 'customer-bridge-post')).length, 1, 'a real20mm gap is not silently bridged');
assert.equal(detectShelfFrames(customer1860.map(item => item.id === 'customer-bridge-post'
  ? { ...item, position: [-40, 1140, -34] } : item)).length, 1, 'a misplaced post leaves a real1mm gap');
assert.equal(detectShelfFrames(customer1860.map(item => item.id === 'customer-bridge-post'
  ? { ...item, length: 100, position: [-40, 1700, -35] } : item)).length, 1, 'a post below the shelf cannot bridge its boundary');
const customerInstalled = [...customer1860, ...customerAssemblies.flat()];
assert.equal(detectShelfFrames(customerInstalled).filter(frame => frame.occupied).length, 2);
assert.deepEqual(syncAutoShelves(customerInstalled), customerInstalled, 'composite boundary synchronization is idempotent');
const customerDelete = expandAutoShelfRemovalIds(customerInstalled, new Set([customerRightBoard.id]));
assert.equal(customerDelete.size, 9, 'delete only right board and its eight owned supports');
assert.ok(customerAssemblies[0].every(item => !customerDelete.has(item.id)));
assert.deepEqual(customerInstalled.filter(item => customerDelete.has(item.id)).map(item => item.id).sort(), customerAssemblies[1].map(item => item.id).sort());
const customerMoved = customerInstalled.map(item => ({ ...item, position: [item.position[0] + (item.kind === 'profile' ? 100 : 0), item.position[1], item.position[2]] as [number, number, number] }));
const customerSynced = syncAutoShelves(customerMoved);
customerAssemblies.flat().forEach(item => {
  const moved = customerSynced.find(entry => entry.id === item.id)!;
  assert.equal(moved.position[0], item.position[0] + 100);
  assert.deepEqual(moved.attachedProfileIds, item.attachedProfileIds);
});
assert.deepEqual(syncAutoShelves(customerSynced), customerSynced);
// Composite boundaries also support overlay when the real bridge ends flush at
// frame top. Both rectangular panels avoid overlap and the L-shaped empty area.
const flushBridge = customer1860.map(item => item.id === 'customer-bridge-post'
  ? { ...item, length: 100, position: [-40, 1810, -35] as [number, number, number] } : item);
const compositeFull = detectShelfFrames(flushBridge).map(frame => buildShelfAssembly(frame, { mode: 'full', thickness: 12, id }).items[0]);
assert.ok(compositeFull.every(Boolean));
assert.ok(compositeFull[0].position[0] + compositeFull[0].width! / 2 <= compositeFull[1].position[0] - compositeFull[1].width! / 2 - 1);
assert.ok(compositeFull[0].position[2] + compositeFull[0].height! / 2 <= -25);
assert.ok(compositeFull[1].position[0] - compositeFull[1].width! / 2 >= -530, 'no board spans the L void');

// Valid frame translation updates the entire owned assembly, preserving IDs.
const translated = source.map(item => ({ ...item, position: item.position.map((n, i) => n + (i === 0 ? 100 : 0)) as [number, number, number] }));
const synchronized = syncAutoShelves([...translated, ...inset]);
for (const old of inset) {
  const current = synchronized.find(item => item.id === old.id)!;
  assert.equal(current.position[0], old.position[0] + 100);
  assert.equal(current.position[1], old.position[1]);
}
assert.deepEqual(syncAutoShelves(synchronized), synchronized, 'sync is idempotent');
const withoutSupport = syncAutoShelves(synchronized.filter(item => item.id !== inset[1].id));
assert.equal(withoutSupport.length, synchronized.length - 1, 'do not regenerate deliberately removed hardware');
assert.equal(expandAutoShelfRemovalIds([...source, ...inset], new Set([inset[0].id])).size, 9);
assert.equal(expandAutoShelfRemovalIds([...source, ...inset], new Set(['left'])).size, 10);
assert.equal(expandAutoShelfRemovalIds([...source, ...inset], new Set([inset[1].id])).size, 1);
console.log('Automatic shelf geometry, fittings, occupancy, synchronization and deletion checks passed.');
