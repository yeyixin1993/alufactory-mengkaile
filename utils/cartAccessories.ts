import { surfaceSnapshotFields } from './profileSurfaceSnapshot';
import { profileScrewRequirements, reconcileScrewEstimates } from './screwEstimate';
import { CartItem, Language, ProductType, ProfileConfig } from '../types';
import { getDiyScrewOrderSpec } from './screwCalculator';
import { findManualScrew } from './designerManualScrews';
import type { KitCustomization } from './accessoryKit';
import { getRotationallyCanonicalMachiningKey } from './profileManufacturingEquivalence';
import { cartPegboardSpec, isPegboardPart } from './cartBoards';
import { boardCutoutSignature } from './boardCutouts';

interface ScrewReference {
  linkedProfileId?: string;
  linkedHoleId?: string;
}

export interface DiyScrewCartSummaryRow {
  manualScrewId?: string;
  profileModel: string;
  profileSize: string;
  screwHead: string;
  screwThreadSize: string;
  screwLengthMm: number | null;
  includesElasticFastener: boolean;
  colorId: string;
  colorName: string;
  surfaceProcess?: string;
  surfaceProcessName?: string;
  surfaceCutEnd?: 'natural' | 'colored';
  colorNames?: Record<import('../types').Language, string>;
  colorHex?: string;
  colorImageUrl?: string;
  quantity: number;
  totalPrice: number;
  hideComponentPrice: boolean;
}

const uniqueScrewReferences = (references: ScrewReference[]) => {
  const seen = new Set<string>();
  return references.filter((reference) => {
    const key = `${reference.linkedProfileId || ''}:${reference.linkedHoleId || ''}`;
    if (key === ':' || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const isDiyScrewAccessory = (item: CartItem) => {
  if (item.product.type !== ProductType.ACCESSORY) return false;
  const config = (item.config || {}) as any;
  const lines = Array.isArray(config.lines) ? config.lines : [];
  return Boolean(config.screwHead || findManualScrew(config.manualScrewId))
    || lines.some((line: any) => String(line?.id || '').startsWith('diy-') && String(line?.id || '').includes('screw'));
};

const screwLengthFromConfig = (config: any) => {
  const explicit = Number(config?.screwLengthMm || config?.screwLength || 0);
  if (explicit > 0) return explicit;
  const lines = Array.isArray(config?.lines) ? config.lines : [];
  const match = lines.map((line: any) => String(line?.name || ''))
    .join(' ')
    .match(/(\d+(?:\.\d+)?)\s*mm/i);
  return match ? Number(match[1]) : null;
};

// Older orders sometimes saved the paint snapshot on the screw line only.
// Group by the same values that the factory will see.
const screwSurface = (config: any) => {
  const line = config.lines?.find?.((entry: any) => !entry?.kitRole);
  const colorName = String(config.colorName || line?.colorName || '');
  const fields = surfaceSnapshotFields({ ...line, ...config });
  const natural = config.colorMode === 'natural' && !colorName && !fields.colorNames;
  return {
    ...fields,
    colorId: String(config.colorId || line?.colorId || (natural ? 'natural' : '')),
    colorName,
  };
};

// A manually chosen No.10 SKU can have a different thread and length than
// the automatic screw for the same profile and head. Keep its exact identity
// even when the SKU matches, since its packing rule is different.
const screwCartSpec = (config: any) => {
  const manual = findManualScrew(config.manualScrewId);
  const series = manual?.profileSize || config.profileSize || config.size || config.variantId;
  const spec = manual || getDiyScrewOrderSpec(series, config.screwHead, screwLengthFromConfig(config) || 1);
  return {
    manualScrewId: manual?.id,
    profileSize: String(series || '-'),
    screwHead: String(manual?.screwHead || config.screwHead || ''),
    screwThreadSize: spec.threadSize,
    screwLengthMm: spec.lengthMm,
    includesElasticFastener: Boolean(spec.includesElasticFastener),
  };
};

const screwGroupKey = (item: CartItem) => {
  const config = (item.config || {}) as any;
  const surface = screwSurface(config);
  const lines = (Array.isArray(config.lines) ? config.lines : [])
    .map((line: any) => ({
      id: String(line?.id || ''),
      code: String(line?.code || ''),
      imageKey: String(line?.imageKey || ''),
      unitPrice: Number(line?.unitPrice || 0),
    }))
    .sort((a: any, b: any) => `${a.id}:${a.code}`.localeCompare(`${b.id}:${b.code}`));

  return JSON.stringify({
    productId: item.product.id,
    ...screwCartSpec(config),
    colorMode: config.colorMode || '',
    // Auto-filled silver and a manual return to unpainted have different labels.
    ...(surface.colorId === 'natural' && !surface.surfaceProcess ? { colorId: 'natural' } : surface),
    hideComponentPrice: Boolean(config.hideComponentPrice),
    lines,
  });
};

const isGroupableDiyAccessory = (item: CartItem) => {
  if (item.product.type !== ProductType.ACCESSORY || isDiyScrewAccessory(item)) return false;
  const config = (item.config || {}) as any;
  const lines = Array.isArray(config.lines) ? config.lines : [];
  if (lines.filter((line: any) => !line.kitRole).length !== 1) return false;
  return config.type === 'profile_accessory'
    && Boolean(config.diyPosition || (Array.isArray(config.diyPositions) && config.diyPositions.length));
};

const accessoryGroupKey = (item: CartItem) => {
  const config = (item.config || {}) as any;
  const lines = (Array.isArray(config.lines) ? config.lines : []).map((line: any) => ({
    id: String(line?.id || ''),
    code: String(line?.code || ''),
    imageKey: String(line?.imageKey || ''),
    name: String(line?.name || ''),
    unitPrice: Number(line?.unitPrice || 0),
    kitRole: line?.kitRole,
    colorId: line?.colorId,
    surfaceProcess: line?.surfaceProcess,
  }));
  // Rows with identical paint prices can still specify different screw colors.
  // Keep explicit quantities distinct from defaults so later edits know which
  // quantities to scale and which to recalculate from the parent.
  const kitSettings = Object.entries<KitCustomization>(config.kitCustomization || {}).map(([key, kit]) => [
    key, kit?.boardCover, kit?.screwColorId, kit?.screwQty !== undefined, kit?.nutQty !== undefined, kit?.selfTapQty !== undefined,
  ]);
  return JSON.stringify({
    productId: item.product.id,
    type: config.type || '',
    profileSize: config.profileSize || config.size || config.variantId || '',
    colorMode: config.colorMode || '',
    colorId: config.colorId || '',
    ...surfaceSnapshotFields(config),
    anodizedFinish: config.anodizedFinish,
    finish: config.finish || '',
    accessoryLengthMm: Number(config.accessoryLengthMm || 0),
    accessoryWidthMm: Number(config.accessoryWidthMm || 0),
    accessoryHeightMm: Number(config.accessoryHeightMm || 0),
    accessoryThreadSize: String(config.accessoryThreadSize || ''),
    hasBrake: Boolean(config.hasBrake),
    kitSettings,
    lines,
  });
};

const appendVectorValues = (existing: any, incoming: any, singularKey: string, pluralKey: string) => [
  ...(Array.isArray(existing?.[pluralKey]) ? existing[pluralKey] : (existing?.[singularKey] ? [existing[singularKey]] : [])),
  ...(Array.isArray(incoming?.[pluralKey]) ? incoming[pluralKey] : (incoming?.[singularKey] ? [incoming[singularKey]] : [])),
];

const mergeAccessoryRows = (existing: CartItem, incoming: CartItem): CartItem => {
  const existingConfig = (existing.config || {}) as any;
  const incomingConfig = (incoming.config || {}) as any;
  const existingLines = Array.isArray(existingConfig.lines) ? existingConfig.lines : [];
  const incomingLines = Array.isArray(incomingConfig.lines) ? incomingConfig.lines : [];
  const nextLines = existingLines.map((line: any) => {
    const addition = incomingLines.find((candidate: any) => (
      String(candidate?.id || '') === String(line?.id || '')
      && String(candidate?.code || '') === String(line?.code || '')
      && String(candidate?.name || '') === String(line?.name || '')
      && Number(candidate?.unitPrice || 0) === Number(line?.unitPrice || 0)
    ));
    if (!addition) return line;
    const quantity = Number(line.quantity || 0) + Number(addition.quantity || 0);
    return {
      ...line,
      quantity,
      subtotal: Number((Number(line.subtotal || 0) + Number(addition.subtotal || 0)).toFixed(2)),
      isBulk: !['diy-12mm-board-shelf-support', 'diy-18mm-board-shelf-support'].includes(line.id) && (Boolean(line.isBulk) || Boolean(addition.isBulk) || quantity >= 20),
    };
  });
  const nextQuantities = { ...(existingConfig.quantities || {}) };
  Object.entries(incomingConfig.quantities || {}).forEach(([id, quantity]) => {
    nextQuantities[id] = Number(nextQuantities[id] || 0) + Number(quantity || 0);
  });
  const remarks = [...new Set([
    ...(Array.isArray(existingConfig.remarks) ? existingConfig.remarks : []),
    existingConfig.remark,
    ...(Array.isArray(incomingConfig.remarks) ? incomingConfig.remarks : []),
    incomingConfig.remark,
  ].map((value) => String(value || '').trim()).filter(Boolean))];

  const nextMainQty = nextLines.reduce(
    (sum: number, line: any) => (line?.kitRole ? sum : sum + Math.max(0, Number(line?.quantity || 0))),
    0,
  ) || Math.max(1, Number(existing.quantity || 1) + Number(incoming.quantity || 1));

  const kitCustomization = existingConfig.kitCustomization && Object.fromEntries(
    Object.entries<KitCustomization>(existingConfig.kitCustomization).map(([key, kit]) => {
      const merged = { ...kit };
      for (const field of ['screwQty', 'nutQty', 'selfTapQty'] as const) {
        if (kit?.[field] !== undefined) merged[field] = kit[field] + incomingConfig.kitCustomization[key][field];
      }
      return [key, merged];
    }),
  );

  return {
    ...existing,
    quantity: nextMainQty,
    totalPrice: Number((Number(existing.totalPrice || 0) + Number(incoming.totalPrice || 0)).toFixed(2)),
    config: {
      ...existingConfig,
      ...(kitCustomization ? { kitCustomization } : {}),
      totalQuantity: Number(existingConfig.totalQuantity || 0) + Number(incomingConfig.totalQuantity || 0),
      unitTotal: Number((
        Number(existingConfig.unitTotal || existing.totalPrice || 0)
        + Number(incomingConfig.unitTotal || incoming.totalPrice || 0)
      ).toFixed(2)),
      lines: nextLines,
      quantities: nextQuantities,
      diyPositions: appendVectorValues(existingConfig, incomingConfig, 'diyPosition', 'diyPositions'),
      diyRotations: appendVectorValues(existingConfig, incomingConfig, 'diyRotation', 'diyRotations'),
      attachedProfileIds: [...new Set([
        ...(existingConfig.attachedProfileIds || []),
        ...(incomingConfig.attachedProfileIds || []),
      ])],
      attachmentKeys: [...new Set([
        ...(existingConfig.attachmentKeys || []),
        existingConfig.attachmentKey,
        ...(incomingConfig.attachmentKeys || []),
        incomingConfig.attachmentKey,
      ].filter(Boolean))],
      remarks,
      remark: remarks.length === 1 ? remarks[0] : undefined,
    },
  };
};

const getScrewReferences = (config: any): ScrewReference[] => {
  const existing = Array.isArray(config?.linkedScrewRefs) ? config.linkedScrewRefs : [];
  const singular = config?.linkedProfileId || config?.linkedHoleId
    ? [{ linkedProfileId: config.linkedProfileId, linkedHoleId: config.linkedHoleId }]
    : [];
  return uniqueScrewReferences([...existing, ...singular]);
};

/**
 * Consolidates DIY screws into one accessory row per
 * source/series/head/length/color/price combination. Linked hole references are
 * retained so production data can still trace every physical screw back to
 * the design. Customer-adjusted quantities remain authoritative.
 */
export const groupDiyScrewCartItems = (cart: CartItem[]): CartItem[] => {
  const result: CartItem[] = [];
  const groupedIndex = new Map<string, number>();

  cart.forEach((item) => {
    if (!isDiyScrewAccessory(item)) {
      result.push(item);
      return;
    }

    const key = screwGroupKey(item);
    const existingIndex = groupedIndex.get(key);
    const config = (item.config || {}) as any;
    const itemLines = Array.isArray(config.lines) ? config.lines : [];

    if (existingIndex === undefined) {
      const linkedScrewRefs = getScrewReferences(config);
      const initialMainQty = itemLines.reduce(
        (sum: number, line: any) => (line?.kitRole ? sum : sum + Math.max(0, Number(line?.quantity || 0))),
        0,
      ) || Math.max(1, Number(item.quantity || 1));
      result.push({
        ...item,
        quantity: initialMainQty,
        config: {
          ...config,
          lines: itemLines.map((line: any) => ({ ...line })),
          quantities: { ...(config.quantities || {}) },
          linkedScrewRefs,
          diyPositions: config.diyPosition ? [config.diyPosition] : (config.diyPositions || []),
          diyRotations: config.diyRotation ? [config.diyRotation] : (config.diyRotations || []),
        },
      });
      groupedIndex.set(key, result.length - 1);
      return;
    }

    const existing = result[existingIndex];
    const existingConfig = (existing.config || {}) as any;
    const nextLines = (Array.isArray(existingConfig.lines) ? existingConfig.lines : []).map((line: any) => {
      const addition = itemLines.find((candidate: any) => (
        String(candidate?.id || '') === String(line?.id || '')
        && String(candidate?.code || '') === String(line?.code || '')
      ));
      if (!addition) return line;
      return {
        ...line,
        quantity: Number(line.quantity || 0) + Number(addition.quantity || 0),
        subtotal: Number((Number(line.subtotal || 0) + Number(addition.subtotal || 0)).toFixed(2)),
        isBulk: !['diy-12mm-board-shelf-support', 'diy-18mm-board-shelf-support'].includes(line.id) && (Boolean(line.isBulk) || Boolean(addition.isBulk) || Number(line.quantity || 0) + Number(addition.quantity || 0) >= 20),
      };
    });
    const nextQuantities = { ...(existingConfig.quantities || {}) };
    Object.entries(config.quantities || {}).forEach(([id, quantity]) => {
      nextQuantities[id] = Number(nextQuantities[id] || 0) + Number(quantity || 0);
    });

    const mergedScrewQty = nextLines.reduce(
      (sum: number, line: any) => (line?.kitRole ? sum : sum + Math.max(0, Number(line?.quantity || 0))),
      0,
    ) || Math.max(1, Number(existing.quantity || 1) + Number(item.quantity || 1));

    result[existingIndex] = {
      ...existing,
      quantity: mergedScrewQty,
      totalPrice: Number((Number(existing.totalPrice || 0) + Number(item.totalPrice || 0)).toFixed(2)),
      config: {
        ...existingConfig,
        totalQuantity: Number(existingConfig.totalQuantity || 0) + Number(config.totalQuantity || 0),
        unitTotal: Number((Number(existingConfig.unitTotal || existing.totalPrice || 0) + Number(config.unitTotal || item.totalPrice || 0)).toFixed(2)),
        lines: nextLines,
        quantities: nextQuantities,
        linkedScrewRefs: uniqueScrewReferences([...getScrewReferences(existingConfig), ...getScrewReferences(config)]),
        diyPositions: [
          ...(Array.isArray(existingConfig.diyPositions) ? existingConfig.diyPositions : []),
          ...(config.diyPosition ? [config.diyPosition] : (config.diyPositions || [])),
        ],
        diyRotations: [
          ...(Array.isArray(existingConfig.diyRotations) ? existingConfig.diyRotations : []),
          ...(config.diyRotation ? [config.diyRotation] : (config.diyRotations || [])),
        ],
      },
    };
  });

  return result;
};

/**
 * Compacts every identical designer accessory specification after screw
 * grouping. Scene transforms and manufacturing remarks remain available in
 * arrays, while customer/PDF BOM surfaces receive one row per specification.
 */
export const groupDiyAccessoryCartItems = (cart: CartItem[]): CartItem[] => {
  const screwGrouped = groupDiyScrewCartItems(cart);
  const result: CartItem[] = [];
  const groupedIndex = new Map<string, number>();

  screwGrouped.forEach((item) => {
    if (!isGroupableDiyAccessory(item)) {
      result.push(item);
      return;
    }
    const key = accessoryGroupKey(item);
    const existingIndex = groupedIndex.get(key);
    const config = (item.config || {}) as any;
    if (existingIndex === undefined) {
      const itemLines = Array.isArray(config.lines) ? config.lines : [];
      const initialMainQty = itemLines.reduce(
        (sum: number, line: any) => (line?.kitRole ? sum : sum + Math.max(0, Number(line?.quantity || 0))),
        0,
      ) || Math.max(1, Number(item.quantity || 1));
      result.push({
        ...item,
        quantity: initialMainQty,
        config: {
          ...config,
          lines: (config.lines || []).map((line: any) => ({ ...line })),
          quantities: { ...(config.quantities || {}) },
          diyPositions: appendVectorValues({}, config, 'diyPosition', 'diyPositions'),
          diyRotations: appendVectorValues({}, config, 'diyRotation', 'diyRotations'),
          remarks: [String(config.remark || '').trim()].filter(Boolean),
        },
      });
      groupedIndex.set(key, result.length - 1);
      return;
    }
    result[existingIndex] = mergeAccessoryRows(result[existingIndex], item);
  });

  return result;
};

/**
 * Physical manufacturing signature used by customer/PDF display grouping.
 * Scene location and location-only remarks intentionally do not split rows;
 * the original cart items still retain those details for JSON/Excel exports.
 * Confirmed cross-section symmetries may also make two machining signatures
 * equivalent after rolling the complete profile around its length axis.
 */
export const getProfileManufacturingGroupKey = (item: CartItem) => {
  if (item.product.type !== ProductType.PROFILE) return `non-profile:${item.id}`;
  const config = (item.config || {}) as ProfileConfig;
  return JSON.stringify({
    productId: item.product.id,
    variantId: config.variantId || '',
    length: Number(config.length || 0),
    finish: config.finish || '',
    surfaceProcess: config.surfaceProcess || '',
    surfaceCutEnd: config.surfaceCutEnd || (config.surfaceProcess ? (config.finish === 'powder' ? 'colored' : 'natural') : ''),
    surfaceProcessName: config.surfaceProcessName || '',
    colorNames: config.colorNames || null,
    colorHex: config.colorHex || '',
    colorImageUrl: config.colorImageUrl || '',
    colorId: config.colorId || '',
    ...surfaceSnapshotFields(config),
    unitPrice: Number(config.unitPrice ?? (Number(item.totalPrice || 0) / Math.max(1, Number(item.quantity || 0)))),
    labelService: Boolean(config.labelService),
    aPillarMilling: config.aPillarMilling
      ? { specId: config.aPillarMilling.specId, face: config.aPillarMilling.face }
      : null,
    machining: getRotationallyCanonicalMachiningKey({
      variantId: config.variantId,
      holes: config.holes,
      tapping: config.tapping,
      miterCut: config.miterCut,
    }),
  });
};

const mergeProfileDisplayRows = (existing: CartItem, incoming: CartItem): CartItem => {
  const existingConfig = (existing.config || {}) as ProfileConfig & { remarks?: string[] };
  const incomingConfig = (incoming.config || {}) as ProfileConfig & { remarks?: string[] };
  const remarks = [...new Set([
    ...(Array.isArray(existingConfig.remarks) ? existingConfig.remarks : []),
    existingConfig.remark,
    ...(Array.isArray(incomingConfig.remarks) ? incomingConfig.remarks : []),
    incomingConfig.remark,
  ].map((value) => String(value || '').trim()).filter(Boolean))];

  return {
    ...existing,
    quantity: Number(existing.quantity || 0) + Number(incoming.quantity || 0),
    totalPrice: Number((Number(existing.totalPrice || 0) + Number(incoming.totalPrice || 0)).toFixed(2)),
    config: {
      ...existingConfig,
      remarks,
      // A shared remark remains printable. Different position-only remarks are
      // kept in the derived row but omitted from the compact PDF card.
      remark: remarks.length === 1 ? remarks[0] : undefined,
    },
  };
};

export const groupIdenticalProfileCartItems = (cart: CartItem[]): CartItem[] => {
  const result: CartItem[] = [];
  const groupedIndex = new Map<string, number>();

  cart.forEach((item) => {
    if (item.product.type !== ProductType.PROFILE) {
      result.push(item);
      return;
    }
    const key = getProfileManufacturingGroupKey(item);
    const existingIndex = groupedIndex.get(key);
    if (existingIndex === undefined) {
      const config = (item.config || {}) as ProfileConfig;
      result.push({
        ...item,
        config: {
          ...config,
          holes: Array.isArray(config.holes) ? config.holes.map((hole) => ({ ...hole })) : [],
          tapping: {
            left: Array.isArray(config.tapping?.left) ? [...config.tapping.left] : [],
            right: Array.isArray(config.tapping?.right) ? [...config.tapping.right] : [],
          },
          remarks: [String(config.remark || '').trim()].filter(Boolean),
        },
      });
      groupedIndex.set(key, result.length - 1);
      return;
    }
    result[existingIndex] = mergeProfileDisplayRows(result[existingIndex], item);
  });

  return result;
};

const FACTORY_PANEL_TYPES = new Set<ProductType>([
  ProductType.ALUMINUM_PLATE,
  ProductType.PEGBOARD,
  ProductType.MARINE_BOARD,
  ProductType.CABINET_DOOR,
]);

const normalizedNumberList = (value: unknown) => (
  Array.isArray(value) ? value.map((entry) => Number(entry || 0)) : []
);

/**
 * Physical cutting/finishing signature for panels and cabinet-door leaves.
 * Designer positions and attachment ids are intentionally excluded because
 * this key is used only by the final factory-sheet/PDF display projection.
 */
export const getFactoryPanelManufacturingGroupKey = (item: CartItem) => {
  const config = (item.config || {}) as any;
  if (!FACTORY_PANEL_TYPES.has(item.product.type) && !config.cabinetDoor) {
    return `non-panel:${item.id}`;
  }

  return JSON.stringify({
    productType: item.product.type,
    productId: item.product.id,
    cabinetDoor: Boolean(config.cabinetDoor),
    doorMaterial: String(config.doorMaterial || ''),
    width: Number(config.width || 0),
    height: Number(config.height || 0),
    thickness: Number(config.thickness || 0),
    colorId: String(config.colorId || ''),
    ...surfaceSnapshotFields(config),
    doorPanelType: String(config.doorPanelType || ''),
    boardMaterial: String(config.boardMaterial || 'aluminum'),
    boardCutouts: boardCutoutSignature(config.boardCutouts),
    pegboard: isPegboardPart(item) ? cartPegboardSpec(item) : undefined,
    pegHolePattern: String(config.pegHolePattern || ''),
    pegHolePitch: Number(config.pegHolePitch || 0),
    pegHoleDiameter: Number(config.pegHoleDiameter || 0),
    marineSpecId: String(config.marineSpecId || ''),
    doorOverlay: String(config.doorOverlay || ''),
    openingSide: String(config.openingSide || ''),
    marginMm: Number(config.marginMm || 0),
    hingeSide: String(config.hingeSide || ''),
    hingePositionsMm: normalizedNumberList(config.hingePositionsMm || config.hingePositions),
    hingeCount: Number(config.hingeCount || 0),
    hingeUnitPrice: Number(config.hingeUnitPrice || 0),
    frameThicknessMm: Number(config.frameThicknessMm || 0),
    unitRate: Number(config.unitRate || 0),
    unitPrice: Number(config.unitPrice ?? (Number(item.totalPrice || 0) / Math.max(1, Number(item.quantity || 0)))),
  });
};

/**
 * Collapse auto-generated positional variations on merged identical boards/shelves
 * (e.g. 9–12 wardrobe shelves differing only by `第1层第1列`..`第4层第3列`,
 * `底部/中间第1层/顶部`, `等分板 1/2`..`2/2`, or `抽屉左/右侧板`) into a single
 * concise manufacturing remark while keeping distinct custom user notes intact.
 */
const canonicalFactoryPanelRemark = (raw: string): string => (
  raw
    .trim()
    .replace(/(?:中间|上部|下部)?第\s*\d+(?:\/\d+)?\s*[层列道]/g, '')
    .replace(/(?:底部|顶部)(?=(?:第?\s*\d|\d+mm|层板|内嵌|全盖))/g, '')
    .replace(/[，,；;\s]*等分板\s*\d+\/\d+/g, '')
    .replace(/(抽屉)[左右](?=侧板)/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
);

export const consolidateFactoryPanelRemarks = (rawRemarks: Array<string | undefined | null>): string[] => {
  const unique = [...new Set(
    rawRemarks
      .map((value) => (typeof value === 'string' ? value.trim() : ''))
      .filter(Boolean),
  )];
  if (unique.length <= 1) return unique;

  const buckets = new Map<string, string[]>();
  unique.forEach((remark) => {
    const canonical = canonicalFactoryPanelRemark(remark) || remark;
    const list = buckets.get(canonical);
    if (list) list.push(remark);
    else buckets.set(canonical, [remark]);
  });

  const consolidated: string[] = [];
  buckets.forEach((originals, canonical) => {
    consolidated.push(originals.length > 1 ? canonical : originals[0]);
  });
  return consolidated;
};

const extractDoorLocations = (config: any): any[] => {
  if (Array.isArray(config?.doorLocations) && config.doorLocations.length) {
    return config.doorLocations;
  }
  if (config?.doorLocation && typeof config.doorLocation === 'object') {
    return [config.doorLocation];
  }
  return [];
};

const mergeDoorLocations = (existingConfig: any, incomingConfig: any): any[] => {
  const combined = [...extractDoorLocations(existingConfig), ...extractDoorLocations(incomingConfig)];
  if (!combined.length) return [];
  const seen = new Set<string>();
  return combined
    .filter((entry) => {
      const key = `${entry?.sequenceIndex ?? ''}::${entry?.locationLabel?.cn ?? ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (Number(a?.sequenceIndex) || 0) - (Number(b?.sequenceIndex) || 0));
};

const mergeFactoryPanelDisplayRows = (existing: CartItem, incoming: CartItem): CartItem => {
  const existingConfig = (existing.config || {}) as any;
  const incomingConfig = (incoming.config || {}) as any;
  const remarks = consolidateFactoryPanelRemarks([
    ...(Array.isArray(existingConfig.remarks) ? existingConfig.remarks : []),
    existingConfig.remark,
    ...(Array.isArray(incomingConfig.remarks) ? incomingConfig.remarks : []),
    incomingConfig.remark,
  ]);
  const doorLocations = mergeDoorLocations(existingConfig, incomingConfig);
  return {
    ...existing,
    quantity: Number(existing.quantity || 0) + Number(incoming.quantity || 0),
    totalPrice: Number((Number(existing.totalPrice || 0) + Number(incoming.totalPrice || 0)).toFixed(2)),
    config: {
      ...existingConfig,
      diyPositions: appendVectorValues(existingConfig, incomingConfig, 'diyPosition', 'diyPositions'),
      diyRotations: appendVectorValues(existingConfig, incomingConfig, 'diyRotation', 'diyRotations'),
      ...(doorLocations.length ? { doorLocations } : {}),
      remarks,
      // Keep every installation/location note in the derived PDF row, but do
      // not print one arbitrary note when multiple identical panels merge.
      remark: remarks.length === 1 ? remarks[0] : undefined,
    },
  };
};

export const groupIdenticalFactoryPanelCartItems = (cart: CartItem[]): CartItem[] => {
  const result: CartItem[] = [];
  const groupedIndex = new Map<string, number>();

  cart.forEach((item) => {
    const config = (item.config || {}) as any;
    if (!FACTORY_PANEL_TYPES.has(item.product.type) && !config.cabinetDoor) {
      result.push(item);
      return;
    }
    const key = getFactoryPanelManufacturingGroupKey(item);
    const existingIndex = groupedIndex.get(key);
    if (existingIndex === undefined) {
      const doorLocations = extractDoorLocations(config);
      result.push({
        ...item,
        config: {
          ...config,
          diyPositions: appendVectorValues({}, config, 'diyPosition', 'diyPositions'),
          diyRotations: appendVectorValues({}, config, 'diyRotation', 'diyRotations'),
          ...(doorLocations.length ? { doorLocations } : {}),
          remarks: String(config.remark || '').trim() ? [String(config.remark).trim()] : [],
        },
      });
      groupedIndex.set(key, result.length - 1);
      return;
    }
    result[existingIndex] = mergeFactoryPanelDisplayRows(result[existingIndex], item);
  });

  return result;
};

/** Compact display rows for the designer-derived factory sheet/PDF only. */
export const groupFactoryDisplayCartItems = (cart: CartItem[]): CartItem[] => (
  groupIdenticalFactoryPanelCartItems(
    groupIdenticalProfileCartItems(groupDiyAccessoryCartItems(cart)),
  )
);

export const summarizeDiyScrewCartItems = (cart: CartItem[]): DiyScrewCartSummaryRow[] => (
  groupDiyScrewCartItems(cart).flatMap((item) => {
    if (!isDiyScrewAccessory(item)) return [];
    const config = (item.config || {}) as any;
    const lines = Array.isArray(config.lines) ? config.lines : [];
    const quantity = lines.reduce((sum: number, line: any) => line?.kitRole ? sum : sum + Math.max(0, Number(line?.quantity || 0)), 0)
      || Math.max(0, Number(config.totalQuantity || 0));
    if (quantity <= 0) return [];
    const spec = screwCartSpec(config);
    return [{
      profileModel: spec.profileSize,
      ...spec,
      ...screwSurface(config),
      quantity,
      totalPrice: Number(item.totalPrice || config.unitTotal || 0),
      hideComponentPrice: Boolean(config.hideComponentPrice),
    }];
  })
);

export const hasDiyScrewCartItems = (cart: CartItem[]) => summarizeDiyScrewCartItems(cart).length > 0;

/** Keep purchase quantities and prices intact, even if no hole needs packing. */
export const diyScrewFulfillmentRows = (cart: CartItem[]): (DiyScrewCartSummaryRow & { packingQuantity: number })[] => {
  const confirmed = summarizeDiyScrewCartItems(cart);
  if (!confirmed.length) return [];
  // Loose screws are extra purchases. They never satisfy a hole, attract
  // spares, or activate automatic packing for an otherwise manual order.
  const result = confirmed.map(row => ({ ...row, packingQuantity: row.manualScrewId ? row.quantity : 0 }));
  const automatic = confirmed.flatMap((row, index) => row.manualScrewId ? [] : [{ ...row, index }]);
  if (!automatic.length) return result;
  const required = profileScrewRequirements(cart.filter(item => item.product.type === ProductType.PROFILE).map(item => ({
    variantId: (item.config as ProfileConfig).variantId, holes: (item.config as ProfileConfig).holes, quantity: item.quantity,
  })));
  const { rows, missing } = reconcileScrewEstimates(automatic, required);
  for (const row of rows) result[row.index].packingQuantity = row.quantity;
  return [...result, ...missing.map(row => {
    const spec = getDiyScrewOrderSpec(row.profileSize, row.screwHead as any, row.screwLengthMm || 1);
    return { ...row, quantity: 0, packingQuantity: row.quantity, profileModel: row.profileSize, screwThreadSize: spec.threadSize,
      includesElasticFastener: Boolean(spec.includesElasticFastener), colorId: 'natural', colorName: '银白',
      totalPrice: 0, hideComponentPrice: true };
  })];
};

/** Packing only. Never apply the purchase price to spare screws. */
export const estimateDiyScrewCartItems = (cart: CartItem[]): DiyScrewCartSummaryRow[] =>
  diyScrewFulfillmentRows(cart).flatMap(({ packingQuantity, ...row }) =>
    packingQuantity ? [{ ...row, quantity: packingQuantity, hideComponentPrice: true }] : []);

/** Cart and factory copies must explain exactly which screws receive spares. */
export const diyScrewPackingSummary = (rows: ReturnType<typeof diyScrewFulfillmentRows>, language: Language) => {
  const purchased = rows.reduce((sum, row) => sum + row.quantity, 0);
  const packed = rows.reduce((sum, row) => sum + row.packingQuantity, 0);
  const manual = rows.reduce((sum, row) => sum + (row.manualScrewId ? row.packingQuantity : 0), 0);
  const automatic = packed - manual;
  const note = [
    automatic && {
      cn: `按孔位预计配发 ${automatic} 颗，每种规格含 2 颗备用，同规格不同颜色共用备用数量。`,
      en: `We expect to pack ${automatic} for drilled holes, including 2 spares per specification shared across colors.`,
      jp: `穴数に基づき ${automatic} 本を同梱予定です。色違いでも同規格の予備は合計 2 本です。`,
    }[language],
    manual && {
      cn: `手动添加的 ${manual} 颗按购买数量配发。`,
      en: `We pack ${manual} additional ${manual === 1 ? 'screw' : 'screws'} as ordered.`,
      jp: `手動で追加した ${manual} 本は購入数どおりに同梱します。`,
    }[language],
  ].filter(Boolean).join(language === 'en' ? ' ' : '');
  return { purchased, packed, automatic, manual, note };
};
