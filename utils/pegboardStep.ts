import {
  buildPegboardGrid, PEG_EDGE, PEG_IKEA, PEG_SQUARE, THROUGH_DIAMETER,
  type PegboardPlan, type PegSpec, type Point,
} from './pegboardPlan';
import type { StepSolid } from './stepGeometry';

type Cuts = Pick<StepSolid, 'holes' | 'roundedCuts'>;

// The drawing and the designer both use millimetres from the lower left.
// The CAD worker expects Y/Z offsets from the centre of the extrusion.
const offset = (p: Point, width: number, height: number) => ({ y: p.x - width / 2, z: p.y - height / 2 });

function patternCuts(points: Point[], width: number, height: number, w: number, h: number, radius: number): Cuts {
  if (!points.length) throw new Error('没有可导出的孔位，请检查面板尺寸和孔距。');
  if (w === 2 * radius && h === w) {
    return { holes: points.map(p => ({ ...offset(p, width, height), radius })) };
  }
  return { roundedCuts: points.map(p => ({ ...offset(p, width, height), width: w, height: h, radius })) };
}

/** Designer panels and door inserts use the full mesh envelope. */
export function pegStepCuts(width: number, height: number, spec: PegSpec): Cuts {
  const ikea = spec.pattern === 'ikea';
  const square = spec.pattern === 'square';
  const w = ikea ? PEG_IKEA.width : square ? PEG_SQUARE.width : spec.diameter;
  const h = ikea ? PEG_IKEA.height : w;
  const pitch = ikea ? PEG_IKEA.pitch : square ? PEG_SQUARE.pitch : spec.pitch;
  if (!(w > 0 && pitch > w)) throw new Error('请核对孔径和孔距。');
  return patternCuts(buildPegboardGrid(width, height, w, h, pitch, PEG_EDGE, ikea),
    width, height, w, h, square ? PEG_SQUARE.radius : w / 2);
}

/** Standalone drawing exports the face blank. The rim is removed equally on
 * both sides, so the cut face and finished board share the same centre. */
export function pegboardStepSolid(plan: PegboardPlan): StepSolid {
  const { material, thickness, cutWidth, cutHeight, pattern, holeWidth, holeHeight, radius, pitch } = plan;
  const halfW = cutWidth / 2, halfH = cutHeight / 2;
  const cuts = patternCuts(plan.holes, plan.width, plan.height, holeWidth, holeHeight, radius);
  // Only through mounts pierce the face. Side and rear keyholes belong to the frame.
  if (plan.through.length) {
    cuts.holes = [...(cuts.holes || []), ...plan.through.map(p => ({
      ...offset(p, plan.width, plan.height), radius: THROUGH_DIAMETER / 2,
    }))];
  }
  return {
    name: `Pegboard-${material}-T${thickness}-${cutWidth}x${cutHeight}-${pattern === 'round' ? 'D' + holeWidth : pattern}-P${pitch}`,
    center: [halfW, thickness / 2, halfH],
    axes: [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    color: material === 'marine' ? [0.92, 0.75, 0.50] : [0.78, 0.80, 0.84],
    length: thickness,
    outline: [[-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH]],
    ...cuts,
  };
}
