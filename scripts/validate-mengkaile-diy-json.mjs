import fs from 'node:fs';
import path from 'node:path';

const PROFILE_VARIANTS = new Set([
  '1515', '1515-N1', '1515-N2',
  '2020', '2020-N1', '2020-N2', '2020-N2-OPP', '2020-N3', '2020-N4-SQ', '2020-N4-RD', '2020R',
  '2040', '2040-N1-20', '2040-N1-40', '2047', '2060', '20100',
  '3030', '3030-N1', '3030-N2', '3030R', '3060', '3060-N1-60', '3090',
  '4040', '4080',
]);

const COLORS = new Set([
  'natural', 'silver', 'red', 'cola_red', 'sapphire_blue', 'purple', 'sky_blue', 'green',
  'willow_green', 'qingli_coffee', 'beige', 'indigo_blue', 'cool_green', 'ink_green',
  'apple_gold', 'olive_brown', 'lime_gold', 'pink', 'coffee', 'black', 'british_grey',
]);

const SIDES = new Set(['A', 'B', 'C', 'D']);
const HOLE_TYPES = new Set(['through', 'countersunk', 'threaded']);
const THREAD_SIZES = new Set(['M3', 'M4', 'M5', 'M6', 'M8']);

const sourcePath = process.argv[2];
if (!sourcePath) {
  console.error('Usage: npm run validate:diy-json -- /absolute/path/to/design.json');
  process.exit(2);
}

const absolutePath = path.resolve(sourcePath);
let document;
try {
  document = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
} catch (error) {
  console.error(`Unable to read JSON: ${error.message}`);
  process.exit(1);
}

const errors = [];
const warnings = [];
const finiteVec3 = (value) => Array.isArray(value)
  && value.length === 3
  && value.every((entry) => Number.isFinite(entry));

if (document?.format !== 'mengkaile-diy') errors.push('format must be "mengkaile-diy".');
// 2 = every item carries its own mesh; 3 = one record per unique geometry plus
// per-item references. Hand-authored designs stay on 2; the designer writes 3
// only when it actually deduplicated something.
const SCHEMA_VERSIONS = [2, 3];
if (!SCHEMA_VERSIONS.includes(document?.schemaVersion)) {
  errors.push(`schemaVersion must be one of ${SCHEMA_VERSIONS.join(' / ')}, got ${JSON.stringify(document?.schemaVersion)}.`);
}
if (document?.coordinateUnit !== 'mm') errors.push('coordinateUnit must be "mm".');
if (!Array.isArray(document?.items) || !document.items.length) errors.push('items must be a non-empty array.');

const SOURCE_GEOMETRY_REF_PATTERN = /^fnv1a32:[0-9a-f]{8}$/;
const REQUIRED_GEOMETRY_FIELDS = ['positionsMm', 'indices', 'materials', 'groups', 'boundsMm'];
const registeredGeometries = new Set();
const usedGeometryRefs = new Map();
const sourceGeometries = document?.sourceGeometries;
if (sourceGeometries !== undefined) {
  if (!sourceGeometries || typeof sourceGeometries !== 'object' || Array.isArray(sourceGeometries)) {
    errors.push('sourceGeometries must be an object keyed by geometry digest when present.');
  } else {
    Object.entries(sourceGeometries).forEach(([ref, geometry]) => {
      if (!SOURCE_GEOMETRY_REF_PATTERN.test(ref)) {
        errors.push(`sourceGeometries["${ref}"] key must look like fnv1a32:xxxxxxxx.`);
        return;
      }
      registeredGeometries.add(ref);
      if (!geometry || typeof geometry !== 'object' || Array.isArray(geometry)) {
        errors.push(`sourceGeometries["${ref}"] must be an object.`);
        return;
      }
      REQUIRED_GEOMETRY_FIELDS.forEach((field) => {
        if (!Object.prototype.hasOwnProperty.call(geometry, field)) {
          errors.push(`sourceGeometries["${ref}"] is missing ${field}.`);
        }
      });
      if (geometry.reviewStatus !== 'source_geometry_only') {
        errors.push(`sourceGeometries["${ref}"].reviewStatus must stay "source_geometry_only".`);
      }
    });
  }
}

const ids = new Set();
const profileIds = new Set();
const itemsById = new Map();
(Array.isArray(document?.items) ? document.items : []).forEach((item, itemIndex) => {
  const label = `items[${itemIndex}]`;
  if (!item || typeof item !== 'object') {
    errors.push(`${label} must be an object.`);
    return;
  }
  if (typeof item.id !== 'string' || !item.id.trim()) errors.push(`${label}.id is required.`);
  else if (ids.has(item.id)) errors.push(`${label}.id duplicates "${item.id}".`);
  else {
    ids.add(item.id);
    itemsById.set(item.id, item);
  }
  if (!finiteVec3(item.position)) errors.push(`${label}.position must contain three finite numbers.`);
  if (!finiteVec3(item.rotation)) errors.push(`${label}.rotation must contain three finite numbers.`);
  if (!Number.isInteger(item.quantity) || item.quantity < 1) errors.push(`${label}.quantity must be a positive integer.`);
  if (item.kind === 'marine_board'
      && (!Number.isInteger(item.width) || !Number.isInteger(item.height))) {
    errors.push(`${label}.width and .height must be whole millimetres for marine board.`);
  }

  // Schema 3: the per-vertex half may live once in `sourceGeometries` instead of
  // on every placement. The item's own `source` stays inline either way, because
  // the source file hash, instance path and entity id differ per placement.
  const geometryRef = item.sourceMesh?.geometryRef;
  if (geometryRef !== undefined) {
    if (typeof geometryRef !== 'string' || !SOURCE_GEOMETRY_REF_PATTERN.test(geometryRef)) {
      errors.push(`${label}.sourceMesh.geometryRef ${JSON.stringify(geometryRef)} must look like fnv1a32:xxxxxxxx.`);
    } else {
      usedGeometryRefs.set(geometryRef, label);
    }
    if (Object.prototype.hasOwnProperty.call(item.sourceMesh, 'positionsMm')) {
      warnings.push(`${label}.sourceMesh carries both geometryRef and inline positionsMm; readers use the reference.`);
    }
    if (!item.sourceMesh?.source) {
      errors.push(`${label}.sourceMesh must keep its own source record; provenance is never shared.`);
    }
  }

  if (item.kind !== 'profile') return;
  profileIds.add(item.id);
  if (!PROFILE_VARIANTS.has(item.variantId)) errors.push(`${label}.variantId "${item.variantId}" is unsupported.`);
  if (item.name !== item.variantId) warnings.push(`${label}.name differs from variantId; the SKU remains variantId.`);
  if (!Number.isFinite(item.length) || item.length < 21 || item.length > 3150) {
    errors.push(`${label}.length must be within 21–3150mm.`);
  }
  if (item.quantity !== 1) errors.push(`${label} is a placed profile and must use quantity=1.`);
  if (!COLORS.has(item.colorId)) errors.push(`${label}.colorId "${item.colorId}" is unsupported.`);
  if (!Array.isArray(item.holes)) errors.push(`${label}.holes must be an array.`);
  else item.holes.forEach((hole, holeIndex) => {
    const holeLabel = `${label}.holes[${holeIndex}]`;
    if (!hole || typeof hole !== 'object') {
      errors.push(`${holeLabel} must be an object.`);
      return;
    }
    if (!SIDES.has(hole.side)) errors.push(`${holeLabel}.side must be A/B/C/D.`);
    if (!HOLE_TYPES.has(hole.type)) errors.push(`${holeLabel}.type is unsupported.`);
    if (!Number.isFinite(hole.positionMm) || hole.positionMm < 5 || hole.positionMm > item.length - 5) {
      errors.push(`${holeLabel}.positionMm is outside the profile.`);
    } else if (!Number.isInteger(hole.positionMm)) {
      errors.push(`${holeLabel}.positionMm must be a whole millimetre.`);
    }
    if (!Number.isInteger(hole.physicalGrooveIndex) || hole.physicalGrooveIndex < 0) {
      errors.push(`${holeLabel}.physicalGrooveIndex must be a non-negative integer.`);
    }
    if (hole.threadSize != null && !THREAD_SIZES.has(hole.threadSize)) {
      errors.push(`${holeLabel}.threadSize "${hole.threadSize}" is unsupported.`);
    }
  });
});

usedGeometryRefs.forEach((label, ref) => {
  if (!registeredGeometries.has(ref)) {
    errors.push(`${label} references shared geometry "${ref}" that sourceGeometries does not define.`);
  }
});
if (registeredGeometries.size && !usedGeometryRefs.size) {
  errors.push(`sourceGeometries defines ${registeredGeometries.size} record(s) that no item references.`);
}

(Array.isArray(document?.items) ? document.items : []).forEach((item, itemIndex) => {
  const attachments = Array.isArray(item?.attachedProfileIds) ? item.attachedProfileIds : [];
  const autoShelfHardware = typeof item?.attachmentKey === 'string'
    && item.attachmentKey.startsWith('PANEL:AUTO-SHELF:')
    && (item.kind === 'shelf_support'
      || (item.kind === 'imported_component' && item.variantId === 'catalog-no3'));
  if (autoShelfHardware) {
    // Auto shelves encode [boardId, railId] in this legacy field. Limit the
    // exception to hardware belonging to that exact generated board assembly.
    const board = itemsById.get(attachments[0]);
    const assemblyKey = item.attachmentKey.replace(/:(left|right|front|back):[0-3]$/, '');
    const matchingBoard = board?.kind === 'marine_board'
      && board.attachmentKey === `${assemblyKey}:BOARD`;
    if (attachments.length !== 2) {
      errors.push(`items[${itemIndex}].attachedProfileIds must contain [boardId, railId] for automatic shelf hardware.`);
    }
    if (!matchingBoard) {
      errors.push(`items[${itemIndex}] must reference its matching automatic-shelf marine_board first.`);
    }
    if (matchingBoard && (!Array.isArray(board.attachedProfileIds) || !board.attachedProfileIds.includes(attachments[1]))) {
      errors.push(`items[${itemIndex}] references a rail outside its automatic-shelf board frame.`);
    }
  }
  attachments.forEach((profileId, attachmentIndex) => {
    if (autoShelfHardware && attachmentIndex === 0) return;
    if (!profileIds.has(profileId)) errors.push(`items[${itemIndex}] references missing profile "${profileId}".`);
  });
  if (item?.linkedProfileId && !profileIds.has(item.linkedProfileId)) {
    errors.push(`items[${itemIndex}] references missing linkedProfileId "${item.linkedProfileId}".`);
  }
});

if (Array.isArray(document?.warnings) && document.warnings.length) {
  warnings.push(`Source document contains ${document.warnings.length} review warning(s).`);
}

warnings.forEach((warning) => console.warn(`WARN: ${warning}`));
if (errors.length) {
  errors.forEach((error) => console.error(`ERROR: ${error}`));
  console.error(`Validation failed: ${errors.length} error(s), ${warnings.length} warning(s).`);
  process.exit(1);
}

console.log(`Validation passed: ${document.items.length} item(s), ${profileIds.size} profile(s), ${warnings.length} warning(s).`);
