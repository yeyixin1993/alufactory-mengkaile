/** Geometry for end-handle resizing. All coordinates and lengths are millimetres. */
export type ResizeVector = [number, number, number];
export type ResizeBox = {
  id: string;
  center: ResizeVector;
  axes: [ResizeVector, ResizeVector, ResizeVector];
  halfSizes: [number, number, number];
};
export type ResizeContact = { targetId: string; lengthMm: number; gapMm: number };
export type ResizeDragValue = {
  lengthMm: number;
  continuousLengthMm: number;
  contact: ResizeContact | null;
};
const EPSILON = 1e-6;
const dot = (a: ResizeVector, b: ResizeVector) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const subtract = (a: ResizeVector, b: ResizeVector): ResizeVector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const resizeCenterFromFixedEnd = (fixedEnd: ResizeVector, direction: ResizeVector, lengthMm: number): ResizeVector => (
  fixedEnd.map((value, i) => value + direction[i] * lengthMm / 2) as ResizeVector
);

/**
 * A candidate is a real target face perpendicular to the growing member, with
 * positive overlap of the two face rectangles. Merely touching an edge, or
 * being nearby on screen, must not stop the handle. SAT also handles rotated
 * rectangular sections without treating their world bounding boxes as solids.
 */
export function findProfileResizeContacts(
  source: ResizeBox,
  fixedEnd: ResizeVector,
  direction: ResizeVector,
  targets: ResizeBox[],
): ResizeContact[] {
  const result: ResizeContact[] = [];
  for (const target of targets) {
    if (target.id === source.id) continue;
    const faceAxis = target.axes.findIndex(axis => Math.abs(dot(axis, direction)) > 1 - EPSILON);
    if (faceAxis < 0) continue;
    const length = dot(subtract(target.center, fixedEnd), direction) - target.halfSizes[faceAxis];
    if (length <= 0) continue;
    const targetTangents = [0, 1, 2].filter(i => i !== faceAxis);
    const separation = subtract(target.center, fixedEnd);
    const separatingAxes = [source.axes[1], source.axes[2], ...targetTangents.map(i => target.axes[i])];
    const overlaps = separatingAxes.every(axis => {
      const sourceRadius = [1, 2].reduce((sum, i) => sum + source.halfSizes[i] * Math.abs(dot(source.axes[i], axis)), 0);
      const targetRadius = targetTangents.reduce((sum, i) => sum + target.halfSizes[i] * Math.abs(dot(target.axes[i], axis)), 0);
      return Math.abs(dot(separation, axis)) < sourceRadius + targetRadius - EPSILON;
    });
    if (!overlaps) continue;
    // Manufacturing lengths are integral. Never round across the target face.
    const lengthMm = Math.floor(length + EPSILON);
    result.push({ targetId: target.id, lengthMm, gapMm: Math.max(0, length - lengthMm) });
  }
  return result.sort((a, b) => a.lengthMm - b.lengthMm || a.targetId.localeCompare(b.targetId));
}

/**
 * Incremental movement consumes overshoot at a held face. The very next motion
 * away therefore releases immediately, even after a fast/large pointer move.
 * The first crossed face wins; acquisition never relies on pointer sampling
 * landing inside a narrow distance band. Alt bypass preserves deliberate edits.
 */
export function advanceProfileResize(
  previous: ResizeDragValue,
  deltaMm: number,
  contacts: ResizeContact[],
  minMm: number,
  maxMm: number,
  acquireMm: number,
  bypass = false,
): ResizeDragValue {
  const raw = Math.min(maxMm, Math.max(minMm, previous.continuousLengthMm + deltaMm));
  const eligible = contacts.filter(contact => contact.lengthMm >= minMm && contact.lengthMm <= maxMm);
  let contact: ResizeContact | undefined;
  if (!bypass) {
    if (previous.contact && deltaMm >= 0) {
      contact = eligible.find(candidate => candidate.targetId === previous.contact?.targetId && candidate.lengthMm === previous.contact.lengthMm);
    }
    if (!contact && deltaMm > 0) {
      contact = eligible.find(candidate => candidate.lengthMm >= previous.lengthMm && raw >= candidate.lengthMm - acquireMm);
    }
    if (!contact && deltaMm < 0) {
      // An existing interference may be shortened back to its first clear face.
      contact = [...eligible].reverse().find(candidate => previous.lengthMm > candidate.lengthMm && raw <= candidate.lengthMm);
    }
  }
  if (contact) return { lengthMm: contact.lengthMm, continuousLengthMm: contact.lengthMm, contact };
  return { lengthMm: Math.round(raw), continuousLengthMm: raw, contact: null };
}
