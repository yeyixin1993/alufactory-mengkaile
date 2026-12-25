import { jsPDF } from 'jspdf';
import {
  HANGER_END, KEYHOLE_M6, THROUGH_DIAMETER, THROUGH_INSET,
  type PegboardPlan, type Point,
} from './pegboardPlan';

const ink = '#17293B', blue = '#155DA6', rust = '#B03918', muted = '#465C70', rule = '#9AABBB';
const mm = (value: number) => String(Number(value.toFixed(6)));
const size = (w: number, h: number) => `${mm(w)} × ${mm(h)}`;
const pair = (a: number, b: number) => `${mm(a)} / ${mm(b)}`;
const bounds = (points: Point[], axis: 'x' | 'y') => {
  const values = points.map(p => p[axis]);
  return [Math.min(...values), Math.max(...values)] as const;
};

// Only localised lettering is rasterised. The drawing, dimensions and numeric
// tables remain PDF paths and text even for the largest supported sheets.
function caption(pdf: jsPDF, text: string, x: number, y: number, maxWidth: number,
  height = 4, color = ink, bold = false) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法绘制图纸文字。');
  const pixels = 16;
  const font = `${bold ? 700 : 500} ${height * pixels}px "Noto Sans SC Variable", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(Math.min(maxWidth * pixels, ctx.measureText(text).width + 4));
  canvas.height = Math.ceil(height * pixels * 1.5);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 2, canvas.height / 2, canvas.width - 4);
  const w = canvas.width / pixels, h = canvas.height / pixels;
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', x, y - h / 2, w, h, undefined, 'FAST');
}

/** Downward paper Y. Join the large lower arc to the straight neck at its actual intersections. */
function keyhole(pdf: jsPDF, x: number, y: number, s: number) {
  const { head, neck, travel } = KEYHOLE_M6;
  const r = head * s / 2, n = neck * s / 2, top = y - travel * s;
  const angle = Math.acos(n / r);
  const arc = (cy: number, radius: number, start: number, end: number) => {
    const count = Math.ceil((end - start) / (Math.PI / 2));
    const step = (end - start) / count, k = 4 / 3 * Math.tan(step / 4);
    for (let i = 0; i < count; i++) {
      const a = start + i * step, b = a + step;
      const ax = radius * Math.cos(a), ay = radius * Math.sin(a);
      const bx = radius * Math.cos(b), by = radius * Math.sin(b);
      pdf.curveTo(x + ax - k * ay, cy + ay + k * ax, x + bx + k * by, cy + by - k * bx, x + bx, cy + by);
    }
  };
  pdf.moveTo(x + n, y - r * Math.sin(angle));
  arc(y, r, -angle, Math.PI + angle);
  pdf.lineTo(x - n, top);
  arc(top, n, Math.PI, Math.PI * 2);
  pdf.close().stroke();
}

/** Single-piece A3 drawing. The plan's origin stays at the finished lower left in all tables. */
export function createPegboardPdf(plan: PegboardPlan, meta: { quantity?: number; finish?: string } = {}): Blob {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true, precision: 5 });
  const { width, height, inset, back, mount, holes, holeWidth, holeHeight } = plan;
  const material = { aluminum: '铝合金', iron: '镀锌板', marine: '海洋板' }[plan.material];
  const pattern = { ikea: '宜家竖向长圆孔', square: '圆角方孔', round: '圆孔' }[plan.pattern];
  const installation = { none: '柜门面板 · 随门框安装', panel: '单板 · 仅加工挂件孔', through: '正面通孔固定', keyhole: '背框葫芦孔挂装 · M6', side: '侧安装孔 · 连接型材' }[mount.type];
  pdf.setProperties({ title: `${material}洞洞板加工图 ${size(width, height)} mm · ${pattern}`, author: 'Mengkaile' });
  const label = caption.bind(null, pdf);
  const pen = (color: string, weight = 0.24) => pdf.setDrawColor(color).setLineWidth(weight);
  const text = (value: string, x: number, y: number, color = ink, pt = 12, bold = false) => {
    pdf.setTextColor(color).setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(pt).text(value, x, y + pt * 0.12);
  };
  const section = (index: string, title: string, x: number, y: number) => {
    text(index, x, y, blue, 13, true);
    label(title, x + 10, y, 74, 4.7, ink, true);
  };
  const datum = (name: string, value: string, y: number) => {
    label(name, 332, y, 24, 3.8, muted);
    text(value, 358, y, ink, 12, true);
  };
  // Dimension marks are outside the part, including on extreme aspect ratios.
  const dim = (a: number, b: number, base: number, delta: number, value: string, color: string, vertical = false) => {
    const d = base + delta, dir = Math.sign(delta);
    const line = (x: number, y: number, u: number, v: number) => vertical ? pdf.line(y, x, v, u) : pdf.line(x, y, u, v);
    pen(color, 0.2);
    line(a - 1.5, d, b + 1.5, d);
    for (const edge of [a, b]) {
      line(edge, base + dir, edge, d + 1.5 * dir);
      line(edge - 1, d + 1, edge + 1, d - 1);
    }
    pdf.setTextColor(color).setFont('helvetica', 'bold').setFontSize(12);
    const pos = (a + b - pdf.getTextWidth(value)) / 2;
    if (vertical) pdf.text(value, d + 3.7 * dir + 1.45, a + b - pos, { angle: 90 });
    else pdf.text(value, pos, d + 3.7 * dir + 1.45);
  };
  const hole = (x: number, y: number, s: number) => {
    if (plan.pattern === 'round') pdf.circle(x, y, s * plan.radius);
    else pdf.roundedRect(x - holeWidth * s / 2, y - holeHeight * s / 2,
      holeWidth * s, holeHeight * s, s * plan.radius, s * plan.radius);
  };
  const cross = (x: number, y: number, radius: number) => {
    pen(muted, 0.15).line(x - radius, y, x + radius, y).line(x, y - radius, x, y + radius);
  };

  // Title block and view separators.
  pen(ink, 0.44).rect(10, 10, 400, 277).line(10, 35, 410, 35).line(10, 267, 410, 267);
  pen(rule).line(267, 35, 267, 267).line(267, 126, 410, 126).line(267, 193, 410, 193);
  for (const x of [92, 153, 215, 277, 373]) pdf.line(x, 10, x, 35);
  label('洞洞板加工图', 17, 20, 70, 8.3, ink, true);
  label('萌开了家居    MENGKAILE', 17, 29, 70, 3.5, blue, true);
  label('材质与板厚', 98, 17, 46, 3.7, muted);
  label(`${material}  ·  ${plan.thickness} mm`, 98, 27, 48, 5.1, ink, true);
  label('成品宽 × 高', 159, 17, 51, 3.7, muted);
  text(size(width, height), 159, 27, ink, 16, true);
  label('面板下料宽 × 高', 221, 17, 51, 3.7, muted);
  text(size(plan.cutWidth, plan.cutHeight), 221, 27, blue, 16, true);
  label(meta.finish ? '表面与颜色' : back ? '安装方式' : '加工要求', 283, 17, 76, 3.7, muted);
  label(meta.finish || installation, 283, 27, 84, 4.6, ink, true);
  label(meta.quantity ? '数量' : '图别', 379, 17, 25, 3.7, muted);
  label(meta.quantity ? `${meta.quantity} 件` : '单件图', 379, 27, 25, 4.6, ink, true);

  section('01', '成品正视图', 17, 46);
  label('成品外沿', 174, 46, 27, 3.8, ink, true);
  if (inset) label('面板下料', 205, 46, 27, 3.8, blue, true);
  if (plan.through.length) label('安装孔', 237, 46, 22, 3.8, rust, true);
  const s = Math.min(210 / width, 166 / height);
  const left = 138 - width * s / 2, right = left + width * s;
  const top = 151 - height * s / 2, bottom = top + height * s;
  const rim = inset * s;
  dim(left, right, top, -9, mm(width), ink);
  dim(top, bottom, left, -9, mm(height), ink, true);
  pen(ink, 0.32).rect(left, top, width * s, height * s);
  if (inset) {
    pen(blue, 0.19).rect(left + rim, top + rim, plan.cutWidth * s, plan.cutHeight * s);
    dim(left + rim, right - rim, bottom - rim, 10, mm(plan.cutWidth), blue);
    dim(top + rim, bottom - rim, right - rim, 10, mm(plan.cutHeight), blue, true);
  }
  pen(ink, Math.min(0.26, s * 0.9));
  for (const p of holes) hole(left + p.x * s, bottom - p.y * s, s);
  pen(rust, 0.32);
  for (const p of plan.through) pdf.circle(left + p.x * s, bottom - p.y * s, THROUGH_DIAMETER * s / 2);
  pdf.setFillColor(ink).circle(left, bottom, 0.75, 'F');
  text('O', left - 5, bottom + 4, ink, 11, true);
  label('O 为成品正面左下角，X 向右，Y 向上。图中孔位均以孔心定位。', 17, 258, 157, 4, muted);
  label('挂件孔全部贯穿面板', 211, 258, 49, 4, muted);

  // The two shifted grids of the IKEA layout can have different row/column counts.
  section('02', '挂件孔', 274, 46);
  label(`${pattern}  ·  ${holes.length} 孔 / 件`, 333, 46, 71, 4.3, blue, true);
  const detail = 26 / Math.max(holeWidth, holeHeight);
  const dx = holeWidth * detail / 2, dy = holeHeight * detail / 2;
  pen(ink, 0.43);
  hole(297, 78, detail);
  cross(297, 78, 3.5);
  dim(297 - dx, 297 + dx, 78 - dy, -6, mm(holeWidth), ink);
  dim(78 - dy, 78 + dy, 297 + dx, 6, mm(holeHeight), ink, true);
  datum('单孔尺寸', plan.pattern === 'round' ? `Ø${mm(holeWidth)}` : `${size(holeWidth, holeHeight)}   R${plan.radius}`, 58);
  datum('中心距 X / Y', pair(plan.pitch, plan.pitch), 68);
  const grid = (points: Point[], y: number, name: string) => {
    if (!points.length) return;
    const first = points[0];
    const cols = points.filter(p => p.y === first.y).length;
    label(`${name}  ${cols} 列 × ${points.length / cols} 行`, 332, y, 70, 4, ink, true);
    datum('首孔 X / Y', pair(first.x, first.y), y + 9);
  };
  if (plan.pattern === 'ikea') {
    const y0 = holes[0].y;
    grid(holes.filter(p => (p.y - y0) % plan.pitch === 0), 79, 'A 阵列');
    const shifted = holes.filter(p => (p.y - y0) % plan.pitch !== 0);
    grid(shifted, 99, 'B 阵列');
    if (shifted.length) label(`相邻行横纵各错 ${plan.pitch / 2} mm`, 274, 102, 54, 3.8, muted);
  } else {
    grid(holes, 79, '正排');
    const last = holes[holes.length - 1];
    datum('末孔 X / Y', pair(last.x, last.y), 98);
    if (plan.pattern === 'square') label(`四角均为 R${plan.radius}`, 284, 101, 42, 3.8, muted);
  }
  const [xMin, xMax] = bounds(holes, 'x'), [yMin, yMax] = bounds(holes, 'y');
  const gapX = xMin - holeWidth / 2, gapY = yMin - holeHeight / 2;
  const clearance = `挂件孔至成品边净距    左 / 右  ${pair(gapX, width - xMax - holeWidth / 2)}    下 / 上  ${pair(gapY, height - yMax - holeHeight / 2)}`;
  label(clearance, 274, 118, 129, 3.8, muted);

  section('03', back ? '背框定位' : '板件定位', 274, 136);
  const rearScale = Math.min(50 / width, 39 / height);
  const rx = 299 - width * rearScale / 2, ry = 166 - height * rearScale / 2;
  if (back) {
    pen(ink, 0.29).rect(rx, ry, width * rearScale, height * rearScale);
    pen(muted, 0.22).rect(rx + back * rearScale, ry + back * rearScale,
      (width - 2 * back) * rearScale, (height - 2 * back) * rearScale);
    datum('正面单边', mm(inset), 147);
    datum('背框单边', mm(back), 157);
    datum('侧框深度', mm(plan.depth), 167);
    datum('背面净空', size(width - 2 * back, height - 2 * back), 177);
    label(`四边各留 ${back} mm，不开挂件孔`, 332, 186, 70, 3.8, muted);
    pen(rust, 0.24);
    for (const p of plan.through) pdf.circle(rx + (width - p.x) * rearScale, ry + (height - p.y) * rearScale, THROUGH_DIAMETER * rearScale / 2);
    for (const p of plan.keyholes) keyhole(pdf, rx + (width - p.x) * rearScale, ry + (height - p.y) * rearScale, rearScale);
  } else {
    // Local side section through the first bore, independent of board aspect ratio.
    const zoom = Math.min(21 / holeWidth, 19 / plan.depth);
    const half = holeWidth * zoom / 2, t = plan.depth * zoom;
    label('首孔过轴剖面', 281, 148, 40, 3.8, muted);
    for (const start of [276, 297 + half]) {
      pen(ink, 0.33).rect(start, 166 - t / 2, 21 - half, t);
    }
    dim(166 - t / 2, 166 + t / 2, 318, 5, mm(plan.depth), ink, true);
    dim(297 - half, 297 + half, 166 + t / 2, 6, mm(holeWidth), blue);
    label('海洋板单板，无金属边框', 332, 149, 70, 4, ink, true);
    datum('板厚', mm(plan.depth), 161);
    datum('裁板尺寸', size(plan.cutWidth, plan.cutHeight), 173);
    label('下料和成品共用同一原点', 332, 185, 70, 3.8, muted);
  }

  section('04', back ? '安装加工' : '下料复核', 274, 203);
  if (mount.type === 'through') {
    const { offset } = mount;
    label(`Ø${THROUGH_DIAMETER} 通孔 × ${plan.through.length}  ·  ${back ? '面板与背框同轴贯穿' : '贯穿板面'}`, 323, 203, 81, 4.1, rust, true);
    label(`左右各 2 孔，孔心距侧边 ${THROUGH_INSET} mm，距上下边各 ${offset} mm`, 274, 214, 130);
    label('所在边', 274, 226, 32, 3.8, muted);
    label('X 坐标', 312, 226, 36, 3.8, muted);
    label('Y 坐标', 360, 226, 36, 3.8, muted);
    pen(rule).line(274, 231, 403, 231);
    const yPair = pair(...bounds(plan.through, 'y'));
    bounds(plan.through, 'x').forEach((x, index) => {
      const y = 238 + index * 10;
      label(index === 0 ? '左侧' : '右侧', 274, y, 32);
      text(mm(x), 312, y);
      text(yPair, 360, y);
    });
    label('膨胀螺丝从正面穿板固定，上下两边不开安装孔。', 274, 259, 130, 3.8, muted);
  } else if (mount.type === 'keyhole') {
    const { head, neck, travel, inset: sideInset } = KEYHOLE_M6;
    label(`M6 葫芦孔 × ${plan.keyholes.length}  ·  左右背框各 2 孔`, 323, 203, 81, 4.1, rust, true);
    const zoom = 32 / (travel + (head + neck) / 2);
    const base = 247 - head * zoom / 2, upper = base - travel * zoom;
    pen(rust, 0.4);
    keyhole(pdf, 297, base, zoom);
    cross(297, base, 2);
    cross(297, upper, 2);
    const r = head * zoom / 2;
    dim(297 - r, 297 + r, base + r, 5, `Ø${head}`, rust);
    dim(upper, base, 297 + r, 5, mm(travel), rust, true);
    const [low, high] = bounds(plan.keyholes, 'y');
    label(`下孔 Ø${head}    上槽宽 ${neck}    圆心距 ${travel}`, 324, 214, 79, 3.9, ink, true);
    label(`槽顶圆心距上下边各 ${HANGER_END}，距侧边 ${sideInset}`, 324, 223, 79);
    datum('两侧 X', pair(...bounds(plan.keyholes, 'x')), 235);
    datum('大孔 Y', pair(low, high), 244);
    datum('槽顶圆心 Y', pair(low + travel, high + travel), 253);
    label(`M6 螺丝头须能穿过大孔、卡住窄槽。先装墙钉，上下各留至少 ${travel} mm。`, 274, 261, 130, 3.7, muted);
  } else if (mount.type === 'side') {
    const { sideHoles, depth } = plan;
    label(`侧视图（横放） ·  左右框各 ${sideHoles.length} 个 Ø${THROUGH_DIAMETER} 通孔`, 323, 203, 81, 4.1, rust, true);
    // Keep the bores circular and readable by breaking only the empty middle of long rails.
    const shown = Math.min(height, 360), zoom = 108 / shown;
    const x0 = 284, x1 = 392, centre = (x0 + x1) / 2;
    const y0 = 229 - depth * zoom / 2, y1 = y0 + depth * zoom;
    pen(ink, 0.31);
    if (shown === height) pdf.rect(x0, y0, x1 - x0, y1 - y0);
    else {
      for (const [end, cut] of [[x0, centre - 2], [x1, centre + 2]]) {
        pdf.moveTo(cut + 1, y0).lineTo(end, y0).lineTo(end, y1).lineTo(cut - 1, y1).close().stroke();
      }
    }
    dim(y0, y1, x1, 6, mm(depth), ink, true);
    for (const p of sideHoles) {
      const fromTop = p.y > height / 2;
      const offset = fromTop ? height - p.y : p.y;
      const cx = fromTop ? x0 + offset * zoom : x1 - offset * zoom;
      const cy = y0 + p.x * zoom, radius = THROUGH_DIAMETER * zoom / 2;
      dim(fromTop ? x0 : cx, fromTop ? cx : x1, y0, -6, mm(offset), ink);
      pen(rust, 0.35).circle(cx, cy, radius);
      cross(cx, cy, radius + 0.8);
    }
    label(`孔心距成品上下边各 ${HANGER_END} mm，沿框深居中，距前后沿各 ${sideHoles[0].x} mm`, 274, 244, 130, 3.9, ink, true);
    label(`距底边 Y    ${pair(...bounds(sideHoles, 'y'))} mm     ·     仅钻左右侧壁，面板和背框不开安装孔`, 274, 252, 130, 3.8);
    label(`螺丝穿过侧框锁入型材槽螺母。Ø${THROUGH_DIAMETER} 对 M6 无公称间隙，使用前须试配。`, 274, 260, 130, 3.7, muted);
  } else {
    label(mount.type === 'none' ? '柜门面板 · 随门框安装' : '四边净距至少 20 mm', 332, 203, 70, 4.1, rust, true);
    label('挂件孔定位', 274, 217, 43, 4, ink, true);
    label('首个挂件孔中心相对面板左下角', 274, 230, 82);
    text(`X  ${mm(holes[0].x - inset)}      Y  ${mm(holes[0].y - inset)}`, 351, 230, blue, 12, true);
    label('挂件孔外缘至面板左边及底边', 274, 242, 82);
    text(`X  ${mm(gapX - inset)}      Y  ${mm(gapY - inset)}`, 351, 242, blue, 12, true);
    label('以上两项以面板下料边为基准。', 274, 257, 129, 3.8, muted);
  }
  label(inset ? `面板下料坐标    X、Y 各减去正面单边尺寸 ${inset} mm。背框坐标沿用成品原点。`
    : '面板下料坐标与成品坐标相同。', 17, 277, 225, 4.1, ink, true);
  label('尺寸单位 mm    按标注加工，勿量图取数', 265, 277, 103, 3.9, muted);
  text('A3', 385, 277, ink, 12, true);
  return pdf.output('blob');
}
