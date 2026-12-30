// The storefront calculator uses these predicates before the 3D editor loads.
import { Euler } from 'three/src/math/Euler.js';
import { degToRad } from 'three/src/math/MathUtils.js';
import { Vector3 } from 'three/src/math/Vector3.js';
import type { DIYSceneItem } from './stoolDesignerEngine';
import { profileEndContacts } from './designerInterference';
import { boardCutoutSourceGeometryKey } from './boardCutouts';

import { END_CAP_THICKNESS_MM } from './designerSceneUnits';
export { END_CAP_THICKNESS_MM };
export type CapEnd = 'left' | 'right';
export type EndCapMode = 'inside' | 'outside';
type Member = DIYSceneItem & {
  catalogPreviewOnly?: boolean;
};
const ends: CapEnd[] = ['left', 'right'];
const connectors = new Set(['connector', 'extruded_connector', 'hidden_connector', 'l_connector', 't_connector', 'tee_connector']);
function axisOf(item: Member) {
  const [x, y, z] = item.rotation.map(degToRad);
  return new Vector3(1, 0, 0).applyEuler(new Euler(x, y, z));
}
export const endCapSeries = (variant?: string) =>
  variant?.startsWith('2020') ? '2020' : variant?.startsWith('3030') ? '3030' : null;

export function rackEndCapMode(source: string, summary: Record<string, unknown>): EndCapMode | undefined {
  if (source === 'parametric_stool' || summary.lightKind === 'mirror' || summary.lightPresetId === 'mirror') return undefined;
  return source === 'calligraphy_cabinet' || summary.tvPlacement === 'wrapped' || summary.printerPlacement === 'wrapped'
    ? 'outside' : 'inside';
}

export const endKey = (id: string, end: CapEnd) => id + ':END:' + end;

/** Tap seats belong to the *other* member of a drill/tap pair. Older files only
 * include a joint key, in which case use the drilled station in world space. */
export function tappedJointEnd(profile: Member, carrier: Member, hole: NonNullable<Member['holes']>[number]): CapEnd {
  if (hole.drillTapLink?.tappedEnd) return hole.drillTapLink.tappedEnd;
  const point = new Vector3(...carrier.position)
    .addScaledVector(axisOf(carrier), hole.positionMm - (carrier.length || 1000) / 2);
  return point.sub(new Vector3(...profile.position)).dot(axisOf(profile)) < 0 ? 'left' : 'right';
}

/** Plan on the nominal assembly. A bracket on the side of a through post
 * occupies the abutting rail end only. Legacy connector-only records without
 * a mating solid use their actual seat along the associated member. */
export function planEndCaps(items: Member[], defaultMode: EndCapMode = 'inside') {
  const members = new Map(items.filter(i => i.kind === 'profile' && !i.sourceMesh && !i.importedBomOnly
    && !i.catalogPreviewOnly && !i.id.startsWith('mirror-') && !i.id.startsWith('parametric-stool-')
    && endCapSeries(i.variantId)).map(i => [i.id, i]));
  const occupied = new Set<string>();
  const pairs = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':JOINT:');
  for (const mode of ['inside', 'outside'] as const) {
    const ids = new Set([...members.values()].filter(i => (i.endCapMode ?? defaultMode) === mode).map(i => i.id));
    if (!ids.size) continue;
    for (const hit of profileEndContacts(items, ids, mode === 'outside', END_CAP_THICKNESS_MM)) {
      occupied.add(endKey(hit.id, hit.end));
      pairs.add(pair(hit.id, hit.otherId));
    }
  }
  for (const item of items) {
    if (item.catalogPreviewOnly || item.autoEndCap) continue;
    if (item.kind === 'profile') {
      if (item.autoConnectionTappingLeft) occupied.add(endKey(item.id, 'left'));
      if (item.autoConnectionTappingRight) occupied.add(endKey(item.id, 'right'));
      for (const hole of item.holes || []) {
        if (!hole.jointKey?.endsWith(':DRILL-TAP')) continue;
        const otherId = hole.jointKey.slice(0, -':DRILL-TAP'.length).split(':JOINT:').find(id => id !== item.id);
        const other = otherId && members.get(otherId);
        if (other) occupied.add(endKey(other.id, tappedJointEnd(other, item, hole)));
      }
      continue;
    }
    const ids = item.attachedProfileIds || [];
    if (!ids.length) continue;
    if (item.attachedEnd) {
      occupied.add(endKey(ids[0], item.attachedEnd));
      continue;
    }
    const tee = item.kind === 'tee_connector';
    const base = item.kind === 'foot' || item.kind === 'caster';
    if (!base && !connectors.has(item.kind)) continue;
    if (!tee && !base && ids.length === 2 && pairs.has(pair(ids[0], ids[1]))) continue;
    ids.forEach((id, index) => {
      const profile = members.get(id);
      if (!profile) return;
      const along = new Vector3(...item.position).sub(new Vector3(...profile.position)).dot(axisOf(profile));
      const end = tee && item.autoTappedEnds?.[index] || (along < 0 ? 'left' : 'right');
      const section = Number(profile.variantId!.slice(0, 2));
      if (base || tee || Math.abs(Math.abs(along) - (profile.length || 1000) / 2) <= section + 1.5) {
        occupied.add(endKey(id, end));
      }
    });
  }
  const plan = new Map<string, CapEnd[]>();
  for (const [id, member] of members) {
    const free = ends.filter(end => !occupied.has(endKey(id, end)));
    if (free.length) plan.set(id, free);
  }
  return plan;
}

/** Subtract 4 mm from the actual saw cut at each capped end. Moving the local
 * origin by the left allowance keeps every drilling station fixed in space. */
export function adjustCapCut<T extends Member>(item: T, trim: CapEnd[], restore = false): T {
  if (!trim.length) return item;
  const delta = restore ? -END_CAP_THICKNESS_MM : END_CAP_THICKNESS_MM;
  const left = trim.includes('left') ? delta : 0;
  const right = trim.includes('right') ? delta : 0;
  const position = new Vector3(...item.position).addScaledVector(axisOf(item), (left - right) / 2);
  return {
    ...item, position: position.toArray().map(n => Number(n.toFixed(8))) as Member['position'],
    length: (item.length || 1000) - left - right,
    holes: left ? item.holes?.map(h => ({ ...h, positionMm: Number((h.positionMm - left).toFixed(8)) })) : item.holes,
    autoCapTrim: restore ? undefined : trim,
  };
}

// Only refresh a cutout whose recorded source still matched *before* this
// allowance change. A customer edit must still invalidate a stale cutout.
export function syncCapCutouts<T extends Member>(before: T[], after: T[]): T[] {
  if (!before.some(item => item.boardCutouts?.length)) return after;
  const original = new Map(before.map(i => [i.id, i]));
  const changed = new Map(after.filter(i => i.kind === 'profile' && original.get(i.id)?.length !== i.length).map(i => [i.id, i]));
  if (!changed.size) return after;
  return after.map(board => !board.boardCutouts?.length ? board : {
    ...board, boardCutouts: board.boardCutouts.map(cut => {
      const old = original.get(cut.sourceId);
      const next = changed.get(cut.sourceId);
      return old && next && cut.sourceGeometryKey === boardCutoutSourceGeometryKey(old)
        ? { ...cut, sourceGeometryKey: boardCutoutSourceGeometryKey(next) } : cut;
    }),
  });
}
