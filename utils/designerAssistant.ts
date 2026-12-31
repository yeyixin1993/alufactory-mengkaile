import { Euler, MathUtils, Vector3 } from 'three';
import type { DIYSceneItem as Item } from '../components/DIYDesigner';
import type { SurfaceProcess } from '../data/profileColorProcesses';
import { PROFILE_COLORS, PROFILE_VARIANTS } from '../constants';
import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';
import { buildShelfAssembly, detectShelfFrames, detectSideFrames, getShelfPlan, type PanelThickness, type ShelfFrame, type ShelfMode } from './designerShelves';
import { sidePegPattern } from './designerPegboard';
import { inspectInterference, planInterferenceRepair } from './designerInterference';
import { planAssistantGeometry, type GeometryAction } from './designerAssistantGeometry';
import { planAutoDrillTap, type DrillTapScope } from './designerDrillTap';
import type { DrillHole } from '../types';

export type AssistantContext = {
  items: Item[];
  selectedIds: string[];
  profile: (variant: string, length: number) => Item;
  board?: (item: Item) => Item;
  validSurface?: (item: Item) => boolean;
  id: () => string;
  screw?: (profile: Item, hole: DrillHole, scene: Item[]) => Item | null;
  remove: (ids: string[], removeHoles: boolean) => Item[];
  color: (item: Item, id: string, process?: SurfaceProcess, end?: 'natural'|'colored') => Item | null;
  synchronize: (items: Item[]) => Item[];
  estimate?: (items: Item[]) => number;
};
export type AssistantChoice = { label: string; ids?: string[]; command?: string; plan?: () => AssistantPlan };
export type AssistantPlan = {
  message: string;
  items?: Item[];
  selection?: string[];
  choices?: AssistantChoice[];
  review?: AssistantChoice[];
  drillTap?: DrillTapScope;
  requiresConfirm?: boolean;
  error?: string;
  confirmLabel?: string;
  history?: 'undo' | 'redo';
  repair?: boolean;
  followUp?: string;
};

const fail = (message: string): AssistantPlan => ({ message, error: message });
const options = (commands: string[]) => commands.map(command => ({ label: command, command }));
const round = (value: number) => +value.toFixed(3);
const size = (item: Item) => [item.variantId, item.length, item.width, item.height, item.thickness, item.quantity].join('|');
const vertical = (item: Item, axis = 0) => Math.abs(new Vector3().setComponent(axis, 1)
  .applyEuler(new Euler(...item.rotation.map(MathUtils.degToRad) as [number,number,number])).y) > 0.99999;
const getHeight = (s: string) => Number(/高(?:度)?(?:为|在)?(\d+(?:\.\d+)?)/.exec(s)?.[1] ?? /(\d+(?:\.\d+)?)(?:mm)?(?:处|高)/.exec(s)?.[1]);
const partLabel = (item: Item, index: number) => '#' + (index + 1) + ' ' + (item.kind === 'profile' ? (item.variantId || item.name) + ' × ' + item.length : item.name);
const directionName = { left: '左', right: '右', up: '上', down: '下', front: '前', back: '后' } as const;
const sideName = { left: '左侧', right: '右侧', back: '背面', front: '正面' };
const panelErrors: Record<string, string> = { occupied: '已有板', support_thickness: '板厚与层板托不匹配', board_size: '板尺寸超限', obstructed: '板面与型材干涉', unsupported_mount: '没有足够的安装位',
  side_pattern: '侧板洞洞板 5 mm 仅支持宜家孔，12 mm 和 18 mm 仅支持圆孔。' };

export function interferenceReport(ctx: AssistantContext, imported?: ReadonlySet<string>): AssistantPlan | null {
  const { items } = ctx;
  const pairs = inspectInterference(items).filter(p => !imported || imported.has(p.a) || imported.has(p.b));
  if (!pairs.length) return null;
  const index = new Map(items.map((item, i) => [item.id, i]));
  const item = (id: string) => items[index.get(id)!];
  const label = (id: string) => partLabel(item(id), index.get(id)!);
  const fixed = (id: string) => item(id).kind !== 'profile';
  pairs.sort((a,b) => Number(fixed(b.a)) + Number(fixed(b.b)) - Number(fixed(a.a)) - Number(fixed(a.b)));
  const boards = pairs.filter(p => fixed(p.a) && fixed(p.b)).length;
  const mixed = pairs.filter(p => fixed(p.a) !== fixed(p.b)).length;
  const profiles = pairs.length - mixed - boards;
  const breakdown = [profiles && '型材之间 ' + profiles + ' 对', mixed && '型材与板件 ' + mixed + ' 对', boards && '板件之间 ' + boards + ' 对'].filter(Boolean);
  const list = pairs.map(p => ({ label: label(p.a) + ' ↔ ' + label(p.b) + ' · ' + round(p.depth) + ' mm', ids: [p.a, p.b] }));
  return {
    message: (imported ? '导入检查发现 ' : '发现 ') + pairs.length + ' 对干涉。' + (breakdown.length>1 ? breakdown.join('，') + '。' : '') + '点选可定位。修复只平移' + (imported ? '导入的' : '') + '型材，保留板件位置和全部尺寸。',
    choices: [{ label: '一键修复', plan: () => repair(ctx, imported) }, ...list],
  };
}
const CONNECTION_REPAIR_SYNC_KINDS = new Set([
  'connector', 'extruded_connector', 'l_connector', 't_connector', 'hidden_connector', 'tee_connector',
]);

function planEndpointTrimInterferenceRepair<T extends Item>(items: T[]): {
  items: T[];
  trims: Array<{ id: string; oldLength: number; newLength: number }>;
  moves: Array<{ id: string; delta: [number, number, number] }>;
} | null {
  let working = items.map(item => ({ ...item, position: [...item.position] as Item['position'] }));
  const trims = new Map<string, { oldLength: number; newLength: number }>();
  const getProfileBox = (item: Item) => {
    const sizeMatch = String(item.variantId || '2020').match(/^(\d{2})(\d{2,3})/);
    const q = new Euler(...item.rotation.map(MathUtils.degToRad) as [number, number, number], 'XYZ');
    const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map(a => a.applyEuler(q).normalize());
    return {
      center: new Vector3(...item.position),
      axes,
      half: [Math.max(20, item.length || 1000) / 2, Number(sizeMatch?.[2] ?? 20) / 2, Number(sizeMatch?.[1] ?? 20) / 2] as const,
    };
  };
  const projRadius = (box: ReturnType<typeof getProfileBox>, axis: Vector3) => (
    Math.abs(box.axes[0].dot(axis)) * box.half[0]
    + Math.abs(box.axes[1].dot(axis)) * box.half[1]
    + Math.abs(box.axes[2].dot(axis)) * box.half[2]
  );

  for (let pass = 0; pass < 4; pass++) {
    const hits = inspectInterference(working);
    if (!hits.length) break;
    let trimmedAny = false;
    for (const hit of hits) {
      const aIndex = working.findIndex(item => item.id === hit.a);
      const bIndex = working.findIndex(item => item.id === hit.b);
      if (aIndex < 0 || bIndex < 0) continue;
      for (const [trimIdx, obstacleIdx] of [[aIndex, bIndex], [bIndex, aIndex]] as const) {
        const candidate = working[trimIdx];
        const obstacle = working[obstacleIdx];
        if (candidate.kind !== 'profile' || obstacle.kind !== 'profile' || candidate.lockedPosition || candidate.aPillarMilling) continue;
        const cBox = getProfileBox(candidate);
        const oBox = getProfileBox(obstacle);
        if (Math.abs(cBox.axes[0].dot(oBox.axes[0])) > 0.15) continue;
        // Prefer trimming horizontal/short rails before long vertical posts when both could trim.
        const cVertical = Math.abs(cBox.axes[0].y) > 0.9;
        const oVertical = Math.abs(oBox.axes[0].y) > 0.9;
        const cEndDist = Math.abs(oBox.center.clone().sub(cBox.center).dot(cBox.axes[0]));
        const oEndDist = Math.abs(cBox.center.clone().sub(oBox.center).dot(oBox.axes[0]));
        const cAtEnd = Math.abs(cEndDist - cBox.half[0]) <= Math.max(oBox.half[1], oBox.half[2]) * 1.25;
        const oAtEnd = Math.abs(oEndDist - oBox.half[0]) <= Math.max(cBox.half[1], cBox.half[2]) * 1.25;
        if (!cAtEnd) continue;
        if (cVertical && !oVertical && oAtEnd && (candidate.length || 0) > (obstacle.length || 0)) continue;
        const side = oBox.center.clone().sub(cBox.center).dot(cBox.axes[0]) >= 0 ? 1 : -1;
        const dir = cBox.axes[0].clone().multiplyScalar(side);
        const endCoord = cBox.center.dot(dir) + cBox.half[0];
        const obstacleFaceCoord = oBox.center.dot(dir) - projRadius(oBox, dir);
        const rawCut = endCoord - obstacleFaceCoord;
        const maxTrim = Math.max(oBox.half[1], oBox.half[2]) * 2.15;
        if (rawCut <= 0.4 || rawCut > maxTrim) continue;
        const currentLength = Math.round(candidate.length || 1000);
        const nextLength = Math.floor(currentLength - rawCut + 1e-5);
        const actualCut = currentLength - nextLength;
        if (nextLength < 21 || actualCut <= 0) continue;
        const shiftLeft = side < 0 ? actualCut : 0;
        if ((candidate.holes || []).some(h => (h.positionMm - shiftLeft) < 5 || (h.positionMm - shiftLeft) > nextLength - 5)) continue;
        const nextCenter = cBox.center.clone().addScaledVector(dir, -actualCut / 2);
        const originalLength = trims.get(candidate.id)?.oldLength ?? currentLength;
        trims.set(candidate.id, { oldLength: originalLength, newLength: nextLength });
        working[trimIdx] = {
          ...candidate,
          length: nextLength,
          position: [round(nextCenter.x), round(nextCenter.y), round(nextCenter.z)],
          ...(shiftLeft && candidate.holes?.length
            ? { holes: candidate.holes.map(h => ({ ...h, positionMm: Math.round(h.positionMm - shiftLeft) })) }
            : {}),
        };
        trimmedAny = true;
        break;
      }
      if (trimmedAny) break;
    }
    if (!trimmedAny) break;
  }

  if (!trims.size) return null;
  const translated = inspectInterference(working).length ? planInterferenceRepair(working) : { items: working, moves: [] };
  if (translated.error || inspectInterference(translated.items).length) return null;
  const moves: Array<{ id: string; delta: [number, number, number] }> = [];
  translated.items.forEach((afterItem, index) => {
    const beforeItem = items[index];
    if (trims.has(afterItem.id)) return;
    const delta = afterItem.position.map((v, axis) => round(v - beforeItem.position[axis])) as [number, number, number];
    if (delta.some(v => Math.abs(v) > 1e-4)) moves.push({ id: afterItem.id, delta });
  });
  return {
    items: translated.items,
    trims: [...trims.entries()].map(([id, info]) => ({ id, ...info })),
    moves,
  };
}

function repair(ctx: AssistantContext, imported?: ReadonlySet<string>): AssistantPlan {
  const result = planInterferenceRepair(ctx.items, imported);
  if (result.error) {
    if (!imported) {
      const trimmed = planEndpointTrimInterferenceRepair(ctx.items);
      if (trimmed) {
        const trimLines = trimmed.trims.map(({ id, oldLength, newLength }) => {
          const i = ctx.items.findIndex(item => item.id === id);
          return `${partLabel(ctx.items[i], i)} 端头退让改为 ${newLength} mm（原 ${oldLength} mm）`;
        });
        const moveLines = trimmed.moves.map(({ id, delta }) => {
          const i = ctx.items.findIndex(item => item.id === id);
          return partLabel(ctx.items[i], i) + ' ' + delta.map((n, axis) => n ? (n > 0 ? ['右', '上', '前'] : ['左', '下', '后'])[axis] + '移 ' + round(Math.abs(n)) + ' mm' : '').filter(Boolean).join('、');
        });
        return {
          message: `仅平移无法消除端头穿插；已生成端头退让与对齐修复方案（共调整 ${trimLines.length + moveLines.length} 根型材）：\n` + [...trimLines, ...moveLines].join('\n'),
          items: trimmed.items,
          selection: [...trimmed.trims.map(t => t.id), ...trimmed.moves.map(m => m.id)],
          requiresConfirm: true,
          confirmLabel: '确认修复',
          repair: true,
        };
      }
    }
    const reason = result.error.replace(/^一键(?:改动|修复)失败[，。:：\s]*/, '');
    const choices = interferenceReport(ctx, imported)?.choices?.slice(1) || [];
    const ids = result.problemIds;
    if (ids) {
      const index = choices.findIndex(choice => ids.every(id => choice.ids?.includes(id)));
      if (index >= 0) choices.splice(index,1);
      choices.unshift({ label: '定位这两个零件', ids });
    }
    return { ...fail('一键修复失败，' + reason + ' 画布未改动。'), choices };
  }
  if (!result.moves.length) return { message: '没有需要修复的干涉。' };
  const changes = result.moves.map(({id,delta}) => {
    const i = ctx.items.findIndex(item => item.id === id);
    return partLabel(ctx.items[i], i) + ' ' + delta.map((n,axis) => n ? (n > 0 ? ['右','上','前'] : ['左','下','后'])[axis] + '移 ' + round(Math.abs(n)) + ' mm' : '').filter(Boolean).join('、');
  });
  return { message: '仅移动 ' + changes.length + ' 根型材，板件位置和所有尺寸不变。\n' + changes.join('\n'), items: result.items,
    selection: result.moves.map(m => m.id), requiresConfirm: true, confirmLabel: '确认移动', repair: true };
}

// Validate the same normalized, linked scene that commit will install. Proposals never write to the live scene.
export function validateAssistantPlan(ctx: AssistantContext, plan: AssistantPlan): AssistantPlan {
  if (!plan.items || plan.error) return plan;
  const next = ctx.synchronize(plan.items);
  const before = new Map(ctx.items.map(item => [item.id, item]));
  const after = new Map(next.map(item => [item.id, item]));
  if (ctx.validSurface && next.some(i => {
    const old = before.get(i.id);
    return i.kind === 'profile' && (!old || old.length !== i.length || old.colorId !== i.colorId) && !ctx.validSurface!(i);
  })) return fail('型材长度与当前颜色或工艺不匹配，未改动画布。');
  if (plan.repair) {
    const moved = new Set(plan.selection);
    const plannedById = new Map(plan.items.map(item => [item.id, item]));
    const changed = next.length !== ctx.items.length || ctx.items.some(item => {
      const other = after.get(item.id);
      const planned = plannedById.get(item.id);
      if (!other || !planned) return true;
      if (item.kind === 'profile' && moved.has(item.id)) {
        const expected = {
          ...item,
          position: other.position,
          length: planned.length,
          holes: planned.holes,
          tappingLeft: other.tappingLeft,
          tappingRight: other.tappingRight,
        };
        return JSON.stringify(expected) !== JSON.stringify(other);
      }
      if (CONNECTION_REPAIR_SYNC_KINDS.has(item.kind)) {
        if (item.lockedPosition && !other.lockedPosition) return true;
        const expected = {
          ...item,
          position: other.position,
          rotation: other.rotation,
          attachedProfileIds: other.attachedProfileIds,
          attachmentKey: other.attachmentKey,
          lockedPosition: other.lockedPosition,
          ...(other.autoTappedEnds !== undefined ? { autoTappedEnds: other.autoTappedEnds } : {}),
        };
        return JSON.stringify(expected) !== JSON.stringify(other);
      }
      if (item.kind === 'profile') {
        const expected = {
          ...item,
          tappingLeft: other.tappingLeft,
          tappingRight: other.tappingRight,
        };
        return JSON.stringify(expected) !== JSON.stringify(other);
      }
      return JSON.stringify(item) !== JSON.stringify(other);
    });
    if (changed || inspectInterference(next).length) return fail('一键修复失败，联动后仍有干涉或会改变其他部件。画布未改动。');
  } else {
    const existing = new Map(inspectInterference(ctx.items).map(p => [JSON.stringify([p.a,p.b].sort()), p.depth]));
    const collision = inspectInterference(next).find(p => p.depth > (existing.get(JSON.stringify([p.a,p.b].sort())) ?? 0) + 1e-6);
    if (collision) return fail('这次操作会造成新的干涉，画布未改动。请先检查目标位置。');
    // Linked shelves must not disappear or get recut silently on frame edits.
    const planned = new Map(plan.items.map(i => [i.id,i]));
    if (!plan.items.some(i => !before.has(i.id)) && plan.items.length === ctx.items.length &&
      ctx.items.some(i => {
        if (i.kind === 'profile') return false;
        // An explicit hole pattern switch also replaces the matching screw spec.
        const expected = plan.drillTap && i.kind === 'screw' ? planned.get(i.id) : i;
        return !expected || !after.has(i.id) || size(expected) !== size(after.get(i.id)!);
      })) {
      return fail('这次操作会改变关联板件或配件的规格，请先处理关联件。');
    }
  }
  const diff = ctx.estimate && round(ctx.estimate(next) - ctx.estimate(ctx.items));
  const price = diff && Math.abs(diff) >= 0.005 ? '\n零件估价 ' + (diff > 0 ? '+' : '−') + '¥' + Math.abs(diff).toFixed(2) : '';
  return { ...plan, message: plan.message + price };
}

function create(ctx: AssistantContext, s: string, frame: boolean): AssistantPlan {
  const model = s.match(/(?:^|[^\d宽深高长])(\d{4,5}r?(?:-[a-z0-9]+)*)(?=型材|框架|立柱|横梁|架子|柜|长|宽|[，,]|$)/i)?.[1];
  const variant = model?.toUpperCase() || '2020';
  if (!PROFILE_VARIANTS.some(v => v.id === variant)) return fail('未找到这个型材型号，请按零件库中的型号输入。');
  const added: Item[] = [];
  const add = (length: number, position: Item['position'], rotation: Item['rotation']) =>
    added.push({ ...ctx.profile(variant,length), length, position, rotation });
  const base = ctx.items.length ? Math.ceil(Math.max(0,...ctx.items.map(i => i.position[1] + Math.max(i.length || 0, i.width || 0, i.height || 0) / 2))) + 80 : 0;
  const valid = (length: number) => Number.isInteger(length) && length >= 21 && length <= 3150;
  let summary: string;
  if (frame) {
    if (!['2020','3030'].includes(variant)) return fail('矩形框架起稿支持 2020 或 3030。');
    const dims = s.match(/(\d+(?:\.\d+)?)(?:mm)?[x×*](\d+(?:\.\d+)?)(?:mm)?[x×*](\d+(?:\.\d+)?)/);
    const w = Number(s.match(/宽(?:度)?(\d+(?:\.\d+)?)/)?.[1] ?? dims?.[1]);
    const d = Number(s.match(/深(?:度)?(\d+(?:\.\d+)?)/)?.[1] ?? dims?.[2]);
    const h = Number(s.match(/高(?:度)?(\d+(?:\.\d+)?)/)?.[1] ?? dims?.[3]);
    const t = Number(variant.slice(0,2));
    const missing = ['宽','深','高'].filter((_,i)=>!Number.isFinite([w,d,h][i]));
    if (missing.length) return {message:variant + ' 矩形框架还需要' + missing.join('、') + '。请补充外尺寸，例如「宽1000 深500 高800」，单位 mm。', followUp:s};
    if (![w - 2*t, d - 2*t, h].every(valid) || h <= 2*t) return fail('请给出宽、深、高，保证每根型材成品长 21–3150 mm。例「生成2020框架 宽1000 深500 高800」。');
    const x = (w-t)/2, z = (d-t)/2;
    for (const side of [-1,1]) {
      for (const end of [-1,1]) add(h, [side*x,base+h/2,end*z], [0,0,90]);
      for (const y of [base+t/2,base+h-t/2]) {
        add(w-2*t,[0,y,side*z],[0,0,0]);
        add(d-2*t,[side*x,y,0],[0,90,0]);
      }
    }
    summary = variant + ' 矩形框架 · 宽 ' + w + ' × 深 ' + d + ' × 高 ' + h + ' mm\n12 根型材，暂不含连接件和板。';
  } else {
    const value = s.replace(model || '', '').match(/(\d+(?:\.\d+)?)(?:mm|长|$|的|型材)/)?.[1];
    if (!value) return {message:'这根' + (model ? ' ' + variant + ' ' : '') + '型材要多长？例如「800mm」' + (model ? '。' : '，也可以说「3030型材长800mm」。'),followUp:s};
    const length = Number(value);
    if (!valid(length)) return fail('请说出型号和整毫米长度（21–3150 mm），例如「新增一根2020型材长800mm」。');
    const upright = /立柱|竖/.test(s);
    add(length, [0, base + (upright ? length/2 : Number(variant.slice(0,2))/2), 0], upright ? [0,0,90] : [0,0,0]);
    summary = '新增 1 根 ' + variant + (upright ? ' 立柱' : ' 型材') + ' · ' + length + ' mm';
  }
  return { message: summary + (base ? '\n放在现有设计上方，原零件保留。' : ''), items: [...ctx.items,...added], selection: added.map(i => i.id), requiresConfirm: true, confirmLabel: '确认添加' };
}

const convertToOverlay = /[改换转](?:为|成)?(?:(\d+)mm(?:厚)?)?(?:全盖|全覆盖)/;

function panels(ctx: AssistantContext, s: string): AssistantPlan {
  const side = /侧板|背板|后板/.test(s);
  const convert = side ? null : s.match(convertToOverlay);
  if (side && /前面|正面|前侧|前板/.test(s)) return fail('前面预留给柜门，请在零件库中使用柜门功能。');
  if (side && /方孔/.test(s)) return fail(panelErrors.side_pattern);
  const requestedPattern = !side ? undefined : /宜家孔|ikea/.test(s) ? 'ikea' : /圆孔/.test(s) ? 'round' : undefined;
  const withoutHeight = s.replace(/高(?:度)?(?:为|在)?\d+(?:\.\d+)?mm/, '');
  const specified = convert?.[1] ?? /厚(?:度)?(?:为)?(\d+)/.exec(s)?.[1] ?? /(?:^|\D)(\d+)mm(?:厚|(?:全盖|内嵌)?(?:左|右)?(?:侧板|背板|后板|层板))/.exec(withoutHeight)?.[1]
    ?? (side ? /(?:^|\D)(5|12|18)mm/.exec(s)?.[1] : undefined);
  const thicknessMm = BOARD_PRODUCT_RULES.marineBoard.selectableThicknessesMm.find(mm => mm === Number(specified));
  if (specified && !thicknessMm) return fail('海洋板可选 5、12 或 18 mm。');
  if (thicknessMm && requestedPattern && requestedPattern !== sidePegPattern(thicknessMm)) return fail(panelErrors.side_pattern);
  const direction = /左/.test(s) ? 'left' : /右/.test(s) ? 'right' : /背|后/.test(s) ? 'back' : null;
  const h = getHeight(s);
  const selectedOnly = convert && /选中|已选|所选|这块/.test(s);
  const whole = !selectedOnly && /全[部架柜]|所有|整架|铺满|整层/.test(s);
  const preferred = !selectedOnly && (whole || direction || Number.isFinite(h)) ? undefined : new Set(ctx.selectedIds);
  const selectedBoards = convert && ctx.items.some(i => i.kind === 'marine_board' && preferred?.has(i.id));
  if (selectedOnly && !selectedBoards) return fail('请先选中要改为全盖的内嵌层板。');
  const modes: ShelfMode[] = convert ? ['full'] : /内嵌|嵌入/.test(s) ? ['inset'] : /全盖|全覆盖/.test(s) ? ['full'] : ['inset','full'];
  const choices: AssistantChoice[] = [];
  const issues = new Set<string>();
  for (const mode of modes) {
    const frames = (side ? detectSideFrames(ctx.items, preferred, mode) : detectShelfFrames(ctx.items, preferred, mode))
      .filter(f => !side ? isNaN(h) || Math.abs(f.topY - h) < 0.01 : !direction || f.side === direction)
      .filter(f => !convert || (f.replacement && (!selectedBoards || f.replacement.boards.some(b => preferred?.has(b.id)))));
    const available: {frame: ShelfFrame; thickness: PanelThickness; sidePattern?: 'ikea' | 'round'; label: string; count: number}[] = [];
    const build = (targets: typeof available): AssistantPlan => {
      const additions: Item[] = [];
      const replacing = new Set<string>();
      for (const {frame, thickness, sidePattern, count} of targets) {
        const result = buildShelfAssembly(frame, {mode, thickness, id: ctx.id, confirmSplit: count > 1, sidePattern});
        if (result.error) return fail(panelErrors[result.error] || '边框没有足够的配件安装位。');
        result.replaceIds?.forEach(id => replacing.add(id));
        additions.push(...(result.items as Item[]).map(i=>i.kind==='marine_board' && ctx.board ? ctx.board(i) : i));
      }
      const selection = additions.filter(i => i.kind === 'marine_board').map(i => i.id);
      return { items: [...ctx.items.filter(i => !replacing.has(i.id)), ...additions], selection,
        requiresConfirm: true, message: targets.map(t => t.label).join('\n'),
        confirmLabel: replacing.size ? `确认改为 ${selection.length} 块全盖层板` : '确认添加 ' + selection.length + ' 块' };
    };
    frames.forEach((frame,i) => {
      // A plain “add a shelf” request must never replace an existing installation.
      if (frame.replacement && modes.length > 1) return;
      const thickness = thicknessMm ?? (mode === 'full' && !side ? 12
        : side && mode === 'full' && requestedPattern !== 'round' ? 5 : frame.series === '2020' ? 12 : 18);
      const sidePattern = requestedPattern ?? (side && /洞洞板/.test(s) ? sidePegPattern(thickness) : undefined);
      const p = getShelfPlan(frame, {mode, thickness, sidePattern});
      const title = (frame.side ? sideName[frame.side] : '高度 ' + round(frame.topY) + ' mm 处') + ' · 第 ' + (i+1) + ' 格 · ' + (mode === 'inset' ? '内嵌' : '全盖')
        + (sidePattern === 'round' ? ' · 圆孔洞洞板' : sidePattern === 'ikea' ? ' · 宜家孔洞洞板' : '');
      if (p.error && !p.split) { issues.add(title + ' · ' + (panelErrors[p.error] || '无法安装')); return; }
      const count = p.split?.cuts.length || 1;
      const split = p.split ? `，超出单张规格，等分为 ${count} 块（${p.split.sizes
        .map(size => `${size.width} × ${size.height} mm × ${size.quantity} 块`).join('、')}）` : '';
      const warning = p.split && p.split.columns > 1 && p.split.rows > 1 ? '。部分板件只有一侧靠框，请在拼缝处补充支撑。' : '';
      const { replacement } = frame;
      const replaceNote = replacement ? `\n替换 ${replacement.boards.length} 块内嵌板，移除 ${replacement.ids.length - replacement.boards.length} 套层板托` : '';
      const seats = p.reliefs?.filter(box => box.bracket).length || 0;
      const cuts = p.reliefs?.length ? `\n开切口避让立柱 ${p.reliefs.length - seats} 处` + (seats ? `、角码 ${seats} 处` : '') : '';
      const label = title + '\n' + [p.width,p.height,thickness].join(' × ') + ' mm' + split + ' · ' + p.hardwareCount + (mode === 'inset' ? ' 套层板托' : ' 个 3 号角码') + warning + cuts + replaceNote;
      const entry = {frame,thickness,sidePattern,label,count} as const;
      available.push(entry);
      choices.push({label, plan: () => build([entry])});
    });
    if (available.length > 1 && whole) {
      choices.unshift({label: '全部可装的' + (mode === 'inset' ? '内嵌' : '全盖') + (side ? '侧板' : '层板') + ' · ' + available.reduce((n, a) => n + a.count, 0) + ' 块', plan: () => build(available)});
    }
  }
  const notes = issues.size ? '\n' + Array.from(issues).slice(0,6).join('\n') + (issues.size > 6 ? '\n另有 ' + (issues.size-6) + ' 项不可装' : '') : '';
  if (!choices.length && convert) return fail('没有找到可改为全盖的自动内嵌层板。' + notes);
  if (!choices.length) return fail(notes ? '没有可添加的位置。' + notes : '没有找到对应的完整边框。请确认四边已贴合，层板高度按横梁顶面计算。');
  if (choices.length === 1) { const plan = choices[0].plan!(); return {...plan, message: plan.message + notes}; }
  if (convert) return { message: '选择要改成全盖的层板，再确认替换。' + notes, choices };
  return { message: '选择' + (side ? '侧板' : '层板') + '位置和安装方式，再确认添加。' + notes, choices };
}

function remove(ctx: AssistantContext, s: string): AssistantPlan {
  const {items, selectedIds} = ctx;
  const target = (ids: string[], removeHoles = false): AssistantPlan => {
    const next = ctx.remove(ids, removeHoles);
    const keep = new Set(next.map(i => i.id));
    const removed = items.filter(i => !keep.has(i.id));
    const summary = new Map<string,number>();
    for (const item of removed) summary.set(item.name, (summary.get(item.name) || 0) + 1);
    return {items: next, selection: [], message: '将删除 ' + removed.length + ' 件\n' + Array.from(summary, ([name,count]) => name + ' × ' + count).join('、') + (removeHoles ? '\n一并移除关联孔。' : ''), requiresConfirm:true, confirmLabel:'确认删除'};
  };
  if (/层板|侧板|背板|最底.*板|最上.*板|最下.*板/.test(s)) {
    const side = /侧板|背板/.test(s);
    const h = getHeight(s);
    const top = /最上|最高|顶层/.test(s);
    const bottom = /最下|最底|最低|底层/.test(s);
    const all = /所有|全部|整层/.test(s);
    let boards = items.filter(i => i.kind === 'marine_board' && vertical(i,2) !== side);
    if (side && /左|右|背/.test(s)) {
      const key = /左/.test(s) ? 'left' : /右/.test(s) ? 'right' : 'back';
      boards = boards.filter(i => i.attachmentKey?.includes('side-' + key));
    }
    const level = (i: Item) => round(i.position[1] + (i.attachmentKey?.includes(':full:') ? -1 : 1)*(i.thickness || 0)/2);
    if (bottom || top) {
      const y = (top ? Math.max : Math.min)(...boards.map(level));
      boards = boards.filter(i => level(i) === y);
    } else if (Number.isFinite(h)) boards = boards.filter(i => Math.abs(level(i)-h)<0.01);
    else if (!all && (/选中|这块/.test(s) || boards.some(i => selectedIds.includes(i.id)))) boards = boards.filter(i => selectedIds.includes(i.id));
    if (!boards.length) return fail('没有找到符合条件的板。');
    if (boards.length === 1 || all) return target(boards.map(i => i.id));
    const choices: AssistantChoice[] = boards.map(i => ({label: partLabel(i,items.indexOf(i)) + ' · ' + i.width + ' × ' + i.height + ' mm', plan: () => target([i.id])}));
    if (bottom || top || Number.isFinite(h)) choices.push({label:'整层删除', plan: () => target(boards.map(i => i.id))});
    return {message:'找到多块板，请选择要删除的范围。',choices};
  }
  if (!/选中|选定|这[根个些]|螺丝|^删除$/.test(s)) return fail('请先在画布选中要删除的零件，然后说「删除选中」。');
  const ids = items.filter(i => selectedIds.includes(i.id) && (!/螺丝/.test(s) || i.kind === 'screw') && (!/型材/.test(s) || i.kind === 'profile')).map(i => i.id);
  if (!ids.length) return fail('请先选中要删除的零件。');
  if (items.some(i => ids.includes(i.id) && i.kind === 'screw' && i.linkedHoleId && i.linkedProfileId)) {
    if (/只删|保留孔/.test(s)) return target(ids);
    if (/连孔|连同.*孔|孔一起/.test(s)) return target(ids,true);
    return {message:'选中的螺丝有关联加工孔。',choices:[{label:'只删螺丝',plan:()=>target(ids)},{label:'连孔一起删',plan:()=>target(ids,true)}]};
  }
  return target(ids);
}

function geometry(s: string): GeometryAction | AssistantPlan | null {
  const left = /左端|左边|^左[侧端]?攻丝/.test(s);
  if (/攻[丝牙]|^(两端|两头)都要$/.test(s)) {
    const both = /两端|两头|两个端|双端|双头|左右/.test(s);
    const enabled = !/取消|去掉|清除|不要|不需要|删除|移除/.test(s);
    if (!both && !/左|右/.test(s)) return {message:'要处理哪一端？',choices:options(['左端','右端','两端'].map(end => (enabled ? '' : '取消') + end + '攻丝'))};
    return {kind:'tap',end: both ? 'both' : /左/.test(s) ? 'left' : 'right', enabled};
  }
  const direction = (Object.keys(directionName) as (keyof typeof directionName)[]).find(k => s.includes(directionName[k]));
  const touch = /贴|碰|接触|靠紧|靠到|顶到|拉到/.test(s);
  const align = /对齐|齐平|平齐/.test(s);
  const value = s.match(/(\d+(?:\.\d+)?)(?:mm|$)/);
  const n = value ? Number(value[1]) : undefined;
  if (/长度|改成|改为|设为|调到|缩短|延长|加长|减短|拉长|长到|拉到|伸到|增加|减少|^[+-]\d/.test(s) && !/移/.test(s) || touch && /[左右]端/.test(s)) {
    const end = left ? 'left' : 'right';
    if (touch) return {kind:'resize',end,touch:true};
    if (n == null) return {message:'请输入目标长度或增减量，默认固定左端。例如「改成820mm」「左端缩短5mm」。'};
    if (/缩短|延长|加长|减短|拉长|增加|减少|[+-]/.test(s)) return {kind:'resize',end,delta:/缩短|减短|减少|-/.test(s) ? -n : n};
    return {kind:'resize',end,length:n};
  }
  if (align || touch || /移动|[左右上下前后]移|平移/.test(s)) {
    if (!direction) {
      if (touch && !align) return {message:'要整根平移，还是固定一端改变长度？',choices: options(['向左贴合','向右贴合','向上贴合','向下贴合','向前贴合','向后贴合','左端拉长到贴合','右端拉长到贴合'])};
      return {message:align ? '请选择要齐平的面。最后选中的型材作为基准。' : '请输入方向和距离，例如「整体上移20mm」。',choices:align ? options(['前面齐平','后面齐平','左面对齐','右面对齐','上面对齐','下面对齐']) : undefined};
    }
    return {kind:'move', direction, align, touch, distance:n};
  }
  return null;
}

function normalize(input: string) {
  return input.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/[。！!]+$/,'')
    .replace(/(\d+(?:\.\d+)?)(毫米|厘米|公分|米|cm|mm|m)/g, (_,n,u) => round(Number(n)*(/^(厘米|公分|cm)$/.test(u) ? 10 : /^(米|m)$/.test(u) ? 1000 : 1)) + 'mm');
}

export function planAssistantCommand(ctx: AssistantContext, input: string, followUp?: string): AssistantPlan | null {
  let s = normalize(input);
  // Continue a dimension prompt only for a short measurement reply, never append a new action.
  if (followUp && followUp.length < 200 && /\d/.test(s) && /^(?:\d|mm|长|宽|深|高|度|型材|[.*x×,，])+$/.test(s)) {
    s = followUp + (/^\d+(?:\.\d+)?(?:mm)?$/.test(s) ? '长' : '') + s;
  }
  const {items,selectedIds} = ctx;
  const profiles = items.filter(i => i.kind === 'profile');
  const selected = profiles.filter(i => selectedIds.includes(i.id));
  const all = /所有|全部|全选|全体|都改/.test(s);
  const pick = (targets: Item[]): AssistantPlan => targets.length ? {message:'已定位 ' + targets.length + ' 件。',selection:targets.map(i=>i.id)} : fail('没有找到对应的零件。');
  if (/^(撤销|回退|撤回|undo|上一步)$/.test(s)) return {message:'撤销',history:'undo'};
  if (/^(重做|恢复上一步|redo)$/.test(s)) return {message:'重做',history:'redo'};
  if (/^(帮助|能做什么|操作清单|示例|help)$/.test(s)) return {message:'可以先生成型材或矩形框架，再调整尺寸、自动打孔攻丝、改色、加板或删除。常用指令在本地执行，其他问题使用 AI 咨询额度。',choices:options(['新增一根2020型材长800mm','生成2020框架 宽1000 深500 高800','自动打孔攻丝','选中全部型材','找出没贴紧的横梁','检查干涉','添加层板','添加侧板'])};
  // A matched pair is a single joint operation. Never let an unrecognised drilling
  // request fall through to the simpler end-tapping action below.
  if (/[打钻开]孔|通孔|沉头孔/.test(s) && /攻[丝牙]/.test(s)) {
    const price = /(?:多少钱|价格|费用|报价|成本)[?？]?$/.test(s);
    const request = s.replace(/(?:多少钱|价格|费用|报价|成本)[?？]?$/,'');
    const pattern = /(?:,|，)?(?:改成|换成|使用|用|选)?(一沉一通孔?|全部通孔|全通孔|都用通孔|全部用通孔|全改成通孔|双通孔|两个都(?:是|用)?通孔|两个通孔|2个通孔)$/.exec(request);
    const mode = pattern ? (pattern[1].startsWith('一沉') ? 'mixed' : 'through') : undefined;
    const joint = /^(.*?)(?:打|钻|开)孔(?:并且|并|和|加|及|、|,|和端面|并给端面)?攻[丝牙](?:连接)?$/.exec(
      pattern ? request.slice(0,pattern.index) : request);
    if (!joint) return null;
    const prefix = joint[1];
    const variants = prefix.match(/2020|3030/g) || [];
    const selectedOnly = /选中|已选|所选|这根|这些/.test(prefix);
    if (variants.length > 1 || (selectedOnly && /整架|全场|整个/.test(prefix)) ||
      prefix.replace(/请|帮我|麻烦|帮忙|给我|给|把|为|对|将|自动|一键|加上|加|添加|补齐|补上|做|进行|都|全都|当前选中|选中|已选|所选|这根|这些|全部|所有|整架|整个|全场|整套|的|型材|框架|架子|模型|柜子|连接处|连接点|接点|2020|3030/g,'')) return null;
    const plan = planAutoDrillTap(ctx,{selected:selectedOnly,series:variants[0] as DrillTapScope['series'],mode});
    if (!price) return plan;
    return {message:validateAssistantPlan(ctx,plan).message + (ctx.estimate ? '' : '\n当前方案没有单独的加工估价。') + '\n仅供估算，画布未改动。'};
  }
  const question = /怎么|如何|为什么|什么|是不是|能否|可以吗|要不要|[?？]|吗|多少|报价|价格|费用|成本|建议|预估|是否|会不会|能不能|贵|需不需要|行不行|可不可以|请问|咨询|好不好|可以不|怎么样/.test(s);
  if (question && /攻丝/.test(s) && /多少钱|报价|价格|费用|成本|要多少/.test(s) && ctx.estimate) {
    const action = geometry(s);
    if (action && 'kind' in action) {
      const p = planAssistantGeometry(items,selectedIds,action);
      if (p.items) return {message:'按当前选择，攻丝预计增加 ¥' + (ctx.estimate(p.items)-ctx.estimate(items)).toFixed(2) + '，未改动画布。'};
      return {message:p.message};
    }
    return {message:'请指定左端、右端或两端，我可以估算加工差价。'};
  }
  if (!question && /干涉|碰撞|穿透|重叠/.test(s)) {
    if (/修复|消除|解决|处理|还原|自动|不干涉|无干涉|避免/.test(s)) return repair(ctx);
    return interferenceReport(ctx) || {message:'未发现型材和板件之间的实体干涉。'};
  }
  if (question || /不(?!要攻丝|需要攻丝)|别|请勿|禁止|如果|假如|或者|举例|比如|假设|示例|避免|希望了解/.test(s)) return null;
  if (/[^0-9]-\d/.test(s) && !/-n\d-/.test(s)) return fail('长度和距离请用正数，缩短可说「缩短5mm」。');
  if (/然后|再把|同时|并且|之后|接着|另外|[;；]|[，,].*(?:攻丝|删|改|平移|移动)/.test(s)
    || (/攻[丝牙]/.test(s) && /缩短|延长|加长|拉长|改成|改为|添加|选中第|新建|新增|平移|移动|打孔|[上下左右前后]移|贴合|对齐/.test(s))
    || (/层板/.test(s) && /侧板|背板|框架/.test(s))) {
    return {message:'请分两步操作。每次确认一项更改，可以分别撤销。'};
  }
  if (/间隙|缝隙|没贴|未贴|没靠|没对齐|没接触/.test(s)) {
    const ids = /横梁/.test(s) ? profiles.filter(i => !vertical(i)).map(i=>i.id) : selectedIds;
    return planAssistantGeometry(items,ids,{kind:'gaps'});
  }
  if (/^(?:请|帮我)?(?:取消选择|清空选择|取消选中)$/.test(s)) return {message:'已取消选择。',selection:[]};
  if (/删|移除|去掉/.test(s) && !/攻[丝牙]/.test(s)) return remove(ctx,s);
  if (/层板/.test(s) && convertToOverlay.test(s)) return panels(ctx,s);
  if (/层板|侧板|背板|后板/.test(s) && /加|放|铺|补|装|生成|做|来|^层板$|^侧板$/.test(s)) return panels(ctx,s);
  if (/新[建增]|添加|加一根|加根|做|创建|生成|来一根|画|搭|^一根/.test(s) && /框架|架子|型材|立柱|横梁|\d{4}/.test(s)) {
    if (/攻丝|[二三四五六七八九两2-9]根|[Ll]型|转角|层架/.test(s)) return null;
    return create(ctx,s,/框架|架子/.test(s));
  }
  const colorText = s.split('截面')[0];
  const color = PROFILE_COLORS.find(c => c.name.cn.split('/').some(name=>colorText.includes(name))) ||
    PROFILE_COLORS.find(c=>c.id === (/亮银/.test(colorText) ? 'silver' : /银色|银白/.test(colorText) ? 'natural' : /松绿/.test(colorText) ? 'green' : /黑色/.test(colorText) ? 'black' : ''));
  const process = /水性漆/.test(s) ? 'water_based' : /阳极氧化/.test(s) ? 'anodized' : /喷涂砂纹/.test(s) ? 'textured' : undefined;
  const cutEnd = /截面(?:原色|本色|银白)/.test(s) ? 'natural' : /截面(?:彩色|同色|上色|黑色)/.test(s) ? 'colored' : undefined;
  if ((color || process || cutEnd) && /改|换|设置|涂|变|用/.test(s)) {
    if (/板材|层板|侧板|配件|柜门/.test(s)) return fail('目前只支持给型材改色，请在零件属性中修改板件或配件。');
    if (/截面/.test(s) && !cutEnd) return fail('请指定截面本色或截面同色。');
    let targets = all ? profiles : selected;
    if (/立柱|横梁/.test(s)) targets = profiles.filter(i=>vertical(i)===/立柱/.test(s));
    if (/外框/.test(s)) {
      // Ambiguous assemblies need the customer to specify the boundary members.
      if (!selected.length || selected.length === profiles.length) return fail('请先在画布上选中外框型材，再告诉我要改的颜色或工艺。');
      targets = selected;
    }
    if (!targets.length) return fail('请先选中要改色的型材，或指定「全部型材」。');
    if (/截面黑色/.test(s) && targets.some(i=>(color?.id ?? i.colorId)!=='black')) return fail('黑色截面只适用于黑色型材，请核对颜色。');
    const updates = new Map(targets.map(i => [i.id,ctx.color(i,color?.id ?? i.colorId,process,cutEnd)]));
    const invalid = targets.filter(i=>!updates.get(i.id));
    if (invalid.length) return fail(invalid.length + ' 根型材不适用此颜色或工艺，未改动。' + invalid.map(i=>partLabel(i,items.indexOf(i))).join('、'));
    const finishes = new Set(Array.from(updates.values(),i => i!.surfaceProcessName ? i!.surfaceProcessName + (i!.surfaceCutEnd === 'colored' ? ' · 截面同色' : ' · 截面原色') : i!.colorId === 'natural' ? '氧化' : '喷涂'));
    return {message:targets.length + ' 根型材' + (color ? '改为' + color.name.cn : '调整工艺') + '，保留原加工。\n' + Array.from(finishes).join('、'), items:items.map(i=>updates.get(i.id) || i), selection:targets.map(i=>i.id), requiresConfirm:true};
  }
  if (/选中|全选|选择|定位|只看|找出/.test(s) && !/攻[丝牙]|移|贴|齐平|对齐|缩短|延长|拉长|改/.test(s)) {
    const indices = Array.from(s.matchAll(/第(\d+)根/g),m=>Number(m[1])-1);
    if (indices.length) {
      if (indices.some(i=>!profiles[i])) return fail('找不到对应序号，请核对型材数量。');
      return pick(indices.map(i=>profiles[i]));
    }
    const h = getHeight(s);
    if (Number.isFinite(h)) return pick(profiles.filter(i => !vertical(i) && [i.position[1],i.position[1]+Number(i.variantId?.slice(0,2) || 20)/2].some(y=>Math.abs(y-h)<0.01)));
    if (/立柱|竖梁/.test(s)) return pick(profiles.filter(i=>vertical(i)));
    if (/横梁/.test(s)) return pick(profiles.filter(i=>!vertical(i)));
    if (all) return pick(profiles);
  }
  const action = geometry(s);
  if (!action) return null;
  if (!('kind' in action)) return action;
  const ids = all && action.kind === 'tap' ? profiles.filter(i=>!/立柱|横梁/.test(s) || vertical(i)===/立柱/.test(s)).map(i=>i.id) : selectedIds;
  if (action.kind === 'tap' && /m\d+/.test(s)) {
    const thread = s.match(/m\d+/)![0];
    if (profiles.some(i=>ids.includes(i.id) && (i.variantId==='2047' || thread !== ({'15':'m4','20':'m6','30':'m8','40':'m8'} as Record<string,string>)[(i.variantId || '2020').slice(0,2)]))) {
      return fail('指定的螺纹与型材默认端孔不匹配，请在加工属性里核对。');
    }
  }
  if (items.some(i=>ids.includes(i.id) && (i.catalogPreviewOnly || i.sourceMesh))) return fail('目录示意件或源模型请在原规格中编辑。');
  const plan = planAssistantGeometry(items,ids,action);
  const directTap = /^(?:请|帮我|给我|这根|给这根|选中型材|给选中的型材)*(?:两端|双端|两头|左端|右端)(?:都要|都?攻[丝牙])$/.test(s);
  return {...plan, requiresConfirm:plan.requiresConfirm || action.kind !== 'tap' || !directTap};
}
