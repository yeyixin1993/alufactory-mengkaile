import { Euler, Quaternion, Vector3 } from 'three';
import { getSurfaceMaxLength } from '../data/profileColorProcesses';
import type { CartItem } from '../types';
import { findProfileResizeContacts, resizeCenterFromFixedEnd, type ResizeBox, type ResizeVector } from './designerResizeSnap';
import { getProfileTapPortCount } from './profileMachining';
import type { DIYSceneItem } from './stoolDesignerEngine';

type End = 'left' | 'right';
const directions = {
  left: [-1, 0, 0], right: [1, 0, 0], down: [0, -1, 0],
  up: [0, 1, 0], back: [0, 0, -1], front: [0, 0, 1],
} satisfies Record<string, ResizeVector>;
const labels = { left: '左', right: '右', down: '下', up: '上', back: '后', front: '前', both: '两' };
export type GeometryAction =
  | { kind: 'tap'; end: End | 'both'; enabled: boolean }
  | { kind: 'resize'; end: End; length?: number; delta?: number; touch?: boolean }
  | { kind: 'move'; direction: keyof typeof directions; distance?: number; touch?: boolean; align?: boolean; targetId?: string }
  | { kind: 'gaps' };

type Plan<T> = {
  items?: T[];
  message: string;
  error?: string;
  choices?: Array<{ label: string; ids: string[] }>;
  requiresConfirm?: boolean;
};
type DesignerProfile = DIYSceneItem & {
  catalogPreviewOnly?: boolean;
  aPillarMilling?: unknown;
  originalCartItem?: CartItem;
  originalDesignerSpec?: string;
};
const fail = (error: string) => ({ error, message: error });
const mm = (n: number) => Number(n.toFixed(3)) + ' mm';
const EPS = 1e-6;
const MAX_GAP_MM = 20;
const dot = (a: ResizeVector, b: ResizeVector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const shift = (origin: ResizeVector, dir: ResizeVector, distance: number) =>
  origin.map((v, i) => v + distance * dir[i]) as ResizeVector;

function editableProfile(item: DesignerProfile) {
  return item.kind === 'profile' && !item.importedBomOnly && !item.catalogPreviewOnly && !item.sourceMesh
    && Number.isFinite(item.length) && item.length! > 0 && item.position.every(Number.isFinite) && item.rotation.every(Number.isFinite);
}

// Same local axes as the designer. X is the extrusion, Y the second section
// dimension, Z the first. Do not use screen left/right to identify a tapped end.
function profileBox(item: DIYSceneItem): ResizeBox {
  const size = (item.variantId ?? '2020').match(/^(\d{2})(\d{2,3})/);
  const [x, y, z] = item.rotation.map(v => v * Math.PI / 180);
  const q = new Quaternion().setFromEuler(new Euler(x, y, z));
  const axis = (v: ResizeVector) => new Vector3(...v).applyQuaternion(q).toArray() as ResizeVector;
  return {
    id: item.id, center: item.position, axes: [axis(directions.right), axis(directions.up), axis(directions.front)],
    halfSizes: [item.length! / 2, Number(size?.[2] ?? 20) / 2, Number(size?.[1] ?? 20) / 2],
  };
}

function endContacts(box: ResizeBox, end: End, targets: ResizeBox[]) {
  const direction = box.axes[0].map(v => end === 'left' ? -v : v) as ResizeVector;
  const fixed = shift(box.center, direction, -box.halfSizes[0]);
  // The handle orders contacts by integer cut length. Break ties using the
  // actual distance, so a second surface never hides a closer fractional gap.
  const contacts = findProfileResizeContacts(box, fixed, direction, targets);
  const contact = contacts.sort((a, b) => a.lengthMm - b.lengthMm || a.gapMm - b.gapMm)[0];
  return { direction, fixed, contact };
}

function inspectGaps(profiles: DIYSceneItem[], ids: Set<string>) {
  const boxes = profiles.map(profileBox);
  const gaps: Array<{ label: string; ids: string[]; distance: number }> = [];
  const seen = new Set<string>();
  boxes.forEach((box, i) => {
    for (const end of ['left', 'right'] as const) {
      const { contact } = endContacts(box, end, boxes);
      if (!contact || (ids.size && !ids.has(box.id) && !ids.has(contact.targetId))) continue;
      const distance = contact.lengthMm + contact.gapMm - 2 * box.halfSizes[0];
      if (distance <= EPS || distance > MAX_GAP_MM + EPS) continue;
      const pair = [box.id, contact.targetId];
      const key = JSON.stringify([...pair].sort());
      if (seen.has(key)) continue;
      seen.add(key);
      gaps.push({ label: `第 ${i + 1} 根 · ${labels[end]}端差 ${mm(distance)}`, ids: pair, distance });
    }
  });
  return {
    message: `检查型材端面，找到 ${gaps.length} 处 ${MAX_GAP_MM} mm 以内的间隙。${gaps.length ? '点选查看两根型材。' : ''}`,
    choices: gaps.sort((a, b) => a.distance - b.distance).map(({ label, ids }) => ({ label, ids })),
  };
}

function tappingSpec(item: DIYSceneItem) {
  const id = item.variantId || '2020';
  const ports = getProfileTapPortCount(id);
  if (id === '2047') return '2047 每端 3 孔（中孔 M8、两侧 M6）';
  const thread = id.startsWith('15') ? 'M4' : id.startsWith('20') ? 'M6' : /^(30|40)/.test(id) ? 'M8' : '';
  return [id, ports > 1 ? `每端全部 ${ports} 孔` : '', thread].filter(Boolean).join(' ');
}

// Drill-and-tap joints store the joint key on the drilled neighbour, not on
// the tapped member. Resolve the end along the member's actual local axis.
function requiredForConnection(items: DIYSceneItem[], item: DIYSceneItem, end: End) {
  if (end === 'left' ? item.autoConnectionTappingLeft : item.autoConnectionTappingRight) return true;
  const box = profileBox(item);
  return items.some(other => {
    if (other.attachedEnd === end && other.attachedProfileIds?.includes(item.id)) return true;
    if (other.kind === 'tee_connector' && other.lockedPosition && other.attachedProfileIds?.includes(item.id)) {
      const along = dot(other.position, box.axes[0]) - dot(box.center, box.axes[0]);
      if ((along < 0 ? 'left' : 'right') === end) return true;
    }
    if (other === item || other.kind !== 'profile' || !other.holes?.length) return false;
    const key = [item.id, other.id].sort().join(':JOINT:') + ':DRILL-TAP';
    return other.holes.some(hole => {
      if (hole.jointKey !== key) return false;
      const neighbour = profileBox(other);
      const point = shift(neighbour.center, neighbour.axes[0], hole.positionMm - neighbour.halfSizes[0]);
      const along = dot(point, box.axes[0]) - dot(box.center, box.axes[0]);
      return Math.abs(along) < EPS || (along < 0 ? 'left' : 'right') === end;
    });
  });
}

function tap<T extends DesignerProfile>(items: T[], selected: T[], action: Extract<GeometryAction, { kind: 'tap' }>): Plan<T> {
  const ends: End[] = action.end === 'both' ? ['left', 'right'] : [action.end];
  const updates = new Map<string, T>();
  for (const item of selected) {
    const next = { ...item };
    const ports = getProfileTapPortCount(item.variantId);
    for (const end of ends) {
      const key = end === 'left' ? 'tappingLeft' : 'tappingRight';
      const cart = next.originalCartItem;
      const saved = cart?.config?.tapping?.[end];
      // Export reuses the original per-port array if it agrees with the end flag.
      const hasPorts = Array.isArray(saved) && saved.length === ports && saved.some(Boolean) === !!item[key];
      if (hasPorts ? saved.every(v => Boolean(v) === action.enabled) : !!item[key] === action.enabled) continue;
      if (!action.enabled && requiredForConnection(items, item, end)) {
        return fail(`${labels[end]}端的攻丝用于连接或固定配件。请先解除对应连接，再取消攻丝。`);
      }
      next[key] = action.enabled;
      if (Array.isArray(saved) && cart) {
        // The purchase fingerprint tracks end flags only. Reprice even when
        // filling the remaining ports on an already partially tapped end.
        next.originalDesignerSpec = undefined;
        next.originalCartItem = { ...cart, config: { ...cart.config, tapping: { ...cart.config.tapping, [end]: Array(ports).fill(action.enabled) } } };
      }
      updates.set(item.id, next);
    }
  }
  const scope = `${labels[action.end]}端攻丝`;
  if (!updates.size) return { message: action.enabled ? `所选型材已有${scope}。` : `所选型材没有${scope}。` };
  const changed = [...updates.values()];
  return {
    items: items.map(item => updates.get(item.id) ?? item),
    message: `${updates.size} 根型材${action.enabled ? '补齐' : '取消'}${scope}（${[...new Set(changed.map(tappingSpec))].join('、')}）。`,
    requiresConfirm: selected.length > 1 || !action.enabled || changed.some(item => getProfileTapPortCount(item.variantId) > 1),
  };
}

function resize<T extends DesignerProfile>(
  items: T[], selected: T[], profiles: T[], action: Extract<GeometryAction, { kind: 'resize' }>,
): Plan<T> {
  if (selected.length !== 1) return fail('请只选一根要改长度的型材。');
  const item = selected[0];
  if (item.lockedPosition || item.aPillarMilling) return fail('选中型材已锁定或有特殊铣削，无法直接调整长度。');
  if (Number(!!action.touch) + Number(action.length !== undefined) + Number(action.delta !== undefined) !== 1) {
    return fail('请指定成品长度、增减量或贴到第一根型材。');
  }
  const old = item.length!;
  const { fixed, direction, contact } = endContacts(profileBox(item), action.end, profiles.map(profileBox));
  if (action.touch && !contact) return fail('沿这个端面没有找到可贴合的型材，请换另一端或指定长度。');
  const length = action.touch ? contact!.lengthMm : (action.length ?? old + action.delta!);
  const max = getSurfaceMaxLength(item);
  if (!Number.isInteger(length) || length < 21 || length > max) return fail(`这种型材的成品长度需为 21–${max} mm 的整数。`);
  const residual = action.touch && contact!.gapMm > EPS ? `加工按整毫米，仍留 ${mm(contact!.gapMm)} 间隙。` : '';
  if (old === length) return { message: `已是 ${mm(length)}，无需调整。${residual}` };
  if (contact && length > contact.lengthMm && length > old) return fail(`伸长会穿过另一根型材，沿此方向最多可到 ${mm(contact.lengthMm)}。`);
  if (item.holes?.some(hole => !Number.isFinite(hole.positionMm) || hole.positionMm < 5 || hole.positionMm > length - 5)) {
    return fail('调整后原孔位无效或离端面不足 5 mm，请先调整孔位。');
  }
  const position = resizeCenterFromFixedEnd(fixed, direction, length);
  const holeNote = item.holes?.length && action.end === 'left' ? '原孔与左端的距离不变，孔位会随左端移动。' : '';
  return {
    items: items.map(entry => entry === item ? { ...entry, length, position } : entry),
    message: `固定${action.end === 'left' ? '右' : '左'}端，${labels[action.end]}端${length > old ? '延长' : '缩短'} ${mm(Math.abs(length - old))}，成品长 ${mm(length)}。${residual}${holeNote}`,
    requiresConfirm: !!item.holes?.length || items.some(other => other.attachedProfileIds?.includes(item.id)),
  };
}

// Project the actual leading face, not the extrusion centre. A translated
// profile may approach a target sideways, so reuse the resize SAT on that axis.
function faceAlong(box: ResizeBox, dir: ResizeVector): ResizeBox | undefined {
  const axis = box.axes.findIndex(v => Math.abs(dot(v, dir)) > 1 - EPS);
  if (axis < 0) return undefined;
  const order = [axis, (axis + 1) % 3, (axis + 2) % 3];
  return { ...box, axes: order.map(i => box.axes[i]) as ResizeBox['axes'], halfSizes: order.map(i => box.halfSizes[i]) as ResizeVector };
}

function move<T extends DesignerProfile>(
  items: T[], selected: T[], profiles: T[], action: Extract<GeometryAction, { kind: 'move' }>,
): Plan<T> {
  const { direction, align, touch } = action;
  if (Number(!!align) + Number(!!touch) + Number(action.distance !== undefined) !== 1) {
    return fail('请说出移动距离、贴合方向或要对齐的面。');
  }
  const targetId = action.targetId ?? (align && selected.length >= 2 ? selected.at(-1)!.id : undefined);
  const target = profiles.find(item => item.id === targetId);
  if ((align || targetId) && !target) return fail('请先选要移动的型材，再选作为对齐基准的型材。');
  const group = new Set(selected.filter(item => item !== target).map(item => item.id));
  if (!group.size) return fail('请选中需要移动的型材。');
  if (selected.some(item => group.has(item.id) && item.lockedPosition)) return fail('选中型材的位置已锁定，请先解锁。');
  const dir = directions[direction];
  let distance = action.distance ?? 0;
  if (touch || align) {
    const sources = selected.filter(item => group.has(item.id)).map(item => faceAlong(profileBox(item), dir));
    if (sources.some(box => !box)) return fail('这个方向没有平行端面，请指定移动距离。');
    const boxes = sources as ResizeBox[];
    if (align) {
      const reference = faceAlong(profileBox(target!), dir);
      if (!reference) return fail('基准型材在该方向没有可对齐的面。');
      const leading = (box: ResizeBox) => dot(box.center, dir) + box.halfSizes[0];
      distance = leading(reference) - Math.max(...boxes.map(leading));
    } else {
      const targets = profiles.filter(item => !group.has(item.id)).map(profileBox);
      const contacts = boxes.flatMap(box => {
        const fixed = shift(box.center, dir, -box.halfSizes[0]);
        return findProfileResizeContacts(box, fixed, dir, targets).map(c =>
          ({ id: c.targetId, distance: c.lengthMm + c.gapMm - 2 * box.halfSizes[0] }));
      });
      if (!contacts.length) return fail('这个方向没有找到可贴合的型材。');
      distance = Math.min(...contacts.map(c => c.distance));
      if (distance < -EPS) return fail('当前已有干涉，请先处理干涉。');
      if (targetId && !contacts.some(c => c.id === targetId && Math.abs(c.distance - distance) < EPS)) {
        return fail('指定型材不在当前方向的第一处接触面，无法直接贴合。');
      }
    }
  } else if (!Number.isFinite(distance) || distance < 0) return fail('请输入有效的移动距离。');
  if (Math.abs(distance) < EPS) return { message: align ? '所选面已经齐平。' : touch ? '已经贴紧。' : '移动距离为零。' };
  const summary = align ? `${labels[direction]}面与基准型材齐平` : `向${labels[direction]}${touch ? '贴合' : '移动'}`;
  return {
    items: items.map(item => group.has(item.id) ? { ...item, position: shift(item.position, dir, distance) } : item),
    message: `${group.size} 根型材${summary}，位移 ${mm(Math.abs(distance))}。`,
    requiresConfirm: group.size > 1 || !!align || items.some(item => item.attachedProfileIds?.some(id => group.has(id))),
  };
}

/** Plans only. Scene-wide collision checks and linked part synchronization run at commit. */
export function planAssistantGeometry<T extends DIYSceneItem>(items: T[], selectedIds: string[], action: GeometryAction): Plan<T> {
  const profiles = items.filter(editableProfile);
  const ids = new Set(selectedIds);
  const byId = new Map(profiles.map(item => [item.id, item]));
  if ([...ids].some(id => !byId.has(id))) return fail('请只选择可编辑的型材。');
  if (action.kind === 'gaps') return inspectGaps(profiles, ids);
  const selected = [...ids].map(id => byId.get(id)!);
  if (!selected.length) return fail('请先在画布上选中型材。');
  switch (action.kind) {
    case 'tap': return tap(items, selected, action);
    case 'resize': return resize(items, selected, profiles, action);
    case 'move': return move(items, selected, profiles, action);
  }
}
