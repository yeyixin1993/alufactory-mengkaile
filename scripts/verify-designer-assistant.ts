import assert from 'node:assert/strict';
import { interferenceReport, planAssistantCommand, validateAssistantPlan, type AssistantContext, type AssistantPlan } from '../utils/designerAssistant';
import { expandAutoShelfRemovalIds, syncAutoShelves } from '../utils/designerShelves';
import { inspectInterference } from '../utils/designerInterference';
import { buildWardrobeTemplate } from '../utils/parametricFurniture';

type Item = AssistantContext['items'][number];
let sequence = 0;
const id = () => 'part-' + ++sequence;
function scene(items: Item[] = [], selectedIds: string[] = []): AssistantContext {
  return {
    items, selectedIds, id,
    profile: variantId => ({
      id: id(), name: '型材', kind: 'profile', colorId: 'natural', variantId, quantity: 1,
      length: 500, position: [0, 0, 0], rotation: [0, 0, 0],
    }),
    synchronize: syncAutoShelves,
    remove: ids => {
      const deleting = expandAutoShelfRemovalIds(items, new Set(ids));
      return items.filter(item => !deleting.has(item.id));
    },
    color: (item, colorId) => ({ ...item, colorId }),
    estimate: rows => rows.reduce((sum, item) => sum + 1.5 * (Number(!!item.tappingLeft) + Number(!!item.tappingRight)), 0),
  };
}

function run(ctx: AssistantContext, input: string) {
  const before = structuredClone(ctx.items);
  const plan = planAssistantCommand(ctx, input);
  assert.ok(plan, `Unexpected fallback for ${input}`);
  const checked = validateAssistantPlan(ctx, plan);
  assert.deepEqual(ctx.items, before, `Preview must be pure for ${input}`);
  return checked;
}

function proposal(ctx: AssistantContext, input: string, confirm = true) {
  const plan = run(ctx, input);
  assert.ok(plan.items, `${input} — ${plan.message}`);
  if (confirm) assert.ok(plan.requiresConfirm, input);
  assert.equal(new Set(plan.items.map(it => it.id)).size, plan.items.length, 'unique part identities');
  return { ...plan, items: plan.items };
}

function noEdit(ctx: AssistantContext, commands: string[]) {
  for (const text of commands) {
    const plan = planAssistantCommand(ctx, text);
    assert.equal(plan?.items, undefined, `Unsafe action for ${text}`);
    assert.equal(plan?.history, undefined, text);
  }
}

const empty = scene();
const missingLength = run(empty, '想做一根3030型材');
assert.equal(planAssistantCommand(empty, '1.2米', missingLength.followUp)?.items?.[0].length, 1200);
const missingHeight = run(empty,'搭一个2020框架宽800深400');
assert.equal(planAssistantCommand(empty,'高1000',missingHeight.followUp)?.items?.length,12);
assert.equal(planAssistantCommand(empty,'先不要做',missingLength.followUp)?.items,undefined);
const first = proposal(empty, '新增一根2020型材长800mm');
const beam = first.items[0];
assert.equal(beam.length, 800);
assert.deepEqual(first.selection, [beam.id]);
const selected = scene(first.items, first.selection);
const upright = proposal(selected, '新增一根3030立柱长1.8米').items[1];
assert.equal(upright.variantId, '3030');
assert.equal(upright.length, 1800);
assert.deepEqual(upright.rotation, [0, 0, 90]);
for (const model of ['20100', '2020R', '2040-N1-20']) {
  assert.equal(proposal(empty, `新增一根${model}型材长800mm`).items[0].variantId, model);
}
noEdit(empty, ['新增一根2020型材长20mm', '新增一根2020型材长3151mm', '新增一根长-800mm的3030型材',
  '生成2040框架 宽1000 深500 高800', '生成2020框架 宽1000 深500', '生成L型框架 宽1000 深500 高800']);
noEdit(selected, ['两端攻丝多少钱', '两端攻丝会不会太贵', '要不要两端攻丝', '如何左端攻丝', '不要删除这根', '两端M8攻丝',
  '先不删除选中', '如果两端攻丝', '两端攻丝，然后缩短5毫米', '两端攻丝，改成800mm', '改成-50mm', '左移-20毫米']);
assert.match(run(selected, '两端攻丝多少钱').message, /3\.00/);
const tapped = proposal(selected, '两端攻丝', false);
assert.equal(!!tapped.requiresConfirm, false);
assert.equal(tapped.items[0].tappingLeft && tapped.items[0].tappingRight, true);
const tappedScene = scene(tapped.items, [beam.id]);
assert.equal(run(tappedScene, '两端都要').items, undefined);
const untapped = proposal(tappedScene, '取消右端攻丝');
assert.equal(untapped.items[0].tappingLeft, true);
assert.equal(untapped.items[0].tappingRight, false);
assert.equal(proposal(selected, '改成82厘米').items[0].length, 820);
assert.equal(proposal(selected, '缩短0.5公分').items[0].length, 795);
assert.equal(proposal(selected, '+5mm').items[0].length, 805);
assert.equal(proposal(selected, '-5mm').items[0].length, 795);

const post: Item = { ...upright, position: [418, 10, 0] };
const pair = scene([beam, post], [beam.id]);
const jointKey = [beam.id, post.id].sort().join(':JOINT:') + ':DRILL-TAP';
const drilled: Item = { ...post, position: [415, 10, 0], holes: [{ id: 'h', type: 'through', side: 'A', positionMm: 900, jointKey }] };
const joint = scene([tapped.items[0], drilled], [beam.id]);
assert.match(run(joint, '取消右端攻丝').error!, /连接/);
assert.equal(proposal(joint, '取消左端攻丝').items[0].tappingRight, true);
const screw: Item = { ...beam, id: id(), kind: 'screw', linkedHoleId: 'h', linkedProfileId: post.id };
const screws = scene([drilled, screw], [screw.id]);
const screwOptions = run(screws, '删除选中螺丝');
assert.equal(screwOptions.items, undefined);
assert.deepEqual(screwOptions.choices?.map(c => c.label), ['只删螺丝', '连孔一起删']);
assert.ok(screwOptions.choices!.every(c => c.plan!().requiresConfirm));
const report = run(pair, '找出没贴紧的横梁');
assert.deepEqual(report.choices?.[0].ids, [beam.id, post.id]);
assert.match(report.choices![0].label, /3 mm/);
assert.equal(report.items, undefined);
const stretch = proposal(pair, '右端拉长，刚好碰到立柱');
assert.equal(stretch.items[0].length, 803);
assert.deepEqual(stretch.items[0].position, [1.5, 10, 0]);
const shifted = proposal(pair, '向右贴合');
assert.equal(shifted.items[0].length, 800);
assert.deepEqual(shifted.items[0].position, [3, 10, 0]);
assert.ok(run(pair, '把这根贴过去').choices?.length);
assert.match(run(pair, '右移5毫米').error!, /干涉/);
const both = scene(pair.items, [beam.id, post.id]);
const up = proposal(both, '整体上移20 mm');
assert.deepEqual(up.items.map(i => i.position[1]), [30, 30]);
const flush = proposal(both, '让两根前面齐平');
assert.equal(flush.items[0].position[2], 5);
assert.deepEqual(flush.items[1], post);
const collision = scene([beam, { ...post, position: [413, 10, 0] }]);
const imported = interferenceReport(collision, new Set([post.id]))!;
assert.match(imported.message, /导入检查/);
assert.equal(imported.items, undefined);
const fixed = validateAssistantPlan(collision, imported.choices![0].plan!());
assert.ok(fixed.repair && fixed.requiresConfirm && fixed.items, fixed.message);
assert.deepEqual(fixed.items[0], beam, 'only imported profiles may move');
assert.equal(fixed.items[1].length, post.length);
assert.deepEqual(inspectInterference(fixed.items), []);

const rack = proposal(empty, '生成2020框架 宽1米 深50cm 高800');
const frame = scene(rack.items);
assert.deepEqual(rack.items.map(it => it.length).sort((a, b) => a! - b!), [460,460,460,460,800,800,800,800,960,960,960,960]);
assert.equal(run(frame, '选中全部型材').selection?.length, 12);
assert.equal(run(frame, '选中立柱').selection?.length, 4);
assert.equal(run(frame, '选中横梁').selection?.length, 8);
assert.equal(run(frame, '只看高度800处').selection?.length, 4);
assert.deepEqual(run(frame, '选中第2根型材').selection, [rack.items[1].id]);
const rightOnly = proposal(frame, '全部型材右端攻丝');
assert.ok(rightOnly.items.every(it => !it.tappingLeft && it.tappingRight));
assert.ok(run(frame, '添加层板').choices!.every(c => c.label.includes('高度') && !c.label.includes('Y ')));
const sideChoices = run(frame, '添加侧板').choices!;
assert.equal(sideChoices.length, 6);
assert.ok(sideChoices.every(c => !c.label.includes('前')));
assert.match(run(frame, '添加前侧板').error!, /柜门/);
assert.match(run(frame, '正面加侧板').error!, /柜门/);

function panel(ctx: AssistantContext, input: string, expected: number[], count: number) {
  const plan = proposal(ctx, input);
  const added = plan.items.slice(ctx.items.length);
  const board = added.find(i => i.kind === 'marine_board')!;
  assert.deepEqual([board.width, board.height, board.thickness], expected);
  assert.deepEqual(plan.selection, [board.id]);
  const fittings = added.filter(i => i !== board);
  assert.equal(fittings.length, count);
  assert.ok(fittings.every(i => i.attachedProfileIds?.includes(board.id)));
  assert.ok(fittings.every(i => input.includes('内嵌') ? i.kind === 'shelf_support' : i.variantId === 'catalog-no3'));
  return scene(plan.items);
}
const shelf = panel(frame, '高度800处添加内嵌层板', [958,458,12], 8);
for (const [width, count] of [[800, 4], [801, 6], [1600, 6], [1601, 8]]) {
  const ctx = scene(proposal(empty, `生成2020框架 宽${width} 深500 高800`).items);
  panel(ctx, '添加全盖背板', [width,800,5], count);
  panel(ctx, '高度800处添加全盖层板', [width,500,12], count);
}
panel(frame, '添加左侧板全盖', [500,800,5], 4);
panel(frame, '添加12mm厚全盖左侧板', [500,800,12], 4);
assert.match(run(frame, '添加5mm厚内嵌背板').error!, /层板托/);
const splitFrame = scene(proposal(empty, '生成2020框架 1540×440×2280').items);
const split = proposal(splitFrame, '添加全盖背板宜家孔洞洞板');
assert.match(split.message, /等分为 2 块/);
assert.match(split.confirmLabel!, /2 块/);
assert.deepEqual(split.items.filter(item => item.kind === 'marine_board').map(item => [item.width, item.height, item.thickness, item.pegHolePattern]),
  [[770, 2280, 5, 'ikea'], [770, 2280, 5, 'ikea']]);
panel(frame, '添加背板内嵌', [958,758,12], 8);
const large = scene(proposal(empty, '生成3030框架 1800×600×900').items);
for (const [ctx, command, thickness, pattern] of [
  [frame, '添加全盖背板洞洞板', 5, 'ikea'],
  [frame, '添加内嵌左侧板洞洞板', 12, 'round'],
  [large, '添加内嵌右侧板洞洞板', 18, 'round'],
  [frame, '添加12mm圆孔全盖背板', 12, 'round'],
  [frame, '添加全盖圆孔背板', 12, 'round'],
] as const) {
  const plan = proposal(ctx, command);
  assert.match(plan.message, pattern === 'ikea' ? /宜家孔/ : /圆孔/);
  const board = plan.items.find(i => i.kind === 'marine_board')!;
  assert.deepEqual([board.thickness, board.pegHolePattern], [thickness, pattern]);
}
for (const command of ['添加5mm厚全盖背板圆孔', '添加12mm全盖左侧板宜家孔', '添加全盖右侧板18mm宜家孔', '添加内嵌背板宜家孔']) {
  const plan = run(frame, command);
  assert.match(plan.error!, /5 mm 仅支持宜家孔.*18 mm 仅支持圆孔/);
  assert.equal(plan.items, undefined);
}
panel(large, '添加全盖背板', [1800,900,5], 8);
panel(large, '高度900处添加内嵌层板', [1738,538,18], 8);
assert.match(run(shelf, '高度800处再加层板').error!, /已有板/);
assert.match(run(frame, '高度800处层板改成全盖').error!, /没有找到可改为全盖/);
const twoColumns = buildWardrobeTemplate(2000, 450, 900, 1, 2, '3030', 'caster', 'open').items as Item[];
const middleBoards = twoColumns.filter(i => i.kind === 'marine_board' && i.position[1] === 496);
const middleIds = new Set(middleBoards.map(i => i.id));
const replaced = twoColumns.filter(i => middleIds.has(i.id) || (i.kind === 'shelf_support' && middleIds.has(i.attachedProfileIds![0])));
assert.equal(replaced.length, 18);
for (const [command, selection] of [
  ['高度505处添加全盖层板', []],
  ['高度505处内嵌层板改成全盖', []],
  ['把选中层板改为全盖', [middleBoards[0].id]],
] as const) {
  const plan = proposal(scene(twoColumns, [...selection]), command);
  assert.match(plan.message, /替换 2 块内嵌板，移除 16 套层板托/);
  assert.match(plan.message, /避让立柱 6 处/);
  assert.match(plan.confirmLabel!, /改为 1 块全盖层板/);
  const kept = twoColumns.filter(i => !replaced.includes(i));
  assert.deepEqual(plan.items.slice(0, kept.length), kept, 'preserve other levels, profiles and accessories');
  const [board, ...fittings] = plan.items.slice(kept.length);
  assert.deepEqual(plan.selection, [board.id]);
  assert.deepEqual([board.width, board.height, board.thickness, board.position[1]], [2000, 450, 12, 511]);
  assert.equal(board.boardCutouts?.length, 6);
  assert.equal(fittings.length, 8);
  assert.ok(fittings.every(i => i.variantId === 'catalog-no3' && i.attachedProfileIds?.[0] === board.id));
}
const manualMiddle = scene(twoColumns.map(i => i === middleBoards[0] ? { ...i, autoGenerated: false } : i), [middleBoards[0].id]);
noEdit(manualMiddle, ['高度505处添加全盖层板', '把选中层板改为全盖']);
noEdit(scene(twoColumns), ['把选中层板改为全盖', '高度505处层板改为15mm全盖']);
const thicker = proposal(scene(twoColumns), '高度505mm层板改为18mm全盖');
assert.equal(thicker.items.find(i => thicker.selection?.includes(i.id))?.thickness, 18);
const allLevels = run(scene(twoColumns), '所有内嵌层板改为全盖').choices!.find(c => c.label.includes('全部'))!.plan!();
assert.ok(allLevels.requiresConfirm);
assert.equal(allLevels.selection?.length, 3);
assert.equal(allLevels.items?.filter(i => i.kind === 'marine_board').length, 3);
assert.equal(allLevels.items?.filter(i => i.kind === 'shelf_support').length, 0);
const longRack = scene(buildWardrobeTemplate(2600, 450, 900, 1, 2, '3030', 'caster', 'open').items as Item[]);
const splitOverlay = proposal(longRack, '高度505处层板改为全盖');
assert.match(splitOverlay.message, /等分为 2 块.*1300 × 450 mm/);
assert.match(splitOverlay.message, /替换 2 块内嵌板，移除 16 套层板托/);
assert.match(splitOverlay.confirmLabel!, /改为 2 块全盖层板/);
assert.equal(splitOverlay.selection?.length, 2);
const all = run(frame, '所有层板内嵌都铺满').choices!.find(c => c.label.includes('全部'))!.plan!();
assert.equal(validateAssistantPlan(frame, all).items?.length, 30);
const topOnly = proposal(scene(all.items), '删掉最底下的板');
assert.equal(topOnly.items.length, 21);
assert.equal(topOnly.items.find(i => i.kind === 'marine_board')?.position[1], 794);
const removed = proposal(shelf, '删掉最底下的板');
assert.deepEqual(removed.items, rack.items, 'remove the shelf with its own fittings and preserve all rails');
const colored = proposal(shelf, '全部型材改为松绿');
assert.ok(colored.items.slice(0,12).every(i => i.colorId === 'green'));
assert.deepEqual(colored.items.slice(12), shelf.items.slice(12));
noEdit(shelf, ['外框改为松绿', '选中删除', '高度800处添加层板']);
const linkedUpdate: AssistantPlan = {items: [...shelf.items], message: ''};
assert.ok(validateAssistantPlan({...shelf, synchronize: rows => rows.filter(i => i.kind !== 'marine_board')}, linkedUpdate).error);
assert.equal(run(frame, '撤销').history, 'undo');
assert.equal(run(frame, '重做').history, 'redo');
console.log('Designer assistant commands verified (local Chinese commands, previews, interference, panels, removal and history).');
