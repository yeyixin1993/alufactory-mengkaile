// 把「八百库」衣柜 JSON 按客户要求改写（v4，连脚在内总高1250）
// 客户最终确认：总高「连脚在内」严格 1250mm。
// 底部加 110mm 脚 → 底横梁/深度梁上移 110mm，立柱缩短 110mm，
// 收纳层横杆绝对位置不变（Y=423/827），底部收纳空间被脚压缩 110mm。
// 1. 立柱：length 1210→1100，posY 625→680（底端130、顶端1230）
// 2. 底横梁7/14、底深度梁15/16/17：Y 10→120（上移110，脚=底部110mm）
// 3. 收纳层横杆去 1 号角码 → 打孔攻丝
// 4. 不加 5 号连接件
// 5. 左侧面封铝板（X=-880 外侧，高1250含脚）
// 6. 同步 production

import fs from 'node:fs';
import { Quaternion, Euler, Vector3, MathUtils } from 'three';

const SRC = '/Users/eliye/Downloads/mengkaile-design-2026-12-24.json';
const OUT = '/Users/eliye/Downloads/mengkaile-design-2026-12-24-wardrobe-2col-v2.json';

const doc = JSON.parse(fs.readFileSync(SRC, 'utf8'));

const POST_IDS = ['wardrobe-2col-profile-35', 'wardrobe-2col-profile-36',
  'wardrobe-2col-profile-37', 'wardrobe-2col-profile-38',
  'wardrobe-2col-profile-39', 'wardrobe-2col-profile-40'];

const BOTTOM_RAIL_IDS = new Set(['wardrobe-2col-profile-7', 'wardrobe-2col-profile-14']);
const BOTTOM_DEPTH_IDS = new Set(['wardrobe-2col-profile-15', 'wardrobe-2col-profile-16', 'wardrobe-2col-profile-17']);

const SHELF_RAIL_IDS = new Set([
  'wardrobe-2col-profile-78', 'wardrobe-2col-profile-79',
  'wardrobe-2col-profile-80', 'wardrobe-2col-profile-81',
  'wardrobe-2col-profile-82', 'wardrobe-2col-profile-83',
  'wardrobe-2col-profile-117', 'wardrobe-2col-profile-118',
  'wardrobe-2col-profile-119', 'wardrobe-2col-profile-120',
  'wardrobe-2col-profile-121', 'wardrobe-2col-profile-122',
]);

const rotQ = (i) => new Quaternion().setFromEuler(new Euler(...i.rotation.map(MathUtils.degToRad)));
const half = 10;
const LIFT = 110; // 底部脚高 110mm

// ---- 1. 立柱缩短 110mm（总高连脚1250，脚在底部占用110mm）----
// 立柱顶端 Y=1230 不变，底端 20 → 130（底横梁上移后上表面），长度 1210→1100
for (const pid of POST_IDS) {
  const p = doc.items.find((i) => i.id === pid);
  p.length = 1100;
  p.position = [p.position[0], 680, p.position[2]];
}

// ---- 2. 底横梁 + 底深度梁上移 110mm ----
for (const i of doc.items) {
  if (BOTTOM_RAIL_IDS.has(i.id) || BOTTOM_DEPTH_IDS.has(i.id)) {
    i.position = [i.position[0], i.position[1] + LIFT, i.position[2]];
  }
}

// ---- 3. 底部框架的螺丝跟着上移 110mm ----
for (const i of doc.items) {
  if (i.kind === 'screw' && BOTTOM_RAIL_IDS.has(i.linkedProfileId)) {
    i.position = [i.position[0], i.position[1] + LIFT, i.position[2]];
  }
}

// ---- 4. 去 1 号角码 ----
doc.items = doc.items.filter((i) => i.kind !== 'connector');

const byId = new Map(doc.items.map((i) => [i.id, i]));

// 收纳层横杆两端攻丝
for (const rid of SHELF_RAIL_IDS) {
  const r = byId.get(rid);
  r.tappingLeft = true;
  r.tappingRight = true;
}

// ---- 5. 打孔攻丝 ----
function computeSeat(carrier, branch, sign) {
  const outward = new Vector3(sign, 0, 0).applyQuaternion(rotQ(branch));
  const inv = rotQ(carrier).invert();
  const end = new Vector3(...branch.position)
    .addScaledVector(outward, branch.length / 2)
    .sub(new Vector3(...carrier.position))
    .applyQuaternion(inv);
  const station = Math.round(end.x + carrier.length / 2);
  const normal = outward.clone().applyQuaternion(inv);
  const alongY = Math.abs(normal.y) > Math.abs(normal.z);
  const side = alongY ? (normal.y > 0 ? 'A' : 'C') : (normal.z > 0 ? 'B' : 'D');
  const expected = normal.clone().multiplyScalar(-half);
  expected.x = station - carrier.length / 2;
  if (end.distanceTo(expected) > 0.5 || Math.abs(alongY ? end.z : end.y) > 0.5 || Math.abs(normal.x) > 1e-6) return null;
  return { station, side, normal, tappedEnd: sign > 0 ? 'right' : 'left' };
}

let holeSeq = 0, screwSeq = 0;
const newScrews = [];

for (const rid of SHELF_RAIL_IDS) {
  const rail = byId.get(rid);
  for (const sign of [-1, 1]) {
    let seat = null, carrierId = null;
    for (const pid of POST_IDS) {
      const post = byId.get(pid);
      const s = computeSeat(post, rail, sign);
      if (s) { seat = s; carrierId = pid; break; }
    }
    if (!seat) { console.warn(`未找到 ${rid} ${sign > 0 ? '右' : '左'}端的立柱`); continue; }
    const carrier = byId.get(carrierId);

    const holeId = `diy-2col-hole-${1000 + (++holeSeq)}`;
    const jointKey = [rail.id, carrier.id].sort().join(':JOINT:') + ':DRILL-TAP';
    const hole = {
      id: holeId,
      jointKey,
      side: seat.side,
      positionMm: seat.station,
      type: 'countersunk',
      grooveIndex: 0,
      physicalGrooveIndex: 0,
      threadSize: 'M6',
      fastenerHead: 'socket_cylinder',
      fastenerLengthMm: 30,
      drillTapLink: {
        tappedEnd: seat.tappedEnd,
        addedTapping: true,
        reusedHole: false,
        addedScrew: true,
        reverseThrough: false,
      },
    };
    if (!Array.isArray(carrier.holes)) carrier.holes = [];
    carrier.holes.push(hole);

    const carrierRot = rotQ(carrier);
    const localNormal = seat.normal.clone();
    const localCenter = new Vector3(seat.station - carrier.length / 2, 0, 0);
    if (seat.side === 'A') localCenter.y = -half;
    else if (seat.side === 'C') localCenter.y = half;
    else if (seat.side === 'B') localCenter.z = -half;
    else if (seat.side === 'D') localCenter.z = half;
    const worldCenter = localCenter.clone().applyQuaternion(carrierRot).add(new Vector3(...carrier.position));
    const insertDir = localNormal.clone().negate().applyQuaternion(carrierRot);
    const headOffset = 15;
    const screwPos = worldCenter.clone().addScaledVector(insertDir, headOffset);

    const screwRotQ = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), insertDir.clone().negate());
    const screwEuler = new Euler().setFromQuaternion(screwRotQ);
    const [erx, ery, erz] = screwEuler.toArray();
    const screwRot = [erx, ery, erz].map((r) => Math.round(MathUtils.radToDeg(r)));

    newScrews.push({
      id: `diy-2col-screw-${1000 + (++screwSeq)}`,
      kind: 'screw',
      name: 'Socket cylinder-head screw',
      position: [Math.round(worldCenter.x * 10) / 10, Math.round(screwPos.y), Math.round(screwPos.z)],
      rotation: screwRot,
      colorId: 'natural',
      width: 10,
      height: 30,
      thickness: 12,
      accessoryPrice: 0.5,
      accessoryProfileSize: '2020',
      quantity: 1,
      remark: `2020 · ${seat.side} · ${seat.station}mm`,
      screwHead: 'socket_cylinder',
      linkedProfileId: carrier.id,
      linkedHoleId: holeId,
      autoGenerated: true,
    });
  }
}

doc.items.push(...newScrews);
console.log(`打孔攻丝：新增 ${holeSeq} 个孔、${screwSeq} 颗螺丝`);

// ---- 6. 左侧面封铝板（X=-880 外侧，高1250含脚）----
const plate = {
  id: 'diy-2col-plate-left',
  kind: 'plate',
  name: 'Aluminum plate',
  position: [-880, 625, 0],
  rotation: [0, 90, 0],
  colorId: 'natural',
  width: 150,
  height: 1250,
  thickness: 2,
  quantity: 1,
  remark: '左侧面铝板封板；面对柜门正面看左侧立面，高1250mm（含底部110mm脚）×深150mm',
};
doc.items.push(plate);
console.log('铝板：新增 1 块（左侧面，X=-880 外侧）');

// ---- 7. 同步 production ----
doc.production = rebuildProduction(doc.items, doc);

// ---- 写入 ----
fs.writeFileSync(OUT, JSON.stringify(doc, null, 2), 'utf8');
console.log(`\n已写入：${OUT}`);
console.log(`items 总数：${doc.items.length}`);

function rebuildProduction(items, document) {
  const parts = [];
  const holes = [];
  items.forEach((item) => {
    if (item.kind === 'profile') {
      parts.push({
        line: parts.length + 1,
        id: item.id,
        type: 'profile',
        model: item.name || item.variantId,
        lengthMm: item.length,
        designDraftMarkers: [],
        installationKitLines: [],
        colorId: item.colorId,
        color: '银白',
        quantity: 1,
        positionMm: item.position,
        rotationDeg: item.rotation,
        leftTappingPorts: item.tappingLeft ? 1 : 0,
        rightTappingPorts: item.tappingRight ? 1 : 0,
        remark: item.remark || '',
      });
      (item.holes || []).forEach((h) => {
        const length = item.length;
        holes.push({
          partLine: parts[parts.length - 1].line,
          partId: item.id,
          model: item.name || item.variantId,
          holeLine: (holes.filter((x) => x.partId === item.id).length) + 1,
          holeId: h.id,
          entryFace: h.side,
          entryGroove: '-',
          exitFace: h.side === 'A' ? 'C' : h.side === 'C' ? 'A' : h.side === 'B' ? 'D' : 'B',
          exitGroove: '-',
          physicalGrooveId: `P${(h.physicalGrooveIndex ?? 0) + 1}`,
          leftDistanceMm: h.positionMm,
          rightDistanceMm: length - h.positionMm,
          holeType: h.type,
          threadSize: h.threadSize || '',
          verification: `${h.side}面 → ${h.side === 'A' ? 'C' : h.side === 'C' ? 'A' : h.side === 'B' ? 'D' : 'B'}面`,
        });
      });
    } else if (item.kind === 'screw') {
      parts.push({
        line: parts.length + 1,
        id: item.id,
        type: 'screw',
        model: item.name,
        widthMm: item.width,
        heightMm: item.height,
        thicknessMm: item.thickness,
        accessoryPrice: item.accessoryPrice,
        designDraftMarkers: [],
        installationKitLines: [],
        accessoryProfileSize: '2020',
        colorId: 'natural',
        color: '银白',
        quantity: 1,
        positionMm: item.position,
        rotationDeg: item.rotation,
        leftTappingPorts: 0,
        rightTappingPorts: 0,
        screwHead: item.screwHead,
        linkedProfileId: item.linkedProfileId,
        linkedHoleId: item.linkedHoleId,
        autoGenerated: true,
        remark: item.remark || '',
      });
    } else if (item.kind === 'plate') {
      parts.push({
        line: parts.length + 1,
        id: item.id,
        type: 'panel',
        model: 'Aluminum plate',
        widthMm: item.width,
        heightMm: item.height,
        thicknessMm: item.thickness,
        designDraftMarkers: [],
        installationKitLines: [],
        colorId: 'natural',
        color: '银白',
        quantity: 1,
        positionMm: item.position,
        rotationDeg: item.rotation,
        leftTappingPorts: 0,
        rightTappingPorts: 0,
        remark: item.remark || '',
      });
    }
  });
  return { parts, holes };
}
