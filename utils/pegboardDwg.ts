import {
  ACadVersion, CadDocument, Circle, Color, DwgWriter, Entity, Layer, Line,
  LwPolyline, LwPolylineVertex, MeasurementUnits, TextEntity, UnitsType, XY, XYZ,
} from '@node-projects/acad-ts';
import { HANGER_END, KEYHOLE_M6, PEG_EDGE, THROUGH_DIAMETER, THROUGH_INSET, type PegboardPlan } from './pegboardPlan';

type Vertex = [x: number, y: number, bulge?: number];

/** 1:1 AC1015. CUT_* is the face blank. Separate frame elevations use FRAME_* and REF_* layers. */
export function createPegboardDwg(p: PegboardPlan): Uint8Array {
  const doc = new CadDocument(ACadVersion.AC1015);
  doc.header.insUnits = UnitsType.Millimeters;
  doc.header.measurementUnits = MeasurementUnits.Metric;
  const { width: w, height: h, inset, back, mount, radius: r } = p;
  const unit = Math.max(2.5, Math.min(w / 48, Math.max(w, h) / 85));
  const rear = w + 18 * unit;
  const layers = new Map<string, Layer>();
  function add(name: string, color: number, entity: Entity) {
    let layer = layers.get(name);
    if (!layer) {
      layer = new Layer(name);
      layer.color = new Color(color);
      doc.layers.add(layer);
      layers.set(name, layer);
    }
    entity.layer = layer;
    doc.modelSpace.entities.add(entity);
  }
  function contour(layer: string, color: number, x: number, y: number, vertices: Vertex[]) {
    const poly = new LwPolyline(vertices.map(([dx, dy, bulge = 0]) => {
      const v = new LwPolylineVertex(new XY(x + dx, y + dy));
      v.bulge = bulge;
      return v;
    }));
    poly.isClosed = true;
    add(layer, color, poly);
  }
  function rectangle(layer: string, color: number, x: number, y: number, width: number, height: number) {
    contour(layer, color, x, y, [[0, 0], [width, 0], [width, height], [0, height]]);
  }
  function circle(layer: string, color: number, x: number, y: number, radius: number) {
    const c = new Circle();
    c.center = new XYZ(x, y, 0);
    c.radius = radius;
    add(layer, color, c);
  }
  // Keep the finished lower left at (0,0). No second outline on top of the cutting contour.
  rectangle('CUT_OUTLINE', 7, inset, inset, p.cutWidth, p.cutHeight);
  const hx = p.holeWidth / 2, hy = p.holeHeight / 2, q = Math.tan(Math.PI / 8);
  const shape: Vertex[] = p.pattern === 'square'
    ? [[-hx + r, -hy], [hx - r, -hy, q], [hx, -hy + r], [hx, hy - r, q],
       [hx - r, hy], [-hx + r, hy, q], [-hx, hy - r], [-hx, -hy + r, q]]
    : [[-r, r - hy, 1], [r, r - hy], [r, hy - r, 1], [-r, hy - r]];
  for (const { x, y } of p.holes) {
    if (p.pattern === 'round') circle('CUT_PATTERN', 3, x, y, r);
    else contour('CUT_PATTERN', 3, x, y, shape);
  }
  for (const { x, y } of p.through) {
    circle('CUT_THROUGH', 1, x, y, THROUGH_DIAMETER / 2);
    if (back) circle('FRAME_THROUGH', 1, rear + w - x, y, THROUGH_DIAMETER / 2);
  }
  if (back) {
    rectangle('REF_FRAME', 8, rear, 0, w, h);
    rectangle('REF_FRAME', 8, rear + back, back, w - 2 * back, h - 2 * back);
  }
  if (mount.type === 'keyhole') {
    const { head, neck, travel } = KEYHOLE_M6;
    const R = head / 2, n = neck / 2;
    const join = Math.sqrt(R * R - n * n);
    // Split the long entry arc at the bottom. The straight sides meet the entry
    // circle at its true intersections. There is no internal line across the opening.
    const b = Math.tan((Math.PI - Math.asin(n / R)) / 4);
    for (const { x, y } of p.keyholes) {
      contour('FRAME_KEYHOLE', 1, rear + w - x, y,
        [[-n, join, b], [0, -R, b], [n, join], [n, travel, 1], [-n, travel]]);
    }
  }

  // CAD 2000 has no Unicode text. Keep labels portable across SHX installations.
  function label(x: number, y: number, value: string, rotation = 0, size = unit) {
    const note = new TextEntity(value);
    note.height = size;
    note.rotation = rotation;
    note.insertPoint = new XYZ(x, y, 0);
    add('REF_NOTES', 7, note);
  }
  function dimension(x: number, y: number, length: number, vertical = false, size = unit) {
    const point = (u: number, v: number) => vertical ? new XYZ(x - v, y + u, 0) : new XYZ(x + u, y + v, 0);
    const line = (a: number, b: number, c: number, d: number) => {
      const l = new Line();
      l.startPoint = point(a, b * size);
      l.endPoint = point(c, d * size);
      add('REF_DIMS', 4, l);
    };
    line(-size, 3, length + size, 3);
    for (const end of [0, length]) {
      line(end, 0.4, end, 4);
      line(end - size / 2, 2.5, end + size / 2, 3.5);
    }
    const pos = point((length - String(length).length * size * 0.8) / 2, 3.6 * size);
    label(pos.x, pos.y, String(length), vertical ? Math.PI / 2 : 0, size);
  }
  dimension(inset, h - inset, p.cutWidth);
  dimension(inset, inset, p.cutHeight, true);
  const stock = { aluminum: 'AL', iron: 'GALV STEEL', marine: 'MARINE PLY' }[p.material];
  const pattern = p.pattern === 'round' ? `D${p.holeWidth}`
    : `${p.holeWidth}x${p.holeHeight} R${p.radius}`;
  label(0, -unit * 3, `FACE / ${stock} T${p.thickness} / ${p.cutWidth}x${p.cutHeight} mm`);
  if (p.holes.length) {
    label(0, -unit * 5, `${p.holes.length}x ${pattern} P${p.pitch}${p.pattern === 'ikea' ? ' STAGGER 20x20' : ''}`);
    const first = p.holes[0];
    label(0, -unit * 7, `FIRST XY FROM CUT LL: ${Number((first.x - inset).toFixed(3))}, ${Number((first.y - inset).toFixed(3))}`);
    if (mount.type === 'through') {
      label(0, -unit * 9, `${p.through.length}x D${THROUGH_DIAMETER} THRU / L-R ${THROUGH_INSET - inset} / T-B ${mount.offset - inset}`);
    } else if (p.material === 'marine') {
      label(0, -unit * 9, `PATTERN ONLY / MIN EDGE CLEARANCE ${PEG_EDGE} mm`);
    }
  }
  if (back) {
    dimension(rear, h, w);
    dimension(rear, 0, h, true);
    label(rear, -unit * 3, `REAR / ${w}x${h} / DEPTH ${p.depth} mm`);
    label(rear, -unit * 5, `FRONT INSET ${inset} EACH / BACK ${back} EACH`);
    if (mount.type === 'through') {
      label(rear, -unit * 7, `${p.through.length}x D${THROUGH_DIAMETER} THRU / L-R ${THROUGH_INSET} / T-B ${mount.offset}`);
    } else if (mount.type === 'keyhole') {
      const { head, neck, travel, inset: side } = KEYHOLE_M6;
      label(rear, -unit * 7, `4x M6 / ENTRY D${head} / SLOT ${neck} / C-C ${travel}`);
      label(rear, -unit * 9, `SIDE ${side} / END TO UPPER CTR ${HANGER_END}`);
    } else if (mount.type === 'side') {
      label(rear, -unit * 7, 'DRILL SIDE WALLS ONLY / SEE SIDE VIEWS');
      label(rear, -unit * 9, `PROFILE SLOT NUT / CHECK M6 FIT IN D${THROUGH_DIAMETER}`);
    } else label(rear, -unit * 7, 'NO WALL MOUNT HOLES');
  }
  const left = -7 * unit;
  let right = (back ? rear : 0) + Math.max(w, 46 * unit) + 6 * unit;
  if (mount.type === 'side') {
    // Keep the short depth dimensions legible, even on a very wide or short board.
    const size = Math.min(unit, p.depth / 4, (h - 2 * HANGER_END) / 2);
    for (const side of ['LEFT', 'RIGHT']) {
      const origin = right + 5 * unit;
      rectangle('REF_SIDE', 8, origin, 0, p.depth, h);
      for (const { x, y } of p.sideHoles) {
        circle(`FRAME_SIDE_${side}`, 1, origin + x, y, THROUGH_DIAMETER / 2);
      }
      dimension(origin, h, p.depth, false, size);
      dimension(origin, 0, HANGER_END, true, size);
      dimension(origin, h - HANGER_END, HANGER_END, true, size);
      label(origin, -unit * 3, `${side} FRAME SIDE`);
      label(origin, -unit * 5, `${p.sideHoles.length}x D${THROUGH_DIAMETER} THRU`);
      label(origin, -unit * 7, `DEPTH CTR ${p.depth / 2}`);
      label(origin, -unit * 9, `BOTH ENDS ${HANGER_END}`);
      right = origin + Math.max(p.depth, 16 * unit) + 4 * unit;
    }
  }
  const bottom = -12 * unit, top = h + 7 * unit;
  doc.header.modelSpaceExtMin = new XYZ(left, bottom, 0);
  doc.header.modelSpaceExtMax = new XYZ(right, top, 0);
  for (const v of doc.vPorts) {
    v.center = new XY((left + right) / 2, (bottom + top) / 2);
    v.viewHeight = Math.max(top - bottom, (right - left) / 1.4);
    v.aspectRatio = 1.4;
    v.showGrid = false;
  }
  return DwgWriter.writeToBuffer(doc);
}
