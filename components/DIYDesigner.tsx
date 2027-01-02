import { END_CAP_THICKNESS_MM, adjustCapCut, endKey, planEndCaps, rackEndCapMode, syncCapCutouts, tappedJointEnd, type CapEnd, type EndCapMode } from '../utils/designerEndCaps';
import { createHumanScaleLayout, humanScaleGeometry } from '../utils/humanScaleGeometry';
import { createPegboardGeometry } from '../utils/pegboardGeometry';
import { boardCutoutContours, buildBoardSolidCells, inspectBoardCutoutDependencies, readBoardCutouts } from '../utils/boardCutouts';
import DesignerBoardType from './DesignerBoardType';
import { boardThicknessPatch, designerPegError, designerPegGeometryError, designerPegSpec, isDesignerPegboard } from '../utils/designerPegboard';
import { pegPatternLabel } from './PegboardProductOptions';
import { roundMarineUnitPrice, MARINE_BOARD_SPEC_PRICE_PER_SQM, MARINE_BOARD_THICKNESSES, MARINE_BOARD_COLORED_SURCHARGE_PER_SQM, MARINE_PEGBOARD_SURCHARGE_PER_SQM } from '../data/boardPricing';
import { scaleAccessoryKitConfig } from '../utils/accessoryKit';
import { encodeDesignerSnapshot, decodeDesignerSnapshot } from '../utils/designerCartSnapshot';
import { syncWardrobeDoorClearance, type WardrobeDoorClearance } from '../utils/wardrobeDoorClearance';
import AccessoryKitOption from './AccessoryKitOption';
import { buildAccessoryKitLines, buildEndCapKitLines, getAccessoryKit, kitLinesTotal, roundKitMoney, type KitCustomization } from '../utils/accessoryKit';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import { useDeleteConfirmation } from './useDeleteConfirmation';
import { synchronizeDesignerSceneItems as synchronizeStoolScene, completeStoolConnectionSystem, inspectGuidedConnectionSystem, createAccessoryObject as createStoolAccessoryObject, getAccessoryDimensions as getStoolAccessoryDimensions, type DIYSceneItem as StoolSceneItem } from '../utils/stoolDesignerEngine';
import { inspectDesignerImportItems } from '../utils/designerImportPreflight';
import { rekeyImportedDesignItems } from '../utils/designerImportRemap';
import { hasImportedSourceMesh, validateImportedSourceMeshFileSize } from '../utils/importedSourceMesh';
import {
  INLINE_SOURCE_MESH_SCHEMA_VERSION,
  SHARED_SOURCE_GEOMETRY_SCHEMA_VERSION,
  expandImportedSourceGeometries,
  isSupportedDesignSchemaVersion,
  shareImportedSourceGeometries,
} from '../utils/importedSourceGeometrySharing';
import { resolveStoolAccessoryReference } from '../utils/stoolAccessoryAssets';
import {
  materializeStoolSupportFasteners,
  reviewStoolAssembly,
  STOOL_SUPPORT_FASTENER_SPEC,
  type StoolSupportFasteners,
} from '../utils/stoolAssemblyReview';
import {
  applyGroupMoveDelta,
  getGroupMoveTargets,
  isMovableAccessoryKind,
} from '../utils/designerGroupMove';
import { isMoveGizmoSuppressed } from '../utils/designerDrillMode';
import { advanceProfileResize, findProfileResizeContacts, resizeCenterFromFixedEnd, type ResizeBox, type ResizeContact, type ResizeDragValue } from '../utils/designerResizeSnap';
import StoolAssemblyReviewPanel from './StoolAssemblyReviewPanel';
import StoolGenerator from './StoolGenerator';
import { DISPLAY_RACK_COMPONENT_CATALOG } from '../data/displayRackComponentCatalog';
export { completeStoolConnectionSystem, inspectGuidedConnectionSystem };
import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import DesignerShelfTool, { PanelSplitDialog } from './DesignerShelfTool';
import DesignerScrewTool, { ScrewModelSelect } from './DesignerScrewTool';
import { designerScrewOrderSpec, findManualNut, findManualScrew, manualNutFields, manualNutLabel, manualScrewFields, manualScrewLabel } from '../utils/designerManualScrews';
import { mirrorColorSupportsPaintedScrews } from '../utils/mirrorFrame';
import { planMarineSplit, splitLoosePanel, withinMarineSheet, type PanelSplit } from '../utils/marinePanelSplit';
import { buildAluminumSidePanel, buildShelfAssembly, detectShelfFrames, detectSideFrames, expandAutoShelfRemovalIds, mergeSideOverlays, syncAutoShelves } from '../utils/designerShelves';
import DesignerAssistant from './DesignerAssistant';
import DesignerLightCustomPanel, { type DesignerBomSummaryRow } from './DesignerLightCustomPanel';
import { createLightCustomStudio, studioViewDistance } from '../utils/lightCustomStudio';
import { lightColumnsFromFrame, lightColumnDoor, lightHasDoors } from '../utils/lightCustomColumns';
import { createLightColumnMarker, pickLightColumn, type LightColumnPicker } from '../utils/lightColumnPicking';
import { cabinetDoorRenderedThickness, doorHandleMm, LightDoorPreview } from '../utils/lightDoorPreview';
import { addFlatPushSlides, flatRunnerPreviewTravel, FLAT_RUNNER_WIDTH, isDrawerSampleDesign, isFlatPushSlide } from '../utils/flatPushSlide';
import {
  buildLightCustomTemplatePayload,
  getLightCustomPreset,
  lightCustomFrameDimensions,
  lightCustomMarineThickness,
  lightCustomConfigFromSummary,
  normalizeLightCustomConfig,
  normalizeLightCustomPresetId,
  resolveLightCustomAccessoryColorId,
  resolveLightCustomBoardColorId,
  resolveLightCustomPanelThickness,
  resolveLightCustomSurface,
  CABINET_DOOR_SINGLE_MAX_WIDTH_MM,
  CABINET_DOOR_DOUBLE_MIN_WIDTH_MM,
  clampDoorOverlayForFrame,
  type LegacyLightCustomPresetId,
  type LightCustomConfig,
} from '../utils/lightCustomPresets';
import {
  getPrinterBrandMeta,
  getPrinterModelGroup,
  PRINTER_TOP_AMS_HEIGHT_MM,
} from '../data/printerModels';
import DesignerStepExchange from './DesignerStepExchange';
import { PROFILE_MACHINING_RATES } from '../data/profilePricing';
import { hasHoleDimensions } from '../utils/customHole';
import { holeTypeName } from './DesignerHoleEditor';
import { assemblySolids, profileSize, type StepSection } from '../utils/stepGeometry';
import { detachAssistantJoints, throughScrewEntryFace } from '../utils/designerDrillTap';
import { createNo3ShelfBracket, createNo3ShelfBracketObject, isNo3ShelfBracket, no3ShelfBracketPrice } from '../utils/designerShelfBracket';
import ProfileSurfaceSelector, { useColorProcessCatalog } from './ProfileSurfaceSelector';
import ProductSurfaceSelector from './ProductSurfaceSelector';
import { clearProductSurface, getProductSurfaceError, isUnpaintedProductColor, selectProductSurface, type ProductSurfaceKind } from '../data/productSurfaceProcesses';
import { surfaceSnapshotFields } from '../utils/profileSurfaceSnapshot';
import { isSurfaceProcess, assertSurfaceIdentity, validateSurfaceSelection, getSurfaceMaxLength, getColorProcessCatalog, selectProfileSurface, finishForCutEnd, type ColorProcessCatalog, type SurfaceProcess } from '../data/profileColorProcesses';
import { getProfilePricePerMeter, roundProfilePrice } from '../utils/profileMaterialPricing';
import { getCurrency } from '../utils/currency';
import { useProfileMaterialPricing } from './useProfileMaterialPricing';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDesignerProjects, type ProjectLink } from './DesignerProjects';
import { designerDraftKey, readDesignerDraft, writeDesignerDraft } from '../utils/designerDraft';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  Box,
  CircleDot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  DoorClosed,
  DoorOpen,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Grid3X3,
  Hammer,
  Home,
  MousePointer2,
  Move3D,
  AlertTriangle,
  Paintbrush,
  PanelTop,
  Redo2,
  Rotate3D,
  Save,
  ShoppingCart,
  SlidersHorizontal,
  ScanLine,
  Trash2,
  Undo2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  INITIAL_PRODUCTS,
  PROFILE_COLORS,
  PROFILE_VARIANTS,
  MARINE_BOARD_COLORS,
  SHIPPING_METHOD_NAMES,
  getMarineBoardOrderColorName,
} from '../constants';
import DesignerProfileMachining from './DesignerProfileMachining';
import APillarMillingControl from './APillarMillingControl';
import { describeAPillarMilling, getAPillarMillingLayout, getAPillarMillingSpec, normalizeAPillarMillingConfig, readAPillarMillingConfig, type APillarMillingConfig } from '../data/aPillarMilling';
import { applyAPillarMillingGeometry } from '../utils/aPillarGeometry';
import {
  CartItem,
  DesignSourceInfo,
  DrillHole,
  HoleType,
  MANUAL_HOLE_TYPES,
  ManualHoleType,
  Language,
  Product,
  ProductType,
  ProfileFinish,
  ProfileSide,
  ScrewHeadType,
  ThreadSize,
  User,
} from '../types';
import { normalizeMembershipLevel } from '../utils/membership';
import {
  describeHolePassage,
  displayGrooveToPhysical,
  getHoleDisplayGrooveIndex,
  getHolePhysicalGrooveIndex,
  getProfileGrooveCount,
  getProfileVisualGrooveCount,
  getProfileTapPortCount,
  profileSectionCenters,
  grooveOrdinal,
  OPPOSITE_PROFILE_SIDE,
  getHoleExitSide,
  physicalGrooveToDisplay,
} from '../utils/profileMachining';
import type { ProductionWorkbookData } from '../utils/productionXlsx';
import { calculateProfileInnerClearance } from '../utils/diyGeometry';
import { profileScrewRequirements, reconcileScrewEstimates } from '../utils/screwEstimate';
import { groupDiyAccessoryCartItems } from '../utils/cartAccessories';
import { getDiyScrewOrderSpec } from '../utils/screwCalculator';
import { resolveDesignerScrewPrice } from '../utils/designerScrewPricing';
import { getRotationallyCanonicalMachiningKey } from '../utils/profileManufacturingEquivalence';
import { parseMaycadSceneXml, type MaycadProfileReview } from '../utils/maycadImport';
import { ACCESSORY_BULK_THRESHOLD, getConfirmedEndCapUnitPrice, hasConfirmedEndCapPrice, isAccessoryBulkEligible } from '../utils/accessoryPricing';
import { CONNECTION_ACCESSORY_IMAGE_KEY, getConnectionAccessoryImageSrc } from '../utils/designerAccessoryImages';
import { ACCESSORY_ROWS, ACCESSORY_CODE_IMAGE_MAP, getAccessoryRowSeriesLabel } from '../data/accessoryCatalog';
import {
  CABINET_DOOR_DEPTH_MM,
  CABINET_DOOR_FACE_GAP_MM,
  DIY_TEMPLATE_STORAGE_PREFIX,
  FLAT_PUSH_SLIDE_SAMPLE_ID,
  getShelfSupportUnitPrice,
  TV_STAND_SCREEN_SIZE_MM,
  TV_STAND_BOTTOM_CLEARANCE_MM,
  getTvStandMiddleColumnCount,
  WARDROBE_12MM_BOARD_SUPPORT_PRICE,
  WARDROBE_18MM_BOARD_SUPPORT_PRICE,
  type FinishedFurnitureQuote,
  type ParametricShelfSupportType,
  type ParametricTemplatePayload,
} from '../utils/parametricFurniture';
import {
  createDesignSourceInfo,
  designSourceFromDocument,
  designSourceFromJsonFile,
  designerCartSource,
  getDesignSourceLabel,
  mergeDesignSourceInfo,
} from '../utils/designSource';
import {
  CASTER_BASE_UNIT_PRICE,
  IMPORTED_COMPONENT_PRICING_SCHEME,
  SHAFT_UNIT_PRICE_PER_M,
  UPGRADED_WHEEL_UNIT_PRICE,
  classifyImportedComponent,
  getLongestEnvelopeAxisMm,
  normalizeWheelGrade,
  resolveCasterUnitPrice,
  resolveImportedComponentPrice,
  type ImportedComponentPrice,
  type WheelGrade,
} from '../utils/designerComponentPricing';
import {
  DESIGNER_SHIPPING_PROVINCES,
  estimateDesignerShipping,
} from '../utils/designerLandedEstimate';

type DIYItemKind =
  | 'imported_component'
  | 'profile'
  | 'plate'
  | 'pegboard'
  | 'marine_board'
  | 'connector'
  | 'extruded_connector'
  | 'l_connector'
  | 't_connector'
  | 'hidden_connector'
  | 'tee_connector'
  | 'shelf_support'
  | 'screw'
  | 'foot'
  | 'caster'
  | 'end_cap'
  | 'cabinet_door';

type Vec3 = [number, number, number];
type RotationAxisIndex = 0 | 1 | 2;
type DIYScrewHead = ScrewHeadType;
type DIYAccessoryProfileSize = '1515' | '2020' | '3030' | '4040';
type DIYAccessoryThreadSize = NonNullable<StoolSceneItem['accessoryThreadSize']>;
type DIYConnectionKind = 'connector' | 'extruded_connector' | 'hidden_connector' | 'l_connector' | 't_connector' | 'tee_connector';
type DIYAutoConnectionMode = 'corner_bracket' | 'slot_connector' | 'drill_tap';
type DIYDoorMaterial = 'aluminum' | 'marine' | 'pegboard';
type DIYDoorOverlay = 'full' | 'half' | 'inset';
type DIYDoorLeafMode = 'single' | 'double';
type DIYDoorPairSide = 'left' | 'right';

export interface DIYSceneItem extends StoolSceneItem {
  surfaceProcess?: SurfaceProcess;
  surfaceProcessName?: string;
  surfaceCutEnd?: 'natural' | 'colored';
  anodizedFinish?: 'matte' | 'gloss';
  colorNames?: Record<Language, string>;
  colorHex?: string;
  colorImageUrl?: string;
  id: string;
  kind: DIYItemKind;
  name: string;
  position: Vec3;
  rotation: Vec3;
  colorId: string;
  quantity: number;
  variantId?: string;
  originalCartItem?: CartItem;
  originalDesignerSpec?: string;
  catalogPreviewOnly?: boolean;
  printerPreview?: { modelId: string; part: 'body' | 'window' | 'ams' };
  /** Keep the part in BOM / pricing but out of the 3D scene. */
  hiddenInScene?: boolean;
  cabinetFrameLevel?: 'bottom' | 'top' | 'storage';
  wardrobeFrontSetbackMm?: number;
  wardrobeDoorClearance?: WardrobeDoorClearance;
  length?: number;
  width?: number;
  height?: number;
  thickness?: number;
  holes?: DrillHole[];
  aPillarMilling?: APillarMillingConfig;
  tappingLeft?: boolean;
  tappingRight?: boolean;
  finish?: ProfileFinish;
  shelfSupportType?: ParametricShelfSupportType;
  fixedReferenceId?: StoolSceneItem['fixedReferenceId'];
  shaftDiameterMm?: number;
  accessoryPrice?: number;
  installationKit?: boolean;
  kitCustomization?: KitCustomization;
  accessoryProfileSize?: DIYAccessoryProfileSize;
  accessoryThreadSize?: DIYAccessoryThreadSize;
  hasBrake?: boolean;
  /**
   * Wheel tier chosen by the customer: `standard` keeps the original caster
   * price, `upgraded` is the 诺贝 wheel option. Only wheels read this field.
   */
  wheelGrade?: WheelGrade;
  attachedEnd?: 'left' | 'right';
  autoAddedTapping?: boolean;
  autoTappedEnds?: Array<'left' | 'right' | null>;
  doorMaterial?: DIYDoorMaterial;
  doorOverlay?: DIYDoorOverlay;
  doorOuterOverlay?: 'full' | 'half';
  doorLeafMode?: DIYDoorLeafMode;
  doorPairSide?: DIYDoorPairSide;
  openingSide?: 'left' | 'right';
  remark?: string;
  screwHead?: DIYScrewHead;
  linkedProfileId?: string;
  linkedHoleId?: string;
  autoGenerated?: boolean;
  lockedPosition?: boolean;
  attachedProfileIds?: string[];
  attachmentKey?: string;
  /** Corner screw holes on 2mm aluminum side/back panels (diameter in mm). */
  cornerMountHoleDiaMm?: number;
}

interface DIYDesignerProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
  user?: User | null;
  cartItemCount: number;
  cartItems?: CartItem[];
  onAddBatchToCart: (items: CartItem[], mode: 'append' | 'replace' | 'replace-project') => void;
}

const SCENE_SCALE = 100;
const DEFAULT_ORBIT_MAX_DISTANCE = 55;
const VIEW_FIT_PADDING = 1.22;
const MIN_PROFILE_LENGTH_MM = 21;
const MAX_PROFILE_LENGTH_MM = 3150;
const CABINET_DOOR_PERIMETER_GAP_MM = 3;
const PROFILE_CONTACT_TOLERANCE = 1.5 / SCENE_SCALE;
const scenePositionToMm = (position: THREE.Vector3): Vec3 => [
  Number((position.x * SCENE_SCALE).toFixed(1)),
  Number((position.y * SCENE_SCALE).toFixed(1)),
  Number((position.z * SCENE_SCALE).toFixed(1)),
];
const MIN_BOARD_AREA = 0.2;
const ALUMINUM_PLATE_PRICE: Record<number, number> = { 1: 500, 2: 700, 3: 1000, 4: 1300, 5: 1600 };
const PEGBOARD_PRICE: Record<number, number> = { 1: 780, 2: 1080, 3: 1380, 4: 1680, 5: 1980 };
const marineSpecForItem = (item: DIYSceneItem) => item.originalCartItem?.config?.marineSpecId === 'marine_bbb_plain' ? 'marine_bbb_plain' : 'marine_bbb_uv_film';
const marineRateForItem = (item: DIYSceneItem, thickness: number) => MARINE_BOARD_SPEC_PRICE_PER_SQM[marineSpecForItem(item)][thickness] || 0;
const MARINE_COLOR_SURCHARGE = MARINE_BOARD_COLORED_SURCHARGE_PER_SQM;
function designerBoardError(item: DIYSceneItem, scene?: DIYSceneItem[]) {
  if (item.panelFitError === 'board_size') return '框架改动后原分板尺寸超限，请移除这组板件，再用自动加板确认新尺寸。';
  if (item.panelFitError === 'support_span') return '框架改动后板件或配件无法安装，请调整框架或重新加板。';
  if (item.kind === 'marine_board' && !item.catalogPreviewOnly && !withinMarineSheet(item.width || 0, item.height || 0)) {
    return '海洋板超过 2440 × 1220 mm，请先拆分或调整尺寸。';
  }
  if (item.boardCutouts) {
    if (!boardCutoutContours(item.width || 0, item.height || 0, item.boardCutouts)) return '板材切口无效，请重新添加层板。';
    if (scene && item.attachmentKey) {
      const check = inspectBoardCutoutDependencies(item, scene);
      if (!check.valid) return check.issues[0];
    }
  }
  return designerPegError(item);
}
const designerBoardRate = (item: DIYSceneItem, thickness: number) => item.kind === 'plate'
  ? (ALUMINUM_PLATE_PRICE[thickness] || 0)
  : item.kind === 'pegboard'
    ? (PEGBOARD_PRICE[thickness] || 0)
    : marineRateForItem(item, thickness) + (isMarineNaturalColor(item.colorId) ? 0 : MARINE_COLOR_SURCHARGE)
      + (item.pegHolePattern ? MARINE_PEGBOARD_SURCHARGE_PER_SQM : 0);

function pegFields(item: DIYSceneItem, language: Language) {
  const holes = isDesignerPegboard(item) || (item.kind === 'cabinet_door' && item.doorMaterial === 'pegboard')
    ? designerPegSpec(item) : undefined;
  return {
    pegHolePattern: holes?.pattern,
    pegHolePitch: holes?.pitch,
    pegHoleDiameter: holes?.pattern === 'round' ? holes.diameter : undefined,
    pegHolePatternName: holes ? pegPatternLabel(holes, language) : undefined,
  };
}
const FOOT_UNIT_PRICE = 10;
const END_CAP_FALLBACK_ESTIMATED_PRICE = { natural: 6, colored: 8 };
/** 端盖轴向厚度 mm（与镜框下料公式里的端盖扣减量一致）。 */
const DOOR_HINGE_UNIT_PRICE = 10;
const VIP_PLUS_ALUMINUM_DOOR_PRICE = 420;
const VIP_PLUS_PEGBOARD_DOOR_PRICE = 520;

const COLOR_HEX: Record<string, string> = {
  natural: '#edf2f5',
  silver: '#aeb9c4',
  wood_natural: '#c99a63',
  red: '#c51f2f',
  cola_red: '#df4a36',
  sapphire_blue: '#1bb3cc',
  purple: '#a346a7',
  sky_blue: '#83c9c5',
  green: '#6f9145',
  willow_green: '#a8c85f',
  qingli_coffee: '#7b6b51',
  beige: '#e5e0c9',
  indigo_blue: '#354457',
  cool_green: '#205f49',
  ink_green: '#3f7049',
  apple_gold: '#c69a4b',
  olive_brown: '#665c3c',
  lime_gold: '#c3b95b',
  pink: '#d98e96',
  coffee: '#ad8267',
  black: '#252828',
  british_grey: '#777873',
  cream_white: '#f4f0e4',
  orange: '#d8702e',
  anodized_coffee: '#6d5344',
  textured_brown: '#5c493a',
};

const isMarineNaturalColor = (colorId: string) => colorId === 'wood_natural' || colorId === 'natural';

const getDesignerColorName = (colorId: string, language: Language, kind?: DIYItemKind) => {
  if (kind === 'foot' && colorId === 'apple_gold') {
    return { cn: '金色', en: 'Gold', jp: 'ゴールド' }[language];
  }
  const source = kind === 'marine_board' ? MARINE_BOARD_COLORS : PROFILE_COLORS;
  const normalizedColorId = kind === 'marine_board' && colorId === 'natural' ? 'wood_natural' : colorId;
  return source.find((color) => color.id === normalizedColorId)?.name[language] || colorId;
};

const getSceneItemColorName = (item: DIYSceneItem, language: Language) => (
  item.colorNames?.[language] || item.colorNames?.cn || (item.kind === 'marine_board' || (item.kind === 'cabinet_door' && item.doorMaterial === 'marine')
    ? getMarineBoardOrderColorName(item.colorId, language)
    : getDesignerColorName(item.colorId, language, item.kind))
);

const TEXT: Record<Language, Record<string, string>> = {
  cn: {
    title: '铝型材 3D DIY 设计器',
    subtitle: '拖入型材、板材和配件，调整尺寸、颜色、孔位后直接加入购物车。',
    library: '零件库',
    project: '项目结构',
    collapseProjectPanel: '收起项目结构，扩大设计区',
    expandProjectPanel: '展开项目结构',
    properties: '参数与加工',
    empty: '选择一个零件以编辑参数',
    profile: '铝型材',
    plate: '彩色铝板',
    pegboard: '彩色洞洞板',
    marine: '彩色海洋板',
    connector: '1号角码连接件',
    extrudedConnector: '2号挤压角码',
    lConnector: '7号L型连接板',
    tConnector: '7号T型连接板',
    hiddenConnector: '5号隐藏角码（单孔面）',
    teeConnector: '9号三维连接件',
    screw: '内六角螺丝',
    socketCylinderScrew: '圆柱头内六角螺丝',
    buttonSocketScrew: '半圆头内六角螺丝',
    flatSocketScrew: '扁头内六角螺丝',
    elasticFastener: '弹性扣件',
    fillScrews: '一键填充螺丝',
    fillScrewsHint: '沉头孔自动配圆柱头内六角螺丝；通孔自动配半圆头内六角螺丝。默认使用银白/本色螺丝，螺纹孔不自动配螺丝。',
    generateConnections: '编辑配件',
    generateConnectionsHint: '先选择要编辑的配件类型。点击接点可单独添加、删除或替换，也可一键全添加或全删除当前类型。',
    chooseConnectionType: '选择要编辑的配件类型',
    applyAllConnections: '一键全添加',
    deleteAllConnections: '一键全删除',
    exitConnectionEdit: '退出编辑配件',
    connectionAddable: '可添加',
    connectionReplaceable: '可替换',
    connectionInstalled: '已安装，点击删除',
    cornerBracketConnection: '1号角码连接',
    slotConnectorConnection: '5号角槽连接',
    drillTapConnection: '打孔攻丝连接',
    connectionsGenerated: '已生成连接',
    connectionsDeleted: '已删除连接',
    connectionsUpToDate: '所有符合条件的接点都已有该连接',
    noConnectionsToDelete: '没有可删除的当前类型连接',
    noCompatibleConnections: '没有找到接触到位的 2020/3030 垂直接点',
    screwsFilled: '已按孔位自动填充螺丝',
    screwsUpToDate: '所有可填充孔位都已配螺丝',
    linkedHole: '跟随孔位',
    foot: '调整脚',
    caster: '丝杆轮',
    endCap: '铝型材端盖',
    endCapTarget: '安装端面',
    endCapSelectProfile: '请先选中要安装端盖的型材',
    endCapBothOccupied: '这根型材两端都已安装端盖',
    endCapInstalled: '两端端盖已补齐，并自动补齐需要的攻丝',
    leftEnd: '左端',
    rightEnd: '右端',
    estimatedPrice: '预估价',
    confirmedPrice: '单价',
    screwPriceFromCatalog: '按目录颜色计价',
    screwPriceFromSeriesCatalog: '按系列和颜色计价',
    screwPriceDefault: '按系列和颜色估价',
    screwCatalogReference: '螺丝目录编号',
    casterThread: '丝杆规格',
    casterBrake: '刹车类型',
    casterWithBrake: '带刹车',
    casterWithoutBrake: '不带刹车',
    wheelModel: '轮子型号',
    wheelStandard: '普通轮子',
    wheelUpgraded: '升级诺贝轮子',
    wheelUpgradedNote: `升级价 ¥${UPGRADED_WHEEL_UNIT_PRICE}/个`,
    priceNotYetAvailable: '暂未定价，先按 ¥0 计入',
    importedSourcePart: '源模型部件',
    importedSourceUnknown: '来源类型未记录',
    importedLinkedAccessory: '目录关联配件',
    importedLinkedAccessoryNote: '业主已确认这个源模型零件就是该目录配件，名称、型号与单价都按配件目录计算，图纸与报价口径一致。',
    linkedAccessoryCodeLabel: '目录编号',
    priceUnitPiece: '/ 件',
    importedSourcePriceNote: '单价按光轴（按米）、光轴支座（按件）、轮子（普通/升级）、拉手与 8080 装饰料（按件）规则折算；已关联目录的零件按目录价；未记录的规格按 ¥0 明示计入。',
    adjustableHeight: '可调高度 (mm)',
    footReferenceSpec: 'MayCAD 杯脚 · M8 螺杆 · 锁紧螺母 · 防滑底垫',
    pricePending: '当前使用预估价，待正式目录价确认后更新',
    fixedBlack: '固定暗夜黑 · 无彩色选项',
    fixedGold: '金属本色 / 黑色底垫 · 无彩色选项',
    cabinetDoor: '自动柜门',
    doorNeedFrame: '检测到完整的正面型材框架后即可添加柜门',
    doorFrameReady: '已检测到可安装柜门的正面框架',
    doorAlreadyAdded: '这个框架已经安装了柜门',
    doorSizeUnsupported: '单块金属门板须适配1500×3000mm板材（允许旋转）；当前开口无法自动拆分',
    doorMaterial: '柜门材料',
    doorAluminum: '铝柜门',
    doorMarine: '海洋板门',
    doorPegboard: '铝洞洞板门',
    doorOverlay: '铰链覆盖方式',
    doorFullOverlay: '全盖（覆盖全部型材）',
    doorHalfOverlay: '半盖（覆盖一半型材）',
    doorInsetOverlay: '大弯（内嵌，不盖型材）',
    doorInsetUnsupported: '3030 型材的角码占住内凹槽，内嵌门会打架，暂不支持；请改用半盖或全盖。',
    door2047InsetUnsupported: '2047 适配的铰链不支持内嵌柜门，请改用全盖或半盖。',
    doorLeafMode: '开门形式',
    doorSingleLeaf: '单开门',
    doorDoubleLeaf: '对开门（左右各一扇）',
    doorPairLeftLeaf: '对开左扇',
    doorPairRightLeaf: '对开右扇',
    doorOpeningSide: '开门方向',
    doorHinge: '铰链',
    doorLeftOpen: '左开',
    doorRightOpen: '右开',
    doorAutoSize: '自动门尺寸',
    doorLeafUnit: '扇',
    doorMarginHint: '单块金属门板不超过1500×3000mm（可旋转），自动加门会按需拆分。仅修改当前门扇，可分别设置全盖、半盖或大弯。全盖与半盖等高；尺寸向下取整到毫米，周边至少留3mm，对开中缝3mm。',
    backHome: '回到主页',
    draftRestored: '已恢复此浏览器中保存的设计',
    draftReadFailed: '无法读取本地设计缓存，请导入已保存的 JSON 备份。',
    draftWriteFailed: '本地缓存保存失败，尚未离开设计器。请先下载设计 JSON 备份，并检查浏览器存储空间。',
    doorAdded: '柜门已按每列框架自动生成',
    shelfSupport: '层板托', board12ShelfSupport: '12mm板专用层板托套装', kitUnit: '套', board18ShelfSupport: '18mm层板托套装',
    shelfSupportFinish: '层板托截面/颜色',
    shelfSupportOxidized: '喷砂氧化本色 · 8元/米',
    shelfSupportElectrophoretic: '彩色截面本色 · 10元/米',
    shelfSupportPowder: '彩色截面彩色 · 12元/米',
    profileParts: '铝型材',
    panelParts: '板材',
    fasteningParts: '连接与紧固',
    otherParts: '其他配件',
    accessorySpec: '配件规格',
    accessoryProfileSize: '适配型材规格',
    accessoryColorNatural: '本色',
    accessoryColorColored: '彩色',
    availableForSeries: '点击配件名称展开适配型号（2020 / 3030 …），再选择型号加入场景；彩色配件另按彩色价目计价。',
    bracketSize: '角码边长 (mm)',
    connectorLength: '连接件长度 (mm)',
    screwOrderSpec: '订货规格',
    screwRenderLengthHint: '3D螺丝长度与订货规格一致；3030半圆头套装同时包含弹性扣件。',
    oneHoleFaceHint: '隐藏连接件每个安装面仅设 1 个紧固孔。',
    connectionPlacementHint: '一键安装会吸附到最近的同规格接点并锁定；需要手动微调时先解锁。',
    addDemo: '生成示例工作台',
    move: '移动',
    drillMode: '点选打孔',
    drillModeHint: '先选择孔类型，再点击型材表面；系统自动识别面、槽位和两端距离。打孔期间移动和长度手柄会暂时隐藏，避免挡住要点的位置，退出打孔后自动恢复。',
    drillSetup: '选择打孔类型',
    startDrilling: '确认并开始点选',
    rotate: '型材方向',
    save: '保存设计 JSON',
    load: '读取本地 JSON',
    export: '生产 JSON',
    jsonFiles: 'JSON',
    maycadImport: '导入 MayCAD',
    maycadImporting: '正在解析 MayCAD 文件…',
    maycadLoaded: 'MayCAD模型已导入，可继续编辑',
    maycadImportFailed: 'MayCAD导入失败',
    jsonImportFailed: 'JSON读取失败',
    jsonImportUnsupported: 'JSON格式不支持，请选择设计器导出的JSON或系统订单导出的JSON',
    sketchupImportReceiving: '正在接收 SketchUp 传来的设计',
    sketchupImportLoaded: 'SketchUp 设计已直接导入',
    sketchupImportFailed: 'SketchUp 直连导入失败，可改用“JSON → 导入 JSON”',
    sketchupImportInvalid: 'SketchUp 直连参数无效，已停止导入',
    maycadSceneOnly: '请选择 MayCAD 导出的 .scene 文件。PDF、图片及其他格式暂不支持。',
    maycadImportScope: '目前仅导入铝型材和打孔记录；连接件、螺丝等配件导入正在开发中。',
    maycadProfileReviewTitle: '请确认未验证的型材型号',
    maycadProfileReviewPrompt: '以下 MayCAD 型材尚未建立精确对应，系统已按截面尺寸暂选型号。请逐项确认后再继续。',
    maycadProfileSource: 'MayCAD 型材',
    maycadSuggestedModel: '确认萌开了型号',
    maycadCrossSection: '截面',
    maycadProfileQuantity: '数量',
    maycadConfirmProfiles: '确认这些型号',
    maycadProfileReviewApplied: '未验证型材的型号已确认',
    maycadTappingTitle: 'MayCAD 不包含攻丝信息',
    jsonTappingTitle: '导入型材攻丝设置',
    jsonTappingPrompt: '是否将本次 JSON 导入的所有型材两端全部设置为攻丝？也可以保留文件原有的攻丝设置，稍后逐根修改。',
    jsonKeepTapping: '保留原有攻丝设置',
    jsonTappingSkipped: '已保留 JSON 原有攻丝设置',
    jsonTappingScope: '只影响本次导入的型材，不改变画布中原有型材和其他钻孔加工。',
    maycadTappingPrompt: 'MayCAD 没有攻丝选项，因此无法判断哪些端面需要攻丝。是否一键将本次导入的所有型材两端全部设置为攻丝？',
    maycadKeepNoTapping: '保持不攻丝',
    maycadTapAllBothEnds: '全部型材两端攻丝',
    maycadTappingApplied: '已将所有导入型材设置为两端攻丝',
    maycadTappingSkipped: '已保持未攻丝，可稍后逐根修改',
    addCart: '加入购物车',
    sampleCartUnavailable: '试样暂不支持加入购物车',
    total: '设计估价',
    estimateProvince: '收货省份（预估运费）',
    estimateNoProvince: '暂不预估运费',
    estimateWeight: '计费重量',
    estimateFee: '预估运费',
    estimateLanded: '预估到手价',
    estimateHint: '按所选省份的最低运费档预估；下单填写地址后按同样规则计算，价格与此一致（不含螺丝、标签等可选费用）。',
    length: '长度 (mm)',
    width: '宽度 (mm)',
    height: '高度 (mm)',
    thickness: '厚度 (mm)',
    quantity: '数量',
    model: '型材型号',
    color: '颜色',
    position: '位置 (mm)',
    rotation: '旋转 (°)',
    drilling: '定制打孔',
    holePosition: '孔位 (mm)',
    side: '面',
    groove: '槽位',
    holeType: '孔类型',
    addHole: '添加孔',
    confirmHole: '确认打孔',
    tapping: '端面攻丝',
    left: '左端',
    right: '右端',
    noTapping: '不攻丝',
    leftEndTapping: '仅左端攻丝',
    rightEndTapping: '仅右端攻丝',
    bothEndTapping: '两端都攻丝',
    tapPortsPerEnd: '每端攻丝孔位',
    oxidized: '氧化银白',
    electrophoretic: '电泳',
    powder: '喷粉',
    through: '通孔',
    countersunk: '沉头孔',
    threaded: '螺纹孔',
    saved: '设计 JSON 已下载到本机',
    loaded: '已从本地 JSON 读取设计',
    templateLoaded: '参数化柜体已生成，可继续编辑并审核孔位',
    rackConnectionCheckPassed: '柜体连接自检通过',
    rackConnectionCheckFailed: '柜体连接自检未通过',
    lightPanelFitFailed: '当前尺寸无法装下所选板件，请调整尺寸、层数或安装方式。',
    cartAdded: '设计清单已加入购物车',
    designImportConflictTitle: '当前设计已有内容',
    designImportConflictPrompt: '要把文件中的零件添加到当前设计，还是覆盖当前设计？',
    cartImportConflictTitle: '购物车已有商品',
    cartImportConflictPrompt: '要在原购物车基础上添加当前设计，还是用当前设计覆盖原购物车？',
    importAppend: '在原有基础上添加',
    importReplace: '覆盖原有内容',
    importCancelled: '已取消导入',
    dragHint: '左键拖动画布旋转视角；右键拖动画布上下左右平移，滚轮前后缩放。选中零件后，左键拖动坐标箭头移动；仅选中型材时可拖动黑色箭头改变长度。右键短按零件打开操作菜单。',
    delete: '删除',
    duplicate: '复制',
    backToProject: '返回项目结构',
    projectSummary: '项目结构',
    noParts: '还没有添加任何零件',
    remark: '备注',
    remarkPlaceholder: '为这个零件添加加工、安装或识别备注…',
    rotateX: '绕红轴 90°',
    rotateY: '绕绿轴 90°',
    rotateZ: '绕蓝轴 90°',
    rotateStandard: '沿对应颜色箭头看过去，每次顺时针旋转 90°；连续点击 4 次即旋转 360°回到原位。型材与某色轴同向时，点击该颜色就是型材自转，可切换槽面或封边方向。',
    rotationStatus: '当前角度',
    sceneRotation: '场景旋转',
    sceneContextHint: '左键拖动旋转视角 · 右键拖动上下左右平移 · 滚轮前后缩放；选中零件后左键拖动六向坐标箭头移动，右键短按零件可旋转或删除。',
    sceneOrbitControl: '左键拖动 · 旋转视角',
    scenePanControl: '右键拖动 · 平移视角',
    sceneZoomControl: '滚轮 · 前后缩放',
    scenePartControl: '选中后：拖彩色轴移动；Shift+拖轴复制；Shift+空白拖动框选',
    interferenceWarning: '型材发生干涉，已标红。可继续移动或旋转，直到警告消失。',
    interference: '干涉',
    snapEnd: '磁吸：端点连接',
    snapSide: '磁吸：交叉连接',
    snapOffset: '磁吸：边缘对齐',
    snapClearance: '可用内净空',
    snapLeftSpace: '左侧空余',
    snapRightSpace: '右侧空余',
    snapMode: '磁吸对齐',
    snapAuto: '自动',
    alignStart: '前一位',
    alignCenter: '同一线',
    alignEnd: '后一位',
    connectedTo: '已连接到',
    frameAll: '显示全部',
    resetView: '重置视图',
    transparentProfiles: '型材半透明',
    machiningMarks: '加工标注',
    machiningLegend: '加工符号',
    multiSelected: '批量选择',
    selectAllProfiles: '全选型材',
    selectAllAccessories: '全选配件',
    selectAllScrews: '全选螺丝',
    chooseAccessorySpec: '按规格选择配件',
    exceptScrews: '配件（不含螺丝）',
    selectedAccessories: '已选配件',
    structuralScrews: '结构螺丝',
    commonProcesses: '混选仅显示共同支持的工艺。',
    shiftHint: 'Shift+单击可追加或取消选择；从空白处 Shift+拖动可框选；拖选区中心的彩色轴可整批一起移动，Shift+拖轴则整批复制并平移，也可按 Ctrl/Cmd+D 复制整批。',
    newProfileLength: '选择型材规格与长度',
    addProfile: '添加型材',
    freeDrawProfile: '自由绘制',
    selectProfileModel: '选择型材型号',
    freeDrawSelectProfile: '先选中一根型材，再进入自由绘制',
    freeDrawHint: '短型材会跟随鼠标；左键点现有型材的端面、侧面或交汇点作为起点，移动鼠标可在 X / Y / Z 三轴之间转向，再次左键完成。会自动吸附端点并排除重叠方向。',
    freeDrawOverlap: '该方向会与现有型材重叠，请移动鼠标切换到其他轴向',
    restoreCursor: '恢复鼠标 (Esc)',
    cancel: '取消',
    apply: '应用',
    understood: '知道了',
    moveDistance: '平移距离',
    currentLength: '当前长度',
    profileLengthInvalid: '型材长度需在 21–3150mm 之间，请修改后再确认',
    sceneLength: '长度',
    connectionReady: '连接到位',
    language: '语言',
    undo: '撤销',
    redo: '重做',
    saveDesign: '保存设计',
    saveShort: '保存',
    clearDesign: '清空设计',
    clearShort: '清空',
    clearTitle: '清空当前设计？',
    clearMessage: '将移除画布上的全部 {count} 个零件，并清除本机上的当前设计草稿。购物车不受影响。\n离开或刷新页面前，可以点「撤销」恢复。',
    clearAction: '确认清空',
    cleared: '已清空设计，可点「撤销」恢复',
    clearFailed: '无法清除本机草稿，已保留当前设计。请检查浏览器存储权限后重试。',
    partsCount: '个零件',
    threadLabel: '螺纹规格',
    renderUnavailable: '当前设备无法启动 3D 渲染，请开启 WebGL 或更换较新的浏览器。',
    accessorySnap: '配件磁吸',
    oneClickInstall: '一键安装到接点',
    accessorySnapped: '配件已吸附并锁定',
    noCompatibleJoint: '未找到可用的同规格型材接点',
    accessoryPlacementHint: '紫色位置可安装；移入可预览，左键点击完成。Esc 恢复鼠标。',
    accessoryPlacementInvalid: '当前位置无法安装此配件',
    accessoryPlacementSuccess: '配件添加成功；已完成的位置不再显示紫色提示',
    accessoryChooseFace: '选择安装面',
    accessoryFace: '安装面',
    accessoryFaceHint: '移入可预览，点选安装面后再确认添加。',
    accessoryInstallFace: '添加此面',
    accessoryCloseFaces: '关闭安装面选择',
    replaceAccessory: '手动更换配件',
    lockLocation: '锁定位置',
    unlockLocation: '解锁位置',
    lockedLocation: '位置已锁定',
    attachedTo: '吸附型材',
    releaseTitle: '生产放行确认',
    releaseIntro: '这个设计可以下单，但以下项目仍需实物核对。请逐条阅读并确认后继续。',
    releaseBlockedTitle: '暂不能下单',
    releaseBlockedIntro: '模型本身还有必须先修正的问题：',
    releaseAckLabel: '我已阅读并理解以上待核对项，同意按此下单 / 导出',
    releaseConfirm: '确认并继续',
    releaseCancel: '返回修改',
    releaseReviewAction: '查看待核对项',
    releaseAcknowledged: '待核对项已确认',
    releaseFastenersTitle: '紧固件（规格已确认）',
    releaseFastenersNote: '数量与单价取自编号配件目录；实物拧紧扭矩与工具进入顺序仍待核对。',
    fastenerPrice: '紧固件小计',
    attachedParts: '连接部件',
  },
  en: {
    title: 'Aluminum Profile 3D DIY Designer',
    subtitle: 'Drag profiles, panels and hardware into one assembly, then customize sizes, colors and machining.',
    library: 'Parts library',
    project: 'Project structure',
    collapseProjectPanel: 'Collapse project panel and enlarge canvas',
    expandProjectPanel: 'Expand project panel',
    properties: 'Properties & machining',
    empty: 'Select a part to edit it',
    profile: 'Aluminum profile',
    plate: 'Colored aluminum plate',
    pegboard: 'Colored pegboard',
    marine: 'Colored marine board',
    connector: 'No.1 corner bracket',
    extrudedConnector: 'No.2 extruded bracket',
    lConnector: 'No.7 L connecting plate',
    tConnector: 'No.7 T connecting plate',
    hiddenConnector: 'No.5 hidden bracket (one-hole face)',
    teeConnector: 'No.9 three-way connector',
    screw: 'Socket-head screw',
    socketCylinderScrew: 'Socket cylinder-head screw',
    buttonSocketScrew: 'Button-head socket screw',
    flatSocketScrew: 'Flat-head socket screw',
    elasticFastener: 'spring fastener',
    fillScrews: 'Auto-fill screws',
    fillScrewsHint: 'Countersunk holes receive cylinder-head socket screws; through holes receive button-head socket screws. Screws default to natural silver; threaded holes are skipped.',
    generateConnections: 'Edit accessories',
    generateConnectionsHint: 'Choose an accessory type first. Click a joint to add, delete, or replace it, or add/delete the current type across all joints.',
    chooseConnectionType: 'Choose accessory type',
    applyAllConnections: 'Add all',
    deleteAllConnections: 'Delete all',
    exitConnectionEdit: 'Exit accessory editing',
    connectionAddable: 'Add here',
    connectionReplaceable: 'Replace here',
    connectionInstalled: 'Installed · click to delete',
    cornerBracketConnection: 'No.1 corner bracket',
    slotConnectorConnection: 'No.5 slot connector',
    drillTapConnection: 'Drill-and-tap joint',
    connectionsGenerated: 'Connections generated',
    connectionsDeleted: 'Connections deleted',
    connectionsUpToDate: 'Every compatible joint already has this connection',
    noConnectionsToDelete: 'No connection of this type can be deleted',
    noCompatibleConnections: 'No aligned 2020/3030 perpendicular profile joint was found',
    screwsFilled: 'Screws filled from hole positions',
    screwsUpToDate: 'All eligible holes already have screws',
    linkedHole: 'Linked to hole',
    foot: 'Leveling foot',
    caster: 'Threaded-stem caster',
    endCap: 'Aluminum profile end cap',
    endCapTarget: 'Installed end',
    endCapSelectProfile: 'Select the profile that should receive the end cap first',
    endCapBothOccupied: 'Both ends of this profile already have end caps',
    endCapInstalled: 'Both end caps are complete; tapping was added automatically where required',
    leftEnd: 'Left end',
    rightEnd: 'Right end',
    estimatedPrice: 'Estimated price',
    confirmedPrice: 'Unit price',
    screwPriceFromCatalog: 'Catalog price for selected color',
    screwPriceFromSeriesCatalog: 'Series and color price',
    screwPriceDefault: 'Estimated by series and color',
    screwCatalogReference: 'Screw catalog ID',
    casterThread: 'Stem thread',
    casterBrake: 'Brake type',
    casterWithBrake: 'With brake',
    casterWithoutBrake: 'Without brake',
    wheelModel: 'Wheel model',
    wheelStandard: 'Standard caster',
    wheelUpgraded: 'Upgraded 诺贝 caster',
    wheelUpgradedNote: `Upgrade ¥${UPGRADED_WHEEL_UNIT_PRICE}/pc`,
    priceNotYetAvailable: 'Price not set yet; counted as ¥0',
    importedSourcePart: 'Imported source component',
    importedSourceUnknown: 'Source type not recorded',
    importedLinkedAccessory: 'Linked catalog accessory',
    importedLinkedAccessoryNote: 'The owner identified this source part as that catalog accessory, so its name, series and unit price come from the accessory catalog and the drawing and quote agree.',
    linkedAccessoryCodeLabel: 'Catalog code',
    priceUnitPiece: '/ pc',
    importedSourcePriceNote: 'Unit price follows the shaft (per metre), shaft support (per piece), wheel (standard / upgraded) and handle / 8080 trim (per piece) rules; a part linked to the catalog is priced from the catalog; an unrecorded specification is shown as ¥0 rather than hidden.',
    adjustableHeight: 'Adjustable height (mm)',
    footReferenceSpec: 'MayCAD cup foot · M8 stem · lock nut · nonslip sole',
    pricePending: 'Uses a provisional estimate until the official catalog price is confirmed',
    fixedBlack: 'Fixed Midnight Black · no color options',
    fixedGold: 'Natural metal / black sole · no color options',
    cabinetDoor: 'Auto-fit cabinet door',
    doorNeedFrame: 'Add a complete front profile frame to enable a cabinet door',
    doorFrameReady: 'A compatible front frame is ready for a cabinet door',
    doorAlreadyAdded: 'This frame already has a cabinet door',
    doorSizeUnsupported: 'Each metal door must fit a 1500×3000mm sheet (rotation allowed); this opening cannot be split automatically',
    doorMaterial: 'Door material',
    doorAluminum: 'Aluminum cabinet door',
    doorMarine: 'Marine-board door',
    doorPegboard: 'Aluminum pegboard door',
    doorOverlay: 'Hinge overlay',
    doorFullOverlay: 'Full overlay (covers profiles)',
    doorHalfOverlay: 'Half overlay (covers half)',
    doorInsetOverlay: 'Large bend (inset)',
    doorInsetUnsupported: 'On 3030 the corner bracket fills the inset recess, so an inset door clashes. Use half or full overlay instead.',
    door2047InsetUnsupported: 'The hinges for 2047 do not support inset doors. Choose full or half overlay.',
    doorLeafMode: 'Door arrangement',
    doorSingleLeaf: 'Single door',
    doorDoubleLeaf: 'Pair doors (left + right)',
    doorPairLeftLeaf: 'Pair left leaf',
    doorPairRightLeaf: 'Pair right leaf',
    doorOpeningSide: 'Opening side',
    doorHinge: 'Hinge',
    doorLeftOpen: 'Left opening',
    doorRightOpen: 'Right opening',
    doorAutoSize: 'Automatic door size',
    doorLeafUnit: ' leaves',
    doorMarginHint: 'Each metal leaf fits a 1500×3000mm sheet (rotation allowed); automatic doors split as needed. Edits affect only this leaf. Full and half overlay have equal height. Cut dimensions round down to whole mm, with at least 3mm perimeter clearance and a 3mm pair seam.',
    backHome: 'Back to home',
    draftRestored: 'Restored the design saved in this browser',
    draftReadFailed: 'Could not read the local draft. Please import your saved design JSON backup.',
    draftWriteFailed: 'Could not save the local draft. You are still in the designer. Download a design JSON backup and check browser storage.',
    doorAdded: 'Cabinet doors auto-sized to each frame bay',
    shelfSupport: 'Shelf support', board12ShelfSupport: 'Shelf support kit', kitUnit: 'kit', board18ShelfSupport: '18mm shelf support kit',
    shelfSupportFinish: 'Shelf-support finish',
    shelfSupportOxidized: 'Sandblasted natural anodized · ¥8/m',
    shelfSupportElectrophoretic: 'Colored, natural section · ¥10/m',
    shelfSupportPowder: 'Colored, colored section · ¥12/m',
    profileParts: 'Profiles',
    panelParts: 'Panels',
    fasteningParts: 'Connections & fasteners',
    otherParts: 'Other hardware',
    accessorySpec: 'Accessory specification',
    accessoryProfileSize: 'Compatible profile series',
    accessoryColorNatural: 'Natural',
    accessoryColorColored: 'Colored',
    availableForSeries: 'Click an accessory to expand its compatible profile series (2020 / 3030 …), then pick one to add. Colored parts follow the colored price tier.',
    bracketSize: 'Bracket side (mm)',
    connectorLength: 'Connector length (mm)',
    screwOrderSpec: 'Order specification',
    screwRenderLengthHint: 'The 3D screw uses the same catalog length as the order; the 3030 button-head kit also includes a spring fastener.',
    oneHoleFaceHint: 'The hidden connector uses one fastening hole on each mounting face.',
    connectionPlacementHint: 'One-click install snaps to the nearest compatible joint and locks the location. Unlock it before manual adjustment.',
    addDemo: 'Build demo workbench',
    move: 'Move',
    drillMode: 'Place holes',
    drillModeHint: 'Choose a hole type first, then click a profile surface to detect its face, groove, and both end distances. Move and length handles are hidden while placing holes so they cannot cover the spot you are aiming at; they return when you leave drill mode.',
    drillSetup: 'Choose hole type',
    startDrilling: 'Confirm and start placing holes',
    rotate: 'Profile direction',
    save: 'Save design JSON',
    load: 'Open local JSON',
    export: 'Production JSON',
    jsonFiles: 'JSON',
    maycadImport: 'Import MayCAD',
    maycadImporting: 'Parsing MayCAD file…',
    maycadLoaded: 'MayCAD model imported and ready to edit',
    maycadImportFailed: 'MayCAD import failed',
    jsonImportFailed: 'Unable to import JSON',
    jsonImportUnsupported: 'Unsupported JSON format. Choose a designer-export JSON or a system order-export JSON.',
    sketchupImportReceiving: 'Receiving the design from SketchUp',
    sketchupImportLoaded: 'SketchUp design imported directly',
    sketchupImportFailed: 'Direct SketchUp import failed. Use JSON → Import JSON instead',
    sketchupImportInvalid: 'Invalid SketchUp direct-import request',
    maycadSceneOnly: 'Choose a .scene file exported by MayCAD. PDF, images, and other formats are not currently supported.',
    maycadImportScope: 'Currently only aluminum profiles and drilling records are imported. Accessory import is under development.',
    maycadProfileReviewTitle: 'Confirm unverified profile models',
    maycadProfileReviewPrompt: 'These MayCAD profiles do not yet have an exact verified mapping. Review the size-based suggestions and confirm each model before continuing.',
    maycadProfileSource: 'MayCAD profile',
    maycadSuggestedModel: 'Confirmed Mengkaile model',
    maycadCrossSection: 'Cross-section',
    maycadProfileQuantity: 'Quantity',
    maycadConfirmProfiles: 'Confirm these models',
    maycadProfileReviewApplied: 'Unverified profile models confirmed',
    maycadTappingTitle: 'MayCAD has no tapping data',
    jsonTappingTitle: 'Imported profile tapping',
    jsonTappingPrompt: 'Tap both ends of every profile in this JSON import? You can also keep the file’s existing tapping settings and edit profiles individually later.',
    jsonKeepTapping: 'Keep existing tapping',
    jsonTappingSkipped: 'Existing JSON tapping settings preserved',
    jsonTappingScope: 'Only profiles in this import are affected. Existing scene profiles and other drilling remain unchanged.',
    maycadTappingPrompt: 'MayCAD has no tapping option, so tapped ends cannot be identified. Apply tapping to both ends of every imported profile?',
    maycadKeepNoTapping: 'Keep untapped',
    maycadTapAllBothEnds: 'Tap both ends of all profiles',
    maycadTappingApplied: 'Both ends of every imported profile are now tapped',
    maycadTappingSkipped: 'Profiles remain untapped and can be edited individually later',
    addCart: 'Add design to cart',
    sampleCartUnavailable: 'Sample unavailable for purchase',
    total: 'Design estimate',
    estimateProvince: 'Destination province (freight preview)',
    estimateNoProvince: 'No freight preview',
    estimateWeight: 'Billable weight',
    estimateFee: 'Estimated freight',
    estimateLanded: 'Estimated landed total',
    estimateHint: 'Estimated with the cheapest courier for the chosen province. Checkout uses the same rules once your address is filled in, so the total matches (optional screw and label fees are not included).',
    length: 'Length (mm)',
    width: 'Width (mm)',
    height: 'Height (mm)',
    thickness: 'Thickness (mm)',
    quantity: 'Quantity',
    model: 'Profile model',
    color: 'Color',
    position: 'Position (mm)',
    rotation: 'Rotation (°)',
    drilling: 'Custom drilling',
    holePosition: 'Hole position (mm)',
    side: 'Face',
    groove: 'Groove',
    holeType: 'Hole type',
    addHole: 'Add hole',
    confirmHole: 'Confirm hole',
    tapping: 'End tapping',
    left: 'Left end',
    right: 'Right end',
    noTapping: 'No tapping',
    leftEndTapping: 'Left end only',
    rightEndTapping: 'Right end only',
    bothEndTapping: 'Both ends',
    tapPortsPerEnd: 'Tap ports per end',
    oxidized: 'Silver anodized',
    electrophoretic: 'Electrophoretic',
    powder: 'Powder coat',
    through: 'Through hole',
    countersunk: 'Countersunk',
    threaded: 'Threaded',
    saved: 'Design JSON downloaded to this device',
    loaded: 'Design loaded from local JSON',
    templateLoaded: 'Parametric cabinet generated; continue editing and review machining',
    rackConnectionCheckPassed: 'Cabinet connection check passed',
    rackConnectionCheckFailed: 'Cabinet connection check failed',
    lightPanelFitFailed: 'The panels do not fit. Adjust the dimensions, levels or mounting style.',
    cartAdded: 'Design parts added to cart',
    designImportConflictTitle: 'This design already has parts',
    designImportConflictPrompt: 'Add the imported parts to the current design, or replace the current design?',
    cartImportConflictTitle: 'The cart already has items',
    cartImportConflictPrompt: 'Add this design to the current cart, or replace the current cart with this design?',
    importAppend: 'Add to existing',
    importReplace: 'Replace existing',
    importCancelled: 'Import cancelled',
    dragHint: 'Left-drag to orbit, right-drag to pan up/down/left/right, and use the wheel to zoom in/out. After selecting a part, left-drag an axis arrow to move it; black resize arrows appear for profiles only. Short right-click a part for its action menu.',
    delete: 'Delete',
    duplicate: 'Duplicate',
    backToProject: 'Back to project',
    projectSummary: 'Project structure',
    noParts: 'No parts added yet',
    remark: 'Remark',
    remarkPlaceholder: 'Add machining, installation, or identification notes for this part…',
    rotateX: 'Rotate 90° about red',
    rotateY: 'Rotate 90° about green',
    rotateZ: 'Rotate 90° about blue',
    rotateStandard: 'Looking in the direction of the colored arrow, each click rotates 90° clockwise. Four clicks make 360° and return to the starting orientation. When the profile follows that colored axis, the same control spins the profile to change its slot or covered face.',
    rotationStatus: 'Current angles',
    sceneRotation: 'Rotate in scene',
    sceneContextHint: 'Left-drag to orbit · right-drag to pan · wheel to zoom; after selecting a part, left-drag a six-way axis arrow to move it. Short right-click a part to rotate or delete it.',
    sceneOrbitControl: 'Left-drag · orbit',
    scenePanControl: 'Right-drag · pan',
    sceneZoomControl: 'Wheel · zoom',
    scenePartControl: 'Selected: drag an axis to move; Shift-drag an axis to copy; Shift-drag empty space to marquee-select',
    interferenceWarning: 'Profiles interfere and are highlighted red. Keep moving or rotating until the warning clears.',
    interference: 'Interference',
    snapEnd: 'Magnet: end connection',
    snapSide: 'Magnet: cross connection',
    snapOffset: 'Magnet: edge alignment',
    snapClearance: 'Usable inner clearance',
    snapLeftSpace: 'Left clear space',
    snapRightSpace: 'Right clear space',
    snapMode: 'Snap alignment',
    snapAuto: 'Auto',
    alignStart: 'Previous',
    alignCenter: 'Center line',
    alignEnd: 'Next',
    connectedTo: 'Connected to',
    frameAll: 'Frame all',
    resetView: 'Reset view',
    transparentProfiles: 'Transparent profiles',
    machiningMarks: 'Machining marks',
    machiningLegend: 'Machining symbols',
    multiSelected: 'Batch selection',
    selectAllProfiles: 'Select all profiles',
    selectAllAccessories: 'All accessories',
    selectAllScrews: 'All screws',
    chooseAccessorySpec: 'Select accessories by specification',
    exceptScrews: 'Accessories except screws',
    selectedAccessories: 'Selected accessories',
    structuralScrews: 'Structural screws',
    commonProcesses: 'Only processes available for every selected part are shown.',
    shiftHint: 'Shift-click toggles items; Shift-drag empty space marquee-selects; drag a colored axis at the selection centre to move the whole batch, Shift-drag it to duplicate and move the whole batch, or press Ctrl/Cmd+D to duplicate the batch.',
    newProfileLength: 'Choose profile and length',
    addProfile: 'Add profile',
    freeDrawProfile: 'Free draw',
    selectProfileModel: 'Select profile model',
    freeDrawSelectProfile: 'Select a profile before starting free draw',
    freeDrawHint: 'A short profile follows the pointer. Left-click an existing end, side, or joint, move across X / Y / Z to turn, then left-click again. Endpoints snap exactly and overlapping directions are rejected.',
    freeDrawOverlap: 'This direction overlaps an existing profile. Move the pointer to choose another axis.',
    restoreCursor: 'Restore cursor (Esc)',
    cancel: 'Cancel',
    apply: 'Apply',
    understood: 'Got it',
    moveDistance: 'Move distance',
    currentLength: 'Current length',
    profileLengthInvalid: 'Profile length must be between 21 and 3150 mm. Please revise it before applying.',
    sceneLength: 'Length',
    connectionReady: 'Connection aligned',
    language: 'Language',
    undo: 'Undo',
    redo: 'Redo',
    saveDesign: 'Save design',
    saveShort: 'Save',
    clearDesign: 'Clear design',
    clearShort: 'Clear',
    clearTitle: 'Clear this design?',
    clearMessage: 'All parts on the canvas ({count}) and the current local draft will be removed. Your cart will stay unchanged.\nUse Undo to restore the design before leaving or reloading this page.',
    clearAction: 'Clear design',
    cleared: 'Design cleared. Use Undo to restore it.',
    clearFailed: 'Could not remove the local draft. Your design is unchanged. Check your browser storage permissions and try again.',
    partsCount: 'parts',
    threadLabel: 'Thread size',
    renderUnavailable: '3D rendering is unavailable on this device. Enable WebGL or try a newer browser.',
    accessorySnap: 'Accessory magnet',
    oneClickInstall: 'Install at joint',
    accessorySnapped: 'Accessory snapped and locked',
    noCompatibleJoint: 'No compatible profile joint was found',
    accessoryPlacementHint: 'Purple locations are installable. Hover to preview and left-click to place. Press Esc to restore the pointer.',
    accessoryPlacementInvalid: 'This accessory cannot be installed at the current position',
    accessoryPlacementSuccess: 'Accessory added. Completed positions no longer show a purple marker',
    accessoryChooseFace: 'Choose mounting face',
    accessoryFace: 'Face',
    accessoryFaceHint: 'Hover to preview, select a face, then confirm installation.',
    accessoryInstallFace: 'Install on this face',
    accessoryCloseFaces: 'Close face selection',
    replaceAccessory: 'Replace accessory manually',
    lockLocation: 'Lock location',
    unlockLocation: 'Unlock location',
    lockedLocation: 'Location locked',
    attachedTo: 'Attached profiles',
    releaseTitle: 'Order release check',
    releaseIntro: 'This design can be ordered, but the items below still need physical verification. Read and confirm each one to continue.',
    releaseBlockedTitle: 'Cannot be ordered yet',
    releaseBlockedIntro: 'The model itself has problems that must be fixed first:',
    releaseAckLabel: 'I have read the outstanding items and accept ordering / exporting on this basis',
    releaseConfirm: 'Confirm and continue',
    releaseCancel: 'Back to edit',
    releaseReviewAction: 'Review outstanding items',
    releaseAcknowledged: 'Outstanding items accepted',
    releaseFastenersTitle: 'Fasteners (specification confirmed)',
    releaseFastenersNote: 'Quantity and unit price come from the numbered accessory catalog; tightening torque and tool access are still verified on hardware.',
    fastenerPrice: 'Fastener subtotal',
    attachedParts: 'Connected parts',
  },
  jp: {
    title: 'アルミプロファイル 3D DIY デザイナー',
    subtitle: 'プロファイル、パネル、金具を配置し、寸法・色・加工をカスタマイズできます。',
    library: 'パーツライブラリ',
    project: 'プロジェクト構成',
    collapseProjectPanel: 'プロジェクト構成を閉じて設計画面を拡大',
    expandProjectPanel: 'プロジェクト構成を開く',
    properties: '設定と加工',
    empty: '編集するパーツを選択してください',
    profile: 'アルミ形材',
    plate: 'カラーアルミ板',
    pegboard: 'カラーペグボード',
    marine: 'カラーマリンボード',
    connector: '1番コーナーブラケット',
    extrudedConnector: '2番押出コーナーブラケット',
    lConnector: '7番L型連結プレート',
    tConnector: '7番T型連結プレート',
    hiddenConnector: '5番隠しブラケット（片面1穴）',
    teeConnector: '9番三方向コネクタ',
    screw: '六角穴付きボルト',
    socketCylinderScrew: '六角穴付き円筒頭ボルト',
    buttonSocketScrew: '六角穴付きボタンボルト',
    flatSocketScrew: '六角穴付き低頭ボルト',
    elasticFastener: 'ばね金具',
    fillScrews: 'ボルト自動配置',
    fillScrewsHint: '皿穴には円筒頭、通し穴にはボタン頭の六角穴付きボルトを自動配置します。ボルトはナチュラルシルバーが標準で、ねじ穴は対象外です。',
    generateConnections: '部品を編集',
    generateConnectionsHint: '先に部品タイプを選択します。接点をクリックして追加・削除・交換でき、現在のタイプを一括追加または一括削除できます。',
    chooseConnectionType: '編集する部品タイプを選択',
    applyAllConnections: 'すべて追加',
    deleteAllConnections: 'すべて削除',
    exitConnectionEdit: '部品編集を終了',
    connectionAddable: '追加可能',
    connectionReplaceable: '交換可能',
    connectionInstalled: '取付済み・クリックで削除',
    cornerBracketConnection: '1番コーナーブラケット接続',
    slotConnectorConnection: '5番溝内コネクタ接続',
    drillTapConnection: '穴あけ・タップ接続',
    connectionsGenerated: '接続を生成しました',
    connectionsDeleted: '接続を削除しました',
    connectionsUpToDate: '対応するすべての接点に接続済みです',
    noConnectionsToDelete: '削除できる現在のタイプの接続がありません',
    noCompatibleConnections: '位置合わせ済みの2020/3030直交接点が見つかりません',
    screwsFilled: '穴位置にボルトを自動配置しました',
    screwsUpToDate: '対象の穴にはすべてボルトが配置済みです',
    linkedHole: '穴位置に連動',
    foot: 'レベリングフット',
    caster: 'ねじ込みキャスター',
    endCap: 'アルミフレームエンドキャップ',
    endCapTarget: '取付端面',
    endCapSelectProfile: 'エンドキャップを取り付けるフレームを先に選択してください',
    endCapBothOccupied: 'このフレームの両端にはすでにキャップがあります',
    endCapInstalled: '両端のキャップを補い、必要な端面タップを自動追加しました',
    leftEnd: '左端',
    rightEnd: '右端',
    estimatedPrice: '概算価格',
    confirmedPrice: '単価',
    casterThread: 'ねじ規格',
    casterBrake: 'ブレーキ',
    casterWithBrake: 'ブレーキ付き',
    casterWithoutBrake: 'ブレーキなし',
    wheelModel: 'キャスター仕様',
    wheelStandard: '標準キャスター',
    wheelUpgraded: 'アップグレード（诺贝）',
    wheelUpgradedNote: `アップグレード ¥${UPGRADED_WHEEL_UNIT_PRICE}/個`,
    priceNotYetAvailable: '価格未設定のため暫定 ¥0 で計上',
    screwPriceFromCatalog: '付属品カタログ単価で計算',
    screwPriceFromSeriesCatalog: 'この長さのカタログ価格なし。型番統一単価で計算',
    screwPriceDefault: 'シリーズと色による参考単価',
    screwCatalogReference: '付属品カタログ仕様',
    importedSourcePart: '取込元の部品',
    importedSourceUnknown: '取込元の種別が未記録です',
    importedLinkedAccessory: 'カタログ関連部品',
    importedLinkedAccessoryNote: 'この取込元部品はユーザーが当該カタログ部品と確認済みです。名称・適合型番・単価は付属品カタログから取得し、図面と見積の口径を揃えます。',
    linkedAccessoryCodeLabel: 'カタログ番号',
    priceUnitPiece: '/ 個',
    importedSourcePriceNote: '単価はシャフト（1m単位）、シャフト支持台（1個単位）、キャスター（標準／アップグレード）、取っ手・8080装飾材（1個単位）の規則で算出します。カタログに関連付けた部品はカタログ価格で計上します。記録のない仕様は ¥0 として明示計上します。',
    adjustableHeight: '調整高さ (mm)',
    footReferenceSpec: 'MayCAD カップ脚 · M8ねじ · ロックナット · 滑り止め底面',
    pricePending: '正式なカタログ価格確定まで概算価格を使用します',
    fixedBlack: 'ミッドナイトブラック固定・色選択なし',
    fixedGold: '金属素地 / 黒底・色選択なし',
    accessoryColorNatural: '本色',
    accessoryColorColored: 'カラー',
    accessoryColorNaturalHint: '金具・端キャップは本色価格で計算されます',
    cabinetDoor: '自動キャビネット扉',
    doorNeedFrame: '正面の形材枠を完成すると扉を追加できます',
    doorFrameReady: '扉を取り付け可能な正面枠を検出しました',
    doorAlreadyAdded: 'この枠にはすでに扉があります',
    doorSizeUnsupported: '金属扉1枚は1500×3000mmの板材に収まる必要があります（回転可）。自動分割できません',
    doorMaterial: '扉材質',
    doorAluminum: 'アルミ扉',
    doorMarine: 'マリンボード扉',
    doorPegboard: 'アルミペグボード扉',
    doorOverlay: 'ヒンジかぶせ方式',
    doorFullOverlay: '全かぶせ（形材全体を覆う）',
    doorHalfOverlay: '半かぶせ（形材半分を覆う）',
    doorInsetOverlay: '大曲げ（インセット）',
    doorInsetUnsupported: '3030ではアングル金具がインセット溝を占有するため干渉します。半かぶせまたは全かぶせをご利用ください。',
    door2047InsetUnsupported: '2047用のヒンジはインセット扉に対応していません。全かぶせまたは半かぶせを選んでください。',
    doorLeafMode: '扉の構成',
    doorSingleLeaf: '片開き',
    doorDoubleLeaf: '両開き（左右各1枚）',
    doorPairLeftLeaf: '両開き左扉',
    doorPairRightLeaf: '両開き右扉',
    doorOpeningSide: '開き方向',
    doorHinge: 'ヒンジ',
    doorLeftOpen: '左開き',
    doorRightOpen: '右開き',
    doorAutoSize: '自動扉寸法',
    doorLeafUnit: '枚',
    doorMarginHint: '金属扉1枚は1500×3000mm以内（回転可）。自動追加時に必要に応じて分割します。選択した扉のみ変更します。全かぶせと半かぶせは同じ高さです。寸法は整数mmに切り捨て、周囲は3mm以上、両開きの中央は3mm空けます。',
    backHome: 'ホームに戻る',
    draftRestored: 'このブラウザに保存された設計を復元しました',
    draftReadFailed: 'ローカル設計を読み込めません。保存済みの設計JSONを読み込んでください。',
    draftWriteFailed: '設計を保存できないため移動を中止しました。設計JSONを保存し、ブラウザの空き容量を確認してください。',
    doorAdded: '各列の枠寸法に合わせて扉を自動生成しました',
    shelfSupport: '棚受け', board12ShelfSupport: '棚受けセット', kitUnit: 'セット', board18ShelfSupport: '18mm棚受けセット',
    shelfSupportFinish: '棚受けの断面・色',
    shelfSupportOxidized: 'サンドブラスト・ナチュラルアルマイト · 8元/m',
    shelfSupportElectrophoretic: 'カラー・ナチュラル断面 · 10元/m',
    shelfSupportPowder: 'カラー・カラー断面 · 12元/m',
    profileParts: 'プロファイル',
    panelParts: 'パネル',
    fasteningParts: '接続・締結部品',
    otherParts: 'その他',
    accessorySpec: '部品仕様',
    accessoryProfileSize: '対応フレーム規格',
    availableForSeries: '部品名をクリックすると対応型番（2020 / 3030 など）が展開されます。型番を選んで追加してください。カラー部品はカラー価格で計算されます。',
    bracketSize: 'ブラケット辺長 (mm)',
    connectorLength: 'コネクタ長さ (mm)',
    screwOrderSpec: '発注仕様',
    screwRenderLengthHint: '3Dボルトは発注仕様と同じカタログ長さを使用し、3030ボタンボルトセットにはばね金具も含まれます。',
    oneHoleFaceHint: '隠しコネクタは各取付面に締結穴を1つだけ使用します。',
    connectionPlacementHint: 'ワンクリック取付で最寄りの対応接続点にスナップし、位置をロックします。手動調整前にロックを解除してください。',
    addDemo: '作業台サンプルを作成',
    move: '移動',
    drillMode: 'クリック穴あけ',
    drillModeHint: '穴タイプを先に選択し、形材面をクリックすると面・溝・両端距離を自動判定します。穴あけ中は移動ハンドルと長さハンドルを一時的に非表示にし、狙う位置を遮らないようにします（終了後に復帰）。',
    drillSetup: '穴タイプを選択',
    startDrilling: '確認して穴あけ開始',
    rotate: '形材の方向',
    save: '設計JSON保存',
    load: 'ローカルJSON読込',
    export: '生産JSON',
    jsonFiles: 'JSON',
    maycadImport: 'MayCAD読込',
    maycadImporting: 'MayCADファイルを解析中…',
    maycadLoaded: 'MayCADモデルを読み込みました。編集できます',
    maycadImportFailed: 'MayCADの読み込みに失敗しました',
    jsonImportFailed: 'JSONの読み込みに失敗しました',
    jsonImportUnsupported: '未対応のJSON形式です。デザイナー出力JSONまたはシステム注文出力JSONを選択してください。',
    sketchupImportReceiving: 'SketchUp から設計を受信しています',
    sketchupImportLoaded: 'SketchUp の設計を直接読み込みました',
    sketchupImportFailed: 'SketchUp の直接読み込みに失敗しました。「JSON → JSON読込」を使用してください',
    sketchupImportInvalid: 'SketchUp の直接読み込みパラメータが無効です',
    maycadSceneOnly: 'MayCADから書き出した.sceneファイルを選択してください。PDF・画像・その他の形式は現在対応していません。',
    maycadImportScope: '現在読み込めるのはアルミ形材と穴あけ記録のみです。金具・ねじなどの部品読込は開発中です。',
    maycadProfileReviewTitle: '未検証の形材型番を確認してください',
    maycadProfileReviewPrompt: '以下のMayCAD形材には検証済みの完全一致がありません。断面寸法からの候補を確認し、各型番を選択してください。',
    maycadProfileSource: 'MayCAD形材',
    maycadSuggestedModel: '萌开了の確定型番',
    maycadCrossSection: '断面',
    maycadProfileQuantity: '数量',
    maycadConfirmProfiles: '型番を確定',
    maycadProfileReviewApplied: '未検証形材の型番を確定しました',
    maycadTappingTitle: 'MayCADにはタップ加工情報がありません',
    jsonTappingTitle: '読み込んだ形材のタップ加工',
    jsonTappingPrompt: '今回のJSONで読み込んだ全形材の両端にタップ加工を設定しますか？ファイルの既存設定を保持し、後から個別に変更することもできます。',
    jsonKeepTapping: '既存のタップ設定を保持',
    jsonTappingSkipped: 'JSONの既存タップ設定を保持しました',
    jsonTappingScope: '今回読み込んだ形材のみが対象です。既存の形材や他の穴加工は変更されません。',
    maycadTappingPrompt: 'MayCADにはタップ加工の設定がないため、加工する端面を判別できません。読み込んだ全形材の両端に一括でタップ加工を設定しますか？',
    maycadKeepNoTapping: 'タップ加工なしのまま',
    maycadTapAllBothEnds: '全形材の両端をタップ加工',
    maycadTappingApplied: '読み込んだ全形材の両端にタップ加工を設定しました',
    maycadTappingSkipped: 'タップ加工なしで保持しました。後から個別に変更できます',
    addCart: 'カートに追加',
    sampleCartUnavailable: '試作品は現在カートに追加できません',
    total: '見積金額',
    estimateProvince: '配送先の省（送料の目安）',
    estimateNoProvince: '送料を試算しない',
    estimateWeight: '計量重量',
    estimateFee: '送料の目安',
    estimateLanded: '届くまでの合計（目安）',
    estimateHint: '選んだ省の最安配送方法で試算しています。注文時に住所を入力すると同じ規則で計算されるため金額は一致します（ネジ・ラベルなどのオプション費用は含みません）。',
    length: '長さ (mm)',
    width: '幅 (mm)',
    height: '高さ (mm)',
    thickness: '厚さ (mm)',
    quantity: '数量',
    model: '型番',
    color: '色',
    position: '位置 (mm)',
    rotation: '回転 (°)',
    drilling: '穴あけ加工',
    holePosition: '穴位置 (mm)',
    side: '面',
    groove: '溝',
    holeType: '穴タイプ',
    addHole: '穴を追加',
    confirmHole: '穴位置を確定',
    tapping: '端面タップ',
    left: '左端',
    right: '右端',
    noTapping: 'タップなし',
    leftEndTapping: '左端のみ',
    rightEndTapping: '右端のみ',
    bothEndTapping: '両端',
    tapPortsPerEnd: '片端のタップ穴数',
    oxidized: 'シルバーアルマイト',
    electrophoretic: '電着塗装',
    powder: '粉体塗装',
    through: '貫通穴',
    countersunk: '皿穴',
    threaded: 'ねじ穴',
    saved: '設計JSONを端末に保存しました',
    loaded: 'ローカルJSONから設計を読み込みました',
    templateLoaded: 'パラメトリック棚を生成しました。加工位置を確認・編集してください',
    rackConnectionCheckPassed: 'キャビネット接続チェックに合格しました',
    rackConnectionCheckFailed: 'キャビネット接続チェックに合格しませんでした',
    lightPanelFitFailed: '選択した板が収まりません。寸法、段数、取付方法を調整してください。',
    cartAdded: 'カートに追加しました',
    designImportConflictTitle: '現在の設計にパーツがあります',
    designImportConflictPrompt: '読み込むパーツを現在の設計に追加しますか、現在の設計を置き換えますか？',
    cartImportConflictTitle: 'カートに商品があります',
    cartImportConflictPrompt: '現在のカートにこの設計を追加しますか、カートをこの設計で置き換えますか？',
    importAppend: '既存内容に追加',
    importReplace: '既存内容を置換',
    importCancelled: '読み込みをキャンセルしました',
    dragHint: '左ドラッグで視点回転、右ドラッグで上下左右へ平行移動、ホイールで前後ズームします。パーツ選択後は軸矢印を左ドラッグして移動します。黒い長さ変更矢印は形材を選択した場合だけ表示され、短い右クリックで操作メニューを開きます。Shift+色軸ドラッグで複製しながら移動、Shift+空白部ドラッグで範囲選択できます。',
    delete: '削除',
    duplicate: '複製',
    backToProject: 'プロジェクトへ戻る',
    projectSummary: 'プロジェクト構成',
    noParts: 'パーツがまだありません',
    remark: '備考',
    remarkPlaceholder: '加工、取付、識別用の備考を追加…',
    rotateX: '赤軸まわり 90°',
    rotateY: '緑軸まわり 90°',
    rotateZ: '青軸まわり 90°',
    rotateStandard: '対応する色の矢印方向へ見て、クリックするたびに時計回りへ90°回転します。4回で360°となり元の姿勢に戻ります。形材が同じ色の軸に沿う場合は自転となり、溝面やカバー面を切り替えられます。',
    rotationStatus: '現在角度',
    sceneRotation: 'シーン内で回転',
    sceneContextHint: '左ドラッグ：視点回転 · 右ドラッグ：上下左右へ平行移動 · ホイール：前後ズーム。選択後は6方向矢印を左ドラッグして移動し、短い右クリックで回転または削除できます。',
    sceneOrbitControl: '左ドラッグ · 視点回転',
    scenePanControl: '右ドラッグ · 平行移動',
    sceneZoomControl: 'ホイール · ズーム',
    scenePartControl: '選択後：色軸で移動、Shift+軸ドラッグで複製、Shift+空白部ドラッグで範囲選択',
    interferenceWarning: '形材が干渉し、赤色で表示されています。警告が消えるまで移動または回転を続けられます。',
    interference: '干渉',
    snapEnd: 'スナップ：端点接続',
    snapSide: 'スナップ：交差接続',
    snapOffset: 'スナップ：端揃え',
    snapClearance: '有効内寸',
    snapLeftSpace: '左側余白',
    snapRightSpace: '右側余白',
    snapMode: 'スナップ位置',
    snapAuto: '自動',
    alignStart: '前位置',
    alignCenter: '同一線',
    alignEnd: '後位置',
    connectedTo: '接続先',
    frameAll: '全体表示',
    resetView: 'ビューをリセット',
    transparentProfiles: '形材を半透明',
    machiningMarks: '加工マーク',
    machiningLegend: '加工記号',
    multiSelected: '一括選択',
    selectAllProfiles: '形材を全選択',
    selectAllAccessories: '部品を全選択',
    selectAllScrews: 'ねじを全選択',
    chooseAccessorySpec: '規格別に部品を選択',
    exceptScrews: 'ねじ以外の部品',
    selectedAccessories: '選択中の部品',
    structuralScrews: '構造用ねじ',
    commonProcesses: 'すべての選択部品に共通する処理のみ表示します。',
    shiftHint: 'Shift+クリックで選択を追加・解除。空白部からShift+ドラッグで範囲選択。選択中心の色軸ドラッグで一括移動、Shift+ドラッグで一括複製・移動、Ctrl/Cmd+Dでも一括複製できます。',
    newProfileLength: '形材規格と長さを選択',
    addProfile: '形材を追加',
    freeDrawProfile: '自由描画',
    selectProfileModel: '形材型式を選択',
    freeDrawSelectProfile: '先に形材を選択してください',
    freeDrawHint: '短い形材がポインタに追従します。既存形材の端面・側面・交点を左クリックし、ポインタを動かして X / Y / Z 軸を切り替え、もう一度左クリックします。端点に正確に吸着し、重なる方向は除外されます。',
    freeDrawOverlap: 'この方向は既存の形材と重なります。ポインタを動かして別の軸を選択してください。',
    restoreCursor: 'マウスに戻す (Esc)',
    cancel: 'キャンセル',
    apply: '適用',
    understood: '確認',
    moveDistance: '移動距離',
    currentLength: '現在の長さ',
    profileLengthInvalid: '形材の長さは 21〜3150mm の範囲で入力し、修正後に確定してください',
    sceneLength: '長さ',
    connectionReady: '接続位置合わせ済み',
    language: '言語',
    undo: '元に戻す',
    redo: 'やり直す',
    saveDesign: '設計を保存',
    saveShort: '保存',
    clearDesign: '設計をクリア',
    clearShort: 'クリア',
    clearTitle: '現在の設計をクリアしますか？',
    clearMessage: 'すべての部品（{count}個）とこの端末の現在の下書きを削除します。カートの内容は変わりません。\nページを離れたり再読み込みしたりする前なら「元に戻す」で復元できます。',
    clearAction: 'クリアする',
    cleared: '設計をクリアしました。「元に戻す」で復元できます。',
    clearFailed: '下書きを削除できなかったため、設計を保持しました。ブラウザの保存設定を確認して再試行してください。',
    partsCount: '個のパーツ',
    threadLabel: 'ねじ規格',
    renderUnavailable: 'この端末で 3D レンダリングを開始できません。WebGL を有効にするか、新しいブラウザをお試しください。',
    accessorySnap: '金具スナップ',
    oneClickInstall: '接続点へワンクリック取付',
    accessorySnapped: '金具をスナップしてロックしました',
    noCompatibleJoint: '対応する同規格の形材接続点が見つかりません',
    accessoryPlacementHint: '紫色の位置に取付できます。カーソルを合わせて確認し、左クリックで確定します。Escで通常のマウスに戻ります。',
    accessoryPlacementInvalid: '現在の位置にはこの金具を取り付けできません',
    accessoryPlacementSuccess: '金具を追加しました。取付済み位置の紫色表示は消えます',
    accessoryChooseFace: '取付面を選択',
    accessoryFace: '取付面',
    accessoryFaceHint: 'ホバーでプレビュー。面を選択してから取り付けを確定します。',
    accessoryInstallFace: 'この面に取り付け',
    accessoryCloseFaces: '取付面の選択を閉じる',
    replaceAccessory: '金具を手動交換',
    lockLocation: '位置をロック',
    unlockLocation: '位置ロック解除',
    lockedLocation: '位置ロック中',
    attachedTo: '取付先形材',
    releaseTitle: '製造リリース確認',
    releaseIntro: 'この設計は発注できますが、以下は実物での確認が必要です。各項目を確認してから続行してください。',
    releaseBlockedTitle: 'まだ発注できません',
    releaseBlockedIntro: 'モデル自体に先に修正すべき問題があります：',
    releaseAckLabel: '上記の未確認項目を理解し、この内容での発注・書き出しに同意します',
    releaseConfirm: '確認して続行',
    releaseCancel: '戻って修正',
    releaseReviewAction: '未確認項目を表示',
    releaseAcknowledged: '未確認項目を確認済み',
    releaseFastenersTitle: '締結部品（仕様確定済み）',
    releaseFastenersNote: '数量と単価は番号付き付属品カタログによります。実物での締付トルクと工具進入は要確認です。',
    fastenerPrice: '締結部品小計',
    attachedParts: '接続部品',
  },
};

const makeId = () => `diy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const cloneItems = (items: DIYSceneItem[]): DIYSceneItem[] => items.map(({ sourceMesh, ...item }) => ({
  ...JSON.parse(JSON.stringify(item)), ...(sourceMesh ? { sourceMesh } : {}),
}));

const isStoolItem = (item: DIYSceneItem) => item.id.startsWith('parametric-stool-')
  || (item.attachedProfileIds || []).some(id => id.startsWith('parametric-stool-'))
  || Boolean(item.linkedProfileId?.startsWith('parametric-stool-'));

export const synchronizeDesignerSceneItems = (source: DIYSceneItem[]): DIYSceneItem[] => {
  const mode = source.find(i => i.kind === 'profile' && i.endCapMode)?.endCapMode
    ?? (source.some(i => i.kind === 'end_cap' && i.autoEndCap) ? 'inside' : undefined);
  const frame = mode ? nominalRack(source) : source;
  const clearance = syncWardrobeDoorClearance(normalizeManufacturingMeasurements(syncAutoShelves(frame) as DIYSceneItem[]));
  const normalized = clearance.items;
  const stool = normalized.filter(isStoolItem);
  let ordinary: DIYSceneItem[] = normalized.filter(item => !isStoolItem(item));
  const changed3030 = new Set([...clearance.changedFrontIds].filter(id => normalized.some(item => item.id === id && item.variantId?.startsWith('3030'))));
  if (changed3030.size) {
    ordinary = ordinary.filter(item => !(item.autoGenerated && ['connector', 'hidden_connector'].includes(item.kind) && item.attachedProfileIds?.some(id => changed3030.has(id))));
    ordinary = withDisplayRackConnectionSystem(ordinary, changed3030);
  }
  const synchronized = new Map([
    ...syncLinkedScrews(syncAttachedAccessories(ordinary)),
    ...synchronizeStoolScene(stool),
  ].map(item => [item.id, item]));
  const originalIds = new Set(normalized.map(item => item.id));
  const assembly = [
    ...normalized.flatMap(item => synchronized.has(item.id) ? [synchronized.get(item.id) as DIYSceneItem] : []),
    ...[...synchronized.values()].filter(item => !originalIds.has(item.id)),
  ].map(withCurrentScrewPrice);
  return mode ? assembleRackCaps(assembly, source, mode) : assembly;
};

/**
 * What still has to be true of a source-model part once the catalogue has named
 * it. This is a physical check, so it is stated, not enforced.
 */
const SOURCE_MESH_REVIEW_NOTE = '源模型部件已关联编号配件：加工公差、紧固件规格与安装工艺仍待实物确认。';
/**
 * The same kind of statement for the 凳子 — true of a perfectly correct model.
 */
const STOOL_REVIEW_NOTE = '复古边几凳的板件固定、脚轮接口、层间紧固和承载待实物核对；框架检查不代表整凳制造放行。';

/**
 * The release state of a design, split into two different kinds of "not yet".
 *
 * `blocking` is a computed assembly failure. Missing catalog prices are
 * advisory and require explicit acknowledgement before ordering.
 *
 * `advisories` are the known-unverified statements (physical fastening, load,
 * installation order). They are true of every design of that kind and no
 * software check can settle them, so they do not stop an order by themselves —
 * they have to be read and accepted first, and they are written into the order
 * and the factory sheet.
 *
 * `valid` therefore means "no computed failure remains", not "fully verified".
 */
export interface DesignerManufacturingRelease {
  applies: boolean;
  valid: boolean;
  scopes: string[];
  blocking: string[];
  advisories: string[];
  /** `blocking` then `advisories`, for callers that want one list. */
  issues: string[];
}

function hasUnsupported2047Door(items: DIYSceneItem[]) {
  const insets = items.filter(i => i.kind === 'cabinet_door' && i.doorOverlay === 'inset');
  if (!insets.length) return false;
  const profiles = new Set(items.filter(i => i.kind === 'profile' && i.variantId === '2047').map(i => i.id));
  return insets.some(door => door.attachedProfileIds?.some(id => profiles.has(id)));
}

export const inspectDesignerManufacturingPrecheck = (items: DIYSceneItem[]): DesignerManufacturingRelease => {
  const scopes: string[] = [];
  const blocking: string[] = [];
  const advisories: string[] = [];
  if (hasUnsupported2047Door(items)) {
    scopes.push('cabinet_door');
    blocking.push(TEXT.cn.door2047InsetUnsupported);
  }
  const sourceItems = items.filter(hasImportedSourceMesh);
  if (sourceItems.length) {
    scopes.push('source_mesh_draft');
    // Missing catalog identity/pricing requires acknowledgement, not an order hold.
    const unidentified = sourceItems.filter((item) => getImportedComponentPrice(item).status !== 'confirmed');
    if (unidentified.length) {
      advisories.push(`${unidentified.length}个源模型部件未关联编号配件、价格待确认：${unidentified
        .slice(0, 3).map((item) => item.name || item.id).join('、')}${unidentified.length > 3 ? ' 等' : ''}；`
        + '这些部件暂按 ¥0 计入购物车和订单，生产 PDF 保留部件信息；请确认知悉价格待核实后继续。');
    }
    advisories.push(SOURCE_MESH_REVIEW_NOTE);
  }
  if (items.some(isStoolItem)) {
    scopes.push('parametric_stool_draft');
    const review = reviewStoolAssembly(items);
    blocking.push(...review.blockingIssues);
    advisories.push(...review.advisoryNotes, STOOL_REVIEW_NOTE);
  }
  const uniqueAdvisories = [...new Set(advisories)];
  return {
    applies: scopes.length > 0,
    valid: blocking.length === 0,
    scopes,
    blocking,
    advisories: uniqueAdvisories,
    issues: [...blocking, ...uniqueAdvisories],
  };
};

/**
 * What a release-bearing action should do, as a pure function.
 *
 * `blocked` — a computed failure exists; nothing the customer accepts can fix it.
 * `acknowledge` — a statement has to be read and accepted first.
 * `proceed` — either there is no release question, or the exact statements on
 *   screen have already been accepted (and the acceptance is returned so the
 *   order and the factory sheet can carry it).
 *
 * Kept out of the component so the shell and the regressions read one rule.
 */
export type DesignerReleaseGate =
  | { action: 'proceed'; acknowledgement?: ManufacturingAcknowledgement }
  | { action: 'blocked' }
  | { action: 'acknowledge' };

export const decideDesignerReleaseGate = (
  release: DesignerManufacturingRelease,
  accepted: ManufacturingAcknowledgement | null,
): DesignerReleaseGate => {
  if (release.applies && release.blocking.length) return { action: 'blocked' };
  if (!release.applies || !release.advisories.length) return { action: 'proceed' };
  if (accepted && release.advisories.every((note) => accepted.advisories.includes(note))) {
    return { action: 'proceed', acknowledgement: accepted };
  }
  return { action: 'acknowledge' };
};

function getCasterUnitPrice(item: Pick<DIYSceneItem, 'accessoryThreadSize' | 'hasBrake' | 'wheelGrade'>) {
  return resolveCasterUnitPrice(item);
}

/** One place to read every imported source component through the pricing rules. */
const getImportedComponentPrice = (item: DIYSceneItem, membershipLevel?: unknown): ImportedComponentPrice => isNo3ShelfBracket(item) ? no3ShelfBracketPrice(item, membershipLevel) : resolveImportedComponentPrice({
  semanticType: item.sourceMesh?.source.semanticType,
  componentName: item.sourceMesh?.source.componentName || item.name,
  catalogItemId: item.partCatalogRef?.catalogItemId,
  sourceRecordId: item.partCatalogRef?.sourceRecordId,
  lengthMm: item.length,
  boundsMm: item.sourceMesh?.boundsMm,
  wheelGrade: item.wheelGrade,
  accessoryThreadSize: item.accessoryThreadSize,
  hasBrake: item.hasBrake,
  quantity: item.quantity,
  membershipLevel,
});

// Linked No.3 supports already supply their hardware through the accessory kit.
// The estimate, cart, factory projection and reference export must all exclude it here.
export function extraStoolSupportFasteners(items: readonly DIYSceneItem[], membershipLevel?: unknown) {
  return materializeStoolSupportFasteners(
    items.filter(item => item.kind !== 'imported_component' || getImportedComponentPrice(item, membershipLevel).linkedAccessory?.defId !== '3'),
    membershipLevel,
  );
}

function getEndCapConfirmedProfileSize(
  item: Pick<DIYSceneItem, 'variantId' | 'accessoryProfileSize'>,
): '2020' | '3030' | null {
  if (item.variantId?.startsWith('2020')) return '2020';
  if (item.variantId?.startsWith('3030')) return '3030';
  if (!item.variantId && hasConfirmedEndCapPrice(item.accessoryProfileSize)) return item.accessoryProfileSize;
  return null;
}

function getEndCapUnitPrice(
  item: Pick<DIYSceneItem, 'variantId' | 'accessoryProfileSize' | 'colorId' | 'quantity'>,
  membershipLevel?: unknown,
) {
  const confirmedProfileSize = getEndCapConfirmedProfileSize(item);
  const confirmedPrice = getConfirmedEndCapUnitPrice(confirmedProfileSize || undefined, item.quantity, membershipLevel);
  if (confirmedPrice !== null) return confirmedPrice;
  return item.colorId === 'natural'
    ? END_CAP_FALLBACK_ESTIMATED_PRICE.natural
    : END_CAP_FALLBACK_ESTIMATED_PRICE.colored;
}

/**
 * Colour patch for the selected part. Profiles and panels only need the color
 * id swapped; shelf supports and end caps also reprice because their unit price
 * depends on the 本色 / 彩色 tier.
 */
const buildSelectedColorPatch = (
  selected: DIYSceneItem,
  colorId: string,
): Partial<DIYSceneItem> => {
  const shelfSupportFinish = colorId === 'natural'
    ? 'oxidized' as const
    : (selected.finish === 'powder' ? 'powder' as const : 'electrophoretic' as const);
  return {
    colorId,
    ...(selected.kind === 'shelf_support' && !isFixedRackHardware(selected) ? {
      finish: shelfSupportFinish,
      // 层板托（board_12mm/board_18mm）按套定价，上色只改 finish，不按米重算价；
      // 其他线性层板托按长度/米重更新单价。
      ...(isBoardShelfSupport(selected) ? {} : {
        accessoryPrice: getShelfSupportUnitPrice(selected.thickness || 0, shelfSupportFinish),
      }),
    } : {}),
    ...(selected.kind === 'end_cap' ? {
      accessoryPrice: getEndCapUnitPrice({
        variantId: selected.variantId,
        accessoryProfileSize: selected.accessoryProfileSize,
        colorId,
        quantity: selected.quantity,
      }),
    } : {}),
  };
};

/** Hardware parts only exist in 本色 or 彩色; panels keep the full palette. */
const usesAccessoryColorMode = (kind: DIYItemKind) => isConnectionAccessoryKind(kind) || kind === 'end_cap';

/** Representative coloured finish used when 彩色 is switched on. */
const DEFAULT_COLORED_ACCESSORY_COLOR_ID = 'silver';

const getDoorHingePositions = (heightMm: number) => {
  const height = Math.max(0, Math.min(3000, Number(heightMm) || 0));
  if (height <= 0) return [] as number[];
  if (height <= 1500) return [100, height - 100];
  if (height <= 2000) return [100, height / 2, height - 100];
  if (height <= 2500) {
    const step = (height - 200) / 3;
    return [100, 100 + step, 100 + step * 2, height - 100];
  }
  return [100, (height - 200) * 0.25 + 100, height / 2, (height - 200) * 0.75 + 100, height - 100];
};

const duplicateSceneItem = (item: DIYSceneItem): DIYSceneItem => {
  const duplicate = cloneItems([item])[0];
  return {
    ...duplicate,
    id: isStoolItem(item) ? `parametric-stool-${makeId()}` : makeId(),
    holes: duplicate.kind === 'profile'
      ? (duplicate.holes || []).map((hole) => ({ ...hole, id: makeId(), jointKey: undefined, drillTapLink: undefined }))
      : duplicate.holes,
    lockedPosition: false,
    attachedProfileIds: undefined,
    attachmentKey: undefined,
    panelFitError: undefined,
    ...(duplicate.kind === 'screw'
      ? { autoGenerated: false, linkedProfileId: undefined, linkedHoleId: undefined }
      : {}),
  };
};

/**
 * Appending the same saved design more than once must not reuse scene, hole,
 * or relationship IDs. Re-key the incoming assembly as one connected batch so
 * accessories and generated screws continue to point at the newly imported
 * profiles rather than the profiles that were already on the canvas.
 */

const isBoardShelfSupport = (item: Pick<DIYSceneItem, 'kind' | 'shelfSupportType'>) => (
  item.kind === 'shelf_support' && ['board_12mm', 'board_18mm'].includes(item.shelfSupportType || '')
);
const isLinearShelfSupport = (item: Pick<DIYSceneItem, 'kind' | 'shelfSupportType'>) => (
  item.kind === 'shelf_support' && (!item.shelfSupportType || item.shelfSupportType === 'linear')
);
const boardShelfSupportPrice = (item: Pick<DIYSceneItem, 'shelfSupportType'>) => item.shelfSupportType === 'board_18mm' ? WARDROBE_18MM_BOARD_SUPPORT_PRICE : WARDROBE_12MM_BOARD_SUPPORT_PRICE;


const isFixedRackHardware = (item: Pick<DIYSceneItem, 'kind' | 'shelfSupportType'>) => (
  item.kind === 'shelf_support'
  && (
    item.shelfSupportType === 'linear_shaft'
    || item.shelfSupportType === 'shaft_support_sk8'
    || item.shelfSupportType === 'shaft_support_shf8'
    || item.shelfSupportType === 'drawer_slide_pair'
  )
);

const normalizeManufacturingMeasurements = (source: DIYSceneItem[]) => source.map((item) => {
  const profileLengthMm = Math.max(10, Math.round(Number(item.length || 1000)));
  const maximumHolePositionMm = Math.max(5, profileLengthMm - 5);
  const isMarineMaterial = item.kind === 'marine_board'
    || (item.kind === 'cabinet_door' && item.doorMaterial === 'marine');
  return {
    ...item,
    ...(isMarineMaterial ? {
      width: Math.max(1, Math.round(Number(item.width || 1))),
      height: Math.max(1, Math.round(Number(item.height || 1))),
    } : {}),
    holes: item.kind === 'profile'
      ? (item.holes || []).map((hole) => ({
        ...hole,
        positionMm: THREE.MathUtils.clamp(
          hasHoleDimensions(hole) ? Number(hole.positionMm) : Math.round(Number(hole.positionMm || 0)),
          5,
          maximumHolePositionMm,
        ),
      }))
      : item.holes,
  };
});

export const normalizeDesignItems = (source: DIYSceneItem[]): DIYSceneItem[] => normalizeManufacturingMeasurements(source).map((item) => {
  assertSurfaceIdentity(item);
  if (item.kind === 'shelf_support' && item.shelfSupportType === 'board_12mm') {
    item = { ...item, name: '12mm板专用层板托套装', remark: item.remark?.replace('12mm板专用层板托，单价0.7元', '12mm板专用层板托套装，2元/套') };
  }
  if (item.kind === 'shelf_support' && item.shelfSupportType === 'board_18mm') {
    item = { ...item, name: '18mm层板托套装', remark: item.remark?.replace('18mm板专用层板托；每板8只；暂定单价1.7元', '18mm层板托套装；每板8套；2.5元/套') };
  }
  if (item.autoGenerated && item.thickness === 12 && item.remark?.includes('8只专用层板托')) {
    item = { ...item, remark: item.remark.replace('8只专用层板托', '8套12mm板专用层板托套装（每套含1只托及配套螺丝）') };
  }
  if (hasImportedSourceMesh(item)) {
    const { accessoryPrice: _legacySourcePrice, ...sourceItem } = item;
    return { ...sourceItem, catalogItemId: undefined, fastenerCatalogId: undefined,
      partCatalogRef: resolveStoolAccessoryReference(item.sourceMesh), autoGenerated: false, quantity: 1 };
  }
  if (item.kind === 'screw') {
    const nut = findManualNut(item.variantId);
    if (nut) return withCurrentScrewPrice({ ...item, ...manualNutFields(nut), screwHead: undefined, colorId: 'natural' });
    const manual = findManualScrew(item.variantId);
    return withCurrentScrewPrice(manual ? { ...item, ...manualScrewFields(manual) } : item);
  }
  const shelfSupportFinish: ProfileFinish = item.finish
    || (item.colorId === 'natural' ? 'oxidized' : 'powder');
  const connectionDimensions = isConnectionAccessoryKind(item.kind)
    ? (isStoolItem(item) ? getStoolAccessoryDimensions : getAccessoryDimensions)(item.kind, item.accessoryProfileSize || '2020')
    : null;
  return {
    ...item,
    // Connection hardware is catalog geometry. Normalize saved/imported
    // dimensions so legacy No.9 records (including the former 30×30×20
    // default) cannot render a rectangular body for a cubic series part.
    ...(connectionDimensions || {}),
    ...(item.kind === 'profile' ? {
      aPillarMilling: normalizeAPillarMillingConfig(item.variantId || '2020', item.aPillarMilling),
      ...(!item.surfaceProcess && item.aPillarMilling ? { finish: item.colorId === 'natural' ? 'oxidized' as const : 'powder' as const } : {}),
    } : {}),
    ...(item.kind === 'caster' ? {
      height: THREE.MathUtils.clamp(item.height || 80, 65, 110),
      accessoryThreadSize: item.accessoryThreadSize || 'M8',
      hasBrake: Boolean(item.hasBrake),
      colorId: 'black',
      accessoryPrice: getCasterUnitPrice(item),
    } : {}),
    ...(item.kind === 'foot' ? {
      width: 40,
      height: THREE.MathUtils.clamp(item.height || 60, 35, 120),
      thickness: 40,
      accessoryThreadSize: 'M8' as DIYAccessoryThreadSize,
      colorId: 'natural',
      accessoryPrice: FOOT_UNIT_PRICE,
    } : {}),
    ...(item.kind === 'end_cap' ? {
      thickness: Math.max(2, item.thickness || END_CAP_THICKNESS_MM),
      accessoryPrice: getEndCapUnitPrice(item),
    } : {}),
    ...(item.kind === 'cabinet_door' ? {
      width: Math.max(1, Math.floor(item.width || 496)),
      height: Math.max(1, Math.floor(item.height || 1996)),
      doorMaterial: item.doorMaterial || 'aluminum',
      doorOverlay: item.doorOverlay || 'full',
      ...(item.doorOuterOverlay === 'full' || item.doorOuterOverlay === 'half' ? { doorOuterOverlay: item.doorOuterOverlay } : {}),
      doorLeafMode: item.doorLeafMode || (item.attachmentKey?.includes(':DOUBLE:') ? 'double' : 'single'),
      doorPairSide: item.doorPairSide
        || (item.attachmentKey?.includes(':DOUBLE:right') ? 'right' : item.attachmentKey?.includes(':DOUBLE:left') ? 'left' : undefined),
      openingSide: item.doorPairSide
        || (item.attachmentKey?.includes(':DOUBLE:right') ? 'right' : item.attachmentKey?.includes(':DOUBLE:left') ? 'left' : undefined)
        || item.openingSide
        || 'left',
      thickness: item.doorMaterial === 'marine'
        ? (item.thickness || 18)
        : CABINET_DOOR_DEPTH_MM,
      quantity: item.originalCartItem && !item.attachmentKey ? Math.max(1, item.quantity || 1) : 1,
    } : {}),
    ...(item.kind === 'shelf_support' ? {
      shelfSupportType: item.shelfSupportType || 'linear',
      finish: shelfSupportFinish,
      accessoryPrice: isBoardShelfSupport(item)
        ? boardShelfSupportPrice(item)
        : isFixedRackHardware(item)
          ? Number(item.accessoryPrice || 0)
          : getShelfSupportUnitPrice(item.thickness || 0, shelfSupportFinish),
    } : {}),
    holes: item.kind === 'profile'
      ? (item.holes || []).map((hole) => ({
        ...hole,
        physicalGrooveIndex: getHolePhysicalGrooveIndex(hole, item.variantId),
      }))
      : item.holes,
  };
});

const sceneTappingPorts = (item: DIYSceneItem, side: 'left' | 'right'): boolean[] => {
  const enabled = side === 'left' ? item.tappingLeft : item.tappingRight;
  const original = item.originalCartItem?.config?.tapping?.[side];
  const count = getProfileTapPortCount(item.variantId);
  return Array.isArray(original) && original.length === count && original.some(Boolean) === Boolean(enabled)
    ? original.map(Boolean) : Array(count).fill(Boolean(enabled));
};

export const buildProductionData = (items: DIYSceneItem[], language: Language) => {
  const normalizedItems = normalizeDesignItems(items).filter(
    (item) => !item.catalogPreviewOnly || Boolean(originalCartRowForSceneItem(item)),
  );
  const parts = normalizedItems.map((item, index) => ({
    line: index + 1,
    id: item.id,
    type: item.catalogPreviewOnly ? 'imported_component' as const : item.kind,
    originalCartItem: item.originalCartItem,
    model: item.variantId || item.name,
    aPillarMilling: item.aPillarMilling,
    lengthMm: item.catalogPreviewOnly ? undefined : item.length,
    widthMm: item.catalogPreviewOnly ? undefined : item.width,
    heightMm: item.catalogPreviewOnly ? undefined : item.height,
    thicknessMm: item.catalogPreviewOnly ? undefined : item.thickness,
    ...(item.boardCutouts ? { boardCutouts: item.boardCutouts } : {}),
    finish: item.finish,
    surfaceProcess: item.surfaceProcess,
    surfaceProcessName: item.surfaceProcessName, surfaceCutEnd: item.surfaceCutEnd, anodizedFinish: item.anodizedFinish,
    colorNames: item.colorNames, colorHex: item.colorHex, colorImageUrl: item.colorImageUrl,
    shelfSupportType: item.shelfSupportType,
    fixedReferenceId: item.fixedReferenceId,
    shaftDiameterMm: item.shaftDiameterMm,
    ...(item.kind !== 'screw' && item.accessoryPrice !== undefined ? { accessoryPrice: item.accessoryPrice } : {}),
    partCatalogRef: item.partCatalogRef,
    designDraftMarkers: item.sourceMesh ? ['sourceMesh'] : [],
    ...(item.sourceMesh ? { sourceGeometry: { ...item.sourceMesh.source, reviewStatus: 'source_geometry_only' as const } } : {}),
    wardrobeDoorClearance: item.wardrobeDoorClearance,
    wardrobeFrontSetbackMm: item.wardrobeFrontSetbackMm,
    installationKit: item.installationKit,
    ...(item.kitCustomization ? { kitCustomization: item.kitCustomization } : {}),
    // Keep packing specifications in the production projection. Pricing belongs to the quote and cart.
    installationKitLines: getDesignerKitLines(item, language).map(
      ({ unitPrice, subtotal, originalUnitPrice, isBulk, ...packing }) => packing,
    ),
    accessoryProfileSize: item.accessoryProfileSize,
    accessoryThreadSize: item.accessoryThreadSize,
    hasBrake: item.hasBrake,
    attachedEnd: item.attachedEnd,
    autoAddedTapping: item.autoAddedTapping,
    ...(item.endCapMode ? { endCapMode: item.endCapMode } : {}),
    ...(item.autoCapTrim?.length ? { autoCapTrim: item.autoCapTrim } : {}),
    ...(item.autoEndCap ? { autoEndCap: true } : {}),
    autoTappedEnds: item.autoTappedEnds,
    doorMaterial: item.doorMaterial,
    doorOverlay: item.doorOverlay,
    ...(item.doorOuterOverlay ? { doorOuterOverlay: item.doorOuterOverlay } : {}),
    doorLeafMode: item.doorLeafMode,
    doorPairSide: item.doorPairSide,
    openingSide: item.openingSide,
    colorId: item.colorId,
    color: getSceneItemColorName(item, language),
    ...pegFields(item, language),
    quantity: item.quantity,
    positionMm: item.position,
    rotationDeg: item.rotation,
    leftTappingPorts: item.kind === 'profile' ? sceneTappingPorts(item, 'left').filter(Boolean).length : 0,
    rightTappingPorts: item.kind === 'profile' ? sceneTappingPorts(item, 'right').filter(Boolean).length : 0,
    screwHead: item.screwHead,
    ...(item.kind === 'screw' ? screwProductionFields(item) : {}),
    linkedProfileId: item.linkedProfileId,
    linkedHoleId: item.linkedHoleId,
    autoGenerated: item.autoGenerated,
    lockedPosition: item.lockedPosition,
    attachedProfileIds: item.attachedProfileIds,
    attachmentKey: item.attachmentKey,
    remark: item.remark || '',
  }));
  const holes = normalizedItems.flatMap((item, index) => {
    if (item.kind !== 'profile') return [];
    const variantId = item.variantId || '2020';
    const length = item.length || 1000;
    return (item.holes || []).map((hole, holeIndex) => {
      const exitSide = getHoleExitSide(hole, variantId);
      const entryCount = getProfileGrooveCount(variantId, hole.side);
      const exitCount = exitSide ? getProfileGrooveCount(variantId, exitSide) : 0;
      const entryDisplay = getHoleDisplayGrooveIndex(hole, hole.side, variantId);
      const exitDisplay = exitSide ? getHoleDisplayGrooveIndex(hole, exitSide, variantId) : 0;
      // Manual bores need not carry a fastener override. Once paired, export
      // the same purchasing spec as the linked screw, including reused holes.
      const jointHead = hole.drillTapLink && hole.jointKey ? screwHeadForHole(hole) : null;
      const jointSpec = jointHead ? getDiyScrewOrderSpec(variantId, jointHead, hole.fastenerLengthMm || 20) : null;
      return {
        partLine: index + 1,
        partId: item.id,
        model: variantId,
        holeLine: holeIndex + 1,
        holeId: hole.id,
        jointKey: hole.jointKey,
        entryFace: hole.side,
        entryGroove: entryCount >= 2 ? grooveOrdinal(entryDisplay, language) : '-',
        exitFace: exitSide || '-',
        exitGroove: exitCount >= 2 ? grooveOrdinal(exitDisplay, language) : '-',
        physicalGrooveId: `P${getHolePhysicalGrooveIndex(hole, variantId) + 1}`,
        leftDistanceMm: hole.positionMm,
        rightDistanceMm: Math.max(0, length - hole.positionMm),
        diameterMm: hole.diameterMm,
        offsetMm: hole.offsetMm, depthMm: hole.depthMm, headType: hole.headType,
        headDiameterMm: hole.headDiameterMm, headDepthMm: hole.headDepthMm,
        suppressAutoFastener: hole.suppressAutoFastener,
        holeType: hole.type,
        threadSize: hole.threadSize || jointSpec?.threadSize || '',
        fastenerHead: hole.fastenerHead ?? jointHead ?? undefined,
        fastenerSeat: hole.fastenerSeat,
        fastenerLengthMm: hole.fastenerLengthMm ?? jointSpec?.lengthMm,
        fastenerDirection: hole.fastenerDirection,
        verification: describeHolePassage(hole, variantId, language),
      };
    });
  });
  return {
    // A derived line carries the same documented key set as an item line, but
    // the item projection's type is inferred from its own literal, so the cast
    // is about that inference rather than about a different shape. Readers that
    // want the extra purchasing keys widen the type themselves — see
    // `MaterialListInput` in `utils/materialList.ts`.
    parts: [...parts, ...stoolSupportFastenerParts(parts.length, items, language)] as unknown as typeof parts,
    holes,
  };
};

/**
 * One derived purchasing line of the 凳子's owner-confirmed tier fastener set.
 * Only the keys the factory list reads are declared here.
 */
export interface StoolSupportFastenerPart {
  line: number;
  id: string;
  type: 'screw';
  model: string;
  quantity: number;
  colorId: string;
  color: string;
  partCatalogRef: { catalogItemId: string; sourceRecordId: string };
  designDraftMarkers: string[];
  screwOrderThreadSize: string;
  screwOrderLengthMm: number;
  positionMm: number[];
  rotationDeg: number[];
  leftTappingPorts: number;
  rightTappingPorts: number;
  autoGenerated: boolean;
  remark: string;
}

/**
 * The 凳子's owner-confirmed tier fasteners as factory-document parts.
 *
 * They are deliberately *not* scene geometry: the designer's screw identity
 * allows one order specification per (series, head), and the 32 sets are not
 * positioned bodies — modelling them would collide with the 28 internal-slot
 * M8×45 screws the scene already generates. They are still real purchased
 * parts, so the factory projection has to name them.
 *
 * No price is attached. The factory document is price-free by contract; the
 * money lives on the cart line and on the designer's own estimate.
 */
const stoolSupportFastenerParts = (
  offset: number,
  items: DIYSceneItem[],
  language: Language,
): StoolSupportFastenerPart[] => {
  const fasteners = extraStoolSupportFasteners(items);
  return fasteners.lines.map((line, index) => ({
    line: offset + index + 1,
    id: `stool-support-fastener-${line.catalogItemId}`,
    type: 'screw',
    model: line.label,
    quantity: line.quantity,
    colorId: 'natural',
    color: language === 'cn' ? '本色' : 'natural',
    partCatalogRef: { catalogItemId: line.catalogItemId, sourceRecordId: line.catalogItemId },
    designDraftMarkers: [],
    screwOrderThreadSize: STOOL_SUPPORT_FASTENER_SPEC.threadSize,
    screwOrderLengthMm: STOOL_SUPPORT_FASTENER_SPEC.lengthMm,
    positionMm: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    leftTappingPorts: 0,
    rightTappingPorts: 0,
    autoGenerated: true,
    remark: '',
  }));
};

/**
 * The same owner-confirmed fasteners as priced accessory cart lines.
 *
 * They are ordinary profile-accessory lines, so the cart total, the order and
 * the accessory list all read the one catalogue row. The acknowledgement the
 * customer accepted travels with the line, which is what puts those statements
 * on the order rather than only on the customer's screen.
 */
const stoolSupportFastenerCartItems = (
  fasteners: StoolSupportFasteners,
  accessoryProduct: Product,
  language: Language,
  designSource: DesignSourceInfo,
  acknowledgement?: ManufacturingAcknowledgement,
): CartItem[] => fasteners.lines.flatMap((line) => {
  const quantity = Math.max(1, Math.round(line.quantity));
  if (!(line.subtotal > 0)) return [];
  return [{
    id: makeId(),
    product: accessoryProduct,
    quantity,
    totalPrice: line.subtotal,
    config: {
      type: 'profile_accessory',
      profileSize: '3030',
      colorMode: 'natural',
      colorId: 'natural',
      colorName: getDesignerColorName('natural', language, 'screw'),
      quantities: { [line.catalogItemId]: quantity },
      totalQuantity: quantity,
      unitTotal: line.subtotal,
      lines: [{
        id: line.catalogItemId,
        code: 10,
        name: line.label,
        imageKey: line.catalogItemId,
        quantity,
        unitPrice: line.unitPrice,
        subtotal: line.subtotal,
        isBulk: line.bulkApplied,
      }],
      colorModeFixed: 'natural',
      designSource,
      ...(acknowledgement ? {
        manufacturingAcknowledgement: {
          advisories: acknowledgement.advisories,
          acknowledgedAt: acknowledgement.acknowledgedAt,
        },
      } : {}),
    },
  }];
});

/**
 * The cart line id of a source part the catalogue cannot name.
 *
 * A source part has no catalogue row to quote back, so it used to be identified
 * by its scene id — which made every *placement* its own line. The 凳子 places
 * eight identical SHF12A supports and four identical D12 shafts, and the cart
 * and the factory PDF showed eight and four separate lines for what the factory
 * buys once.
 *
 * The id is therefore built from what the part observably **is**: its label,
 * its envelope size, its price basis and its confirmed unit price. Identical
 * placements collapse; genuinely different parts survive, because a different
 * model carries a different label, a different envelope is a different cut
 * size, and a D12 shaft is priced per millimetre (so a different length is a
 * different unit price).
 */
export const importedSourcePartLineId = (
  item: DIYSceneItem,
  price: ImportedComponentPrice,
  language: Language,
): string => {
  const label = (getItemLabel(item, language) || item.name || item.id).trim().replace(/\s+/g, '_');
  // The physical size has to be part of the identity, because the price alone
  // is not precise enough to keep two real parts apart: a D12 shaft is priced
  // per millimetre and rounds to ¥0.01, and the stool's shafts are allowed
  // fractional lengths, so two shafts 0.1 mm apart would share a unit price and
  // be bought as one. The part's own envelope is its actual cut size, and
  // identical placements share one source mesh, so they still collapse.
  const sizeMm = getLongestEnvelopeAxisMm(item.sourceMesh?.boundsMm);
  return `diy-source-part::${label}::${sizeMm}::${price.basis}::${price.unitPrice}`;
};

/**
 * One placed source part as its own cart line, before grouping.
 *
 * A source-model part is a real purchased part — the running estimate charges
 * it through `getImportedComponentPrice`, so the cart has to carry the same
 * line or the panel and the cart would disagree. A part the owner linked to a
 * numbered accessory is billed and named as that catalogue row; anything else
 * keeps its own source identity at the confirmed per-piece rule. Identical
 * placed parts merge downstream (see `importedSourcePartLineId`).
 *
 * Module-level and pure so a regression can assert the merging identity without
 * standing up the whole designer.
 */
export const buildImportedComponentCartItem = (
  item: DIYSceneItem,
  totalPrice: number,
  product: Product,
  language: Language,
  membershipLevel?: unknown,
): CartItem => {
  const importedPrice = getImportedComponentPrice(item, membershipLevel);
  const coating = isNo3ShelfBracket(item) ? {
    colorId: item.colorId || 'natural', colorName: getSceneItemColorName(item, language),
    anodizedFinish: item.anodizedFinish, ...surfaceSnapshotFields(item),
  } : undefined;
  const linkedAccessory = importedPrice.linkedAccessory;
  const quantity = Math.max(1, Math.round(item.quantity || 1));
  const lineId = linkedAccessory?.key
    || item.partCatalogRef?.catalogItemId
    || importedSourcePartLineId(item, importedPrice, language);
  const kitLines = getDesignerKitLines(item, language, membershipLevel);
  const accessorySubtotal = roundKitMoney(totalPrice - kitLinesTotal(kitLines));
  const config = {
    type: 'profile_accessory',
    installationKit: item.installationKit !== false,
    ...(item.kitCustomization || isNo3ShelfBracket(item) ? {
      kitCustomization: { [lineId]: { ...item.kitCustomization, ...(isNo3ShelfBracket(item) ? { boardCover: true } : {}) } },
    } : {}),
    profileSize: linkedAccessory?.series || item.accessoryProfileSize || '',
    colorMode: coating && coating.colorId !== 'natural' ? 'colored' : 'natural',
    colorId: item.colorId || 'natural',
    colorName: getDesignerColorName(item.colorId || 'natural', language, item.kind),
    ...coating,
    quantities: Object.fromEntries([[lineId, quantity], ...kitLines.map(line => [line.id, line.quantity])]),
    totalQuantity: quantity + kitLines.reduce((sum, line) => sum + line.quantity, 0),
    unitTotal: totalPrice,
    lines: [{
      id: lineId,
      code: linkedAccessory?.code ?? 0,
      ...(coating && { ...coating, catalogKey: linkedAccessory?.key, series: linkedAccessory?.series }),
      name: getItemLabel(item, language),
      imageKey: linkedAccessory ? (linkedAccessory.imageKey || linkedAccessory.defId) : '',
      quantity,
      unitPrice: Number((accessorySubtotal / quantity).toFixed(2)),
      subtotal: accessorySubtotal,
      isBulk: isAccessoryBulkEligible(quantity, membershipLevel),
    }, ...kitLines],
    sourceRecordId: item.partCatalogRef?.sourceRecordId,
    // Only a catalogue-linked part quotes back a numbered accessory.
    catalogItemId: linkedAccessory?.defId,
    importedSourcePart: !linkedAccessory,
    priceBasis: importedPrice.basis,
    priceStatus: importedPrice.status,
    diyPosition: item.position,
    diyRotation: item.rotation,
    remark: item.remark?.trim() || undefined,
  };
  return { id: makeId(), product, quantity, config, totalPrice };
};

/**
 * The customer's acceptance of the design's known-unverified statements. Only
 * the exact advisory texts that were on screen count: a saved design whose
 * advisories have since changed is *not* covered by an older acceptance.
 */
export interface ManufacturingAcknowledgement {
  advisories: string[];
  acknowledgedAt: string;
}

export type ManufacturingReleaseStatus = 'blocked' | 'requires_acknowledgement' | 'acknowledged';

export const buildDesignDocument = (
  items: DIYSceneItem[],
  language: Language,
  provenance: DesignSourceInfo,
  finishedFurniture?: FinishedFurnitureQuote | null,
  options: {
    shareSourceGeometries?: boolean;
    manufacturingAcknowledgement?: ManufacturingAcknowledgement;
  } = {},
) => {
  const normalized = normalizeDesignItems(items);
  // Repeated source components (the 凳子 design places the same support eight
  // times) used to ship one full copy of the triangulation per placement. The
  // shared form keeps each item's own provenance and stores the per-vertex half
  // once per unique geometry, which is where 84% of that file's bytes were.
  const shared = options.shareSourceGeometries ? shareImportedSourceGeometries(normalized) : null;
  const sourceGeometries = shared?.sourceGeometries;
  const manufacturing = inspectDesignerManufacturingPrecheck(items);
  const surfaceBlocking = inspectDesignerSurfaceSelections(items).map(item => item.id + '：' + (designerBoardError(item, items) || '颜色、工艺、截面或长度不符合当前目录，请调整后再生产。'));
  const release = { ...manufacturing, applies: manufacturing.applies || surfaceBlocking.length > 0, blocking: [...manufacturing.blocking, ...surfaceBlocking] };
  const acknowledgement = options.manufacturingAcknowledgement;
  // The production projection is written in the same file that records the
  // release decision, so a released design and its factory sheet can never be
  // separated by an older reader.
  const acknowledged = release.applies && !release.blocking.length && release.advisories.length > 0
    && Boolean(acknowledgement)
    && release.advisories.every((note) => acknowledgement!.advisories.includes(note));
  return {
    format: 'mengkaile-diy' as const,
    schemaVersion: sourceGeometries
      ? SHARED_SOURCE_GEOMETRY_SCHEMA_VERSION
      : INLINE_SOURCE_MESH_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    coordinateUnit: 'mm' as const,
    provenance,
    ...(finishedFurniture ? { finishedFurniture } : {}),
    ...(sourceGeometries ? { sourceGeometries } : {}),
    grooveConvention: {
      sourceOfTruth: 'physicalGrooveIndex',
      canonicalFaces: ['A', 'B'],
      mirroredDrawingFaces: ['C', 'D'],
      example: 'B面第一槽 = 物理P1 = D面第二槽（2040）',
    },
    items: shared ? shared.items : normalized,
    ...(release.applies ? {
      productionRelease: {
        status: (release.blocking.length
          ? 'blocked'
          : acknowledged ? 'acknowledged' : 'requires_acknowledgement') as ManufacturingReleaseStatus,
        ...release,
        ...(acknowledged && acknowledgement
          ? { acknowledgedAdvisories: acknowledgement.advisories, acknowledgedAt: acknowledgement.acknowledgedAt }
          : {}),
      },
      ...(manufacturing.applies ? { stoolAssemblyReview: reviewStoolAssembly(items) } : {}),
    } : {}),
    ...(release.applies && !acknowledged ? {} : { production: buildProductionData(items, language) }),
  };
};

const normalizeFinishedFurnitureQuote = (value: unknown): FinishedFurnitureQuote | null => {
  if (!value || typeof value !== 'object') return null;
  const quote = value as Partial<FinishedFurnitureQuote>;
  if (quote.category !== 'finished_furniture') return null;
  if (!['calligraphy_cabinet', 'wardrobe', 'display_rack_3_0'].includes(String(quote.source))) return null;
  if (!['p7', 'p8', 'p9'].includes(String(quote.productId))) return null;
  if (!['component_total', 'display_rack_3_0'].includes(String(quote.pricingModel))) return null;
  return {
    category: 'finished_furniture',
    source: quote.source as FinishedFurnitureQuote['source'],
    productId: quote.productId as FinishedFurnitureQuote['productId'],
    pricingModel: quote.pricingModel as FinishedFurnitureQuote['pricingModel'],
    ...(Number.isFinite(Number(quote.totalPriceCny)) ? { totalPriceCny: Number(quote.totalPriceCny) } : {}),
    ...(quote.priceBreakdown && typeof quote.priceBreakdown === 'object' ? { priceBreakdown: quote.priceBreakdown } : {}),
    ...(quote.parameters && typeof quote.parameters === 'object' ? { parameters: quote.parameters } : {}),
  };
};

const VALID_PROFILE_SIDES = new Set<ProfileSide>(['A', 'B', 'C', 'D']);
const VALID_HOLE_TYPES = new Set<HoleType>(['through', 'countersunk', 'threaded', 'custom']);
const VALID_THREAD_SIZES = new Set<ThreadSize>(['M3', 'M4', 'M5', 'M6', 'M8']);
const VALID_PROFILE_FINISHES = new Set<ProfileFinish>(['oxidized', 'electrophoretic', 'powder']);

const hasTappingEnabled = (value: unknown) => (
  Array.isArray(value)
    ? value.some(Boolean)
    : Boolean(value)
);

const mapSystemOrderProfileItemsToDesignerItems = (
  sourceItems: any[],
  createProfileItem: (index: number, variantId?: string) => DIYSceneItem,
): DIYSceneItem[] => sourceItems.flatMap((sourceItem: any, index: number) => {
  if (String(sourceItem?.product_type || '').toUpperCase() !== 'PROFILE') return [];
  const config = sourceItem?.config || {};
  assertSurfaceIdentity(config);
  const variantId = String(config.variantId || '2020');
  const base = createProfileItem(index, variantId);
  const length = Math.max(20, Math.round(Number(config.length || base.length || 200)));
  const quantity = Math.max(1, Math.round(Number(sourceItem?.quantity || 1)));
  const finishCandidate = String(config.finish || '').toLowerCase() as ProfileFinish;
  const finish = VALID_PROFILE_FINISHES.has(finishCandidate) ? finishCandidate : undefined;
  const holes: DrillHole[] = (Array.isArray(config.holes) ? config.holes : []).flatMap((rawHole: any) => {
    const holeType = String(rawHole?.type || '').toLowerCase() as HoleType;
    if (!VALID_HOLE_TYPES.has(holeType)) return [];
    const sideCandidate = String(rawHole?.side || 'A').toUpperCase() as ProfileSide;
    const side = VALID_PROFILE_SIDES.has(sideCandidate) ? sideCandidate : 'A';
    const rawPosition = Number(rawHole?.positionMm);
    if (!Number.isFinite(rawPosition)) return [];
    const rawPhysicalGrooveIndex = Number(rawHole?.physicalGrooveIndex ?? rawHole?.grooveIndex ?? 0);
    const physicalGrooveIndex = Number.isFinite(rawPhysicalGrooveIndex) ? Math.max(0, Math.round(rawPhysicalGrooveIndex)) : 0;
    const threadSizeCandidate = String(rawHole?.threadSize || '').toUpperCase() as ThreadSize;
    const threadSize = holeType === 'threaded' && VALID_THREAD_SIZES.has(threadSizeCandidate)
      ? threadSizeCandidate
      : undefined;
    const rawDiameterMm = Number(rawHole?.diameterMm);
    const diameterMm = Number.isFinite(rawDiameterMm) && rawDiameterMm > 0 && rawDiameterMm <= 100
      ? rawDiameterMm
      : undefined;
    return [{
      id: makeId(),
      side,
      type: holeType,
      threadSize,
      diameterMm,
      offsetMm: rawHole.offsetMm, depthMm: rawHole.depthMm, headType: rawHole.headType,
      headDiameterMm: rawHole.headDiameterMm, headDepthMm: rawHole.headDepthMm,
      suppressAutoFastener: rawHole?.suppressAutoFastener === true || holeType === 'custom',
      grooveIndex: physicalGrooveIndex,
      physicalGrooveIndex,
      positionMm: Math.min(length - 5, Math.max(5, hasHoleDimensions(rawHole) ? rawPosition : Math.round(rawPosition))),
    } satisfies DrillHole];
  });

  return [{
    ...base,
    name: variantId,
    variantId,
    length,
    quantity,
    colorId: typeof config.colorId === 'string' && config.colorId.trim() ? config.colorId : base.colorId,
    surfaceProcess: isSurfaceProcess(config.surfaceProcess) ? config.surfaceProcess : undefined,
    surfaceProcessName: config.surfaceProcessName, surfaceCutEnd: config.surfaceCutEnd,
    anodizedFinish: config.anodizedFinish === 'matte' || config.anodizedFinish === 'gloss' ? config.anodizedFinish : undefined,
    colorNames: config.colorNames, colorHex: config.colorHex, colorImageUrl: config.colorImageUrl,
    finish,
    holes,
    aPillarMilling: readAPillarMillingConfig(variantId, config.aPillarMilling),
    tappingLeft: hasTappingEnabled(config?.tapping?.left),
    tappingRight: hasTappingEnabled(config?.tapping?.right),
    remark: typeof config.remark === 'string' ? config.remark : (base.remark || ''),
  } satisfies DIYSceneItem];
});

const scenePurchaseSpec = (item: DIYSceneItem) => JSON.stringify([
  item.kind, item.variantId, item.length, item.width, item.height, item.thickness,
  item.colorId, item.finish, item.surfaceProcess, item.surfaceProcessName, item.surfaceCutEnd, item.anodizedFinish, item.colorNames, item.colorHex, item.colorImageUrl, item.holes, item.tappingLeft, item.tappingRight,
  item.aPillarMilling,
  item.doorMaterial, item.doorOverlay, item.openingSide, item.remark,
  ...(item.boardCutouts ? [item.boardCutouts] : []),
  ...(isDesignerPegboard(item) ? [item.pegHolePattern, item.pegHolePitch, item.pegHoleDiameter] : []),
]);
export const originalCartRowForSceneItem = (item: DIYSceneItem): CartItem | null => {
  const original = item.originalCartItem;
  if (!original || (!item.catalogPreviewOnly && item.originalDesignerSpec !== scenePurchaseSpec(item))) return null;
  const ratio = item.quantity / Math.max(1, original.quantity);
  return { ...original, id: makeId(), quantity: item.quantity,
    config: scaleAccessoryKitConfig(original.config, ratio),
    totalPrice: Number((original.totalPrice * ratio).toFixed(2)),
  };
};

export const restoreCartDesign = (rows: CartItem[], options?: { preview: boolean }) => {
  const seen = new Set<string>();
  const restored: DIYSceneItem[] = [];
  let quote: FinishedFurnitureQuote | null = null;
  let provenance: DesignSourceInfo = createDesignSourceInfo('system_order');
  let projectCount = 0;
  let flatOffset = 0;
  const flatten = (row: CartItem) => {
    const config = row.config || {};
    if (Array.isArray(config.productionItems)) {
      config.productionItems.forEach((part: CartItem) => flatten({ ...part, quantity: part.quantity * row.quantity }));
      return;
    }
    // Native designer pegboards are aluminum IKEA slots. Other P1 configurations
    // retain the original order snapshot, like other catalog-only products.
    const catalogPegboard = row.product.type === ProductType.PEGBOARD && !config.cabinetDoor
      && ((config.boardMaterial && config.boardMaterial !== 'aluminum')
        || (config.pegHolePattern && config.pegHolePattern !== 'ikea'));
    const kind: DIYItemKind | undefined = catalogPegboard ? undefined : config.cabinetDoor ? 'cabinet_door' : ({
      PROFILE: 'profile', ALUMINUM_PLATE: 'plate', PEGBOARD: 'pegboard',
      MARINE_BOARD: 'marine_board', CABINET_DOOR: 'cabinet_door',
    } as Record<string, DIYItemKind>)[row.product.type];
    const dimensions = Array.isArray(config.items) && kind !== 'profile' ? config.items : [config];
    dimensions.forEach((dimension: any) => {
      const spec = { ...config, ...dimension };
      const base = kind === 'profile'
        ? mapSystemOrderProfileItemsToDesignerItems([{ ...row, product_type: 'PROFILE' }], (index, variant) => createItem('profile', index, variant))[0]
        : { ...createItem(kind || 'plate'), ...Object.fromEntries(
          ['width', 'height', 'thickness', 'colorId', 'doorMaterial', 'doorOverlay', 'doorOuterOverlay', 'doorLeafMode', 'openingSide', 'finish', 'surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'anodizedFinish', 'colorNames', 'colorHex', 'colorImageUrl']
            .filter(key => spec[key] !== undefined).map(key => [key, spec[key]])
        ) };
      const splitRow = dimensions.length > 1;
      const originalConfig = { ...(splitRow ? spec : config) };
      if (splitRow) delete originalConfig.items;
      delete originalConfig.designerSnapshot;
      delete originalConfig.designerProjectId;
      const item: DIYSceneItem = {
        ...base, id: makeId(), name: row.product.name.cn,
        ...(kind === 'marine_board' && spec.boardCutouts ? { boardCutouts: spec.boardCutouts } : {}),
        quantity: Math.max(1, row.quantity * (dimension !== config ? Number(dimension.quantity || 1) : 1)),
        originalCartItem: { ...row, config: originalConfig,
          ...(splitRow ? {
            quantity: row.quantity * Number(dimension.quantity || 1),
            totalPrice: row.totalPrice * (Number(dimension.width || 1) * Number(dimension.height || 1) * Number(dimension.quantity || 1))
              / dimensions.reduce((sum: number, part: any) => sum + Number(part.width || 1) * Number(part.height || 1) * Number(part.quantity || 1), 0),
          } : {}),
        },
        catalogPreviewOnly: !kind,
        remark: spec.remark || (!kind ? '目录商品示意：保留原商品规格与价格；通过商品详情修改规格。' : ''),
        rotation: kind === 'profile' ? [0, 0, 0] : [-90, 0, 0],
        position: [0, 40, flatOffset + (kind === 'profile' ? Math.max(...profileSize(base.variantId)) : base.height || 500) / 2],
      };
      flatOffset += (kind === 'profile' ? Math.max(...profileSize(item.variantId)) : item.height || 500) + 100;
      const normalized = normalizeDesignItems([item])[0];
      normalized.originalDesignerSpec = scenePurchaseSpec(normalized);
      restored.push(normalized);
    });
  };
  rows.forEach(row => {
    const config = row.config || {};
    if (!config.designerSnapshot) { flatten(row); return; }
    const key = config.designerProjectId || config.designerSnapshot;
    if (seen.has(key)) return;
    seen.add(key);
    const document = decodeDesignerSnapshot(config.designerSnapshot, options?.preview);
    if (document.format !== 'mengkaile-diy' || !Array.isArray(document.items)) throw new Error('Invalid saved design');
    const expanded = expandImportedSourceGeometries(document.items as DIYSceneItem[], document.sourceGeometries);
    const checked = inspectDesignerImportItems(expanded);
    if (!checked.valid) throw new Error(checked.issues.map(issue => issue.message).join(' '));
    // Remap only when combining projects; a single project's stable IDs survive intact.
    restored.push(...(projectCount ? rekeyImportedDesignItems(expanded) : expanded));
    const source = designSourceFromDocument(document, 'designer_json');
    provenance = projectCount ? mergeDesignSourceInfo(provenance, source) : source;
    projectCount++;
    quote = normalizeFinishedFurnitureQuote(document.finishedFurniture);
  });
  return {
    items: normalizeDesignItems(restored), provenance,
    finishedFurniture: projectCount === 1 && rows.every(row => row.config?.designerSnapshot) ? quote : null,
  };
};

const lastDesignerDownloadBase = new Map<string, number>();

export const formatDesignerJsonFilename = (
  prefix: 'mengkaile-design' | 'mengkaile-production',
  items: DIYSceneItem[],
  projectName?: string,
  now = new Date(),
) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const cleanName = (projectName || '')
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  let descriptor = cleanName;
  if (!descriptor && items.length > 0) {
    const profileCounts = new Map<string, number>();
    for (const item of items) {
      if (item.kind !== 'profile') continue;
      const model = (item.variantId || item.name || 'profile').replace(/[^A-Za-z0-9-]+/g, '');
      if (model) profileCounts.set(model, (profileCounts.get(model) || 0) + Math.max(1, item.quantity || 1));
    }
    const dominantProfile = [...profileCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const totalPieces = items.reduce((sum, item) => sum + Math.max(1, item.quantity || 1), 0);
    descriptor = dominantProfile ? `${dominantProfile}-${totalPieces}p` : `${totalPieces}p`;
  }
  const base = descriptor ? `${prefix}-${descriptor}-${timestamp}` : `${prefix}-${timestamp}`;
  const previousCount = lastDesignerDownloadBase.get(base) || 0;
  lastDesignerDownloadBase.set(base, previousCount + 1);
  return previousCount === 0 ? `${base}.json` : `${base}-${previousCount + 1}.json`;
};

const downloadTextFile = (content: string, mimeType: string, filename: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

const getProfileTapGrid = (variantId = '2020') => {
  const [width, height] = profileSize(variantId);
  const moduleSize = Math.max(1, Math.min(width, height));
  if (variantId === '2047') return { columns: 1, rows: 3 };
  return {
    columns: Math.max(1, Math.round(width / moduleSize)),
    rows: Math.max(1, Math.round(height / moduleSize)),
  };
};

/**
 * Default "natural screw" price for one profile series, used by the part
 * library and newly generated, unpainted screws.
 *
 * The number itself no longer lives here: screws are priced from the accessory
 * catalog (`utils/designerScrewPricing`) and anything the catalog does not
 * carry falls back to the owner-confirmed flat default, so an unrecognised
 * screw specification can never be billed at ¥0.
 */
const naturalScrewUnitPrice = (variantId = '2020') => resolveDesignerScrewPrice({
  profileSize: profileAccessorySeriesFromVariant(variantId),
  screwHead: 'socket_cylinder',
}).unitPrice;

/** Price of one screw exactly as `calculatePrice` charges it. */
const resolveScrewItemUnitPrice = (item: DIYSceneItem, profileSize = item.accessoryProfileSize || '2020', membershipLevel?: unknown) => resolveDesignerScrewPrice({
  definitionId: item.variantId,
  profileSize,
  colorId: item.colorId,
  quantity: item.quantity,
  screwHead: item.screwHead,
  membershipLevel,
  ...designerScrewOrderSpec(item, profileSize),
});

function screwProductionFields(item: DIYSceneItem): {
  screwOrderThreadSize?: string;
  screwOrderLengthMm?: number;
  screwIncludesElasticFastener?: boolean;
} {
  // Loose T-nuts use the screw scene tool, but have no screw length or head.
  if (findManualNut(item.variantId)) return {};
  const spec = designerScrewOrderSpec(item);
  return {
    screwOrderThreadSize: spec.threadSize,
    screwOrderLengthMm: spec.lengthMm,
    screwIncludesElasticFastener: spec.includesElasticFastener,
  };
}

// Keep saved/exported unit prices in sync when a hole, profile or paint changes.
const withCurrentScrewPrice = (item: DIYSceneItem): DIYSceneItem => {
  if (item.kind !== 'screw' || item.catalogPreviewOnly) return item;
  const price = resolveScrewItemUnitPrice(item).unitPrice;
  return item.accessoryPrice === price ? item : { ...item, accessoryPrice: price };
};

const ACCESSORY_PROFILE_SIZES: DIYAccessoryProfileSize[] = ['1515', '2020', '3030', '4040'];

const profileAccessorySeriesFromVariant = (variantId = '2020'): DIYAccessoryProfileSize => {
  const [width, height] = profileSize(variantId);
  const moduleSize = Math.min(width, height);
  if (moduleSize <= 15) return '1515';
  if (moduleSize <= 20) return '2020';
  if (moduleSize <= 30) return '3030';
  return '4040';
};

interface DIYAccessoryPrice {
  natural: number;
  colored: number;
  naturalBulk: number;
  coloredBulk: number;
}

const ACCESSORY_PRICES: Record<DIYConnectionKind, Partial<Record<DIYAccessoryProfileSize, DIYAccessoryPrice>>> = {
  connector: {
    '2020': { natural: 1, colored: 3, naturalBulk: 0.9, coloredBulk: 2.5 },
    '3030': { natural: 2, colored: 4, naturalBulk: 1.5, coloredBulk: 3.1 },
  },
  extruded_connector: {
    '1515': { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
    '2020': { natural: 4, colored: 5, naturalBulk: 3.2, coloredBulk: 4 },
    '3030': { natural: 6, colored: 8, naturalBulk: 4.5, coloredBulk: 6 },
  },
  hidden_connector: {
    '2020': { natural: 1, colored: 3, naturalBulk: 0.9, coloredBulk: 2.5 },
    '3030': { natural: 1.5, colored: 3.5, naturalBulk: 1.3, coloredBulk: 3.1 },
  },
  l_connector: {
    '1515': { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
    '2020': { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
    '3030': { natural: 4.5, colored: 5, naturalBulk: 3.5, coloredBulk: 4 },
    '4040': { natural: 6, colored: 8, naturalBulk: 4.5, coloredBulk: 6 },
  },
  t_connector: {
    '1515': { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
    '2020': { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
    '3030': { natural: 4.5, colored: 5, naturalBulk: 3.5, coloredBulk: 4 },
    '4040': { natural: 6, colored: 8, naturalBulk: 4.5, coloredBulk: 6 },
  },
  tee_connector: {
    '1515': { natural: 3, colored: 4, naturalBulk: 2.5, coloredBulk: 3 },
    '2020': { natural: 4, colored: 5, naturalBulk: 3.5, coloredBulk: 4 },
    '3030': { natural: 6, colored: 7, naturalBulk: 5.5, coloredBulk: 6 },
  },
};

const isConnectionAccessoryKind = (kind: DIYItemKind): kind is DIYConnectionKind => (
  kind === 'connector'
  || kind === 'extruded_connector'
  || kind === 'hidden_connector'
  || kind === 'l_connector'
  || kind === 't_connector'
  || kind === 'tee_connector'
);

const getAvailableAccessorySizes = (kind: DIYConnectionKind) => (
  ACCESSORY_PROFILE_SIZES.filter((size) => Boolean(ACCESSORY_PRICES[kind][size]))
);

const getAccessoryGeometryModuleSize = (
  kind: DIYConnectionKind,
  profileSeries: DIYAccessoryProfileSize,
) => {
  const moduleSize = Number(profileSeries.slice(0, 2));
  // No.7 L/T plates use one shared physical part for both 1515 and 2020.
  if ((kind === 'l_connector' || kind === 't_connector') && (profileSeries === '1515' || profileSeries === '2020')) {
    return 20;
  }
  return moduleSize;
};

const getAccessoryDimensions = (kind: DIYConnectionKind, profileSeries: DIYAccessoryProfileSize) => {
  const moduleSize = getAccessoryGeometryModuleSize(kind, profileSeries);
  if (kind === 'connector') {
    // No.1 is a full-width die-cast corner seat, not a thin flat gusset. The
    // two perpendicular seating lengths are catalog-specific; its third axis
    // always spans the complete matched profile width.
    if (profileSeries === '2020') return { width: 20, height: 28, thickness: 20 };
    if (profileSeries === '3030') return { width: 30, height: 30, thickness: 30 };
    return { width: moduleSize, height: moduleSize, thickness: moduleSize };
  }
  if (kind === 'extruded_connector') {
    // No.2 is the 5020-style extruded bracket shown in the supplied physical
    // reference. Both perpendicular legs are always 50 mm long; only the
    // extrusion depth changes so the bracket fills the target profile width.
    return { width: 50, height: 50, thickness: moduleSize };
  }
  if (kind === 'hidden_connector') {
    // No.5 is a shallow single-hole-per-arm casting that sits inside two
    // open T-slots rather than on the outside of the profile corner.
    return { width: moduleSize * 1.4, height: moduleSize * 0.42, thickness: Math.max(2.5, moduleSize * 0.14) };
  }
  if (kind === 'l_connector') {
    return { width: moduleSize * 3, height: moduleSize * 3, thickness: 2 };
  }
  if (kind === 't_connector') {
    return { width: moduleSize * 3, height: moduleSize * 3.25, thickness: 2 };
  }
  if (kind === 'tee_connector') {
    return { width: moduleSize, height: moduleSize, thickness: moduleSize };
  }
  return { width: moduleSize, height: moduleSize, thickness: moduleSize };
};

const KIT_DEFINITION_BY_KIND: Record<string, string> = { connector: '1', extruded_connector: '2', l_connector: '7L', t_connector: '7T', tee_connector: '9' };
export const getDesignerKitLines = (item: DIYSceneItem, language: Language = 'cn', membershipLevel?: unknown) => {
  if (item.installationKit === false) return [];
  if (item.kind === 'end_cap') {
    const series = getEndCapConfirmedProfileSize(item);
    return series ? buildEndCapKitLines(series, item.quantity, language, 'diy-profile-end-cap', membershipLevel) : [];
  }
  const linked = item.kind === 'imported_component' ? getImportedComponentPrice(item, membershipLevel).linkedAccessory : null;
  const defId = linked?.defId || KIT_DEFINITION_BY_KIND[item.kind];
  return defId
    ? buildAccessoryKitLines(
        defId,
        linked?.series || item.accessoryProfileSize || '2020',
        Math.max(1, item.quantity || 1),
        item.colorId === 'natural' ? 'natural' : 'colored',
        language,
        `${defId}::${linked?.series || item.accessoryProfileSize || '2020'}`,
        membershipLevel,
        { colorId: item.colorId, ...item.kitCustomization, boardCover: isNo3ShelfBracket(item) || item.kitCustomization?.boardCover },
      )
    : [];
};

const getStandardAccessoryUnitPrice = (item: DIYSceneItem, membershipLevel?: unknown) => {
  if (!isConnectionAccessoryKind(item.kind)) return null;
  const profileSeries = item.accessoryProfileSize || '2020';
  const prices = ACCESSORY_PRICES[item.kind][profileSeries];
  if (!prices) return null;
  // Only silver white uses the natural-price tier. Bright silver is a
  // decorative color and follows the same price tier as every other color.
  const isNatural = item.colorId === 'natural';
  const isBulk = isAccessoryBulkEligible(Math.max(1, item.quantity || 1), membershipLevel);
  if (isNatural) return isBulk ? prices.naturalBulk : prices.natural;
  return isBulk ? prices.coloredBulk : prices.colored;
};

const createItem = (kind: DIYItemKind, index = 0, variantId?: string): DIYSceneItem => {
  const offset = index * 80;
  if (kind === 'profile') {
    const model = variantId || '2020';
    return {
      id: makeId(),
      kind,
      name: model,
      position: [0, 500 + offset, 0],
      rotation: [0, 0, 0],
      colorId: 'natural',
      variantId: model,
      length: 200,
      holes: [],
      tappingLeft: false,
      tappingRight: false,
      quantity: 1,
      remark: '',
    };
  }
  if (kind === 'cabinet_door') {
    return {
      id: makeId(),
      kind,
      name: 'Auto-fit cabinet door',
      position: [0, 1000, 0],
      rotation: [0, 0, 0],
      colorId: 'natural',
      width: 496,
      height: 1996,
      thickness: CABINET_DOOR_DEPTH_MM,
      doorMaterial: 'aluminum',
      doorOverlay: 'full',
      doorLeafMode: 'single',
      openingSide: 'left',
      quantity: 1,
      remark: '',
    };
  }
  if (kind === 'plate' || kind === 'pegboard' || kind === 'marine_board') {
    return {
      id: makeId(),
      kind,
      name: kind === 'plate' ? 'Aluminum plate' : kind === 'pegboard' ? 'Pegboard' : 'Marine board',
      position: [0, 550, -120 - offset],
      rotation: [0, 0, 0],
      colorId: kind === 'marine_board' ? 'wood_natural' : 'natural',
      width: 900,
      height: 500,
      thickness: kind === 'marine_board' ? 18 : 2,
      pegHolePattern: kind === 'pegboard' ? 'ikea' : undefined,
      quantity: 1,
      remark: '',
    };
  }
  if (kind === 'shelf_support') {
    return {
      id: makeId(),
      kind,
      name: 'Shelf support',
      position: [offset, 500, 0],
      rotation: [0, 0, 0],
      colorId: 'natural',
      width: 14,
      height: 8,
      thickness: 400,
      finish: 'oxidized',
      shelfSupportType: 'linear',
      accessoryPrice: getShelfSupportUnitPrice(400, 'oxidized'),
      accessoryProfileSize: '2020',
      quantity: 1,
      remark: '',
    };
  }
  const accessoryDefaults: Record<'connector' | 'extruded_connector' | 'l_connector' | 't_connector' | 'hidden_connector' | 'tee_connector' | 'screw' | 'foot' | 'caster' | 'end_cap', {
    name: string;
    colorId: string;
    width: number;
    height: number;
    thickness: number;
    price: number;
  }> = {
    connector: {
      name: 'No.1 corner bracket',
      colorId: 'natural',
      width: 20,
      height: 28,
      thickness: 20,
      price: 1,
    },
    extruded_connector: {
      name: 'No.2 extruded corner bracket',
      colorId: 'natural',
      width: 50,
      height: 50,
      thickness: 20,
      price: 4,
    },
    l_connector: {
      name: 'No.7 L connecting plate',
      colorId: 'natural',
      width: 60,
      height: 60,
      thickness: 2,
      price: 3,
    },
    t_connector: {
      name: 'No.7 T connecting plate',
      colorId: 'natural',
      width: 60,
      height: 65,
      thickness: 2,
      price: 3,
    },
    hidden_connector: {
      name: 'No.5 hidden bracket',
      colorId: 'natural',
      width: 28,
      height: 8.4,
      thickness: 2.8,
      price: 1,
    },
    tee_connector: {
      name: 'No.9 three-way connector',
      colorId: 'natural',
      width: 30,
      height: 30,
      thickness: 20,
      price: 4,
    },
    screw: {
      name: 'Socket-head screw',
      colorId: 'natural',
      width: 12,
      height: 35,
      thickness: 12,
      price: naturalScrewUnitPrice(),
    },
    foot: {
      name: 'Cup-style leveling foot',
      colorId: 'natural',
      width: 40,
      height: 50,
      thickness: 40,
      price: FOOT_UNIT_PRICE,
    },
    caster: {
      name: 'Threaded-stem caster',
      colorId: 'black',
      width: 50,
      height: 75,
      thickness: 45,
      price: CASTER_BASE_UNIT_PRICE,
    },
    end_cap: {
      name: 'Aluminum profile end cap',
      colorId: 'natural',
      width: 20,
      height: 20,
      thickness: END_CAP_THICKNESS_MM,
      price: END_CAP_FALLBACK_ESTIMATED_PRICE.natural,
    },
  };
  const accessory = accessoryDefaults[kind as keyof typeof accessoryDefaults] || accessoryDefaults.connector;
  const requestedSeries = ACCESSORY_PROFILE_SIZES.includes(variantId as DIYAccessoryProfileSize)
    ? variantId as DIYAccessoryProfileSize
    : '2020';
  const accessoryProfileSize = isConnectionAccessoryKind(kind)
    ? (ACCESSORY_PRICES[kind][requestedSeries]
      ? requestedSeries
      : getAvailableAccessorySizes(kind)[0])
    : kind === 'end_cap' ? requestedSeries : undefined;
  const accessoryDimensions = isConnectionAccessoryKind(kind) && accessoryProfileSize
    ? getAccessoryDimensions(kind, accessoryProfileSize)
    : { width: accessory.width, height: accessory.height, thickness: accessory.thickness };
  const naturalPrice = isConnectionAccessoryKind(kind) && accessoryProfileSize
    ? ACCESSORY_PRICES[kind][accessoryProfileSize]?.natural
    : undefined;
  return {
    id: makeId(),
    kind,
    name: accessory.name,
    position: [offset, kind === 'foot' || kind === 'caster' ? 0 : 500, 0],
    rotation: [0, 0, 0],
    colorId: accessory.colorId,
    width: accessoryDimensions.width,
    height: accessoryDimensions.height,
    thickness: accessoryDimensions.thickness,
    accessoryPrice: naturalPrice ?? accessory.price,
    accessoryProfileSize,
    variantId: kind === 'end_cap' ? variantId || requestedSeries : undefined,
    accessoryThreadSize: kind === 'caster' || kind === 'foot' ? 'M8' : undefined,
    hasBrake: kind === 'caster' ? false : undefined,
    quantity: 1,
    remark: '',
  };
};

const IMPORTABLE_ITEM_KINDS: DIYItemKind[] = [
  'profile', 'plate', 'pegboard', 'marine_board', 'connector', 'extruded_connector',
  'l_connector', 't_connector', 'hidden_connector', 'tee_connector', 'screw', 'foot',
  'caster', 'end_cap', 'shelf_support', 'cabinet_door',
];

const workbookColorId = (part: ProductionWorkbookData['parts'][number], kind: DIYItemKind) => {
  if (part.colorId) return part.colorId;
  const colors = kind === 'marine_board' || (kind === 'cabinet_door' && part.doorMaterial === 'marine')
    ? MARINE_BOARD_COLORS
    : PROFILE_COLORS;
  return colors.find((color) => Object.values(color.name).some((name) => name === part.color))?.id
    || (kind === 'marine_board' || (kind === 'cabinet_door' && part.doorMaterial === 'marine') ? 'wood_natural' : 'natural');
};

export const designerProductSurfaceKind = (item: DIYSceneItem): ProductSurfaceKind | null => {
  if (item.catalogPreviewOnly) return null;
  if (isNo3ShelfBracket(item)) return 'anodizable_accessory';
  if (item.kind === 'plate') return 'aluminum_plate';
  if (item.kind === 'pegboard' || item.kind === 'marine_board') return item.kind;
  if (isFixedRackHardware(item) || item.kind === 'caster' || item.kind === 'foot') return null;
  // T-nuts and self-tapping wood screws sit hidden inside grooves/under boards and stay locked to 304 natural.
  if (item.kind === 'screw' && (findManualNut(item.variantId) || item.variantId === '10_2020_m5x12_st')) return null;
  if (usesAccessoryColorMode(item.kind) || item.kind === 'screw' || item.kind === 'shelf_support') {
    return ['extruded_connector', 'l_connector', 't_connector'].includes(item.kind)
      || (item.kind === 'tee_connector' && item.accessoryProfileSize === '1515')
      || isBoardShelfSupport(item) || isLinearShelfSupport(item) ? 'anodizable_accessory' : 'accessory';
  }
  return null;
};

const isAccessorySurface = (kind: ProductSurfaceKind | null) =>
  kind === 'accessory' || kind === 'anodizable_accessory';

const productSurfaceDimensions = (item: DIYSceneItem) => ({
  width: item.width, height: item.height, length: isLinearShelfSupport(item) ? item.thickness : item.length,
});

// Match physical specifications, regardless of the current color, location or hole ID.
export function designerAccessorySelection(items: DIYSceneItem[]) {
  const all: DIYSceneItem[] = [];
  const screws: DIYSceneItem[] = [];
  const others: DIYSceneItem[] = [];
  const groups = new Map<string, DIYSceneItem[]>();
  for (const item of items) {
    if (item.importedBomOnly || hasImportedSourceMesh(item) || !isAccessorySurface(designerProductSurfaceKind(item))) continue;
    all.push(item);
    (item.kind === 'screw' ? screws : others).push(item);
    const size = item.accessoryProfileSize || '2020';
    const screw = item.kind === 'screw' ? designerScrewOrderSpec(item, size) : null;
    const key = screw
      ? [item.kind, size, item.screwHead, screw.threadSize, screw.lengthMm]
      : item.kind === 'shelf_support'
        ? [item.kind, item.shelfSupportType || 'linear', isBoardShelfSupport(item) ? size : item.thickness]
        : [item.kind, item.variantId || size, size];
    const spec = key.join(':');
    const group = groups.get(spec);
    if (group) group.push(item);
    else groups.set(spec, [item]);
  }
  return { all, screws, others, groups };
}

// Color pickers prefer water-based paint. An explicit process button takes
// precedence where it fits, including on a mixed-length selection.
export function fitDesignerColor(item: DIYSceneItem, patch: Partial<DIYSceneItem>, source = getColorProcessCatalog()): Partial<DIYSceneItem> {
  if (!patch.colorId || !source.enabled) return patch;
  const kind = designerProductSurfaceKind(item);
  if (item.kind !== 'profile' && !kind) return patch;
  const preferences = new Set<SurfaceProcess>([patch.surfaceProcess || 'water_based', 'water_based', 'anodized', 'textured']);
  const previous = { ...item, ...patch, finish: patch.finish || item.finish || 'oxidized' };
  for (const process of preferences) {
    if (item.kind === 'profile') {
      const choice = selectProfileSurface(patch.colorId, process, previous, !!item.aPillarMilling, source);
      if (choice?.surfaceProcess === process && (item.length || 1000) <= getSurfaceMaxLength(choice, source)) return choice;
    } else if (kind) {
      const choice = selectProductSurface(kind, patch.colorId, process, previous, source);
      if (choice && (!choice.surfaceProcess || choice.surfaceProcess === process)
        && !getProductSurfaceError(kind, choice, productSurfaceDimensions(item), source)) {
        if (isAccessorySurface(kind)) {
          const next = { ...choice, ...buildSelectedColorPatch({ ...item, finish: patch.finish || item.finish }, choice.colorId) };
          const price = getStandardAccessoryUnitPrice({ ...item, ...next });
          return price == null ? next : { ...next, accessoryPrice: price };
        }
        return choice;
      }
    }
  }
  return patch; // Keep an unavailable choice visible for the normal validation message.
}

export const inspectDesignerSurfaceSelections = (items: DIYSceneItem[], source: ColorProcessCatalog = getColorProcessCatalog()) => items.filter(item => {
  if (designerBoardError(item, items)) return true;
  if (!item.catalogPreviewOnly && (item.kind === 'plate' || item.kind === 'pegboard' || (item.kind === 'cabinet_door' && item.doorMaterial !== 'marine'))
    && (Math.min(item.width || 0, item.height || 0) > 1500 || Math.max(item.width || 0, item.height || 0) > 3000)) return true;
  if (!item.surfaceProcess && !item.surfaceCutEnd) return false; // Historical untagged records remain readable.
  if (item.catalogPreviewOnly && item.originalCartItem?.product.type === ProductType.FRAME) {
    const config = item.originalCartItem.config as any;
    const frameKind: ProductSurfaceKind = config.frameType === 'aluminum' ? 'aluminum_frame' : config.frameType === 'wood' ? 'wood_frame' : 'veneered_frame';
    return !!getProductSurfaceError(frameKind, config, {width:config.width || config.innerWidth,height:config.height || config.innerHeight}, source, false);
  }
  if (item.kind === 'profile') return !validateSurfaceSelection({ ...item, finish: item.finish || profileFinishForColor(item.colorId) }, !!item.aPillarMilling, source);
  const kind = designerProductSurfaceKind(item);
  return !kind || !!getProductSurfaceError(kind, item, productSurfaceDimensions(item), source, false);
});

export const itemsFromProductionWorkbook = (production: ProductionWorkbookData): DIYSceneItem[] => production.parts.flatMap((part, index) => {
  assertSurfaceIdentity(part);
  if (part.type === 'imported_component' && part.model === 'catalog-no3'
    && (part.accessoryProfileSize === '2020' || part.accessoryProfileSize === '3030')) {
    return [{ ...createNo3ShelfBracket(part.accessoryProfileSize, part.id || makeId()),
      position: part.positionMm as Vec3, rotation: part.rotationDeg as Vec3,
      quantity: Math.max(1, Math.round(part.quantity || 1)), colorId: part.colorId || 'natural',
      ...surfaceSnapshotFields(part), anodizedFinish: part.anodizedFinish,
      installationKit: part.installationKit, attachedProfileIds: part.attachedProfileIds,
      kitCustomization: part.kitCustomization,
      attachmentKey: part.attachmentKey, lockedPosition: part.lockedPosition,
      remark: part.remark,
    } as DIYSceneItem];
  }
  if (!IMPORTABLE_ITEM_KINDS.includes(part.type as DIYItemKind)) return [];
  const kind = part.type as DIYItemKind;
  if (part.pegHolePattern && !['ikea', 'round', 'square'].includes(part.pegHolePattern)) {
    throw new Error('洞洞板孔型无效，请检查工作簿。');
  }
  const requestedSeries = ACCESSORY_PROFILE_SIZES.includes(part.accessoryProfileSize as DIYAccessoryProfileSize)
    ? part.accessoryProfileSize as DIYAccessoryProfileSize
    : undefined;
  const base = createItem(kind, index, kind === 'profile' || kind === 'end_cap' ? part.model : requestedSeries);
  const variantId = kind === 'profile' || kind === 'end_cap' ? (part.model || '2020')
    : kind === 'shelf_support' && part.shelfSupportType === 'drawer_slide_pair' && part.model === FLAT_PUSH_SLIDE_SAMPLE_ID ? part.model
    : kind === 'screw' && !part.linkedHoleId ? (findManualScrew(part.model) || findManualNut(part.model))?.id : base.variantId;
  const holes = kind === 'profile'
    ? production.holes
      .filter((hole) => hole.partId ? hole.partId === part.id : hole.partLine === part.line)
      .map<DrillHole>((hole) => {
        const side = (['A', 'B', 'C', 'D'].includes(hole.entryFace) ? hole.entryFace : 'A') as ProfileSide;
        const physicalGrooveIndex = Math.max(0, Number(hole.physicalGrooveId.match(/\d+/)?.[0] || 1) - 1);
        const type = (['through', 'countersunk', 'threaded', 'custom'].includes(hole.holeType) ? hole.holeType : 'through') as HoleType;
        const importedThreadSize = (['M3', 'M4', 'M5', 'M6', 'M8'].includes(hole.threadSize)
          ? hole.threadSize
          : undefined) as ThreadSize | undefined;
        const fastenerHead: DIYScrewHead | undefined = (
          hole.fastenerHead === 'socket_cylinder'
          || hole.fastenerHead === 'button_socket'
          || hole.fastenerHead === 'flat_socket'
        ) ? hole.fastenerHead : undefined;
        return {
          id: hole.holeId || makeId(),
          jointKey: hole.jointKey,
          side,
          positionMm: hole.leftDistanceMm,
          type,
          threadSize: importedThreadSize || (type === 'threaded' ? 'M6' : undefined),
          fastenerHead,
          fastenerLengthMm: hole.fastenerLengthMm,
          fastenerDirection: hole.fastenerDirection === 'outward' ? 'outward' : undefined,
          diameterMm: hole.diameterMm,
        offsetMm: hole.offsetMm, depthMm: hole.depthMm, headType: hole.headType,
        headDiameterMm: hole.headDiameterMm, headDepthMm: hole.headDepthMm,
          suppressAutoFastener: hole.suppressAutoFastener,
          grooveIndex: physicalGrooveToDisplay(side, physicalGrooveIndex, Math.max(1, getProfileGrooveCount(variantId, side))),
          physicalGrooveIndex,
        };
      })
    : base.holes;
  const position = (part.positionMm.length === 3 ? part.positionMm : base.position) as Vec3;
  const rotation = (part.rotationDeg.length === 3 ? part.rotationDeg : base.rotation) as Vec3;
  return [{
    ...base,
    id: part.id || base.id,
    name: kind === 'profile' ? variantId : base.name,
    variantId,
    accessoryProfileSize: requestedSeries || base.accessoryProfileSize,
    accessoryThreadSize: (kind === 'screw' ? findManualNut(variantId)?.threadSize
      : ['M6', 'M8', 'M10', 'M12'].includes(part.accessoryThreadSize || '')
      ? part.accessoryThreadSize
      : base.accessoryThreadSize) as DIYAccessoryThreadSize | undefined,
    hasBrake: part.hasBrake ?? base.hasBrake,
    attachedEnd: part.attachedEnd === 'left' || part.attachedEnd === 'right' ? part.attachedEnd : undefined,
    autoAddedTapping: part.autoAddedTapping,
    autoEndCap: kind === 'end_cap' && part.autoEndCap === true,
    endCapMode: kind === 'profile' && (part.endCapMode === 'inside' || part.endCapMode === 'outside') ? part.endCapMode : undefined,
    autoCapTrim: kind === 'profile' && part.endCapMode === 'inside' && Array.isArray(part.autoCapTrim)
      ? part.autoCapTrim.filter(end => end === 'left' || end === 'right') : undefined,
    autoTappedEnds: Array.isArray((part as any).autoTappedEnds) ? (part as any).autoTappedEnds : undefined,
    doorMaterial: (part.doorMaterial === 'marine' || part.doorMaterial === 'pegboard' || part.doorMaterial === 'aluminum')
      ? part.doorMaterial
      : base.doorMaterial,
    doorOverlay: (part.doorOverlay === 'half' || part.doorOverlay === 'inset' || part.doorOverlay === 'full')
      ? part.doorOverlay
      : base.doorOverlay,
    ...(part.doorOuterOverlay === 'full' || part.doorOuterOverlay === 'half'
      ? { doorOuterOverlay: part.doorOuterOverlay }
      : {}),
    doorLeafMode: part.doorLeafMode === 'double' || part.doorLeafMode === 'single'
      ? part.doorLeafMode
      : part.attachmentKey?.includes(':DOUBLE:') ? 'double' : base.doorLeafMode,
    doorPairSide: part.doorPairSide === 'left' || part.doorPairSide === 'right'
      ? part.doorPairSide
      : part.attachmentKey?.includes(':DOUBLE:right') ? 'right' : part.attachmentKey?.includes(':DOUBLE:left') ? 'left' : undefined,
    openingSide: part.openingSide === 'right' || part.openingSide === 'left' ? part.openingSide : base.openingSide,
    length: part.lengthMm ?? base.length,
    aPillarMilling: readAPillarMillingConfig(variantId || '2020', part.aPillarMilling),
    width: part.widthMm ?? base.width,
    height: part.heightMm ?? base.height,
    thickness: part.thicknessMm ?? base.thickness,
    ...(part.boardCutouts ? { boardCutouts: part.boardCutouts } : {}),
    surfaceProcess: isSurfaceProcess(part.surfaceProcess) ? part.surfaceProcess : undefined,
    surfaceProcessName: part.surfaceProcessName, surfaceCutEnd: part.surfaceCutEnd === 'natural' || part.surfaceCutEnd === 'colored' ? part.surfaceCutEnd : undefined,
    anodizedFinish: part.anodizedFinish === 'matte' || part.anodizedFinish === 'gloss' ? part.anodizedFinish : undefined,
    colorNames: part.colorNames, colorHex: part.colorHex, colorImageUrl: part.colorImageUrl,
    finish: (part.finish === 'oxidized' || part.finish === 'electrophoretic' || part.finish === 'powder')
      ? part.finish
      : base.finish,
    shelfSupportType: (
      ['linear', 'board_12mm', 'board_18mm', 'linear_shaft', 'shaft_support_sk8', 'shaft_support_shf8', 'drawer_slide_pair']
        .includes(part.shelfSupportType || '')
        ? part.shelfSupportType
        : base.shelfSupportType
    ) as ParametricShelfSupportType | undefined,
    fixedReferenceId: (part.fixedReferenceId === 'MODEL_REF_SK8_SUPPORT' || part.fixedReferenceId === 'MODEL_REF_SHF8_SUPPORT')
      ? part.fixedReferenceId
      : base.fixedReferenceId,
    shaftDiameterMm: part.shaftDiameterMm ?? base.shaftDiameterMm,
    accessoryPrice: part.accessoryPrice ?? base.accessoryPrice,
    wardrobeDoorClearance: part.wardrobeDoorClearance,
    wardrobeFrontSetbackMm: part.wardrobeFrontSetbackMm,
    installationKit: part.installationKit,
    kitCustomization: part.kitCustomization,
    colorId: workbookColorId(part, kind),
    quantity: Math.max(1, Math.round(part.quantity || 1)),
    position,
    rotation,
    holes,
    tappingLeft: kind === 'profile' ? part.leftTappingPorts > 0 : base.tappingLeft,
    tappingRight: kind === 'profile' ? part.rightTappingPorts > 0 : base.tappingRight,
    screwHead: (part.screwHead === 'socket_cylinder' || part.screwHead === 'button_socket' || part.screwHead === 'flat_socket')
      ? part.screwHead
      : base.screwHead,
    linkedProfileId: part.linkedProfileId,
    linkedHoleId: part.linkedHoleId,
    autoGenerated: part.autoGenerated || (kind === 'screw' && !!part.linkedProfileId && !!part.linkedHoleId),
    lockedPosition: part.lockedPosition,
    attachedProfileIds: part.attachedProfileIds,
    attachmentKey: part.attachmentKey,
    pegHolePattern: kind === 'cabinet_door' && part.doorMaterial === 'pegboard' ? 'ikea'
      : (part.pegHolePattern as DIYSceneItem['pegHolePattern']) || base.pegHolePattern,
    pegHolePitch: part.pegHolePitch, pegHoleDiameter: part.pegHoleDiameter,
    remark: part.remark || '',
  }];
});

const buildDemoWorkbench = (): DIYSceneItem[] => {
  const items: DIYSceneItem[] = [];
  const addProfile = (length: number, position: Vec3, rotation: Vec3 = [0, 0, 0], variantId = '2020') => {
    const profile = { ...createItem('profile', items.length, variantId), length, position, rotation, name: variantId };
    items.push(profile);
    return profile;
  };
  // The side rails occupy the full 500 mm outside depth. The front/back
  // rails stop at their inner faces so the demo begins as a valid butt-joint
  // frame instead of four slightly interpenetrating corners.
  const frontRail = addProfile(960, [0, 760, 250]);
  const rearRail = addProfile(960, [0, 760, -250]);
  const leftRail = addProfile(500, [-490, 760, 0], [0, 90, 0]);
  const rightRail = addProfile(500, [490, 760, 0], [0, 90, 0]);
  // The 60mm-tall adjustable feet end exactly where each leg begins, and the
  // leg tops end exactly at the underside of the 20mm top frame.
  const legs = [
    addProfile(690, [-470, 405, 230], [0, 0, 90]),
    addProfile(690, [470, 405, 230], [0, 0, 90]),
    addProfile(690, [-470, 405, -230], [0, 0, 90]),
    addProfile(690, [470, 405, -230], [0, 0, 90]),
  ];
  // Two connected rear uprights carry the pegboard instead of leaving it
  // suspended behind the table.
  const pegboardPosts = [
    addProfile(500, [-400, 1020, -250], [0, 0, 90]),
    addProfile(500, [400, 1020, -250], [0, 0, 90]),
  ];
  const topBoard: DIYSceneItem = {
    ...createItem('marine_board'),
    position: [0, 779, 0],
    width: 1000,
    height: 520,
    thickness: 18,
    rotation: [90, 0, 0],
    colorId: 'wood_natural',
    lockedPosition: true,
    attachedProfileIds: [frontRail.id, rearRail.id, leftRail.id, rightRail.id],
    attachmentKey: 'PANEL:DEMO:WORKTOP',
    remark: '示例工作台台面：通过7号L型连接板固定到顶部型材框架',
  };
  const pegboard: DIYSceneItem = {
    ...createItem('pegboard'),
    position: [0, 1030, -239],
    width: 850,
    height: 420,
    colorId: 'natural',
    pegHolePattern: 'ikea',
    lockedPosition: true,
    attachedProfileIds: pegboardPosts.map((profile) => profile.id),
    attachmentKey: 'PANEL:DEMO:PEGBOARD',
    remark: '示例工作台洞洞板：通过7号L型连接板固定到后立柱',
  };
  items.push(topBoard, pegboard);

  // Generate a real, locked No.1 bracket at every valid profile-to-profile
  // contact. The attachment keys let later profile edits keep the hardware on
  // the same physical joint instead of treating it as loose scene geometry.
  const bracketProbe = createItem('connector', items.length, '2020');
  const generatedBracketJoints = new Set<string>();
  accessoryPlacementCandidates(bracketProbe, items)
    .filter((placement) => {
      const jointKey = placement.targetProfileIds.slice().sort().join(':JOINT:');
      if (!placement.joint || generatedBracketJoints.has(jointKey)) return false;
      generatedBracketJoints.add(jointKey);
      return true;
    })
    .forEach((placement) => items.push({
      ...createItem('connector', items.length, '2020'),
      position: [
        Math.round(placement.position.x * SCENE_SCALE),
        Math.round(placement.position.y * SCENE_SCALE),
        Math.round(placement.position.z * SCENE_SCALE),
      ],
      rotation: placement.rotation,
      lockedPosition: true,
      autoGenerated: true,
      attachedProfileIds: placement.targetProfileIds,
      attachmentKey: placement.key,
      remark: '示例工作台型材接点',
    }));

  const addPanelConnector = (
    panel: DIYSceneItem,
    profile: DIYSceneItem,
    position: Vec3,
    rotation: Vec3,
    key: string,
  ) => items.push({
    ...createItem('l_connector', items.length, '2020'),
    position,
    rotation,
    lockedPosition: true,
    autoGenerated: true,
    attachedProfileIds: [panel.id, profile.id],
    attachmentKey: `PANEL:${key}`,
    remark: panel.kind === 'pegboard' ? '洞洞板安装连接板' : '台面板安装连接板',
  });

  // Four underside plates secure the worktop to the frame. Four face plates
  // secure the pegboard to its two supporting uprights.
  addPanelConnector(topBoard, frontRail, [-350, 769, 240], [90, 0, 0], 'WORKTOP:FRONT:L');
  addPanelConnector(topBoard, frontRail, [350, 769, 240], [90, 0, 180], 'WORKTOP:FRONT:R');
  addPanelConnector(topBoard, rearRail, [-350, 769, -240], [90, 0, 0], 'WORKTOP:REAR:L');
  addPanelConnector(topBoard, rearRail, [350, 769, -240], [90, 0, 180], 'WORKTOP:REAR:R');
  pegboardPosts.forEach((post, postIndex) => {
    const x = postIndex === 0 ? -400 : 400;
    addPanelConnector(pegboard, post, [x, 875, -237], [0, 0, postIndex === 0 ? 0 : 180], `PEGBOARD:${postIndex}:LOWER`);
    addPanelConnector(pegboard, post, [x, 1185, -237], [0, 0, postIndex === 0 ? 0 : 180], `PEGBOARD:${postIndex}:UPPER`);
  });

  legs.forEach((leg) => items.push({
    ...createItem('foot', items.length),
    position: [leg.position[0], 0, leg.position[2]],
    lockedPosition: true,
    autoGenerated: true,
    attachedProfileIds: [leg.id],
    attachmentKey: `FOOT:${leg.id}`,
    remark: '调整脚与工作台立柱底面连接',
  }));
  return items;
};

const disposeObject = (object: THREE.Object3D) => {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.LineSegments) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
    }
  });
};

const makeMaterial = (
  colorId: string,
  selected: boolean,
  kind: DIYItemKind,
  opacity = 1,
  interfering = false,
  colorHex?: string,
  anodizedFinish?: 'matte' | 'gloss',
) => {
  const isMarineBoard = kind === 'marine_board';
  const isBrightSilver = colorId === 'silver' && !isMarineBoard;
  // Anodized gloss reads as a shiny, lower-roughness surface; matte stays sandblasted.
  const isGloss = anodizedFinish === 'gloss';
  const isMatte = anodizedFinish === 'matte';
  const baseRoughness = isMarineBoard ? 0.72 : isBrightSilver ? 0.12 : 0.25;
  const roughness = isGloss ? 0.14 : isMatte ? 0.5 : baseRoughness;
  return new THREE.MeshStandardMaterial({
    color: colorHex || COLOR_HEX[colorId] || '#b9c0c7',
    metalness: isMarineBoard ? 0.03 : isBrightSilver ? 0.92 : kind === 'foot' ? 0.45 : 0.74,
    roughness,
    envMapIntensity: isBrightSilver ? 1.65 : isGloss ? 1.25 : 1,
    emissive: interfering
      ? new THREE.Color('#ef4444')
      : selected
        ? new THREE.Color('#2563eb')
        : new THREE.Color('#000000'),
    emissiveIntensity: interfering ? 0.68 : selected ? 0.42 : 0,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
    side: opacity < 1 ? THREE.DoubleSide : THREE.FrontSide,
  });
};

const addEdges = (mesh: THREE.Mesh, color = '#475569', opacity = 0.55, outlineGeometry?: THREE.BufferGeometry) => {
  const edges = new THREE.LineSegments(
    outlineGeometry || new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
  );
  mesh.add(edges);
};

const addSelectionHitbox = (group: THREE.Group, geometry: THREE.BufferGeometry) => {
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  material.colorWrite = false;
  const hitbox = new THREE.Mesh(geometry, material);
  hitbox.userData.selectionProxy = true;
  group.add(hitbox);
};

const addSelectionOutline = (group: THREE.Group) => {
  const bounds = new THREE.Box3().setFromObject(group);
  if (bounds.isEmpty()) return;
  const size = bounds.getSize(new THREE.Vector3()).addScalar(0.055);
  const center = bounds.getCenter(new THREE.Vector3());
  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const edgeGeometry = new THREE.EdgesGeometry(geometry);
  geometry.dispose();
  const outline = new THREE.LineSegments(
    edgeGeometry,
    new THREE.LineBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.9, depthTest: false }),
  );
  outline.position.copy(center);
  outline.renderOrder = 91;
  outline.userData.selectionDecoration = true;
  group.add(outline);
};

const addInterferenceOutline = (group: THREE.Group) => {
  const bounds = new THREE.Box3().setFromObject(group);
  if (bounds.isEmpty()) return;
  const size = bounds.getSize(new THREE.Vector3()).addScalar(0.075);
  const center = bounds.getCenter(new THREE.Vector3());
  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const edgeGeometry = new THREE.EdgesGeometry(geometry);
  geometry.dispose();
  const outline = new THREE.LineSegments(
    edgeGeometry,
    new THREE.LineBasicMaterial({ color: '#dc2626', transparent: true, opacity: 1, depthTest: false }),
  );
  outline.position.copy(center);
  outline.renderOrder = 92;
  outline.userData.interferenceDecoration = true;
  group.add(outline);
};

const profileDimensions = (item: DIYSceneItem) => {
  const [widthMm, heightMm] = profileSize(item.variantId);
  return {
    length: Math.max(20, item.length || 1000) / SCENE_SCALE,
    width: widthMm / SCENE_SCALE,
    height: heightMm / SCENE_SCALE,
  };
};

const screwHeadForHole = (hole: DrillHole): DIYScrewHead | null => {
  if (hole.suppressAutoFastener || hole.type === 'custom' || hole.depthMm != null) return null;
  if (hole.fastenerHead) return hole.fastenerHead;
  if (hole.type === 'countersunk') return 'socket_cylinder';
  if (hole.type === 'through') return 'button_socket';
  return null;
};

const itemQuaternion = (item: Pick<DIYSceneItem, 'rotation'>) => new THREE.Quaternion().setFromEuler(new THREE.Euler(
  THREE.MathUtils.degToRad(item.rotation[0]),
  THREE.MathUtils.degToRad(item.rotation[1]),
  THREE.MathUtils.degToRad(item.rotation[2]),
  'XYZ',
));

const normalizeQuarterTurnDegrees = (degrees: number) => {
  let normalized = (Math.round(degrees / 90) * 90) % 360;
  if (normalized <= -180) normalized += 360;
  if (normalized > 180) normalized -= 360;
  return Object.is(normalized, -0) ? 0 : normalized;
};

const rotateItemAroundWorldAxis = (
  item: DIYSceneItem,
  axisIndex: RotationAxisIndex,
): Vec3 => {
  const axis = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1),
  ][axisIndex];
  const quarterTurn = new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2);
  const rotated = itemQuaternion(item).premultiply(quarterTurn).normalize();
  const euler = new THREE.Euler().setFromQuaternion(rotated, 'XYZ');
  return [
    normalizeQuarterTurnDegrees(THREE.MathUtils.radToDeg(euler.x)),
    normalizeQuarterTurnDegrees(THREE.MathUtils.radToDeg(euler.y)),
    normalizeQuarterTurnDegrees(THREE.MathUtils.radToDeg(euler.z)),
  ];
};

const rayProfileInterval = (
  originWorldMm: THREE.Vector3,
  directionWorld: THREE.Vector3,
  target: DIYSceneItem,
) => {
  if (target.kind !== 'profile') return null;
  const inverseQuaternion = itemQuaternion(target).invert();
  const origin = originWorldMm.clone()
    .sub(new THREE.Vector3(...target.position))
    .applyQuaternion(inverseQuaternion);
  const direction = directionWorld.clone().applyQuaternion(inverseQuaternion).normalize();
  const [widthMm, heightMm] = profileSize(target.variantId);
  const halfSizes = [
    Math.max(20, target.length || 1000) / 2,
    heightMm / 2,
    widthMm / 2,
  ];
  const originValues = [origin.x, origin.y, origin.z];
  const directionValues = [direction.x, direction.y, direction.z];
  let entry = -Infinity;
  let exit = Infinity;
  for (let axisIndex = 0; axisIndex < 3; axisIndex += 1) {
    const axisOrigin = originValues[axisIndex];
    const axisDirection = directionValues[axisIndex];
    const halfSize = halfSizes[axisIndex];
    if (Math.abs(axisDirection) < 1e-7) {
      if (axisOrigin < -halfSize || axisOrigin > halfSize) return null;
      continue;
    }
    const first = (-halfSize - axisOrigin) / axisDirection;
    const second = (halfSize - axisOrigin) / axisDirection;
    entry = Math.max(entry, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
    if (entry > exit) return null;
  }
  if (exit < 0) return null;
  return { entry: Math.max(0, entry), exit };
};

const linkedScrewTransform = (profile: DIYSceneItem, savedHole: DrillHole, items: DIYSceneItem[]) => {
  // The marked face of a manual through hole may be its exit. Keep the
  // machining drawing unchanged but seat the screw against the mating end.
  const entryFace = throughScrewEntryFace(profile, savedHole, items);
  const hole = entryFace === savedHole.side ? savedHole : { ...savedHole, side: entryFace };
  const [widthMm, heightMm] = profileSize(profile.variantId);
  const lengthMm = Math.max(20, profile.length || 1000);
  const grooveCount = Math.max(1, getProfileGrooveCount(profile.variantId, hole.side));
  const physicalGrooveIndex = THREE.MathUtils.clamp(
    getHolePhysicalGrooveIndex(hole, profile.variantId),
    0,
    grooveCount - 1,
  );
  const grooveSpanMm = hole.side === 'A' || hole.side === 'C' ? widthMm : heightMm;
  const grooveCoordinateMm = profileSectionCenters(grooveSpanMm, grooveCount, profile.variantId)[physicalGrooveIndex];
  const penetrationMm = hole.side === 'A' || hole.side === 'C' ? heightMm : widthMm;
  // Countersunk heads sit inside the profile face. A catalog button-head
  // through connection is different: the visible surface opening is only a
  // wrench/access hole, while the button head seats at the inner slot beside
  // the mating profile. Flat-head through screws keep their explicit surface
  // seat because they are used by the short wardrobe connection variant.
  // The physical counterbore leaves the socket head visible at the groove
  // surface. The rendered cylinder head is 4.5mm tall, so a 4mm recess keeps
  // only its top lip/socket exposed in opaque mode while the shaft remains
  // inside the extrusion.
  const internalButtonHead = hole.type === 'through'
    && screwHeadForHole(hole) === 'button_socket'
    && hole.fastenerDirection !== 'outward';
  const headEmbedMm = hole.type === 'countersunk'
    ? 4
    : internalButtonHead
      ? Math.max(0, penetrationMm - 5)
      : 0;
  const localPosition = new THREE.Vector3(
    -lengthMm / 2 + hole.positionMm,
    0,
    0,
  );
  const localOutward = new THREE.Vector3();
  const localRotation = new THREE.Quaternion();
  if (hole.side === 'A') {
    localPosition.y = heightMm / 2;
    localOutward.set(0, 1, 0);
  } else if (hole.side === 'C') {
    localPosition.y = -heightMm / 2;
    localOutward.set(0, -1, 0);
    localRotation.setFromEuler(new THREE.Euler(Math.PI, 0, 0, 'XYZ'));
  } else if (hole.side === 'B') {
    localPosition.y = grooveCoordinateMm;
    localPosition.z = widthMm / 2;
    localOutward.set(0, 0, 1);
    localRotation.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0, 'XYZ'));
  } else {
    localPosition.y = grooveCoordinateMm;
    localPosition.z = -widthMm / 2;
    localOutward.set(0, 0, -1);
    localRotation.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0, 'XYZ'));
  }
  if (hole.side === 'A' || hole.side === 'C') localPosition.z = grooveCoordinateMm;
  const screwOutward = hole.fastenerDirection === 'outward';
  if (screwOutward) {
    localOutward.multiplyScalar(-1);
    localRotation.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0, 'XYZ')));
  }
  // The screw model's head occupies local +Y. Move its seat into the
  // extrusion by exactly the head depth so the top is flush with the surface.
  localPosition.addScaledVector(localOutward, -headEmbedMm);

  const profileQuaternion = itemQuaternion(profile);
  const worldPosition = localPosition
    .applyQuaternion(profileQuaternion)
    .add(new THREE.Vector3(...profile.position));
  const penetrationDirection = localOutward.clone().multiplyScalar(-1).applyQuaternion(profileQuaternion).normalize();
  const sourceExitDistance = Math.max(1, penetrationMm - headEmbedMm);
  const receivingProfiles = items
    .filter((item) => item.kind === 'profile' && item.id !== profile.id)
    .map((target) => {
      const interval = rayProfileInterval(worldPosition, penetrationDirection, target);
      return interval ? { target, ...interval } : null;
    })
    .filter((entry): entry is { target: DIYSceneItem; entry: number; exit: number } => Boolean(entry))
    // A valid mating extrusion starts at, or shortly after, the source exit.
    // This avoids visually extending a screw toward an unrelated remote part.
    .filter((entry) => entry.entry >= sourceExitDistance - 2 && entry.entry <= sourceExitDistance + 35)
    .sort((first, second) => first.entry - second.entry);
  const receiver = receivingProfiles[0];
  const receiverInsertionMm = receiver
    ? THREE.MathUtils.clamp((receiver.exit - receiver.entry) * 0.55, 6, 12)
    : 8;
  const screwLengthMm = Math.max(
    12,
    Math.ceil((receiver ? receiver.entry : sourceExitDistance) + receiverInsertionMm),
  );
  const worldQuaternion = profileQuaternion.clone().multiply(localRotation);
  const worldEuler = new THREE.Euler().setFromQuaternion(worldQuaternion, 'XYZ');
  return {
    position: [
      Math.round(worldPosition.x),
      Math.round(worldPosition.y),
      Math.round(worldPosition.z),
    ] as Vec3,
    rotation: [
      Math.round(THREE.MathUtils.radToDeg(worldEuler.x)),
      Math.round(THREE.MathUtils.radToDeg(worldEuler.y)),
      Math.round(THREE.MathUtils.radToDeg(worldEuler.z)),
    ] as Vec3,
    lengthMm: hole.fastenerLengthMm || screwLengthMm,
  };
};

export const createLinkedScrew = (
  profile: DIYSceneItem,
  hole: DrillHole,
  items: DIYSceneItem[],
): DIYSceneItem | null => {
  const screwHead = screwHeadForHole(hole);
  if (!screwHead) return null;
  const transform = linkedScrewTransform(profile, hole, items);
  const accessoryProfileSize = profileAccessorySeriesFromVariant(profile.variantId);
  const orderSpec = getDiyScrewOrderSpec(accessoryProfileSize, screwHead, transform.lengthMm);
  return {
    ...createItem('screw'),
    quantity: Math.max(1, profile.quantity),
    id: makeId(),
    name: screwHead === 'socket_cylinder'
      ? 'Socket cylinder-head screw'
      : screwHead === 'flat_socket'
        ? 'Flat-head socket screw'
        : 'Button-head socket screw',
    position: transform.position,
    rotation: transform.rotation,
    width: 10,
    height: orderSpec.lengthMm,
    colorId: 'natural',
    accessoryPrice: naturalScrewUnitPrice(profile.variantId),
    accessoryProfileSize,
    screwHead,
    linkedProfileId: profile.id,
    linkedHoleId: hole.id,
    autoGenerated: true,
    remark: `${profile.variantId || '2020'} · ${hole.side} · ${hole.positionMm}mm`,
  };
};

const syncLinkedScrews = (source: DIYSceneItem[]) => {
  const profiles = new Map(source.filter((item) => item.kind === 'profile').map((item) => [item.id, item]));
  return source.flatMap((item) => {
    if (item.kind !== 'screw' || item.autoGenerated === false || !item.linkedProfileId || !item.linkedHoleId) return [item];
    const profile = profiles.get(item.linkedProfileId);
    const hole = profile?.holes?.find((entry) => entry.id === item.linkedHoleId);
    // Some early design files kept the link pair but omitted autoGenerated.
    // A missing or unrelated hole does not establish ownership of a loose screw.
    if (item.autoGenerated == null && (!profile || !hole || hole.type !== 'through' ||
      screwHeadForHole(hole) !== 'button_socket' || item.screwHead !== 'button_socket')) return [item];
    if (!profile || !hole || !screwHeadForHole(hole)) return [];
    const transform = linkedScrewTransform(profile, hole, source);
    const accessoryProfileSize = profileAccessorySeriesFromVariant(profile.variantId);
    const orderSpec = getDiyScrewOrderSpec(accessoryProfileSize, screwHeadForHole(hole) || item.screwHead, transform.lengthMm);
    return [{
      ...item,
      position: transform.position,
      rotation: transform.rotation,
      height: orderSpec.lengthMm,
      accessoryProfileSize,
      quantity: Math.max(item.quantity, profile.quantity),
      screwHead: screwHeadForHole(hole) || item.screwHead,
    }];
  });
};

export const withAutoFilledScrews = (source: DIYSceneItem[]) => {
  const next = [...source];
  const linkedKeys = new Set(next
    .filter((item) => item.kind === 'screw' && item.linkedProfileId && item.linkedHoleId)
    .map((item) => `${item.linkedProfileId}:${item.linkedHoleId}`));
  source.filter((item) => item.kind === 'profile').forEach((profile) => {
    (profile.holes || []).forEach((hole) => {
      const key = `${profile.id}:${hole.id}`;
      if (!screwHeadForHole(hole) || linkedKeys.has(key)) return;
      const screw = createLinkedScrew(profile, hole, next);
      if (!screw) return;
      next.push(screw);
      linkedKeys.add(key);
    });
  });
  return syncLinkedScrews(next);
};

type ProfileSnap = {
  position: THREE.Vector3;
  point: THREE.Vector3;
  label: 'end' | 'side' | 'offset';
  alignment: 'start' | 'center' | 'end';
  key: string;
  targetItemId: string;
  targetName: string;
  targetPort: string;
  movingPort: string;
  targetEndDistances: { left: number; right: number };
  flushFaces?: Array<{
    center: THREE.Vector3;
    size: THREE.Vector3;
  }>;
};

type SnapAlignment = 'auto' | ProfileSnap['alignment'];

type AccessoryPlacement = {
  position: THREE.Vector3;
  rotation: Vec3;
  targetProfileIds: string[];
  key: string;
  joint: boolean;
  underRail?: boolean;
  tappedProfileEnds?: Array<{ id: string; end: 'left' | 'right' }>;
  profileAdjustments?: Array<{
    id: string;
    length: number;
    position: Vec3;
    shiftLeftMm?: number;
  }>;
};

type ProfileBox = {
  center: THREE.Vector3;
  axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  halfSizes: [number, number, number];
};

const profileBox = (item: DIYSceneItem, group: THREE.Group, position = group.position): ProfileBox => {
  const dimensions = profileDimensions(item);
  return {
    center: position.clone(),
    axes: [
      new THREE.Vector3(1, 0, 0).applyQuaternion(group.quaternion).normalize(),
      new THREE.Vector3(0, 1, 0).applyQuaternion(group.quaternion).normalize(),
      new THREE.Vector3(0, 0, 1).applyQuaternion(group.quaternion).normalize(),
    ],
    halfSizes: [dimensions.length / 2, dimensions.height / 2, dimensions.width / 2],
  };
};

const profileBoxFromItem = (item: DIYSceneItem): ProfileBox => {
  const dimensions = profileDimensions(item);
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
    THREE.MathUtils.degToRad(item.rotation[0]),
    THREE.MathUtils.degToRad(item.rotation[1]),
    THREE.MathUtils.degToRad(item.rotation[2]),
  ));
  return {
    center: new THREE.Vector3(
      item.position[0] / SCENE_SCALE,
      item.position[1] / SCENE_SCALE,
      item.position[2] / SCENE_SCALE,
    ),
    axes: [
      new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize(),
    ],
    halfSizes: [dimensions.length / 2, dimensions.height / 2, dimensions.width / 2],
  };
};

type CabinetDoorOpening = {
  has3030Frame?: boolean;
  has2047Frame?: boolean;
  profileIds: string[];
  outer: { left: number; right: number; bottom: number; top: number };
  inner: { left: number; right: number; bottom: number; top: number };
  boundaryCenters: { left: number; right: number };
  columnIndex: number;
  columnCount: number;
  frontZ: number;
  key: string;
};

const projectedBoxExtent = (box: ProfileBox, axis: THREE.Vector3) => box.axes.reduce((sum, boxAxis, index) => (
  sum + box.halfSizes[index] * Math.abs(boxAxis.dot(axis))
), 0);

export const detectCabinetDoorOpenings = (
  source: DIYSceneItem[],
  preferredProfileIds?: Set<string>,
): CabinetDoorOpening[] => {
  const detect = (profiles: DIYSceneItem[]) => {
    if (profiles.length < 4) return [];
    // Remove transform noise before flooring leaf cuts (e.g. 483.99999999999994).
    const mm = (value: number) => Number((value * SCENE_SCALE).toFixed(8));
    const worldX = new THREE.Vector3(1, 0, 0);
    const worldY = new THREE.Vector3(0, 1, 0);
    const worldZ = new THREE.Vector3(0, 0, 1);
    const entries = profiles.map((profile) => {
      const box = profileBoxFromItem(profile.autoCapTrim?.length ? adjustCapCut(profile, profile.autoCapTrim, true) : profile);
      const longAxis = box.axes[0];
      const xExtent = projectedBoxExtent(box, worldX);
      const yExtent = projectedBoxExtent(box, worldY);
      const zExtent = projectedBoxExtent(box, worldZ);
      return {
        profile,
        box,
        xExtent,
        yExtent,
        frontSurface: box.center.z + zExtent,
        horizontal: Math.abs(longAxis.dot(worldX)) >= 0.82,
        vertical: Math.abs(longAxis.dot(worldY)) >= 0.82,
      };
    });
    const frontMost = Math.max(...entries.map((entry) => entry.frontSurface));
    const front = entries.filter((entry) => frontMost - entry.frontSurface <= 0.26);
    const horizontal = front.filter((entry) => entry.horizontal).sort((a, b) => a.box.center.y - b.box.center.y);
    const vertical = front.filter((entry) => entry.vertical).sort((a, b) => a.box.center.x - b.box.center.x);
    if (horizontal.length < 2 || vertical.length < 2) return [];
    const frameTolerance = 0.6;
    const columnCount = vertical.length - 1;
    const drawerSlideEntries = !(preferredProfileIds && preferredProfileIds.size >= 4)
      ? source
          .filter((item) => item.kind === 'shelf_support' && item.shelfSupportType === 'drawer_slide_pair')
          .map((item) => ({
            x: item.position[0] / SCENE_SCALE,
            topY: (item.position[1] + (item.height || 45) / 2) / SCENE_SCALE,
          }))
      : [];
    return vertical.slice(0, -1).flatMap((left, columnIndex) => {
      const right = vertical[columnIndex + 1];
      const spanning = horizontal.filter(entry =>
        entry.box.center.x - entry.xExtent <= left.box.center.x + left.xExtent + 0.01
        && entry.box.center.x + entry.xExtent >= right.box.center.x - right.xExtent - 0.01);
      const defaultBottom = spanning.find(entry => [left, right].every(post =>
        Math.abs(post.box.center.y - post.yExtent - (entry.box.center.y - entry.yExtent)) <= frameTolerance));
      const top = [...spanning].reverse().find(entry => [left, right].every(post =>
        Math.abs(post.box.center.y + post.yExtent - (entry.box.center.y + entry.yExtent)) <= frameTolerance));
      if (!defaultBottom || !top || defaultBottom === top) return [];
      const columnSlides = drawerSlideEntries.filter(
        (slide) => slide.x >= left.box.center.x - left.xExtent && slide.x <= right.box.center.x + right.xExtent,
      );
      const maxSlideTopY = columnSlides.length ? Math.max(...columnSlides.map((slide) => slide.topY)) : -Infinity;
      const bottom = Number.isFinite(maxSlideTopY)
        ? (spanning.find((entry) => entry !== top && entry.box.center.y - entry.yExtent >= maxSlideTopY - 0.02) || defaultBottom)
        : defaultBottom;
      if (!bottom || bottom === top) return [];
      const outer = {
        left: mm(left.box.center.x - left.xExtent),
        right: mm(right.box.center.x + right.xExtent),
        bottom: mm(bottom.box.center.y - bottom.yExtent),
        top: mm(top.box.center.y + top.yExtent),
      };
      const inner = {
        left: mm(left.box.center.x + left.xExtent),
        right: mm(right.box.center.x - right.xExtent),
        bottom: mm(bottom.box.center.y + bottom.yExtent),
        top: mm(top.box.center.y - top.yExtent),
      };
      if (inner.right - inner.left < 20 || inner.top - inner.bottom < 20) return [];
      const profileIds = [left.profile.id, right.profile.id, bottom.profile.id, top.profile.id];
      return [{
        profileIds,
        has3030Frame: [left, right, bottom, top].some(entry => entry.profile.variantId?.startsWith('3030')),
        has2047Frame: [left, right, bottom, top].some(entry => entry.profile.variantId === '2047'),
        outer,
        inner,
        boundaryCenters: {
          left: left.box.center.x * SCENE_SCALE,
          right: right.box.center.x * SCENE_SCALE,
        },
        columnIndex,
        columnCount,
        frontZ: Math.max(left.frontSurface, right.frontSurface, bottom.frontSurface, top.frontSurface) * SCENE_SCALE,
        key: `${profileIds.slice().sort().join(':')}:CABINET-DOOR`,
      } satisfies CabinetDoorOpening];
    });
  };

  const allProfiles = source.filter((item) => item.kind === 'profile');
  if (preferredProfileIds && preferredProfileIds.size >= 4) {
    const preferred = detect(allProfiles).filter((opening) => (
      opening.profileIds.every((profileId) => preferredProfileIds.has(profileId))
    ));
    if (preferred.length) return preferred;
  }
  return detect(allProfiles);
};

const cabinetDoorBounds = (opening: CabinetDoorOpening, overlay: DIYDoorOverlay) => {
  const internalSeamHalf = CABINET_DOOR_PERIMETER_GAP_MM / 2;
  if (overlay === 'full') {
    return {
      left: opening.columnIndex === 0
        ? opening.outer.left + CABINET_DOOR_PERIMETER_GAP_MM
        : opening.boundaryCenters.left + internalSeamHalf,
      right: opening.columnIndex === opening.columnCount - 1
        ? opening.outer.right - CABINET_DOOR_PERIMETER_GAP_MM
        : opening.boundaryCenters.right - internalSeamHalf,
      bottom: opening.outer.bottom + CABINET_DOOR_PERIMETER_GAP_MM,
      top: opening.outer.top - CABINET_DOOR_PERIMETER_GAP_MM,
    };
  }
  if (overlay === 'half') {
    return {
      left: opening.columnIndex === 0
        ? (opening.outer.left + opening.inner.left) / 2 + CABINET_DOOR_PERIMETER_GAP_MM
        : opening.boundaryCenters.left + internalSeamHalf,
      right: opening.columnIndex === opening.columnCount - 1
        ? (opening.outer.right + opening.inner.right) / 2 - CABINET_DOOR_PERIMETER_GAP_MM
        : opening.boundaryCenters.right - internalSeamHalf,
      bottom: opening.outer.bottom + CABINET_DOOR_PERIMETER_GAP_MM,
      top: opening.outer.top - CABINET_DOOR_PERIMETER_GAP_MM,
    };
  }
  return {
    left: opening.inner.left + CABINET_DOOR_PERIMETER_GAP_MM,
    right: opening.inner.right - CABINET_DOOR_PERIMETER_GAP_MM,
    bottom: opening.inner.bottom + CABINET_DOOR_PERIMETER_GAP_MM,
    top: opening.inner.top - CABINET_DOOR_PERIMETER_GAP_MM,
  };
};

export const isCabinetDoorHingeOnInteriorPost = (
  opening: Pick<CabinetDoorOpening, 'columnIndex' | 'columnCount'>,
  hingeSide: 'left' | 'right',
): boolean => (
  (hingeSide === 'left' && opening.columnIndex > 0)
  || (hingeSide === 'right' && opening.columnIndex < opening.columnCount - 1)
);

const cabinetDoorLeafBounds = (
  opening: CabinetDoorOpening,
  overlay: DIYDoorOverlay,
  leafMode: DIYDoorLeafMode,
  pairSide?: DIYDoorPairSide,
) => {
  const bounds = cabinetDoorBounds(opening, overlay);
  if (leafMode !== 'double' || !pairSide) return bounds;
  // Both leaves share the opening's fixed centre even when their overlays differ.
  const center = (opening.inner.left + opening.inner.right) / 2;
  const seamHalf = CABINET_DOOR_PERIMETER_GAP_MM / 2;
  return pairSide === 'left'
    ? { ...bounds, right: center - seamHalf }
    : { ...bounds, left: center + seamHalf };
};

const cabinetDoorOpeningAttachmentKey = (
  opening: CabinetDoorOpening,
  leafMode: DIYDoorLeafMode,
  pairSide?: DIYDoorPairSide,
) => leafMode === 'double' && pairSide
  ? `${opening.key}:DOUBLE:${pairSide}`
  : opening.key;

export const fitCabinetDoorToOpening = (
  item: DIYSceneItem, opening: CabinetDoorOpening, preserveExistingInset = false,
): DIYSceneItem => {
  const frame = opening.has3030Frame ? '3030' : opening.has2047Frame ? '2047' : undefined;
  const leafMode: DIYDoorLeafMode = item.doorLeafMode || (item.attachmentKey?.includes(':DOUBLE:') ? 'double' : 'single');
  const pairSide: DIYDoorPairSide | undefined = leafMode === 'double'
    ? item.doorPairSide || (item.attachmentKey?.includes(':DOUBLE:right') ? 'right' : 'left')
    : undefined;
  const hingeSide: 'left' | 'right' = pairSide || item.openingSide || 'left';
  const baseRequestedOverlay: DIYDoorOverlay =
    item.doorOverlay === 'half' && item.doorOuterOverlay === 'full' ? 'full' : (item.doorOverlay || 'full');
  // Reopening an existing assembly must not silently resize a manufactured leaf.
  const requestedOverlay = preserveExistingInset && item.doorOverlay === 'inset'
    ? 'inset' : clampDoorOverlayForFrame(baseRequestedOverlay, frame, item.doorMaterial);
  const hingeOnInteriorPost = isCabinetDoorHingeOnInteriorPost(opening, hingeSide);
  // Shared middle posts only leave half a post width per side, so any leaf hinged
  // on an interior post physically mounts with a half-overlay (half-cranked) hinge.
  const overlay: DIYDoorOverlay = requestedOverlay === 'full' && hingeOnInteriorPost ? 'half' : requestedOverlay;
  const touchesOuterPost = opening.columnIndex === 0 || opening.columnIndex === opening.columnCount - 1;
  const doorOuterOverlay: 'full' | 'half' | undefined =
    overlay !== 'inset' && leafMode === 'single' && touchesOuterPost && hingeOnInteriorPost && requestedOverlay === 'full'
      ? 'full'
      : undefined;
  const bounds = cabinetDoorLeafBounds(opening, doorOuterOverlay === 'full' ? 'full' : overlay, leafMode, pairSide);
  // Row subdivision is part of the attachment key, so JSON reloads and
  // attached-door resizes preserve each leaf rather than refitting a full-height door.
  const rowMatch = item.attachmentKey?.match(/:ROWS:(\d+):(\d+)$/);
  const rowCount = rowMatch ? Math.max(1, Number(rowMatch[1])) : 1;
  const rowIndex = rowMatch ? Math.min(rowCount - 1, Number(rowMatch[2])) : 0;
  if (rowCount > 1) {
    const pitch = (opening.outer.top - opening.outer.bottom) / rowCount;
    if (rowIndex > 0) bounds.bottom = opening.outer.bottom + rowIndex * pitch + CABINET_DOOR_PERIMETER_GAP_MM / 2;
    if (rowIndex < rowCount - 1) bounds.top = opening.outer.bottom + (rowIndex + 1) * pitch - CABINET_DOOR_PERIMETER_GAP_MM / 2;
  }
  const width = Math.max(1, Math.floor(bounds.right - bounds.left));
  const height = Math.max(1, Math.floor(bounds.top - bounds.bottom));
  // Keep the 3mm meeting seam exact; the sub-mm cutting remainder belongs
  // at the outside edge, never between the paired leaves.
  const centerX = pairSide === 'left' ? bounds.right - width / 2
    : pairSide === 'right' ? bounds.left + width / 2
      : (bounds.left + bounds.right) / 2;
  const renderedThickness = cabinetDoorRenderedThickness(item);
  const frontOffset = overlay === 'inset'
    ? -(renderedThickness / 2 + CABINET_DOOR_FACE_GAP_MM)
    : renderedThickness / 2 + CABINET_DOOR_FACE_GAP_MM;
  return {
    ...item,
    doorOverlay: overlay,
    doorOuterOverlay,
    width,
    height,
    position: [
      centerX,
      Number(((bounds.bottom + bounds.top) / 2).toFixed(2)),
      Number((opening.frontZ + frontOffset).toFixed(2)),
    ],
    rotation: [0, 0, 0],
    doorLeafMode: leafMode,
    doorPairSide: pairSide,
    openingSide: hingeSide,
    lockedPosition: true,
    autoGenerated: true,
    attachedProfileIds: opening.profileIds,
    attachmentKey: cabinetDoorOpeningAttachmentKey(opening, leafMode, pairSide) + (rowCount > 1 ? `:ROWS:${rowCount}:${rowIndex}` : ''),
    quantity: 1,
  };
};

const cabinetDoorFitsSheet = (door: Pick<DIYSceneItem, 'width' | 'height' | 'doorMaterial'>) => {
  const width = door.width || 0;
  const height = door.height || 0;
  return width > 0 && height > 0 && Math.min(width, height) <= (door.doorMaterial === 'marine' ? 1200 : 1500) && Math.max(width, height) <= (door.doorMaterial === 'marine' ? 2400 : 3000);
};

const buildSheetSizedCabinetDoors = (opening: CabinetDoorOpening, template: DIYSceneItem): DIYSceneItem[] => {
  // One or two vertical leaves keep hinges on the existing left/right posts.
  // For tall openings, stack rows rather than inventing unsupported centre hinges.
  const layouts = [1, 2].filter(columns => template.doorLeafMode !== 'double' || columns === 2)
    .flatMap(columns => Array.from({ length: 16 }, (_, index) => ({ columns, rows: index + 1 })))
    .sort((a, b) => a.columns * a.rows - b.columns * b.rows || a.rows - b.rows);
  for (const { columns, rows } of layouts) {
    const doors = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => {
      const mode = columns === 2 ? 'double' : 'single';
      const side = columns === 2 ? (column === 0 ? 'left' : 'right') : undefined;
      return fitCabinetDoorToOpening({
        ...template,
        id: `${template.id}:LEAF:${rows}:${row}:${column}`,
        doorLeafMode: mode, doorPairSide: side, openingSide: side || template.openingSide || 'left',
        attachmentKey: cabinetDoorOpeningAttachmentKey(opening, mode, side) + (rows > 1 ? `:ROWS:${rows}:${row}` : ''),
      }, opening);
    })).flat();
    if (doors.every(cabinetDoorFitsSheet)) return doors;
  }
  return [];
};

export interface CabinetDoorPositionDescriptor {
  sequenceIndex: number;
  totalDoors: number;
  columnNumber?: number;
  totalColumns?: number;
  tierIndex?: number;
  tierCount?: number;
  doorOverlay: DIYDoorOverlay;
  openingSide: 'left' | 'right';
  doorLeafMode: DIYDoorLeafMode;
  doorPairSide?: DIYDoorPairSide;
  locationLabel: Record<Language, string>;
}

export const describeSceneCabinetDoors = (source: DIYSceneItem[]): Map<string, CabinetDoorPositionDescriptor> => {
  const result = new Map<string, CabinetDoorPositionDescriptor>();
  const doors = source.filter((item) => !item.catalogPreviewOnly && item.kind === 'cabinet_door');
  if (!doors.length) return result;

  const profiles = source.filter((item) => !item.catalogPreviewOnly && item.kind === 'profile');
  const postXs: number[] = [];
  if (profiles.length >= 2) {
    const worldX = new THREE.Vector3(1, 0, 0);
    const worldY = new THREE.Vector3(0, 1, 0);
    const worldZ = new THREE.Vector3(0, 0, 1);
    const entries = profiles.map((profile) => {
      const box = profileBoxFromItem(profile.autoCapTrim?.length ? adjustCapCut(profile, profile.autoCapTrim, true) : profile);
      const longAxis = box.axes[0];
      return {
        centerX: box.center.x * SCENE_SCALE,
        frontSurface: box.center.z + projectedBoxExtent(box, worldZ),
        vertical: Math.abs(longAxis.dot(worldY)) >= 0.82 && Math.abs(longAxis.dot(worldX)) < 0.3,
      };
    });
    const frontMost = Math.max(...entries.map((entry) => entry.frontSurface));
    const rawXs = entries
      .filter((entry) => entry.vertical && frontMost - entry.frontSurface <= 0.26)
      .map((entry) => entry.centerX)
      .sort((a, b) => a - b);
    rawXs.forEach((x) => {
      if (!postXs.length || Math.abs(x - postXs[postXs.length - 1]) > 2) postXs.push(x);
    });
  }

  const totalColumns = postXs.length >= 2 ? postXs.length - 1 : undefined;
  const resolveColumnIndex = (cx: number): number | undefined => {
    if (!totalColumns) return undefined;
    for (let i = 0; i < totalColumns; i++) {
      if (cx >= postXs[i] - 5 && cx <= postXs[i + 1] + 5) return i;
    }
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < totalColumns; i++) {
      const mid = (postXs[i] + postXs[i + 1]) / 2;
      const dist = Math.abs(cx - mid);
      if (dist < bestDist) { bestDist = dist; best = i; }
    }
    return best;
  };

  type Meta = {
    door: DIYSceneItem;
    colIdx?: number;
    slotX: number;
    tierIndex: number;
    tierCount: number;
  };
  const metas: Meta[] = doors.map((door) => ({
    door,
    colIdx: resolveColumnIndex(door.position[0]),
    slotX: door.position[0],
    tierIndex: 1,
    tierCount: 1,
  }));

  // Group vertically stacked leaves occupying the same horizontal slot (~same X).
  const slots: Meta[][] = [];
  [...metas].sort((a, b) => a.door.position[0] - b.door.position[0]).forEach((meta) => {
    const existing = slots.find((slot) => Math.abs(slot[0].door.position[0] - meta.door.position[0]) <= 5);
    if (existing) existing.push(meta);
    else slots.push([meta]);
  });
  slots.forEach((slot) => {
    slot.sort((a, b) => a.door.position[1] - b.door.position[1]);
    const avgX = slot.reduce((sum, m) => sum + m.door.position[0], 0) / slot.length;
    slot.forEach((meta, idx) => {
      meta.slotX = avgX;
      meta.tierIndex = idx + 1;
      meta.tierCount = slot.length;
    });
  });

  metas.sort((a, b) => (
    ((a.colIdx ?? 0) - (b.colIdx ?? 0))
    || (Math.abs(a.slotX - b.slotX) > 5 ? a.slotX - b.slotX : 0)
    || (a.door.position[1] - b.door.position[1])
  ));

  const totalDoors = metas.length;
  metas.forEach((meta, idx) => {
    const sequenceIndex = idx + 1;
    const { door, colIdx, tierIndex, tierCount } = meta;
    const columnNumber = colIdx !== undefined ? colIdx + 1 : undefined;
    const leafMode: DIYDoorLeafMode = door.doorLeafMode || (door.attachmentKey?.includes(':DOUBLE:') ? 'double' : 'single');
    const pairSide: DIYDoorPairSide | undefined = leafMode === 'double'
      ? (door.doorPairSide || (door.attachmentKey?.includes(':DOUBLE:right') ? 'right' : 'left'))
      : undefined;
    const openingSide: 'left' | 'right' = pairSide || door.openingSide || 'left';
    const doorOverlay: DIYDoorOverlay = door.doorOverlay || 'full';

    const leafCn = leafMode === 'double' ? (pairSide === 'right' ? '对开右扇' : '对开左扇') : '单开门';
    const leafEn = leafMode === 'double' ? (pairSide === 'right' ? 'Right pair leaf' : 'Left pair leaf') : 'Single leaf';
    const leafJp = leafMode === 'double' ? (pairSide === 'right' ? '両開き右扉' : '両開き左扉') : '片開き扉';

    const tierCn = tierCount > 1 ? (tierCount === 2 ? (tierIndex === 1 ? '下段' : '上段') : `自下第${tierIndex}段`) : '';
    const tierEn = tierCount > 1 ? (tierCount === 2 ? (tierIndex === 1 ? 'lower' : 'upper') : `tier ${tierIndex}`) : '';
    const tierJp = tierCount > 1 ? (tierCount === 2 ? (tierIndex === 1 ? '下段' : '上段') : `下から${tierIndex}段`) : '';

    const colCn = totalColumns && totalColumns > 1 && columnNumber ? `第${columnNumber}列` : (totalColumns === 1 ? '单列' : '');
    const colEn = totalColumns && totalColumns > 1 && columnNumber ? `Col ${columnNumber}` : (totalColumns === 1 ? 'Single bay' : '');
    const colJp = totalColumns && totalColumns > 1 && columnNumber ? `${columnNumber}列目` : (totalColumns === 1 ? '単列' : '');

    const detailCn = [colCn + tierCn, leafCn].filter(Boolean).join('·');
    const detailEn = [[colEn, tierEn].filter(Boolean).join(' '), leafEn].filter(Boolean).join(' · ');
    const detailJp = [colJp + tierJp, leafJp].filter(Boolean).join('・');

    const locationLabel: Record<Language, string> = totalDoors > 1
      ? {
          cn: `左起第${sequenceIndex}扇${detailCn ? `（${detailCn}）` : ''}`,
          en: `Door #${sequenceIndex} from left${detailEn ? ` (${detailEn})` : ''}`,
          jp: `左から${sequenceIndex}枚目${detailJp ? `（${detailJp}）` : ''}`,
        }
      : {
          cn: `单扇柜门${detailCn ? `（${detailCn}）` : ''}`,
          en: `Single cabinet door${detailEn ? ` (${detailEn})` : ''}`,
          jp: `扉1枚${detailJp ? `（${detailJp}）` : ''}`,
        };

    result.set(door.id, {
      sequenceIndex,
      totalDoors,
      columnNumber,
      totalColumns,
      tierIndex: tierCount > 1 ? tierIndex : undefined,
      tierCount: tierCount > 1 ? tierCount : undefined,
      doorOverlay,
      openingSide,
      doorLeafMode: leafMode,
      doorPairSide: pairSide,
      locationLabel,
    });
  });

  return result;
};
const endCapPlacementForProfile = (profile: DIYSceneItem, end: 'left' | 'right') => {
  const box = profileBoxFromItem(profile);
  const direction = end === 'left' ? -1 : 1;
  const capThickness = END_CAP_THICKNESS_MM / SCENE_SCALE;
  const position = box.center.clone().addScaledVector(
    box.axes[0],
    direction * (box.halfSizes[0] + capThickness / 2),
  );
  return {
    position: position.toArray().map(n => Number((n * SCENE_SCALE).toFixed(8)) || 0) as Vec3,
    rotation: profile.rotation,
    key: endKey(profile.id, end),
  };
};

const teeConnectorBoxFromItem = (item: DIYSceneItem): ProfileBox => {
  const coreSize = Math.max(10, Number(String(item.accessoryProfileSize || '2020').slice(0, 2)) || 20) / SCENE_SCALE;
  const half = coreSize / 2;
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
    THREE.MathUtils.degToRad(item.rotation[0]),
    THREE.MathUtils.degToRad(item.rotation[1]),
    THREE.MathUtils.degToRad(item.rotation[2]),
    'XYZ',
  ));
  return {
    center: new THREE.Vector3(
      item.position[0] / SCENE_SCALE,
      item.position[1] / SCENE_SCALE,
      item.position[2] / SCENE_SCALE,
    ),
    axes: [
      new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize(),
    ],
    halfSizes: [half, half, half],
  };
};

const teeConnectorWorldPorts = (item: DIYSceneItem) => {
  const box = teeConnectorBoxFromItem(item);
  const halfSize = box.halfSizes[0];
  // No.9's three profile-mating faces are local +X, -Y, +Z.
  const portNormals = [
    box.axes[0].clone(),
    box.axes[1].clone().multiplyScalar(-1),
    box.axes[2].clone(),
  ] as const;
  return {
    box,
    center: box.center,
    halfSize,
    moduleSize: halfSize * 2,
    ports: portNormals.map((normal, portIndex) => ({
      portIndex,
      normal,
      faceCenter: box.center.clone().addScaledVector(normal, halfSize),
    })),
  };
};

const profileAccessorySeries = (item: DIYSceneItem): DIYAccessoryProfileSize | null => {
  if (item.kind !== 'profile') return null;
  return profileAccessorySeriesFromVariant(item.variantId);
};

const dominantAccessoryProfileSeries = (
  source: DIYSceneItem[],
  supportedSizes: readonly DIYAccessoryProfileSize[] = ACCESSORY_PROFILE_SIZES,
): DIYAccessoryProfileSize | null => {
  const supported = new Set(supportedSizes);
  const counts = new Map<DIYAccessoryProfileSize, number>();
  source.forEach((item) => {
    const series = profileAccessorySeries(item);
    if (!series || !supported.has(series)) return;
    counts.set(series, (counts.get(series) || 0) + 1);
  });
  return [...counts.entries()]
    .sort((first, second) => (
      second[1] - first[1]
      || ACCESSORY_PROFILE_SIZES.indexOf(first[0]) - ACCESSORY_PROFILE_SIZES.indexOf(second[0])
    ))[0]?.[0] || null;
};

const closestSegmentPoints = (
  firstStart: THREE.Vector3,
  firstEnd: THREE.Vector3,
  secondStart: THREE.Vector3,
  secondEnd: THREE.Vector3,
) => {
  const firstDirection = firstEnd.clone().sub(firstStart);
  const secondDirection = secondEnd.clone().sub(secondStart);
  const originDelta = firstStart.clone().sub(secondStart);
  const a = firstDirection.dot(firstDirection);
  const e = secondDirection.dot(secondDirection);
  const b = firstDirection.dot(secondDirection);
  const c = firstDirection.dot(originDelta);
  const f = secondDirection.dot(originDelta);
  const denominator = a * e - b * b;
  let firstT = denominator > 1e-8 ? THREE.MathUtils.clamp((b * f - c * e) / denominator, 0, 1) : 0;
  let secondT = THREE.MathUtils.clamp((b * firstT + f) / Math.max(e, 1e-8), 0, 1);
  firstT = THREE.MathUtils.clamp((b * secondT - c) / Math.max(a, 1e-8), 0, 1);
  return {
    first: firstStart.clone().addScaledVector(firstDirection, firstT),
    second: secondStart.clone().addScaledVector(secondDirection, secondT),
  };
};

const accessoryPlacementRotation = (firstAxis: THREE.Vector3, secondAxis?: THREE.Vector3): Vec3 => {
  const localX = firstAxis.clone().normalize();
  let localY = secondAxis?.clone().normalize() || new THREE.Vector3(0, 1, 0);
  if (Math.abs(localX.dot(localY)) > 0.98) {
    localY = Math.abs(localX.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  }
  const localZ = new THREE.Vector3().crossVectors(localX, localY).normalize();
  localY = new THREE.Vector3().crossVectors(localZ, localX).normalize();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(localX, localY, localZ));
  const euler = new THREE.Euler().setFromQuaternion(quaternion, 'XYZ');
  return [
    normalizeQuarterTurnDegrees(THREE.MathUtils.radToDeg(euler.x)),
    normalizeQuarterTurnDegrees(THREE.MathUtils.radToDeg(euler.y)),
    normalizeQuarterTurnDegrees(THREE.MathUtils.radToDeg(euler.z)),
  ];
};

const teeConnectorPlacementRotation = (
  portDirections: [THREE.Vector3, THREE.Vector3, THREE.Vector3],
): Vec3 => {
  // No.9's three profile-mating faces are local +X, -Y and +Z. Try every
  // profile-to-face assignment and keep the right-handed basis whose third
  // face also points toward the remaining profile. The circular installation
  // openings belong on the opposite, externally visible faces.
  const permutations = [
    [0, 1, 2], [0, 2, 1],
    [1, 0, 2], [1, 2, 0],
    [2, 0, 1], [2, 1, 0],
  ];
  for (const [xIndex, negativeYIndex, zIndex] of permutations) {
    const localX = portDirections[xIndex].clone().normalize();
    const localY = portDirections[negativeYIndex].clone().normalize().multiplyScalar(-1);
    const localZ = new THREE.Vector3().crossVectors(localX, localY).normalize();
    if (localZ.dot(portDirections[zIndex]) > 0.9) {
      return accessoryPlacementRotation(localX, localY);
    }
  }
  return accessoryPlacementRotation(portDirections[0], portDirections[1]);
};

export const accessoryPlacementCandidates = (
  accessory: DIYSceneItem,
  items: DIYSceneItem[],
): AccessoryPlacement[] => {
  if (!isConnectionAccessoryKind(accessory.kind)) return [];
  const series = accessory.accessoryProfileSize || '2020';
  const profiles = items.filter((item) => item.kind === 'profile' && profileAccessorySeries(item) === series);
  const candidates: AccessoryPlacement[] = [];
  const singleProfileCandidates: AccessoryPlacement[] = [];

  const accessoryOutsideBothProfiles = (
    position: THREE.Vector3,
    rotation: Vec3,
    firstBox: ProfileBox,
    secondBox: ProfileBox,
    targetProfileIds: string[],
  ) => {
    // The plate/bracket local X/Y footprint is intentionally modeled from
    // its two seating directions. Treat its physical thickness as an OBB and
    // reject any candidate whose body enters either profile. Touching the
    // profile face is allowed; positive volume overlap is not.
    const dimensions = getAccessoryDimensions(accessory.kind as DIYConnectionKind, series);
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      THREE.MathUtils.degToRad(rotation[0]),
      THREE.MathUtils.degToRad(rotation[1]),
      THREE.MathUtils.degToRad(rotation[2]),
      'XYZ',
    ));
    const axes = [
      new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize(),
    ] as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    // This helper is used by the centered flat No.7 plates. Full-width cast
    // No.1/No.2 seats use their dedicated two-arm collision boxes below.
    const center = position.clone();
    const accessoryBox: ProfileBox = {
      center,
      axes,
      halfSizes: [
        Math.max(1, dimensions.width) / SCENE_SCALE / 2,
        Math.max(1, dimensions.height) / SCENE_SCALE / 2,
        Math.max(1, dimensions.thickness) / SCENE_SCALE / 2,
      ],
    };
    if (
      orientedBoxesOverlap(accessoryBox, firstBox, 0.001)
      || orientedBoxesOverlap(accessoryBox, secondBox, 0.001)
    ) return false;

    if (accessory.kind === 'l_connector') {
      // Reject a face whose complete body enters a third profile; the opposite
      // clear face remains available and its rotation is automatically flipped.
      const targetIds = new Set(targetProfileIds);
      const blockedByAnotherProfile = profiles.some((profile) => (
        !targetIds.has(profile.id)
        && orientedBoxesOverlap(accessoryBox, profileBoxFromItem(profile), 0.001)
      ));
      if (blockedByAnotherProfile) return false;
    }
    return true;
  };

  if (accessory.kind === 'tee_connector') {
    const moduleSize = Number(series.slice(0, 2)) / SCENE_SCALE;
    profiles.forEach((first, firstIndex) => profiles.slice(firstIndex + 1).forEach((second, secondOffset) => {
      profiles.slice(firstIndex + secondOffset + 2).forEach((third) => {
        const targetProfiles = [first, second, third] as const;
        const boxes = [profileBoxFromItem(first), profileBoxFromItem(second), profileBoxFromItem(third)] as const;
        if (
          Math.abs(boxes[0].axes[0].dot(boxes[1].axes[0])) > 0.15
          || Math.abs(boxes[0].axes[0].dot(boxes[2].axes[0])) > 0.15
          || Math.abs(boxes[1].axes[0].dot(boxes[2].axes[0])) > 0.15
        ) return;

        const segments = boxes.map((box) => ({
          start: box.center.clone().addScaledVector(box.axes[0], -box.halfSizes[0]),
          end: box.center.clone().addScaledVector(box.axes[0], box.halfSizes[0]),
        }));
        const pairPoints = [
          closestSegmentPoints(segments[0].start, segments[0].end, segments[1].start, segments[1].end),
          closestSegmentPoints(segments[0].start, segments[0].end, segments[2].start, segments[2].end),
          closestSegmentPoints(segments[1].start, segments[1].end, segments[2].start, segments[2].end),
        ];
        if (pairPoints.some((pair) => pair.first.distanceTo(pair.second) > moduleSize * 1.85)) return;

        const jointCenter = pairPoints.reduce((sum, pair) => (
          sum.add(pair.first).add(pair.second)
        ), new THREE.Vector3()).multiplyScalar(1 / 6);
        const endpoints = boxes.map((box) => {
          const left = box.center.clone().addScaledVector(box.axes[0], -box.halfSizes[0]);
          const right = box.center.clone().addScaledVector(box.axes[0], box.halfSizes[0]);
          const side = left.distanceTo(jointCenter) <= right.distanceTo(jointCenter) ? -1 : 1;
          const point = side < 0 ? left : right;
          const farPoint = side < 0 ? right : left;
          return {
            point,
            farPoint,
            side,
            end: (side < 0 ? 'left' : 'right') as 'left' | 'right',
            portDirection: box.axes[0].clone().multiplyScalar(-side).normalize(),
          };
        });
        if (endpoints.some((endpoint) => (
          endpoint.point.distanceTo(jointCenter) > moduleSize * 1.85
          || endpoint.farPoint.clone().sub(jointCenter).dot(endpoint.portDirection) <= moduleSize * 0.55
        ))) return;

        // Resolve the true corner node directly from the three orthogonal profile
        // centerlines so a full-length corner post (+M/2) and two side-butted
        // rails (-M/2) never pull the cube off-axis toward shortened segment ends.
        const targetProfileIdSet = new Set(targetProfiles.map((p) => p.id));
        const supportScore = (axis: THREE.Vector3, coord: number, ownerId: string) => {
          let score = 0;
          items.forEach((other) => {
            if (targetProfileIdSet.has(other.id)) return;
            if (other.lockedPosition && other.attachedProfileIds?.includes(ownerId)) score += 3;
            if (other.kind !== 'profile' && other.kind !== 'tee_connector') return;
            const otherCoord = new THREE.Vector3(...other.position).divideScalar(SCENE_SCALE).dot(axis);
            if (Math.abs(otherCoord - coord) <= 0.0045) score += 1;
          });
          return score;
        };
        const axisCoords: [number, number, number] = [0, 0, 0];
        for (let axisIdx = 0; axisIdx < 3; axisIdx += 1) {
          const u = boxes[axisIdx].axes[0];
          const idxA = (axisIdx + 1) % 3;
          const idxB = (axisIdx + 2) % 3;
          const coordA = boxes[idxA].center.dot(u);
          const coordB = boxes[idxB].center.dot(u);
          if (Math.abs(coordA - coordB) > moduleSize * 0.48) return;
          if (Math.abs(coordA - coordB) <= 0.0005) {
            axisCoords[axisIdx] = (coordA + coordB) / 2;
          } else {
            const scoreA = supportScore(u, coordA, targetProfiles[idxA].id);
            const scoreB = supportScore(u, coordB, targetProfiles[idxB].id);
            axisCoords[axisIdx] = scoreA > scoreB ? coordA : scoreB > scoreA ? coordB : (coordA + coordB) / 2;
          }
        }
        const basisMatrix = new THREE.Matrix3().set(
          boxes[0].axes[0].x, boxes[0].axes[0].y, boxes[0].axes[0].z,
          boxes[1].axes[0].x, boxes[1].axes[0].y, boxes[1].axes[0].z,
          boxes[2].axes[0].x, boxes[2].axes[0].y, boxes[2].axes[0].z,
        );
        if (Math.abs(basisMatrix.determinant()) < 0.5) return;
        const position = new THREE.Vector3(...axisCoords).applyMatrix3(basisMatrix.clone().invert());

        const placementRotation = teeConnectorPlacementRotation(
          endpoints.map((endpoint) => endpoint.portDirection) as [THREE.Vector3, THREE.Vector3, THREE.Vector3],
        );
        const rotQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(
          THREE.MathUtils.degToRad(placementRotation[0]),
          THREE.MathUtils.degToRad(placementRotation[1]),
          THREE.MathUtils.degToRad(placementRotation[2]),
          'XYZ',
        ));
        const teeCubeBox: ProfileBox = {
          center: position,
          axes: [
            new THREE.Vector3(1, 0, 0).applyQuaternion(rotQuat).normalize(),
            new THREE.Vector3(0, 1, 0).applyQuaternion(rotQuat).normalize(),
            new THREE.Vector3(0, 0, 1).applyQuaternion(rotQuat).normalize(),
          ],
          halfSizes: [moduleSize / 2, moduleSize / 2, moduleSize / 2],
        };
        if (profiles.some((other) => (
          !targetProfileIdSet.has(other.id)
          && orientedBoxesOverlap(teeCubeBox, profileBoxFromItem(other), 0.001)
        ))) return;

        const targetProfileIds = targetProfiles.map((profile) => profile.id);
        const candidateKey = `${targetProfileIds.slice().sort().join(':')}:TEE-3WAY`;
        const tappedProfileEnds = targetProfiles.map((profile, profileIndex) => ({
          id: profile.id,
          end: endpoints[profileIndex].end,
        }));
        const profileAdjustments = targetProfiles.flatMap((profile, profileIndex) => {
          const box = boxes[profileIndex];
          const endpoint = endpoints[profileIndex];
          const u = endpoint.portDirection;
          const desiredFace = position.clone().addScaledVector(u, moduleSize / 2);
          const nearDelta = desiredFace.clone().sub(endpoint.point).dot(u);
          if (nearDelta > moduleSize * 1.18 || nearDelta < -moduleSize * 0.68) return [];

          // If another locked tee connector already anchors the far end, measure
          // exact clear span between the two mating cube faces.
          const farLockedTee = items.find((other) => (
            other.kind === 'tee_connector'
            && other.lockedPosition
            && other.attachmentKey !== candidateKey
            && other.attachedProfileIds?.includes(profile.id)
            && new THREE.Vector3(...other.position).divideScalar(SCENE_SCALE).sub(box.center).dot(u) > 0
          ));
          const farLockedCenter = farLockedTee
            ? new THREE.Vector3(...farLockedTee.position).divideScalar(SCENE_SCALE)
            : null;
          const farCoord = farLockedCenter
            ? farLockedCenter.dot(u) - moduleSize / 2
            : endpoint.farPoint.dot(u);
          const currentLengthMm = Math.round(profile.length || box.halfSizes[0] * 2 * SCENE_SCALE);
          const desiredLengthMm = Math.abs(nearDelta) > 0.0005
            ? Math.round((farCoord - desiredFace.dot(u)) * SCENE_SCALE)
            : currentLengthMm;
          if (desiredLengthMm < MIN_PROFILE_LENGTH_MM) return [];

          const lateralOffset = position.clone().sub(box.center);
          lateralOffset.addScaledVector(u, -lateralOffset.dot(u));
          const canAlignLaterally = !farLockedCenter || (() => {
            const farLateral = farLockedCenter.clone().sub(position);
            farLateral.addScaledVector(u, -farLateral.dot(u));
            return farLateral.length() <= 0.0045;
          })();
          const nextLateralBase = canAlignLaterally
            ? box.center.clone().add(lateralOffset)
            : box.center.clone();
          const alongCenterCoord = farLockedCenter
            ? (desiredFace.dot(u) + farCoord) / 2
            : desiredFace.dot(u) + (desiredLengthMm / SCENE_SCALE) / 2;
          const nextCenter = nextLateralBase.addScaledVector(u, alongCenterCoord - nextLateralBase.dot(u));
          const nextPositionMm = scenePositionToMm(nextCenter);
          const positionChanged = nextPositionMm.some((coord, axis) => Math.abs(coord - profile.position[axis]) >= 0.05);
          if (desiredLengthMm === currentLengthMm && !positionChanged) return [];
          return [{
            id: profile.id,
            length: desiredLengthMm,
            position: nextPositionMm,
            shiftLeftMm: endpoint.side < 0 ? currentLengthMm - desiredLengthMm : 0,
          }];
        });
        singleProfileCandidates.push({
          position,
          rotation: placementRotation,
          targetProfileIds,
          key: candidateKey,
          joint: true,
          tappedProfileEnds,
          profileAdjustments,
        });
      });
    }));
    // No.9 candidates are assembled from profile triples above rather than
    // the two-profile candidate list used by the other connectors.
    return singleProfileCandidates;
  }

  profiles.forEach((first, firstIndex) => profiles.slice(firstIndex + 1).forEach((second) => {
    const firstBox = profileBoxFromItem(first);
    const secondBox = profileBoxFromItem(second);
    if (Math.abs(firstBox.axes[0].dot(secondBox.axes[0])) > 0.15) return;
    const contact = profileContact(firstBox, secondBox);
    if (!contact) return;
    const moduleSize = Number(series.slice(0, 2)) / SCENE_SCALE;
    const availableAlong = (box: ProfileBox, direction: THREE.Vector3) => {
      const localDirection = Math.sign(direction.dot(box.axes[0])) || 1;
      const contactCoordinate = contact.point.clone().sub(box.center).dot(box.axes[0]);
      return localDirection > 0
        ? box.halfSizes[0] - contactCoordinate
        : box.halfSizes[0] + contactCoordinate;
    };
    const availableBothWays = (box: ProfileBox) => {
      const contactCoordinate = contact.point.clone().sub(box.center).dot(box.axes[0]);
      return {
        negative: box.halfSizes[0] + contactCoordinate,
        positive: box.halfSizes[0] - contactCoordinate,
      };
    };
    const armDirection = (box: ProfileBox) => {
      const inward = box.center.clone().sub(contact.point).dot(box.axes[0]);
      if (Math.abs(inward) > moduleSize * 0.2) {
        return box.axes[0].clone().multiplyScalar(Math.sign(inward));
      }
      const contactAlongAxis = contact.point.clone().sub(box.center).dot(box.axes[0]);
      const positiveRemaining = box.halfSizes[0] - contactAlongAxis;
      const negativeRemaining = box.halfSizes[0] + contactAlongAxis;
      return box.axes[0].clone().multiplyScalar(positiveRemaining >= negativeRemaining ? 1 : -1);
    };
    const firstArm = armDirection(firstBox);
    const secondArm = armDirection(secondBox);
    const targetProfileIds = [first.id, second.id];
    const baseKey = targetProfileIds.slice().sort().join(':JOINT:');
    const addFaceCandidates = (
      localX: THREE.Vector3,
      localY: THREE.Vector3,
      centerOffset: THREE.Vector3,
      keySuffix: string,
    ) => {
      const baseFaceNormal = new THREE.Vector3().crossVectors(localX, localY).normalize();
      [-1, 1].forEach((faceSide) => {
        const faceNormal = baseFaceNormal.clone().multiplyScalar(faceSide);
        const projectedRadius = (box: ProfileBox) => box.axes.reduce(
          (sum, axis, index) => sum + box.halfSizes[index] * Math.abs(axis.dot(faceNormal)),
          0,
        );
        // A flat bracket/plate can touch both profiles only when the chosen
        // exterior faces are actually coplanar. Using the larger half-section
        // as one shared offset made mixed 2020/2040 joints hover by 10 mm (or
        // put the opposite candidate inside one profile) because their center
        // planes are intentionally offset even though one exterior face is
        // flush. Resolve each real surface plane independently instead.
        const firstSurfaceCoordinate = firstBox.center.dot(faceNormal) + projectedRadius(firstBox);
        const secondSurfaceCoordinate = secondBox.center.dot(faceNormal) + projectedRadius(secondBox);
        if (Math.abs(firstSurfaceCoordinate - secondSurfaceCoordinate) > 0.012) return;
        const surfaceCoordinate = (firstSurfaceCoordinate + secondSurfaceCoordinate) / 2;
        const connectorDepth = accessory.kind === 'connector'
          ? Math.max(1, accessory.thickness || 2) / SCENE_SCALE
          : Math.max(1, accessory.thickness || moduleSize * SCENE_SCALE * 0.25) / SCENE_SCALE;
        const position = contact.point.clone().add(centerOffset);
        // Keep the whole accessory outside the extrusion. The 0.1 mm stand-off
        // prevents bevelled/selected geometry from z-fighting or clipping into
        // the profile while remaining visually flush.
        const desiredCenterCoordinate = surfaceCoordinate + connectorDepth / 2 + 0.001;
        position.addScaledVector(
          faceNormal,
          desiredCenterCoordinate - position.dot(faceNormal),
        );
        const rotation = faceSide > 0
            ? accessoryPlacementRotation(localX, localY)
            : accessory.kind === 't_connector'
              // A T plate is symmetric across its crossbar: reverse local X
              // to put the same footprint on the opposite profile face.
              ? accessoryPlacementRotation(localX.clone().multiplyScalar(-1), localY)
              // No.1 and the L plate are symmetric when their two seating
              // arms are exchanged, which flips the face without pointing an
              // arm away from either profile.
              : accessoryPlacementRotation(localY, localX);
        if (accessory.kind === 'l_connector' || accessory.kind === 't_connector') {
          // No.7 L/T plates are not centred in their rectangular bounding
          // boxes. Both use the real profile-to-profile contact as the origin:
          // an L starts both arms there, while a T centres its crossbar there
          // and starts only its stem there. Verify every seating corner of the
          // actual arms, then test those arms (not the empty bounding rectangle)
          // against third-profile obstructions.
          const plateKind = accessory.kind;
          const dimensions = getAccessoryDimensions(plateKind, series);
          const armLengthX = Math.max(1, dimensions.width) / SCENE_SCALE;
          const armLengthY = Math.max(1, dimensions.height) / SCENE_SCALE;
          const armWidth = getAccessoryGeometryModuleSize(plateKind, series) / SCENE_SCALE;
          const plateThickness = Math.max(1, dimensions.thickness) / SCENE_SCALE;
          const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
            THREE.MathUtils.degToRad(rotation[0]),
            THREE.MathUtils.degToRad(rotation[1]),
            THREE.MathUtils.degToRad(rotation[2]),
            'XYZ',
          ));
          const plateX = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize();
          const plateY = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize();
          const plateZ = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize();
          const xTarget = Math.abs(plateX.dot(firstBox.axes[0])) > 0.9 ? firstBox : secondBox;
          const yTarget = xTarget === firstBox ? secondBox : firstBox;
          const seatingOrigin = position.clone().addScaledVector(faceNormal, -plateThickness / 2 - 0.001);
          const pointIsOnProfile = (point: THREE.Vector3, box: ProfileBox) => {
            const relative = point.clone().sub(box.center);
            return box.axes.every((axis, axisIndex) => (
              Math.abs(relative.dot(axis)) <= box.halfSizes[axisIndex] + 0.014
            ));
          };
          // Test support just behind the exterior face. The plate itself sits
          // 0.1mm above the aluminium to avoid z-fighting, so checking the
          // literal seating plane against a closed OBB is susceptible to
          // floating-point noise after 90-degree rotations. Moving the probe
          // 0.2mm into the profile makes this a true footprint/support test:
          // unsupported overhang still fails, while a flush plate does not.
          const supportProbe = (point: THREE.Vector3) => (
            point.clone().addScaledVector(faceNormal, -0.002)
          );
          const xArmExtents = plateKind === 't_connector'
            ? [-armLengthX / 2, armLengthX / 2]
            : [0, armLengthX];
          const xArmCorners = xArmExtents.flatMap((along) => [-armWidth / 2, armWidth / 2].map((across) => (
            seatingOrigin.clone().addScaledVector(plateX, along).addScaledVector(plateY, across)
          )));
          const yArmCorners = [0, armLengthY].flatMap((along) => [-armWidth / 2, armWidth / 2].map((across) => (
            seatingOrigin.clone().addScaledVector(plateY, along).addScaledVector(plateX, across)
          )));
          const pointIsSupported = (point: THREE.Vector3) => (
            pointIsOnProfile(supportProbe(point), firstBox) || pointIsOnProfile(supportProbe(point), secondBox)
          );
          if (
            xArmCorners.some((corner) => !pointIsOnProfile(supportProbe(corner), xTarget))
            || yArmCorners.some((corner) => (
              plateKind === 't_connector'
                // The bottom module of a physical T stem overlaps the
                // crossbar profile before continuing onto the perpendicular
                // profile; support may therefore transfer between the two,
                // but no corner may extend beyond their combined surfaces.
                ? !pointIsSupported(corner)
                : !pointIsOnProfile(supportProbe(corner), yTarget)
            ))
          ) return;

          const plateAxes = [plateX, plateY, plateZ] as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
          const xArm: ProfileBox = {
            center: plateKind === 't_connector'
              ? position.clone()
              : position.clone().addScaledVector(plateX, armLengthX / 2),
            axes: plateAxes,
            halfSizes: [armLengthX / 2, armWidth / 2, plateThickness / 2],
          };
          const yArm: ProfileBox = {
            center: position.clone().addScaledVector(plateY, armLengthY / 2),
            axes: plateAxes,
            halfSizes: [armWidth / 2, armLengthY / 2, plateThickness / 2],
          };
          const targetIds = new Set(targetProfileIds);
          if (profiles.some((profile) => (
            !targetIds.has(profile.id)
            && (
              orientedBoxesOverlap(xArm, profileBoxFromItem(profile), 0.001)
              || orientedBoxesOverlap(yArm, profileBoxFromItem(profile), 0.001)
            )
          ))) return;
        } else if (!accessoryOutsideBothProfiles(position, rotation, firstBox, secondBox, targetProfileIds)) return;
        candidates.push({
          position,
          rotation,
          targetProfileIds,
          key: `${baseKey}:${keySuffix}:FACE-${faceSide > 0 ? 'A' : 'B'}`,
          joint: true,
        });
      });
    };

    if (accessory.kind === 'connector') {
      const horizontalLength = Math.max(1, accessory.width || moduleSize * SCENE_SCALE) / SCENE_SCALE;
      const verticalLength = Math.max(1, accessory.height || moduleSize * SCENE_SCALE) / SCENE_SCALE;
      const bracketDepth = moduleSize;
      const wallThickness = THREE.MathUtils.clamp(moduleSize * 0.18, 0.026, 0.06);
      const halfModule = moduleSize / 2;
      const cornerOffsets = [-halfModule, 0, halfModule];
      const validArmDirections = (box: ProfileBox, preferred: THREE.Vector3, requiredLength: number) => (
        [preferred, preferred.clone().multiplyScalar(-1)]
          .filter((direction, index) => (
            availableAlong(box, direction) + 1e-6 >= requiredLength
            && (index === 0 || availableAlong(box, preferred.clone().multiplyScalar(-1)) > moduleSize * 0.7)
          ))
      );
      const firstDirections = validArmDirections(firstBox, firstArm, horizontalLength);
      const secondDirections = validArmDirections(secondBox, secondArm, verticalLength);
      firstDirections.forEach((candidateFirstArm, firstDirectionIndex) => {
        secondDirections.forEach((candidateSecondArm, secondDirectionIndex) => {
          const localZ = new THREE.Vector3().crossVectors(candidateFirstArm, candidateSecondArm).normalize();
          const axes = [candidateFirstArm, candidateSecondArm, localZ] as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
          const placementRotation = accessoryPlacementRotation(candidateFirstArm, candidateSecondArm);
          cornerOffsets.forEach((firstOffset) => {
            cornerOffsets.forEach((secondOffset) => {
              const origin = contact.point.clone()
                .addScaledVector(candidateFirstArm, firstOffset)
                .addScaledVector(candidateSecondArm, secondOffset);
              const horizontalSeat: ProfileBox = {
                center: origin.clone()
                  .addScaledVector(candidateFirstArm, horizontalLength / 2)
                  .addScaledVector(candidateSecondArm, wallThickness / 2),
                axes,
                halfSizes: [horizontalLength / 2, wallThickness / 2, bracketDepth / 2],
              };
              const verticalSeat: ProfileBox = {
                center: origin.clone()
                  .addScaledVector(candidateFirstArm, wallThickness / 2)
                  .addScaledVector(candidateSecondArm, verticalLength / 2),
                axes,
                halfSizes: [wallThickness / 2, verticalLength / 2, bracketDepth / 2],
              };
              const installationInterferes = [horizontalSeat, verticalSeat].some((seat) => (
                orientedBoxesOverlap(seat, firstBox, 0.001)
                || orientedBoxesOverlap(seat, secondBox, 0.001)
              ));
              if (installationInterferes) return;
              if (
                orientedBoxesGap(horizontalSeat, firstBox) > 0.002
                || orientedBoxesGap(verticalSeat, secondBox) > 0.002
              ) return;
              const targetIds = new Set(targetProfileIds);
              const blockedByAnotherProfile = profiles.some((profile) => (
                !targetIds.has(profile.id)
                && (
                  orientedBoxesOverlap(horizontalSeat, profileBoxFromItem(profile), 0.001)
                  || orientedBoxesOverlap(verticalSeat, profileBoxFromItem(profile), 0.001)
                )
              ));
              if (blockedByAnotherProfile) return;
              const directionSuffix = firstDirectionIndex === 0 && secondDirectionIndex === 0
                ? ''
                : `:ALT-${firstDirectionIndex}-${secondDirectionIndex}`;
              // For a 3030 through post, the leg must have a full 30 mm of
              // bearing BELOW the rail face, not just below its centreline.
              const underRail = series === '3030' && (
                (candidateFirstArm.y < -0.9999 && availableAlong(firstBox, candidateFirstArm) >= firstOffset + horizontalLength - 1e-6)
                || (candidateSecondArm.y < -0.9999 && availableAlong(secondBox, candidateSecondArm) >= secondOffset + verticalLength - 1e-6)
              );
              candidates.push({
                position: origin,
                rotation: placementRotation,
                targetProfileIds,
                key: `${baseKey}:CAST-1${directionSuffix}:${firstOffset.toFixed(3)}:${secondOffset.toFixed(3)}`,
                underRail,
                joint: true,
              });
            });
          });
        });
      });
      return;
    }

    if (accessory.kind === 'extruded_connector') {
      const armLength = 50 / SCENE_SCALE;
      if (availableAlong(firstBox, firstArm) + 1e-6 < armLength) return;
      if (availableAlong(secondBox, secondArm) + 1e-6 < armLength) return;

      const localZ = new THREE.Vector3().crossVectors(firstArm, secondArm).normalize();
      const bracketDepth = moduleSize;
      const wallThickness = THREE.MathUtils.clamp(moduleSize * 0.22, 0.032, 0.07);
      const axes = [firstArm, secondArm, localZ] as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      // `profileContact` returns the centre of the touching region. For a butt
      // joint that is not the bracket's physical origin: a full-width 5020
      // casting starts at the free inside corner shared by the two profile
      // surfaces. Probe the neighbouring half-module offsets and keep only a
      // position where each 50 mm leg surface-touches its intended profile
      // without entering either aluminum body. This works for 1515/2020/3030
      // and for either ordering/orientation of the two profiles.
      const halfModule = moduleSize / 2;
      const cornerOffsets = [-halfModule, 0, halfModule];
      const placementRotation = accessoryPlacementRotation(firstArm, secondArm);
      cornerOffsets.forEach((firstOffset) => {
        cornerOffsets.forEach((secondOffset) => {
          const origin = contact.point.clone()
            .addScaledVector(firstArm, firstOffset)
            .addScaledVector(secondArm, secondOffset);
          const horizontalArm: ProfileBox = {
            center: origin.clone()
              .addScaledVector(firstArm, armLength / 2)
              .addScaledVector(secondArm, wallThickness / 2),
            axes,
            halfSizes: [armLength / 2, wallThickness / 2, bracketDepth / 2],
          };
          const verticalArm: ProfileBox = {
            center: origin.clone()
              .addScaledVector(firstArm, wallThickness / 2)
              .addScaledVector(secondArm, armLength / 2),
            axes,
            halfSizes: [wallThickness / 2, armLength / 2, bracketDepth / 2],
          };
          const installationInterferes = [horizontalArm, verticalArm].some((arm) => (
            orientedBoxesOverlap(arm, firstBox, 0.001)
            || orientedBoxesOverlap(arm, secondBox, 0.001)
          ));
          if (installationInterferes) return;
          const firstLegSeated = orientedBoxesGap(horizontalArm, firstBox) <= 0.002;
          const secondLegSeated = orientedBoxesGap(verticalArm, secondBox) <= 0.002;
          if (!firstLegSeated || !secondLegSeated) return;
          candidates.push({
            position: origin,
            rotation: placementRotation,
            targetProfileIds,
            key: `${baseKey}:EXTRUDED-2:${firstOffset.toFixed(3)}:${secondOffset.toFixed(3)}`,
            joint: true,
          });
        });
      });
      return;
    }

    if (accessory.kind === 'hidden_connector') {
      const armReach = Math.max(moduleSize, (accessory.width || moduleSize * 1.4 * SCENE_SCALE) / SCENE_SCALE);
      if (availableAlong(firstBox, firstArm) + 1e-6 < armReach) return;
      if (availableAlong(secondBox, secondArm) + 1e-6 < armReach) return;
      const baseFaceNormal = new THREE.Vector3().crossVectors(firstArm, secondArm).normalize();
      const connectorDepth = Math.max(1, accessory.thickness || moduleSize * 0.14 * SCENE_SCALE) / SCENE_SCALE;
      [-1, 1].forEach((faceSide) => {
        const faceNormal = baseFaceNormal.clone().multiplyScalar(faceSide);
        const projectedRadius = (box: ProfileBox) => box.axes.reduce(
          (sum, axis, index) => sum + box.halfSizes[index] * Math.abs(axis.dot(faceNormal)),
          0,
        );
        const firstSurfaceCoordinate = firstBox.center.dot(faceNormal) + projectedRadius(firstBox);
        const secondSurfaceCoordinate = secondBox.center.dot(faceNormal) + projectedRadius(secondBox);
        // Both arms share the same exposed slot plane. A staggered/non-
        // coplanar face cannot physically accept this single casting.
        if (Math.abs(firstSurfaceCoordinate - secondSurfaceCoordinate) > 0.012) return;
        const surfaceCoordinate = (firstSurfaceCoordinate + secondSurfaceCoordinate) / 2;
        const position = contact.point.clone();
        // Recess the casting below the profile surface so its strip and socket
        // remain visible through the slot without protruding outside.
        const desiredCenterCoordinate = surfaceCoordinate - connectorDepth / 2 + 0.002;
        position.addScaledVector(faceNormal, desiredCenterCoordinate - position.dot(faceNormal));
        const rotation = faceSide > 0
          ? accessoryPlacementRotation(firstArm, secondArm)
          : accessoryPlacementRotation(secondArm, firstArm);
        candidates.push({
          position,
          rotation,
          targetProfileIds,
          key: `${baseKey}:SLOT-5:FACE-${faceSide > 0 ? 'A' : 'B'}`,
          underRail: series === '3030' && faceNormal.y < -0.9999 && !!(first.wardrobeFrontSetbackMm || second.wardrobeFrontSetbackMm),
          joint: true,
        });
      });
      return;
    }

    if (accessory.kind === 'l_connector') {
      const size = Math.max(1, accessory.width || 60) / SCENE_SCALE;
      if (availableAlong(firstBox, firstArm) + 1e-6 < size) return;
      if (availableAlong(secondBox, secondArm) + 1e-6 < size) return;
      addFaceCandidates(
        firstArm,
        secondArm,
        new THREE.Vector3(),
        'L-PLATE',
      );
      return;
    }

    if (accessory.kind === 't_connector') {
      const width = Math.max(1, accessory.width || 60) / SCENE_SCALE;
      const height = Math.max(1, accessory.height || 65) / SCENE_SCALE;
      const possibilities = [
        { crossbarBox: firstBox, stemBox: secondBox, crossbarAxis: firstBox.axes[0], stemDirection: secondArm, suffix: 'T-A' },
        { crossbarBox: secondBox, stemBox: firstBox, crossbarAxis: secondBox.axes[0], stemDirection: firstArm, suffix: 'T-B' },
      ];
      possibilities.forEach((possibility) => {
        const crossbarSpace = availableBothWays(possibility.crossbarBox);
        if (crossbarSpace.negative + 1e-6 < width / 2 || crossbarSpace.positive + 1e-6 < width / 2) return;
        if (availableAlong(possibility.stemBox, possibility.stemDirection) + 1e-6 < height) return;
        addFaceCandidates(
          possibility.crossbarAxis,
          possibility.stemDirection,
          // `profileContact` lies on the perpendicular member's butt face.
          // The visible T intersection is one half-module back at the centre
          // line of the continuous crossbar profile.
          possibility.stemDirection.clone().multiplyScalar(-moduleSize / 2),
          possibility.suffix,
        );
      });
    }
  }));
  // Keep completed two-profile joint candidates first so dense assemblies do
  // not lose their most useful hotspots when the visual marker pool is capped.
  return candidates;
};

// Full-width No.1/No.2 brackets probe several neighbouring half-module
// origins to find a position where both legs touch their profiles without
// entering either aluminum body. Those probe results describe one customer-
// facing joint, not several distinct places to click. Keep the raw candidates
// for geometry validation and attachment syncing, but expose one stable
// representative per profile-pair/orientation in placement mode.
const compactBracketPlacementCandidates = (
  accessory: DIYSceneItem,
  candidates: AccessoryPlacement[],
  items: DIYSceneItem[],
) => {
  if (accessory.kind !== 'connector' && accessory.kind !== 'extruded_connector') return candidates;

  const installedKeys = new Set(items
    .filter((item) => item.kind === accessory.kind && item.attachmentKey)
    .map((item) => item.attachmentKey as string));
  const groups = new Map<string, AccessoryPlacement[]>();

  candidates.forEach((candidate) => {
    const targets = [...candidate.targetProfileIds].sort().join(':');
    const rotation = candidate.rotation.map((value) => Math.round(value * 1000) / 1000).join(':');
    const groupKey = `${targets}|${rotation}`;
    const group = groups.get(groupKey) || [];
    group.push(candidate);
    groups.set(groupKey, group);
  });

  return [...groups.values()].map((group) => {
    const installed = group.find((candidate) => installedKeys.has(candidate.key));
    if (installed) return installed;
    if (group.length === 1) return group[0];

    // Pick the valid candidate nearest the centre of the probe set, rather
    // than an arbitrary extreme corner. The key tie-break keeps the result
    // stable across renders and repeated placement clicks.
    return group.reduce((best, candidate) => {
      const score = group.reduce(
        (sum, other) => sum + candidate.position.distanceToSquared(other.position),
        0,
      );
      const bestScore = group.reduce(
        (sum, other) => sum + best.position.distanceToSquared(other.position),
        0,
      );
      return score < bestScore || (score === bestScore && candidate.key.localeCompare(best.key) < 0)
        ? candidate
        : best;
    }, group[0]);
  });
};

export const availableAccessoryPlacementCandidates = (
  accessory: DIYSceneItem,
  items: DIYSceneItem[],
) => {
  const installedKeys = new Set(items
    .filter((item) => item.kind === accessory.kind && item.attachmentKey)
    .map((item) => item.attachmentKey as string));
  return compactBracketPlacementCandidates(
    accessory,
    accessoryPlacementCandidates(accessory, items),
    items,
  ).filter((candidate) => !installedKeys.has(candidate.key));
};

const findAccessoryPlacement = (
  accessory: DIYSceneItem,
  items: DIYSceneItem[],
  referencePosition: THREE.Vector3,
  preferredProfileId?: string | null,
  maxDistance = Infinity,
) => accessoryPlacementCandidates(accessory, items)
  .filter((candidate) => !preferredProfileId || candidate.targetProfileIds.includes(preferredProfileId))
  .map((candidate) => ({
    candidate,
    distance: candidate.position.distanceTo(referencePosition),
    priority: candidate.joint ? -candidate.targetProfileIds.length : 1,
  }))
  .filter((entry) => entry.distance <= maxDistance)
  .sort((first, second) => first.priority - second.priority || first.distance - second.distance)[0]?.candidate || null;

// Reuse the assembly collision checks when moving existing automatic
// brackets. The previous position of the same bracket is never an obstacle.
const reserve3030BracketSeat = (source: DIYSceneItem[]) => {
  let panels: ProfileBox[] | undefined;
  const brackets = new Map<string, ProfileBox[]>();
  return (placement: AccessoryPlacement, id: string) => {
    if (!panels) {
      panels = displayRackConnectionObstacles(source);
      for (const part of source) {
        if (part.accessoryProfileSize !== '3030' || (part.kind !== 'connector' && part.kind !== 'hidden_connector')) continue;
        brackets.set(part.id, connectorSeatBoxes({
          position: new THREE.Vector3(...part.position).divideScalar(SCENE_SCALE),
          rotation: part.rotation, key: part.attachmentKey || '',
        }));
      }
    }
    const boxes = connectorSeatBoxes(placement);
    const overlaps = (other: ProfileBox) => boxes.some(box => orientedBoxesOverlap(box, other, 0.001));
    if (panels.some(overlaps)) return false;
    for (const [owner, seats] of brackets) {
      if (owner !== id && seats.some(overlaps)) return false;
    }
    brackets.set(id, boxes);
    return true;
  };
};

const findTeeConnectorSeatedProfiles = (
  tee: DIYSceneItem,
  source: DIYSceneItem[],
  toleranceMm = 1.2,
): Array<{ portIndex: number; profile: DIYSceneItem; end: 'left' | 'right' }> => {
  if (tee.kind !== 'tee_connector') return [];
  const series = tee.accessoryProfileSize || '2020';
  const tol = toleranceMm / SCENE_SCALE;
  const { ports } = teeConnectorWorldPorts(tee);
  const seated: Array<{ portIndex: number; profile: DIYSceneItem; end: 'left' | 'right' }> = [];
  ports.forEach(({ portIndex, normal, faceCenter }) => {
    let best: { dist: number; profile: DIYSceneItem; end: 'left' | 'right' } | null = null;
    source.forEach((candidate) => {
      if (candidate.kind !== 'profile' || profileAccessorySeries(candidate) !== series) return;
      const box = profileBoxFromItem(candidate);
      const dot = box.axes[0].dot(normal);
      if (Math.abs(dot) < 0.995) return;
      // The profile should extend outward along +normal from faceCenter, so its
      // center lies on the +normal side of faceCenter and its near end touches faceCenter.
      const toCenter = box.center.clone().sub(faceCenter);
      const alongNormal = toCenter.dot(normal);
      if (alongNormal <= 0) return;
      const radial = toCenter.clone().addScaledVector(normal, -alongNormal).length();
      if (radial > tol) return;
      const endSign: -1 | 1 = dot > 0 ? -1 : 1;
      const nearEndPoint = box.center.clone().addScaledVector(box.axes[0], endSign * box.halfSizes[0]);
      const endGap = nearEndPoint.distanceTo(faceCenter);
      if (endGap > tol) return;
      const end: 'left' | 'right' = endSign < 0 ? 'left' : 'right';
      if (!best || endGap < best.dist) best = { dist: endGap, profile: candidate, end };
    });
    if (best) seated.push({ portIndex, profile: (best as { profile: DIYSceneItem }).profile, end: (best as { end: 'left' | 'right' }).end });
  });
  return seated;
};

export const bindProfileToSeatedTeeConnectors = (source: DIYSceneItem[], profileId: string): DIYSceneItem[] => {
  return source.map((item) => {
    if (item.kind !== 'tee_connector') return item;
    const seated = findTeeConnectorSeatedProfiles(item, source, 1.2);
    if (!seated.some((entry) => entry.profile.id === profileId)) return item;
    const seatedIds = seated.map((entry) => entry.profile.id);
    const mergedIds = [...new Set([...(item.attachedProfileIds || []).filter((id) => seatedIds.includes(id)), ...seatedIds])];
    const attachmentKey = mergedIds.length === 3
      ? `${[...mergedIds].sort().join(':')}:TEE-3WAY`
      : `${[...mergedIds].sort().join(':')}:TEE-PORTS`;
    return {
      ...item,
      lockedPosition: true,
      attachedProfileIds: mergedIds,
      attachmentKey,
    };
  });
};

export const applyPlacementAdjustmentsAndTeeTapping = (
  source: DIYSceneItem[],
  placedAccessory: DIYSceneItem,
  placement: AccessoryPlacement,
): { items: DIYSceneItem[]; accessory: DIYSceneItem } => {
  const adjustments = new Map((placement.profileAdjustments || []).map((adjustment) => [adjustment.id, adjustment]));
  const teeCenter = placement.position;
  const tapTargets = new Map<string, 'left' | 'right'>();
  let autoTappedEnds: Array<'left' | 'right' | null> | undefined;
  if (placedAccessory.kind === 'tee_connector') {
    autoTappedEnds = placement.targetProfileIds.map((profileId, idx) => {
      const prof = source.find((entry) => entry.id === profileId && entry.kind === 'profile');
      if (!prof) return null;
      const adj = adjustments.get(profileId);
      const probeProf = adj ? { ...prof, position: adj.position, length: adj.length } : prof;
      const box = profileBoxFromItem(probeProf);
      const matedEnd: 'left' | 'right' = teeCenter.clone().sub(box.center).dot(box.axes[0]) < 0 ? 'left' : 'right';
      tapTargets.set(profileId, matedEnd);
      const priorOwned = placedAccessory.attachedProfileIds?.[idx] === profileId
        ? placedAccessory.autoTappedEnds?.[idx]
        : undefined;
      if (priorOwned !== undefined) return priorOwned;
      const alreadyTapped = matedEnd === 'left' ? Boolean(prof.tappingLeft) : Boolean(prof.tappingRight);
      return alreadyTapped ? null : matedEnd;
    });
  }
  const nextItems = source.map((item) => {
    if (item.kind !== 'profile') return item;
    const adjustment = adjustments.get(item.id);
    const tapEnd = tapTargets.get(item.id);
    if (!adjustment && !tapEnd) return item;
    const nextLength = adjustment ? adjustment.length : (item.length || 1000);
    const shiftLeft = adjustment?.shiftLeftMm || 0;
    const nextHoles = adjustment
      ? (item.holes || [])
        .map((hole) => (shiftLeft ? { ...hole, positionMm: Math.round(hole.positionMm - shiftLeft) } : hole))
        .filter((hole) => hole.positionMm >= 5 && hole.positionMm <= nextLength - 5)
      : item.holes;
    return {
      ...item,
      ...(adjustment ? { length: adjustment.length, position: adjustment.position, holes: nextHoles } : {}),
      ...(tapEnd === 'left' ? { tappingLeft: true } : {}),
      ...(tapEnd === 'right' ? { tappingRight: true } : {}),
    };
  });
  return {
    items: nextItems,
    accessory: autoTappedEnds ? { ...placedAccessory, autoTappedEnds } : placedAccessory,
  };
};

const profileEndStillRequiresTapping = (
  items: DIYSceneItem[],
  profile: DIYSceneItem,
  end: 'left' | 'right',
  excludeIds?: ReadonlySet<string>,
) => {
  if (end === 'left' ? profile.autoConnectionTappingLeft : profile.autoConnectionTappingRight) return true;
  const box = profileBoxFromItem(profile);
  return items.some((other) => {
    if (excludeIds?.has(other.id)) return false;
    if (other.kind === 'end_cap' && other.attachedEnd === end && other.attachedProfileIds?.[0] === profile.id) {
      return true;
    }
    if (other.kind === 'tee_connector' && other.lockedPosition && other.attachedProfileIds?.includes(profile.id)) {
      const teeCenter = new THREE.Vector3(...other.position).divideScalar(SCENE_SCALE);
      const matedEnd = teeCenter.sub(box.center).dot(box.axes[0]) < 0 ? 'left' : 'right';
      if (matedEnd === end) return true;
    }
    if (other.id !== profile.id && other.kind === 'profile' && other.holes?.length) {
      const jointKey = `${[profile.id, other.id].sort().join(':JOINT:')}:DRILL-TAP`;
      return other.holes.some(hole => hole.jointKey === jointKey && tappedJointEnd(profile, other, hole) === end);
    }
    return false;
  });
};

// Joints, fitted panels and accessory seats belong to the nominal frame.
// Rebuild that frame before every edit, even if the user deleted the cap itself.
const nominalRack = (source: DIYSceneItem[]) => {
  const bare = source.filter(i => !i.autoEndCap || (i.kind !== 'end_cap' && i.kind !== 'screw'));
  const owned = new Set(source.flatMap(i => i.autoEndCap && i.autoAddedTapping && i.attachedEnd && i.attachedProfileIds?.[0]
    ? [endKey(i.attachedProfileIds[0], i.attachedEnd)] : []));
  const restored = bare.map(item => item.kind === 'profile' && item.autoCapTrim?.length
    ? adjustCapCut(item, item.autoCapTrim, true) : item);
  const released = restored.map(item => {
    if (item.kind !== 'profile') return item;
    const release = (end: CapEnd) => owned.has(endKey(item.id, end)) && !profileEndStillRequiresTapping(restored, item, end);
    return { ...item, ...(release('left') ? { tappingLeft: false } : {}), ...(release('right') ? { tappingRight: false } : {}) };
  });
  return syncCapCutouts(bare, released);
};

const assembleRackCaps = (nominal: DIYSceneItem[], previous: DIYSceneItem[], mode: EndCapMode) => {
  const plan = planEndCaps(nominal, mode);
  const oldCaps = new Map(previous.flatMap(cap => cap.autoEndCap && cap.attachedEnd && cap.attachedProfileIds?.[0]
    ? [[endKey(cap.attachedProfileIds[0], cap.attachedEnd), cap] as const] : []));
  const caps: DIYSceneItem[] = [];
  const cut = nominal.map(item => {
    if (item.kind !== 'profile' || item.catalogPreviewOnly || isStoolItem(item) || item.id.startsWith('mirror-')
      || item.sourceMesh || item.importedBomOnly) return item;
    const profile = { ...item, endCapMode: item.endCapMode ?? mode };
    const ends = plan.get(item.id);
    if (!ends?.length) return profile;
    const member = profile.endCapMode === 'inside' ? adjustCapCut(profile, ends) : profile;
    for (const end of ends) {
      const key = endKey(item.id, end);
      const previousCap = oldCaps.get(key);
      const cap = createAutoEndCap(member, end);
      caps.push(previousCap ? {
        ...previousCap, ...cap, id: previousCap.id, colorId: previousCap.colorId, remark: previousCap.remark,
      } : cap);
    }
    return { ...member, ...(ends.includes('left') ? { tappingLeft: true } : {}), ...(ends.includes('right') ? { tappingRight: true } : {}) };
  });
  return [...syncCapCutouts(nominal, cut), ...caps];
};

export const applyAutoEndCaps = (source: DIYSceneItem[], mode: EndCapMode = 'inside'): DIYSceneItem[] =>
  assembleRackCaps(nominalRack(source), source, mode);

const createAutoEndCap = (profile: DIYSceneItem, end: 'left' | 'right'): DIYSceneItem => {
  const [width, height] = profileSize(profile.variantId);
  const series = profileAccessorySeriesFromVariant(profile.variantId);
  const placement = endCapPlacementForProfile(profile, end);
  return {
    ...createItem('end_cap', 0, profile.variantId),
    name: `${series} 端盖`,
    quantity: profile.quantity || 1,
    width,
    height,
    thickness: END_CAP_THICKNESS_MM,
    colorId: profile.colorId || 'natural',
    accessoryProfileSize: series,
    accessoryPrice: getEndCapUnitPrice({ variantId: profile.variantId, accessoryProfileSize: series, colorId: profile.colorId || 'natural', quantity: profile.quantity || 1 }),
    position: placement.position,
    rotation: placement.rotation,
    attachedEnd: end,
    autoAddedTapping: end === 'left' ? !profile.tappingLeft : !profile.tappingRight,
    autoEndCap: true,
    autoGenerated: true,
    lockedPosition: true,
    attachedProfileIds: [profile.id],
    attachmentKey: placement.key,
    remark: '默认端盖（露出端面自动配发，含1颗随件沉头螺丝）',
  };
};

const syncAttachedAccessories = (source: DIYSceneItem[]) => {
  // A wardrobe has many identical brackets. Their possible seats depend on
  // the same profile geometry, so share the search only for this snapshot.
  const placements = new Map<string, AccessoryPlacement[]>();
  const reserveSeat = reserve3030BracketSeat(source);
  const sourceById = new Map(source.map((entry) => [entry.id, entry]));
  const occupiedTeeKeys = new Set(
    source
      .filter((entry) => entry.kind === 'tee_connector' && entry.lockedPosition && entry.attachmentKey)
      .map((entry) => entry.attachmentKey as string),
  );
  const synced = source.map((item) => syncAttachedAccessory(item, source, placements, reserveSeat));

  // Reconcile end tapping owned by No.9 three-way connectors:
  // - locked tee connectors ensure all currently attached/seated ends are tapped;
  // - profiles detached from a tee connector or tee connectors that unlocked
  //   release only the tapping they auto-added.
  const releasedTaps = new Map<string, Set<'left' | 'right'>>();
  source.forEach((oldItem, index) => {
    const nextItem = synced[index];
    if (oldItem.kind !== 'tee_connector' || !oldItem.lockedPosition) return;
    const nextIds = nextItem.lockedPosition ? new Set(nextItem.attachedProfileIds || []) : new Set<string>();
    (oldItem.attachedProfileIds || []).forEach((profileId, idx) => {
      if (nextIds.has(profileId)) return;
      const ownedEnd = oldItem.autoTappedEnds?.[idx];
      if (!ownedEnd) return;
      const set = releasedTaps.get(profileId) || new Set<'left' | 'right'>();
      set.add(ownedEnd);
      releasedTaps.set(profileId, set);
    });
  });

  const requiredTaps = new Map<string, Set<'left' | 'right'>>();
  const syncedWithTeeOwnership = synced.map((item, index) => {
    if (item.kind !== 'tee_connector' || !item.lockedPosition || !item.attachedProfileIds?.length) return item;
    const teeCenter = new THREE.Vector3(...item.position).divideScalar(SCENE_SCALE);
    const oldItem = source[index];
    const autoTappedEnds = item.attachedProfileIds.map((profileId) => {
      const prof = sourceById.get(profileId);
      if (!prof || prof.kind !== 'profile') return null;
      const box = profileBoxFromItem(prof);
      const matedEnd: 'left' | 'right' = teeCenter.clone().sub(box.center).dot(box.axes[0]) < 0 ? 'left' : 'right';
      const set = requiredTaps.get(profileId) || new Set<'left' | 'right'>();
      set.add(matedEnd);
      requiredTaps.set(profileId, set);
      const oldIdx = oldItem?.attachedProfileIds?.indexOf(profileId) ?? -1;
      if (oldIdx >= 0 && oldItem?.autoTappedEnds && oldIdx < oldItem.autoTappedEnds.length) {
        return oldItem.autoTappedEnds[oldIdx];
      }
      const alreadyTapped = matedEnd === 'left' ? Boolean(prof.tappingLeft) : Boolean(prof.tappingRight);
      return alreadyTapped ? null : matedEnd;
    });
    return { ...item, autoTappedEnds };
  });

  return syncedWithTeeOwnership.map((item) => {
    if (item.kind !== 'profile') return item;
    const req = requiredTaps.get(item.id);
    const rel = releasedTaps.get(item.id);
    if (!req && !rel) return item;
    let tappingLeft = Boolean(item.tappingLeft);
    let tappingRight = Boolean(item.tappingRight);
    if (rel?.has('left') && !req?.has('left') && !profileEndStillRequiresTapping(syncedWithTeeOwnership, item, 'left')) {
      tappingLeft = false;
    }
    if (rel?.has('right') && !req?.has('right') && !profileEndStillRequiresTapping(syncedWithTeeOwnership, item, 'right')) {
      tappingRight = false;
    }
    if (req?.has('left')) tappingLeft = true;
    if (req?.has('right')) tappingRight = true;
    return tappingLeft === Boolean(item.tappingLeft) && tappingRight === Boolean(item.tappingRight)
      ? item
      : { ...item, tappingLeft, tappingRight };
  });
};

const syncAttachedAccessory = (
  item: DIYSceneItem,
  source: DIYSceneItem[],
  placements: Map<string, AccessoryPlacement[]>,
  reserveSeat: ReturnType<typeof reserve3030BracketSeat>,
): DIYSceneItem => {
  if (item.lockedPosition && item.attachmentKey?.startsWith('PANEL:')) {
    const survivingAttachmentIds = (item.attachedProfileIds || []).filter((id) => source.some((candidate) => candidate.id === id));
    if (survivingAttachmentIds.length === 0) {
      return {
        ...item,
        lockedPosition: false,
        attachedProfileIds: undefined,
        attachmentKey: undefined,
      };
    }
    return survivingAttachmentIds.length === (item.attachedProfileIds || []).length
      ? item
      : { ...item, attachedProfileIds: survivingAttachmentIds };
  }
  if (item.kind === 'cabinet_door' && item.lockedPosition) {
    if (item.attachmentKey?.startsWith('tv-stand-top-band:') || item.attachmentKey?.startsWith('tv-stand-bottom-band:')) {
      const survivingIds = (item.attachedProfileIds || []).filter((id) => source.some((candidate) => candidate.id === id));
      return survivingIds.length ? { ...item, attachedProfileIds: survivingIds } : { ...item, lockedPosition: false, attachedProfileIds: undefined, attachmentKey: undefined };
    }
    const openings = detectCabinetDoorOpenings(source);
    const opening = openings.find((candidate) => (
      candidate.key === item.attachmentKey || item.attachmentKey?.startsWith(`${candidate.key}:DOUBLE:`) || item.attachmentKey?.startsWith(`${candidate.key}:ROWS:`)
    ))
      || openings.find((candidate) => candidate.profileIds.every((profileId) => item.attachedProfileIds?.includes(profileId)));
    if (!opening) {
      return {
        ...item,
        lockedPosition: false,
        attachedProfileIds: undefined,
        attachmentKey: undefined,
      };
    }
    return fitCabinetDoorToOpening(item, opening, true);
  }
  if (item.kind === 'end_cap' && item.lockedPosition && item.attachedEnd) {
    const profileId = item.attachedProfileIds?.[0];
    const profile = source.find((candidate) => candidate.kind === 'profile' && candidate.id === profileId);
    if (!profile) {
      return {
        ...item,
        lockedPosition: false,
        attachedProfileIds: undefined,
        attachmentKey: undefined,
      };
    }
    const placement = endCapPlacementForProfile(profile, item.attachedEnd);
    const [width, height] = profileSize(profile.variantId);
    return {
      ...item,
      variantId: profile.variantId,
      accessoryProfileSize: profileAccessorySeriesFromVariant(profile.variantId),
      width,
      height,
      thickness: END_CAP_THICKNESS_MM,
      position: placement.position,
      rotation: placement.rotation,
      attachmentKey: placement.key,
    };
  }
  if ((item.kind === 'foot' || item.kind === 'caster') && item.lockedPosition && item.attachedProfileIds?.[0]) {
    const post = source.find((candidate) => candidate.kind === 'profile' && candidate.id === item.attachedProfileIds?.[0]);
    if (post) {
      const box = profileBoxFromItem(post);
      if (Math.abs(box.axes[0].y) > 0.9) {
        const postBottomMm = Math.round((box.center.y - box.halfSizes[0]) * SCENE_SCALE);
        const clampedHeight = item.kind === 'foot'
          ? THREE.MathUtils.clamp(postBottomMm > 0 ? postBottomMm : (item.height || 60), 35, 120)
          : THREE.MathUtils.clamp(postBottomMm > 0 ? postBottomMm : (item.height || 80), 65, 110);
        return {
          ...item,
          position: [
            Number((box.center.x * SCENE_SCALE).toFixed(1)),
            0,
            Number((box.center.z * SCENE_SCALE).toFixed(1)),
          ],
          height: clampedHeight,
        };
      }
    }
  }
  if (!isConnectionAccessoryKind(item.kind) || !item.lockedPosition || !item.attachmentKey) return item;
  const geometry = [item.kind, item.accessoryProfileSize, item.width, item.height, item.thickness].join(':');
  let candidates = placements.get(geometry);
  if (!candidates) {
    candidates = accessoryPlacementCandidates(item, source);
    placements.set(geometry, candidates);
  }
  const exactPlacement = candidates.find((candidate) => candidate.key === item.attachmentKey)
    // Keep generated/legacy No.1 and No.7 locks whose joint key predates the
    // explicit face/orientation suffix. They resolve to the first compatible
    // face instead of becoming loose on the next unrelated edit.
    || candidates.find((candidate) => candidate.key.startsWith(`${item.attachmentKey}:`));
  // Prefer the physical underside even if an old saved key picked the upper
  // seat. Manual placement and the original quantity, finish and ID survive.
  const lowerSeat = item.autoGenerated && item.accessoryProfileSize === '3030'
    && (item.kind === 'connector' || item.kind === 'hidden_connector')
    && !exactPlacement?.underRail && item.attachedProfileIds?.length === 2
    ? candidates.find(candidate => candidate.underRail && candidate.targetProfileIds.every(id => item.attachedProfileIds!.includes(id))
        && reserveSeat(candidate, item.id))
    : undefined;
  const placement = lowerSeat || exactPlacement || (item.kind === 'tee_connector'
    ? findAccessoryPlacement(
      item,
      source,
      new THREE.Vector3(...item.position).multiplyScalar(1 / SCENE_SCALE),
      undefined,
      Number((item.accessoryProfileSize || '2020').slice(0, 2)) / SCENE_SCALE * 3,
    )
    : null);
  if (!placement) {
    if (item.kind === 'tee_connector') {
      // Keep a locked three-way connector fixed in place while 1 or 2 of its
      // mating profiles remain seated at its ports (e.g. while adjusting the 3rd).
      const seated = findTeeConnectorSeatedProfiles(item, source, 1.5);
      if (seated.length > 0) {
        const seatedIds = seated.map((entry) => entry.profile.id);
        return {
          ...item,
          lockedPosition: true,
          attachedProfileIds: seatedIds,
          attachmentKey: seatedIds.length === 3
            ? `${[...seatedIds].sort().join(':')}:TEE-3WAY`
            : `${[...seatedIds].sort().join(':')}:TEE-PORTS`,
        };
      }
    }
    return {
      ...item,
      lockedPosition: false,
      attachedProfileIds: undefined,
      attachmentKey: undefined,
      ...(item.kind === 'tee_connector' ? { autoTappedEnds: undefined } : {}),
    };
  }
  const keepRackPrecision = item.autoGenerated
    && (item.attachedProfileIds || []).length === 2
    && (item.attachedProfileIds || []).every((id) => id.startsWith('display-rack-3-') || id.startsWith('wardrobe-'));
  const placementCoordinate = (value: number) => keepRackPrecision
    ? Number((value * SCENE_SCALE).toFixed(3))
    : Number((value * SCENE_SCALE).toFixed(1));
  return {
    ...item,
    position: [
      placementCoordinate(placement.position.x),
      placementCoordinate(placement.position.y),
      placementCoordinate(placement.position.z),
    ] as Vec3,
    rotation: placement.rotation,
    attachedProfileIds: placement.targetProfileIds,
    attachmentKey: placement.key,
  };
};

const orientedBoxesOverlap = (first: ProfileBox, second: ProfileBox, tolerance = 0.004) => {
  const axes = [
    ...first.axes,
    ...second.axes,
    ...first.axes.flatMap((firstAxis) => second.axes.map((secondAxis) => (
      new THREE.Vector3().crossVectors(firstAxis, secondAxis)
    ))),
  ];
  const centerDelta = second.center.clone().sub(first.center);
  return axes.every((candidateAxis) => {
    if (candidateAxis.lengthSq() < 1e-8) return true;
    const axis = candidateAxis.normalize();
    const centerDistance = Math.abs(centerDelta.dot(axis));
    const firstRadius = first.axes.reduce(
      (sum, boxAxis, index) => sum + first.halfSizes[index] * Math.abs(boxAxis.dot(axis)),
      0,
    );
    const secondRadius = second.axes.reduce(
      (sum, boxAxis, index) => sum + second.halfSizes[index] * Math.abs(boxAxis.dot(axis)),
      0,
    );
    return centerDistance < firstRadius + secondRadius - tolerance;
  });
};

// Separating-axis distance between two oriented boxes. Zero means their
// surfaces touch (or overlap); callers pair this with `orientedBoxesOverlap`
// when they need flush contact without penetration.
const orientedBoxesGap = (first: ProfileBox, second: ProfileBox) => {
  const axes = [
    ...first.axes,
    ...second.axes,
    ...first.axes.flatMap((firstAxis) => second.axes.map((secondAxis) => (
      new THREE.Vector3().crossVectors(firstAxis, secondAxis)
    ))),
  ];
  const centerDelta = second.center.clone().sub(first.center);
  return axes.reduce((largestGap, candidateAxis) => {
    if (candidateAxis.lengthSq() < 1e-8) return largestGap;
    const axis = candidateAxis.normalize();
    const centerDistance = Math.abs(centerDelta.dot(axis));
    const firstRadius = first.axes.reduce(
      (sum, boxAxis, index) => sum + first.halfSizes[index] * Math.abs(boxAxis.dot(axis)),
      0,
    );
    const secondRadius = second.axes.reduce(
      (sum, boxAxis, index) => sum + second.halfSizes[index] * Math.abs(boxAxis.dot(axis)),
      0,
    );
    return Math.max(largestGap, centerDistance - firstRadius - secondRadius);
  }, 0);
};

const profileItemCollides = (candidate: DIYSceneItem, items: DIYSceneItem[]) => {
  if (candidate.kind !== 'profile') return false;
  const candidateBox = profileBoxFromItem(candidate);
  return items.some((item) => (
    item.id !== candidate.id
    && (
      (item.kind === 'profile' && orientedBoxesOverlap(candidateBox, profileBoxFromItem(item)))
      || (item.kind === 'tee_connector' && orientedBoxesOverlap(candidateBox, teeConnectorBoxFromItem(item)))
    )
  ));
};

const findCollidingProfileIds = (items: DIYSceneItem[]) => {
  const profiles = items.filter((item) => item.kind === 'profile');
  const tees = items.filter((item) => item.kind === 'tee_connector').map((item) => ({
    item,
    box: teeConnectorBoxFromItem(item),
  }));
  const collidingIds = new Set<string>();
  for (let firstIndex = 0; firstIndex < profiles.length; firstIndex += 1) {
    const first = profiles[firstIndex];
    const firstBox = profileBoxFromItem(first);
    for (let secondIndex = firstIndex + 1; secondIndex < profiles.length; secondIndex += 1) {
      const second = profiles[secondIndex];
      if (!orientedBoxesOverlap(firstBox, profileBoxFromItem(second))) continue;
      collidingIds.add(first.id);
      collidingIds.add(second.id);
    }
    if (tees.some((tee) => orientedBoxesOverlap(firstBox, tee.box))) {
      collidingIds.add(first.id);
    }
  }
  return collidingIds;
};

const profileCollides = (
  moving: THREE.Group,
  movingItem: DIYSceneItem,
  position: THREE.Vector3,
  items: DIYSceneItem[],
  groups: Map<string, THREE.Group>,
) => {
  const movingBox = profileBox(movingItem, moving, position);
  return items.some((targetItem) => {
    if (targetItem.id === movingItem.id) return false;
    if (targetItem.kind === 'tee_connector') {
      const targetGroup = groups.get(targetItem.id);
      const teeBox = targetGroup
        ? { ...teeConnectorBoxFromItem(targetItem), center: targetGroup.position.clone() }
        : teeConnectorBoxFromItem(targetItem);
      return orientedBoxesOverlap(movingBox, teeBox);
    }
    if (targetItem.kind !== 'profile') return false;
    const target = groups.get(targetItem.id);
    return !!target && orientedBoxesOverlap(movingBox, profileBox(targetItem, target));
  });
};

const profileEdgeClearances = (
  targetBox: ProfileBox,
  movingBox: ProfileBox,
  candidatePosition: THREE.Vector3,
  reservePerpendicularEndModule: boolean,
) => {
  const targetAxis = targetBox.axes[0];
  const movingHalfExtentAlongTarget = movingBox.axes.reduce(
    (sum, axis, axisIndex) => sum + Math.abs(axis.dot(targetAxis)) * movingBox.halfSizes[axisIndex],
    0,
  );
  const movingCenterAlongTarget = candidatePosition.clone().sub(targetBox.center).dot(targetAxis);
  const clearance = calculateProfileInnerClearance(
    targetBox.halfSizes[0],
    movingCenterAlongTarget,
    movingHalfExtentAlongTarget,
    reservePerpendicularEndModule,
  );
  return {
    left: Math.round(clearance.left * SCENE_SCALE),
    right: Math.round(clearance.right * SCENE_SCALE),
  };
};

type ProfileWorldInterval = { min: number; max: number };
type ProfileContact = {
  point: THREE.Vector3;
  size: THREE.Vector3;
};
type ProfileAxisGap = {
  axisIndex: 0 | 1 | 2;
  distance: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
};

const WORLD_DIMENSION_AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
] as const;

const profileWorldIntervals = (box: ProfileBox): [ProfileWorldInterval, ProfileWorldInterval, ProfileWorldInterval] => (
  WORLD_DIMENSION_AXES.map((worldAxis) => {
    const radius = box.axes.reduce(
      (sum, boxAxis, axisIndex) => sum + box.halfSizes[axisIndex] * Math.abs(boxAxis.dot(worldAxis)),
      0,
    );
    const center = box.center.dot(worldAxis);
    return { min: center - radius, max: center + radius };
  }) as [ProfileWorldInterval, ProfileWorldInterval, ProfileWorldInterval]
);

// A purchased line has one movable representative, just outside the front
// of the frame. Leave its holes, even those with identical screws, untouched.
function looseScrewPosition(items: DIYSceneItem[]): Vec3 {
  const frame = items.filter(item => item.kind === 'profile').map(item => profileWorldIntervals(profileBoxFromItem(item)));
  const x = frame.length ? (Math.min(...frame.map(box => box[0].min)) + Math.max(...frame.map(box => box[0].max))) * SCENE_SCALE / 2 : 0;
  const y = frame.length ? (Math.min(...frame.map(box => box[1].min)) + Math.max(...frame.map(box => box[1].max))) * SCENE_SCALE / 2 : 300;
  const z = frame.length ? Math.max(...frame.map(box => box[2].max)) * SCENE_SCALE + 60 : 0;
  const existing = items.filter(item => item.kind === 'screw' && (findManualScrew(item.variantId) || findManualNut(item.variantId)));
  let offset = 0;
  while (existing.some(item => Math.abs(item.position[0] - x - offset) < 20 && Math.abs(item.position[2] - z) < 20)) offset += 24;
  return [x + offset, y, z];
}

const intervalGap = (first: ProfileWorldInterval, second: ProfileWorldInterval) => (
  first.max < second.min
    ? second.min - first.max
    : second.max < first.min
      ? first.min - second.max
      : 0
);

const profileContact = (first: ProfileBox, second: ProfileBox): ProfileContact | null => {
  if (orientedBoxesOverlap(first, second)) return null;
  const firstIntervals = profileWorldIntervals(first);
  const secondIntervals = profileWorldIntervals(second);
  const gaps = firstIntervals.map((interval, axisIndex) => intervalGap(interval, secondIntervals[axisIndex]));
  if (Math.max(...gaps) > PROFILE_CONTACT_TOLERANCE) return null;

  const point = new THREE.Vector3();
  const size = new THREE.Vector3();
  firstIntervals.forEach((firstInterval, axisIndex) => {
    const secondInterval = secondIntervals[axisIndex];
    const overlapStart = Math.max(firstInterval.min, secondInterval.min);
    const overlapEnd = Math.min(firstInterval.max, secondInterval.max);
    const worldAxis = WORLD_DIMENSION_AXES[axisIndex];
    const coordinate = overlapEnd >= overlapStart
      ? (overlapStart + overlapEnd) / 2
      : firstInterval.max < secondInterval.min
        ? (firstInterval.max + secondInterval.min) / 2
        : (secondInterval.max + firstInterval.min) / 2;
    const highlightSize = overlapEnd >= overlapStart
      ? THREE.MathUtils.clamp(overlapEnd - overlapStart, 0.1, 0.42)
      : 0.1;
    point.addScaledVector(worldAxis, coordinate);
    size.addScaledVector(worldAxis, highlightSize);
  });
  return { point, size };
};

type AutoConnectionJoint = {
  key: string;
  series: '2020' | '3030';
  first: DIYSceneItem;
  second: DIYSceneItem;
  firstBox: ProfileBox;
  secondBox: ProfileBox;
  contact: ProfileContact;
};

const profileEndpointSideAt = (
  box: ProfileBox,
  point: THREE.Vector3,
  moduleSize: number,
): -1 | 1 | null => {
  const coordinate = point.clone().sub(box.center).dot(box.axes[0]);
  if (Math.abs(box.halfSizes[0] - Math.abs(coordinate)) > moduleSize * 0.7) return null;
  return coordinate >= 0 ? 1 : -1;
};

const autoConnectionJoints = (source: DIYSceneItem[]): AutoConnectionJoint[] => {
  const profiles = source.filter((item) => {
    if (item.kind !== 'profile') return false;
    const series = profileAccessorySeries(item);
    return series === '2020' || series === '3030';
  });
  const joints: AutoConnectionJoint[] = [];
  profiles.forEach((first, firstIndex) => profiles.slice(firstIndex + 1).forEach((second) => {
    const firstSeries = profileAccessorySeries(first);
    const secondSeries = profileAccessorySeries(second);
    if (firstSeries !== secondSeries || (firstSeries !== '2020' && firstSeries !== '3030')) return;
    const firstBox = profileBoxFromItem(first);
    const secondBox = profileBoxFromItem(second);
    if (Math.abs(firstBox.axes[0].dot(secondBox.axes[0])) > 0.15) return;
    const contact = profileContact(firstBox, secondBox);
    if (!contact) return;
    const moduleSize = Number(firstSeries.slice(0, 2)) / SCENE_SCALE;
    const firstEnd = profileEndpointSideAt(firstBox, contact.point, moduleSize);
    const secondEnd = profileEndpointSideAt(secondBox, contact.point, moduleSize);
    if (firstEnd === null && secondEnd === null) return;
    joints.push({
      key: [first.id, second.id].sort().join(':JOINT:'),
      series: firstSeries,
      first,
      second,
      firstBox,
      secondBox,
      contact,
    });
  }));
  return joints;
};

type AccessoryEditJointStatus = 'add' | 'replace' | 'installed';

const installedConnectionModesAtJoint = (
  source: DIYSceneItem[],
  joint: AutoConnectionJoint,
): Set<DIYAutoConnectionMode> => {
  const modes = new Set<DIYAutoConnectionMode>();
  source.forEach((item) => {
    if (item.attachmentKey !== joint.key && !item.attachmentKey?.startsWith(`${joint.key}:`)) return;
    if (item.kind === 'connector') modes.add('corner_bracket');
    if (item.kind === 'hidden_connector') modes.add('slot_connector');
  });
  const drillTapKey = `${joint.key}:DRILL-TAP`;
  if (source.some((item) => (
    item.kind === 'profile' && (item.holes || []).some((hole) => hole.jointKey === drillTapKey)
  ))) modes.add('drill_tap');
  return modes;
};

const accessoryEditJointStatus = (
  source: DIYSceneItem[],
  joint: AutoConnectionJoint,
  mode: DIYAutoConnectionMode,
): AccessoryEditJointStatus => {
  const modes = installedConnectionModesAtJoint(source, joint);
  if (modes.has(mode)) return 'installed';
  return modes.size > 0 ? 'replace' : 'add';
};

type DrillTapJointPlan = {
  jointKey: string;
  drilledProfile: DIYSceneItem;
  tappedProfile: DIYSceneItem;
  tappedEnd: -1 | 1;
  hole: DrillHole;
};

const drillTapJointPlan = (joint: AutoConnectionJoint): DrillTapJointPlan | null => {
  const moduleSize = Number(joint.series.slice(0, 2)) / SCENE_SCALE;
  const firstEnd = profileEndpointSideAt(joint.firstBox, joint.contact.point, moduleSize);
  const secondEnd = profileEndpointSideAt(joint.secondBox, joint.contact.point, moduleSize);
  let tappedProfile: DIYSceneItem;
  let tappedBox: ProfileBox;
  let tappedEnd: -1 | 1;
  let drilledProfile: DIYSceneItem;
  let drilledBox: ProfileBox;

  if (firstEnd !== null && secondEnd === null) {
    tappedProfile = joint.first;
    tappedBox = joint.firstBox;
    tappedEnd = firstEnd;
    drilledProfile = joint.second;
    drilledBox = joint.secondBox;
  } else if (secondEnd !== null && firstEnd === null) {
    tappedProfile = joint.second;
    tappedBox = joint.secondBox;
    tappedEnd = secondEnd;
    drilledProfile = joint.first;
    drilledBox = joint.firstBox;
  } else {
    // At an end-to-end corner, prefer tapping the upright member so the screw
    // enters through the horizontal member like the physical reference. Fall
    // back to a stable ID order when both axes are equally vertical.
    const firstVertical = Math.abs(joint.firstBox.axes[0].y);
    const secondVertical = Math.abs(joint.secondBox.axes[0].y);
    const chooseFirst = firstVertical > secondVertical + 0.1
      || (Math.abs(firstVertical - secondVertical) <= 0.1 && joint.first.id < joint.second.id);
    tappedProfile = chooseFirst ? joint.first : joint.second;
    tappedBox = chooseFirst ? joint.firstBox : joint.secondBox;
    tappedEnd = (chooseFirst ? firstEnd : secondEnd) || 1;
    drilledProfile = chooseFirst ? joint.second : joint.first;
    drilledBox = chooseFirst ? joint.secondBox : joint.firstBox;
  }

  const crossAxisIndex = ([1, 2] as const)
    .map((axisIndex) => ({ axisIndex, alignment: Math.abs(drilledBox.axes[axisIndex].dot(tappedBox.axes[0])) }))
    .sort((first, second) => second.alignment - first.alignment)[0].axisIndex;
  const contactCoordinate = joint.contact.point.clone().sub(drilledBox.center).dot(drilledBox.axes[crossAxisIndex]);
  const entryDirection = contactCoordinate >= 0 ? -1 : 1;
  const side = boxFaceSide(crossAxisIndex, entryDirection);
  if (!side) return null;
  const profileLengthMm = Math.max(20, drilledProfile.length || 1000);
  const positionMm = THREE.MathUtils.clamp(
    Math.round(joint.contact.point.clone().sub(drilledBox.center).dot(drilledBox.axes[0]) * SCENE_SCALE + profileLengthMm / 2),
    5,
    profileLengthMm - 5,
  );
  const grooveCount = Math.max(1, getProfileGrooveCount(drilledProfile.variantId, side));
  const orderSpec = getDiyScrewOrderSpec(joint.series, 'socket_cylinder', joint.series === '3030' ? 45 : 30);
  const jointKey = `${joint.key}:DRILL-TAP`;
  return {
    jointKey,
    drilledProfile,
    tappedProfile,
    tappedEnd,
    hole: {
      id: makeId(),
      jointKey,
      side,
      positionMm,
      type: 'countersunk',
      threadSize: orderSpec.threadSize,
      fastenerHead: 'socket_cylinder',
      fastenerLengthMm: orderSpec.lengthMm,
      physicalGrooveIndex: Math.floor((grooveCount - 1) / 2),
      grooveIndex: Math.floor((grooveCount - 1) / 2),
    },
  };
};

type RackPhysicalConnection = {
  joint: AutoConnectionJoint;
  branchProfile: DIYSceneItem;
  branchEnd: -1 | 1;
  carrierProfile: DIYSceneItem;
  carrierStationMm: number;
  carrierThrough: boolean;
};

const rackProfileCarrierRank = (item: DIYSceneItem) => {
  const axis = profileBoxFromItem(item).axes[0];
  // Uprights are the first-choice carrier, followed by width rails and depth
  // rails. This keeps the approved rack assembly direction deterministic.
  return Math.abs(axis.y) * 100 + Math.abs(axis.x) * 10 + Math.abs(axis.z);
};

// Reduce pairwise box contacts to one real connection per profile end. A rail
// endpoint may touch an upright and another rail at the same corner; treating
// both contacts as independent creates exactly the duplicated hardware seen
// in the reported model. Selecting one carrier for that endpoint removes the
// false second joint before any hole or bracket is created.
const displayRackPhysicalConnections = (source: DIYSceneItem[]): RackPhysicalConnection[] => {
  const rackProfiles = source.filter((item) => (
    item.kind === 'profile' && (item.id.startsWith('display-rack-3-') || item.id.startsWith('wardrobe-3030-'))
  ));
  const rackProfileIds = new Set(rackProfiles.map((item) => item.id));
  const candidates = autoConnectionJoints(source).filter((joint) => (
    rackProfileIds.has(joint.first.id) && rackProfileIds.has(joint.second.id)
  )).flatMap((joint): RackPhysicalConnection[] => {
    const moduleSize = Number(joint.series.slice(0, 2)) / SCENE_SCALE;
    const firstEnd = profileEndpointSideAt(joint.firstBox, joint.contact.point, moduleSize);
    const secondEnd = profileEndpointSideAt(joint.secondBox, joint.contact.point, moduleSize);
    if (firstEnd === null && secondEnd === null) return [];

    let branchProfile: DIYSceneItem;
    let branchEnd: -1 | 1;
    let carrierProfile: DIYSceneItem;
    let carrierThrough = false;
    const recessed = joint.first.wardrobeFrontSetbackMm ? joint.first : joint.second.wardrobeFrontSetbackMm ? joint.second : null;
    if (recessed) {
      const other = recessed === joint.first ? joint.second : joint.first;
      // A 30mm setback no longer aligns with the post's central slot.
      // Seat the rail on the adjacent depth rail instead of inventing an offset post fastener.
      if (Math.abs(profileBoxFromItem(other).axes[0].z) < 0.99) return [];
      branchProfile = recessed;
      branchEnd = (recessed === joint.first ? firstEnd : secondEnd) || 1;
      carrierProfile = other;
      carrierThrough = true;
    } else if (firstEnd !== null && secondEnd === null) {
      branchProfile = joint.first;
      branchEnd = firstEnd;
      carrierProfile = joint.second;
      carrierThrough = true;
    } else if (secondEnd !== null && firstEnd === null) {
      branchProfile = joint.second;
      branchEnd = secondEnd;
      carrierProfile = joint.first;
      carrierThrough = true;
    } else {
      const firstIsCarrier = rackProfileCarrierRank(joint.first) >= rackProfileCarrierRank(joint.second);
      carrierProfile = firstIsCarrier ? joint.first : joint.second;
      branchProfile = firstIsCarrier ? joint.second : joint.first;
      branchEnd = (firstIsCarrier ? secondEnd : firstEnd) || 1;
    }
    const carrierBox = profileBoxFromItem(carrierProfile);
    const carrierLengthMm = Math.max(20, carrierProfile.length || 1000);
    const carrierStationMm = THREE.MathUtils.clamp(
      joint.contact.point.clone().sub(carrierBox.center).dot(carrierBox.axes[0]) * SCENE_SCALE + carrierLengthMm / 2,
      0,
      carrierLengthMm,
    );
    return [{
      joint,
      branchProfile,
      branchEnd,
      carrierProfile,
      carrierStationMm,
      carrierThrough,
    }];
  });

  const chosenByBranchEnd = new Map<string, RackPhysicalConnection>();
  candidates
    .sort((first, second) => {
      const firstKey = `${first.branchProfile.id}:${first.branchEnd}`;
      const secondKey = `${second.branchProfile.id}:${second.branchEnd}`;
      if (firstKey !== secondKey) return firstKey.localeCompare(secondKey);
      if (first.carrierThrough !== second.carrierThrough) return first.carrierThrough ? -1 : 1;
      const carrierRank = rackProfileCarrierRank(second.carrierProfile) - rackProfileCarrierRank(first.carrierProfile);
      if (Math.abs(carrierRank) > 0.1) return carrierRank;
      return first.joint.key.localeCompare(second.joint.key);
    })
    .forEach((candidate) => {
      const key = `${candidate.branchProfile.id}:${candidate.branchEnd}`;
      if (!chosenByBranchEnd.has(key)) chosenByBranchEnd.set(key, candidate);
    });
  return Array.from(chosenByBranchEnd.values()).sort((first, second) => first.joint.key.localeCompare(second.joint.key));
};

const itemOrientedBox = (
  item: DIYSceneItem,
  dimensions: [number, number, number],
  localOffset = new THREE.Vector3(),
): ProfileBox => {
  const quaternion = itemQuaternion(item);
  return {
    center: localOffset.applyQuaternion(quaternion).add(new THREE.Vector3(...item.position).multiplyScalar(1 / SCENE_SCALE)),
    axes: [
      new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize(),
      new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize(),
    ],
    halfSizes: dimensions.map((value) => Math.max(0.001, value / SCENE_SCALE / 2)) as [number, number, number],
  };
};

const displayRackConnectionObstacles = (source: DIYSceneItem[]) => source.flatMap((item): ProfileBox[] => {
  if (item.kind === 'marine_board' || item.kind === 'plate' || item.kind === 'pegboard') {
    const width = item.width || 1, height = item.height || 1, thickness = item.thickness || 1;
    const cuts = readBoardCutouts(item.boardCutouts, width, height);
    if (cuts) return buildBoardSolidCells(width, height, cuts).cells.map(cell => itemOrientedBox(
      item, [cell.widthMm, cell.heightMm, thickness],
      new THREE.Vector3(cell.centerXmm, cell.centerYmm, 0).divideScalar(SCENE_SCALE),
    ));
    return [itemOrientedBox(item, [width, height, thickness])];
  }
  if (item.kind === 'shelf_support' && item.shelfSupportType === 'drawer_slide_pair') {
    const spacing = Math.max(40, item.width || 727) / SCENE_SCALE;
    const railDimensions: [number, number, number] = [isFlatPushSlide(item) ? FLAT_RUNNER_WIDTH : 13, item.height || 45, item.length || item.thickness || 400];
    return [-1, 1].map((side) => itemOrientedBox(item, railDimensions, new THREE.Vector3(side * spacing / 2, 0, 0)));
  }
  return [];
});

const connectorSeatBoxes = (placement: Pick<AccessoryPlacement, 'rotation' | 'position' | 'key'>): ProfileBox[] => {
  const quaternion = itemQuaternion(placement);
  const firstArm = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize();
  const secondArm = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize();
  const localZ = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize();
  const origin = placement.position;
  if (placement.key.includes(':SLOT-5:')) {
    const axes = [firstArm, secondArm, localZ] as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const length = 42 / SCENE_SCALE;
    const arm = 12.6 / SCENE_SCALE;
    const depth = 4.2 / SCENE_SCALE;
    return [
      { center: origin.clone().addScaledVector(firstArm, length / 2).addScaledVector(secondArm, arm / 2), axes, halfSizes: [length / 2, arm / 2, depth / 2] },
      { center: origin.clone().addScaledVector(firstArm, arm / 2).addScaledVector(secondArm, length / 2), axes, halfSizes: [arm / 2, length / 2, depth / 2] },
    ];
  }
  const moduleSize = 30 / SCENE_SCALE;
  const wallThickness = THREE.MathUtils.clamp(moduleSize * 0.18, 0.026, 0.06);
  const axes = [firstArm, secondArm, localZ] as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  return [{
    center: origin.clone().addScaledVector(firstArm, moduleSize / 2).addScaledVector(secondArm, wallThickness / 2),
    axes,
    halfSizes: [moduleSize / 2, wallThickness / 2, moduleSize / 2],
  }, {
    center: origin.clone().addScaledVector(firstArm, wallThickness / 2).addScaledVector(secondArm, moduleSize / 2),
    axes,
    halfSizes: [wallThickness / 2, moduleSize / 2, moduleSize / 2],
  }];
};

type DisplayRackConnectionCheck = { valid: boolean; issues: string[] };

export const validateDisplayRackConnectionSystem = (items: DIYSceneItem[]): DisplayRackConnectionCheck => {
  const source = items.some(i => i.autoCapTrim?.length) ? nominalRack(items) : items;
  const issues: string[] = [];
  const required = displayRackPhysicalConnections(source);
  const requiredByJoint = new Map(required.map((connection) => [connection.joint.key, connection]));
  const directHoles = source.flatMap((item) => item.kind === 'profile'
    ? (item.holes || []).filter((hole) => hole.jointKey?.endsWith(':DRILL-TAP')).map((hole) => ({ item, hole }))
    : []);
  const connectors = source.filter((item) => {
    if (item.kind !== 'connector' && item.kind !== 'hidden_connector') return false;
    const ids = item.attachedProfileIds;
    if (ids?.length !== 2 || !ids.every(id => id.startsWith('display-rack-3-') || id.startsWith('wardrobe-3030-'))) return false;
    // A hand-seated bracket can replace the automatic one at a required
    // joint. Extra braces on unrelated rail pairs aren't frame connections.
    return item.autoGenerated || (item.lockedPosition && item.accessoryProfileSize === '3030'
      && requiredByJoint.has([...ids].sort().join(':JOINT:')));
  });
  const directByJoint = new Map<string, typeof directHoles>();
  directHoles.forEach((entry) => {
    const key = entry.hole.jointKey!.replace(/:DRILL-TAP$/, '');
    directByJoint.set(key, [...(directByJoint.get(key) || []), entry]);
  });
  const connectorByJoint = new Map<string, DIYSceneItem[]>();
  connectors.forEach((connector) => {
    const ids = [...(connector.attachedProfileIds || [])].sort();
    if (ids.length !== 2) issues.push(`角码${connector.id}没有绑定两根型材`);
    let key = ids.join(':JOINT:');
    if (!requiredByJoint.has(key) && ids.every((id) => id.startsWith('display-rack-3-'))) {
      const widthConnection = required.find((connection) => (
        ids.includes(connection.branchProfile.id)
        && Math.abs(profileBoxFromItem(connection.branchProfile).axes[0].x) > 0.99
        && required.some((sibling) => (
          sibling.branchProfile.id !== connection.branchProfile.id
          && ids.includes(sibling.branchProfile.id)
          && sibling.carrierProfile.id === connection.carrierProfile.id
          && Math.abs(sibling.carrierStationMm - connection.carrierStationMm) < 0.01
          && Math.abs(profileBoxFromItem(sibling.branchProfile).axes[0].z) > 0.99
        ))
      ));
      if (widthConnection) key = widthConnection.joint.key;
    }
    connectorByJoint.set(key, [...(connectorByJoint.get(key) || []), connector]);
  });

  required.forEach(({ joint }) => {
    const directCount = directByJoint.get(joint.key)?.length || 0;
    const connectorCount = connectorByJoint.get(joint.key)?.length || 0;
    if (directCount + connectorCount !== 1) {
      issues.push(`${joint.key}应且只能有一种连接，当前为${directCount}个直锁＋${connectorCount}个角码`);
    }
  });
  directByJoint.forEach((rows, jointKey) => {
    if (!requiredByJoint.has(jointKey)) issues.push(`${jointKey}不是当前展架需要的有效直锁连接`);
    if (rows.length !== 1) issues.push(`${jointKey}存在${rows.length}个重复沉头孔`);
    if (connectorByJoint.has(jointKey)) issues.push(`${jointKey}同时调用了直锁与角码`);
    const connection = requiredByJoint.get(jointKey);
    const plan = connection ? drillTapJointPlan(connection.joint) : null;
    if (!plan) {
      issues.push(`${jointKey}无法复核沉头孔与端面攻丝方向`);
    } else {
      const tapped = plan.tappedEnd < 0 ? plan.tappedProfile.tappingLeft : plan.tappedProfile.tappingRight;
      if (!tapped) issues.push(`${jointKey}缺少与沉头孔对应的端面攻丝`);
    }
    rows.forEach(({ item, hole }) => {
      const screws = source.filter((candidate) => (
        candidate.kind === 'screw'
        && candidate.linkedProfileId === item.id
        && candidate.linkedHoleId === hole.id
      ));
      if (screws.length !== 1) issues.push(`${jointKey}的沉头孔没有唯一对应螺丝`);
    });
  });
  connectorByJoint.forEach((rows, jointKey) => {
    if (rows.length !== 1) issues.push(`${jointKey}存在${rows.length}个重复角码`);
    if (!requiredByJoint.has(jointKey)) issues.push(`${jointKey}不是当前展架需要的有效角码连接`);
  });
  const connectorKeys = connectors.map((item) => item.attachmentKey).filter(Boolean);
  if (new Set(connectorKeys).size !== connectorKeys.length) issues.push('存在重复的角码安装键');

  const directCarrierStations = new Map<string, number>();
  directByJoint.forEach((rows, jointKey) => {
    if (!rows.length) return;
    const connection = requiredByJoint.get(jointKey);
    if (!connection) return;
    const stationKey = `${connection.carrierProfile.id}:${Math.round(connection.carrierStationMm * 10)}`;
    directCarrierStations.set(stationKey, (directCarrierStations.get(stationKey) || 0) + rows.length);
  });
  directCarrierStations.forEach((count, stationKey) => {
    if (count > 1) issues.push(`${stationKey}同一承载截面存在${count}条重复直锁路径`);
  });

  const probe = createItem('connector', source.length, '3030');
  const placementsByKey = new Map([...accessoryPlacementCandidates(probe, source), ...accessoryPlacementCandidates(createItem('hidden_connector', source.length, '3030'), source)].map((placement) => [placement.key, placement]));
  const obstacleBoxes = displayRackConnectionObstacles(source);
  const checkedConnectorBoxes: { id: string; boxes: ProfileBox[] }[] = [];
  connectors.forEach((connector) => {
    const placement = connector.attachmentKey ? placementsByKey.get(connector.attachmentKey) : undefined;
    if (!placement || !placement.targetProfileIds.every(id => connector.attachedProfileIds?.includes(id))) {
      issues.push(`角码${connector.id}没有可复核的双面贴合位置`);
      return;
    }
    const actualPosition = new THREE.Vector3(...connector.position).multiplyScalar(1 / SCENE_SCALE);
    if (actualPosition.distanceTo(placement.position) > 0.0001) {
      issues.push(`角码${connector.id}没有精确贴合到目标型材`);
    }
    const boxes = connectorSeatBoxes(placement);
    if (boxes.some((box) => obstacleBoxes.some((obstacle) => orientedBoxesOverlap(box, obstacle, 0.001)))) {
      issues.push(`角码${connector.id}与板件或抽屉滑轨发生物理冲突`);
    }
    if (boxes.some((box) => checkedConnectorBoxes.some((checked) => (
      checked.boxes.some((other) => orientedBoxesOverlap(box, other, 0.001))
    )))) {
      issues.push(`角码${connector.id}与其他连接配件发生物理冲突`);
    }
    checkedConnectorBoxes.push({ id: connector.id, boxes });
  });

  return { valid: issues.length === 0, issues };
};

// Build the approved mixed connection graph only after reducing false
// pairwise contacts. Every branch receives one method, every carrier section
// receives at most one direct screw path, and brackets are chosen only from
// placements that are flush, profile-safe and clear of panels/slides/other
// generated brackets.
const withDisplayRackConnectionSystem = (source: DIYSceneItem[], rebuildBranches?: Set<string>, insetBack = false) => {
  const physicalConnections = displayRackPhysicalConnections(source).filter(connection => !rebuildBranches || rebuildBranches.has(connection.branchProfile.id));
  if (!physicalConnections.length) return source;
  const alreadyPrepared = source.some((item) => (
    item.kind === 'profile' && (item.holes || []).some((hole) => hole.jointKey?.endsWith(':DRILL-TAP'))
  )) || source.some((item) => (item.kind === 'connector' || item.kind === 'hidden_connector') && item.autoGenerated);
  if (alreadyPrepared && !rebuildBranches) return source;

  const probe = createItem('connector', source.length, '3030');
  const obstacleBoxes = displayRackConnectionObstacles(source);
  // The inset back occupies the rear part of the post groove. Reserve it before
  // the panels are installed by seating the rear ties on the inside face.
  const insetBackRails = new Map<string, number>();
  if (insetBack) {
    for (const { branchProfile: rail } of physicalConnections) {
      if (rail.position[2] < 0 && Math.abs(profileBoxFromItem(rail).axes[0].x) > 0.99) {
        insetBackRails.set(rail.id, rail.position[2] / SCENE_SCALE);
      }
    }
  }
  const safeBracketPlacementsByJoint = new Map<string, { candidate: AccessoryPlacement; boxes: ProfileBox[] }[]>();
  [...accessoryPlacementCandidates(probe, source), ...accessoryPlacementCandidates(createItem('hidden_connector', source.length, '3030'), source)].forEach((candidate) => {
    const recessed = source.some(item => item.wardrobeFrontSetbackMm && candidate.targetProfileIds.includes(item.id));
    const rearRail = candidate.targetProfileIds.find(id => insetBackRails.has(id));
    if (candidate.key.includes(':SLOT-5:') !== (recessed || !!rearRail)) return;
    if (rearRail && candidate.position.z <= insetBackRails.get(rearRail)!) return;
    if (!candidate.joint || candidate.targetProfileIds.length !== 2) return;
    const boxes = connectorSeatBoxes(candidate);
    if (boxes.some((box) => obstacleBoxes.some((obstacle) => orientedBoxesOverlap(box, obstacle, 0.001)))) return;
    const jointKey = candidate.targetProfileIds.slice().sort().join(':JOINT:');
    safeBracketPlacementsByJoint.set(
      jointKey,
      [...(safeBracketPlacementsByJoint.get(jointKey) || []), { candidate, boxes }],
    );
  });

  const byCarrierStation = new Map<string, RackPhysicalConnection[]>();
  physicalConnections.forEach((connection) => {
    const key = `${connection.carrierProfile.id}:${Math.round(connection.carrierStationMm * 10)}`;
    byCarrierStation.set(key, [...(byCarrierStation.get(key) || []), connection]);
  });

  const directPlans: DrillTapJointPlan[] = [];
  const bracketConnections: RackPhysicalConnection[] = [];
  const occupiedDrillStations = new Set<string>();
  const occupiedTappedEnds = new Set<string>();
  Array.from(byCarrierStation.entries()).sort(([first], [second]) => first.localeCompare(second)).forEach(([, group]) => {
    const ranked = [...group].sort((first, second) => {
      const firstNeedsDirect = (safeBracketPlacementsByJoint.get(first.joint.key)?.length || 0) === 0;
      const secondNeedsDirect = (safeBracketPlacementsByJoint.get(second.joint.key)?.length || 0) === 0;
      if (firstNeedsDirect !== secondNeedsDirect) return firstNeedsDirect ? -1 : 1;
      const firstAxis = profileBoxFromItem(first.branchProfile).axes[0];
      const secondAxis = profileBoxFromItem(second.branchProfile).axes[0];
      const depthPriority = Math.abs(secondAxis.z) - Math.abs(firstAxis.z);
      if (Math.abs(depthPriority) > 0.1) return depthPriority;
      return first.joint.key.localeCompare(second.joint.key);
    });
    let directJointKey: string | null = null;
    for (const connection of ranked) {
      // Outer cabinet frames are bracket-only. Drilling here used to create
      // incorrect 15mm end holes/taps on the top and bottom horizontal rails.
      if (connection.branchProfile.id.startsWith('wardrobe-3030-')) continue;
      if (connection.branchProfile.wardrobeFrontSetbackMm || connection.branchProfile.wardrobeDoorClearance?.frontRail) continue;
      if (connection.branchProfile.cabinetFrameLevel === 'bottom' || connection.branchProfile.cabinetFrameLevel === 'top') continue;
      const plan = drillTapJointPlan(connection.joint);
      if (!plan) continue;
      // Wardrobe N1 faces must stay sealed on both the entry and exit faces.
      if (plan.drilledProfile.id.startsWith('wardrobe-3030-')
        && (!getProfileGrooveCount(plan.drilledProfile.variantId, plan.hole.side)
          || !getProfileGrooveCount(plan.drilledProfile.variantId, OPPOSITE_PROFILE_SIDE[plan.hole.side]))) continue;
      const drillKey = `${plan.drilledProfile.id}:${Math.round(plan.hole.positionMm * 10)}`;
      const tapKey = `${plan.tappedProfile.id}:${plan.tappedEnd}`;
      if (occupiedDrillStations.has(drillKey) || occupiedTappedEnds.has(tapKey)) continue;
      directPlans.push(plan);
      occupiedDrillStations.add(drillKey);
      occupiedTappedEnds.add(tapKey);
      directJointKey = connection.joint.key;
      break;
    }
    ranked.forEach((connection) => {
      if (connection.joint.key !== directJointKey) bracketConnections.push(connection);
    });
  });

  let prepared: DIYSceneItem[] = source.map((item) => {
    if (item.kind !== 'profile') return item;
    const drilled = directPlans.filter((plan) => plan.drilledProfile.id === item.id);
    const tapped = directPlans.filter((plan) => plan.tappedProfile.id === item.id);
    if (!drilled.length && !tapped.length) return item;
    return {
      ...item,
      holes: [...(item.holes || []), ...drilled.map((plan) => plan.hole)],
      tappingLeft: item.tappingLeft || tapped.some((plan) => plan.tappedEnd < 0),
      tappingRight: item.tappingRight || tapped.some((plan) => plan.tappedEnd > 0),
    };
  });

  const selectedConnectorBoxes: ProfileBox[] = [];
  const usedPairs = new Set<string>();
  const usedPlacementKeys = new Set<string>();
  const connectors: DIYSceneItem[] = [];
  bracketConnections.sort((first, second) => first.joint.key.localeCompare(second.joint.key)).forEach((connection) => {
    const { joint } = connection;
    if (usedPairs.has(joint.key)) return;
    const rackOuterWidth = connection.branchProfile.id.startsWith('display-rack-3-')
      && (connection.branchProfile.cabinetFrameLevel === 'bottom' || connection.branchProfile.cabinetFrameLevel === 'top')
      && Math.abs(profileBoxFromItem(connection.branchProfile).axes[0].x) > 0.99;
    // Rack: horizontal corner brackets around its bottom and top rectangles.
    // Wardrobe: front/rear vertical-plane brackets leave inset panels clear.
    const options = rackOuterWidth
      ? physicalConnections.filter((sibling) => (
        sibling.carrierProfile.id === connection.carrierProfile.id
        && Math.abs(sibling.carrierStationMm - connection.carrierStationMm) < 0.01
        && Math.abs(profileBoxFromItem(sibling.branchProfile).axes[0].z) > 0.99
      )).flatMap((sibling) => safeBracketPlacementsByJoint.get(
        [connection.branchProfile.id, sibling.branchProfile.id].sort().join(':JOINT:'),
      ) || [])
      : (safeBracketPlacementsByJoint.get(joint.key) || []);
    const placement = options
      .filter(({ candidate }) => !usedPlacementKeys.has(candidate.key))
      .filter(({ boxes }) => !boxes.some((box) => (
        selectedConnectorBoxes.some((selected) => orientedBoxesOverlap(box, selected, 0.001))
      )))
      .sort((first, second) => Number(!!second.candidate.underRail) - Number(!!first.candidate.underRail)
        || first.candidate.key.localeCompare(second.candidate.key))[0];
    if (!placement) return;
    connectors.push({
      ...createItem(placement.candidate.key.includes(':SLOT-5:') ? 'hidden_connector' : 'connector', prepared.length + connectors.length, '3030'),
      position: placement.candidate.position.toArray().map((value) => Number((value * SCENE_SCALE).toFixed(3))) as Vec3,
      rotation: placement.candidate.rotation,
      lockedPosition: true,
      autoGenerated: true,
      attachedProfileIds: placement.candidate.targetProfileIds,
      attachmentKey: placement.candidate.key,
      remark: insetBackRails.has(connection.branchProfile.id) ? '3030后横梁与立柱内侧槽用5号隐藏角码连接，避让内嵌背板'
        : connection.branchProfile.wardrobeFrontSetbackMm ? '3030前横梁内退30mm；5号隐藏角码连接深度梁，避让内嵌门及层板' : rackOuterWidth ? '3.0展示架顶底框平面1号角码，连接相邻横梁与深度梁；不打孔' : '3030柜体1号角码，安装在立面；顶底框不打孔，与内嵌板避让',
    });
    selectedConnectorBoxes.push(...placement.boxes);
    usedPairs.add(joint.key);
    usedPlacementKeys.add(placement.candidate.key);
  });
  prepared = [...prepared, ...connectors];
  return prepared;
};

// Kept as one callable pipeline so the product generator and regression
// checks always run the same add-hardware, add-fastener, resnap and validation
// sequence.
export const completeDisplayRackConnectionSystem = (source: DIYSceneItem[], insetBack = false) => {
  const items = syncAttachedAccessories(withAutoFilledScrews(withDisplayRackConnectionSystem(source, undefined, insetBack)));
  return { items, check: validateDisplayRackConnectionSystem(items) };
};

const prepareFurnitureFrame = (payload: ParametricTemplatePayload) => {
  const normalized = normalizeDesignItems(payload.items as DIYSceneItem[]);
  if (payload.source === 'display_rack_3_0' || (payload.source === 'wardrobe' && payload.summary.frameOption === '3030')) {
    const insetBack = payload.summary.sidePanelBack === 1 && payload.summary.backPanelOverlay === 'inset';
    return completeDisplayRackConnectionSystem(normalized, insetBack);
  }
  return { items: syncAttachedAccessories(withAutoFilledScrews(normalized)), check: { valid: true, issues: [] as string[] } };
};

// Product-page templates go straight to professional editing. Light
// customization fits panels and doors first, then reserves the same allowances.
export const completeParametricFurnitureTemplate = (payload: ParametricTemplatePayload) => {
  const result = prepareFurnitureFrame(payload);
  const mode = rackEndCapMode(payload.source, payload.summary);
  return mode && result.check.valid ? { ...result, items: applyAutoEndCaps(result.items, mode) } : result;
};

/**
 * Light Customization pipeline: parametric payload → connection system →
 * optional full-overlay shelves, side/back panels and cabinet doors →
 * accessory / board colors. Shared by the designer and regression scripts.
 */
export const materializeLightCustomScene = (
  rawConfig: LightCustomConfig,
  processCatalog: ColorProcessCatalog = getColorProcessCatalog(),
) => {
  const normalized = normalizeLightCustomConfig(rawConfig);
  const payload = buildLightCustomTemplatePayload(normalized, processCatalog);
  const completed = prepareFurnitureFrame(payload);
  if (!completed.check.valid) {
    return { normalized, payload, items: [] as DIYSceneItem[], check: completed.check, warnings: [] as string[] };
  }
  const warnings: string[] = [];
  if (normalized.kind === 'l_corner_rack' && payload.summary.layout !== 'corner') warnings.push('corner:missing-return');
  let working: DIYSceneItem[] = [...completed.items];
  // TROFAST inset back: the No.1 rear-tie corner brackets protrude into the
  // inset panel, so swap them for flush No.2 extruded brackets.
  if (normalized.kind === 'calligraphy_cabinet' && normalized.sidePanels?.back && normalized.backPanelOverlay === 'inset') {
    working = working.map((item) => {
      if (item.kind !== 'connector') return item;
      return {
        ...item,
        kind: 'extruded_connector',
        name: 'No.2 extruded corner bracket',
        width: 50,
        height: 50,
        thickness: 20,
        accessoryPrice: 4,
        remark: (item.remark || '').replace('1号角码', '2号挤压角码（内嵌背板避让）'),
      };
    });
  }
  const boardColorId = resolveLightCustomBoardColorId(normalized.marineBoardColorId, processCatalog);
  const editable = normalized.kind !== 'display_rack_3_0' && normalized.kind !== 'calligraphy_cabinet';

  if (normalized.kind === 'wardrobe' && normalized.shelfOverlayMode === 'full') {
    for (const frame of detectShelfFrames(working, undefined, 'full')) {
      if (!frame.replacement) continue;
      const assembly = buildShelfAssembly(frame, {
        mode: 'full', thickness: lightCustomMarineThickness(normalized), confirmSplit: true, colorId: boardColorId, id: makeId,
      });
      if (assembly.error || !assembly.items.length) { warnings.push(`full-shelf:${assembly.error}`); continue; }
      const removed = new Set(assembly.replaceIds || []);
      working = [...working.filter((item) => !removed.has(item.id)), ...(assembly.items as DIYSceneItem[])];
    }
    if (!working.some(item => item.kind === 'marine_board'
      && Math.abs(item.position[1] + (item.thickness || 0) / 2 - normalized.heightMm) < 0.05)) {
      warnings.push('full-shelf:missing-top');
    }
  }

  const sides = normalized.sidePanels;
  // Both handed returns project towards +Z. Only the short end is at the
  // forward limit of the frame. Leave both recessed openings accessible.
  const returnEnd = normalized.kind === 'l_corner_rack' && payload.summary.layout === 'corner' && !!sides?.returnEnd;
  if (normalized.kind !== 'mirror' && sides && (sides.left || sides.right || sides.back || returnEnd)) {
    const thickness = resolveLightCustomPanelThickness(normalized);
    const isPeg = !!normalized.sidePanelPegboard;
    const backOverlay = normalized.backPanelOverlay || 'full';
    const endZ = returnEnd ? lightCustomFrameDimensions(normalized).returnSpanMm / 2 : undefined;
    const fullFrames = sides.left || sides.right || returnEnd || (sides.back && backOverlay === 'full')
      ? detectSideFrames(working, undefined, 'full', returnEnd) : [];
    // Merge collinear bays on straight cabinets. Keep the arms of an L separate.
    const overlays = normalized.kind === 'l_corner_rack' ? fullFrames : mergeSideOverlays(fullFrames);
    for (const side of ['left', 'right', 'back', 'front'] as const) {
      if (side === 'front' ? !returnEnd : !sides[side]) continue;
      if (side === 'back' && normalized.kind === 'display_rack_3_0') continue;
      // Inset backs fit between the rear crossbars, including any full shelf on top of each rail.
      const mode = side === 'back' ? backOverlay : 'full';
      const frames = (mode === 'full' ? overlays : detectSideFrames(working, undefined, 'inset'))
        .filter(frame => frame.side === side && !frame.occupied
          && (side !== 'front' || (endZ !== undefined && Math.abs(frame.topY - endZ) < 0.05)));
      if (!frames.length) warnings.push(`side-${side}:missing`);
      for (const frame of frames) {
        const assembly = thickness === 2
          ? buildAluminumSidePanel(frame, {
              mode, isPeg, id: makeId,
              sourceProfile: working.find(item => item.kind === 'profile' && item.id === frame.profileIds[0]),
            })
          : buildShelfAssembly(frame, {
              mode, thickness, sidePattern: isPeg ? 'round' : undefined,
              confirmSplit: true, colorId: boardColorId, id: makeId,
            });
        if (assembly.error || !assembly.items.length) { warnings.push(`side-${side}:${assembly.error}`); continue; }
        working.push(...assembly.items as DIYSceneItem[]);
      }
    }
  }

  const supportsDoors = normalized.kind === 'wardrobe' || normalized.kind === 'printer_rack' || normalized.kind === 'calligraphy_cabinet' || normalized.kind === 'tv_stand';
  if (supportsDoors && lightHasDoors(normalized)) {
    const doorMaterial = normalized.doorMaterial || 'aluminum';
    // Aluminum/pegboard doors take any anodized/powder profile color (defaults to
    // the frame color); marine doors keep the marine-board palette.
    const doorColorId = normalized.doorColorId
      || (doorMaterial === 'marine' ? boardColorId : normalized.profileColorId);
    const doorSurface = doorMaterial !== 'marine'
      ? resolveLightCustomSurface(doorColorId, Math.max(normalized.widthMm, normalized.heightMm), processCatalog)
      : null;
    const doorFinish = doorMaterial === 'marine'
      ? undefined
      : doorSurface?.finish || (doorColorId === 'natural' ? 'oxidized' : 'powder');
    const effectiveTvPlacement = String(payload.summary.tvPlacement || normalized.tvPlacement || 'wrapped');
    const exposeTv = normalized.kind === 'tv_stand' && normalized.tvDoorMode === 'expose_tv' && effectiveTvPlacement !== 'on_top';
    const tvMiddleCount = getTvStandMiddleColumnCount(normalized.tvSize || '55');
    const tvHasFlanking = (normalized.columns || tvMiddleCount) > tvMiddleCount;
    const tvFlankStart = tvHasFlanking ? 1 : 0;
    const isTvBay = (index: number) => {
      if (normalized.kind !== 'tv_stand') return false;
      return index >= tvFlankStart && index < tvFlankStart + tvMiddleCount;
    };
    const resolveDoorMode = (bayIndex: number, widthMm: number): { leafMode: 'single' | 'double'; side: 'left' | 'right' } => {
      const explicit = normalized.doorOpeningSides?.[bayIndex];
      let leafMode: 'single' | 'double';
      let side: 'left' | 'right';
      if (explicit === 'double') { leafMode = 'double'; side = normalized.doorOpeningSide || 'left'; }
      else if (explicit === 'left' || explicit === 'right') { leafMode = 'single'; side = explicit; }
      else {
        leafMode = normalized.doorLeafMode || 'double';
        // Position-aware default hinge: the rightmost bay hinges on its outer
        // (right) edge so a single leaf opens inward instead of off the end.
        const isRightmost = bayIndex === (normalized.columns || 1) - 1;
        side = normalized.doorOpeningSide || (isRightmost ? 'right' : 'left');
      }
      // Enforce the width limits regardless of the requested mode: no double
      // below CABINET_DOOR_DOUBLE_MIN_WIDTH_MM, and no single above
      // CABINET_DOOR_SINGLE_MAX_WIDTH_MM (currently 610mm).
      if (widthMm < CABINET_DOOR_DOUBLE_MIN_WIDTH_MM) leafMode = 'single';
      else if (widthMm > CABINET_DOOR_SINGLE_MAX_WIDTH_MM) leafMode = 'double';
      return { leafMode, side };
    };
    const openings = detectCabinetDoorOpenings(working);
    openings.forEach((opening, index) => {
      if (exposeTv && isTvBay(opening.columnIndex)) return; // leave the TV bays open
      // `detectCabinetDoorOpenings` numbers columns by front-post spans, so with
      // segmented middle posts the rightmost bay can report an index past the
      // real column count — remap it back to the last actual bay.
      const bayIndex = opening.columnIndex === opening.columnCount - 1
        ? (normalized.columns || opening.columnCount) - 1
        : opening.columnIndex;
      if (!lightColumnDoor(normalized, bayIndex)) return;
      const mode = resolveDoorMode(bayIndex, opening.outer.right - opening.outer.left);
      const template: DIYSceneItem = {
        ...createItem('cabinet_door', working.length),
        doorMaterial,
        thickness: CABINET_DOOR_DEPTH_MM,
        doorOverlay: normalized.doorOverlay || 'full',
        doorLeafMode: mode.leafMode,
        openingSide: mode.side,
        colorId: doorColorId,
        ...(doorMaterial === 'pegboard' ? { pegHolePattern: 'ikea' as const } : {}),
        ...(doorFinish ? { finish: doorFinish } : {}),
      };
      const doors = buildSheetSizedCabinetDoors(opening, { ...template, id: makeId() });
      if (!doors.length) { warnings.push('door:size'); return; }
      working = [...working, ...doors];
    });

    // TV stand "expose_tv": the segmented middle posts leave the lower and
    // upper shelf bands open around the TV niche, so cover each band with one
    // door per middle bay while keeping flanking columns full-height.
    if (exposeTv) {
      const summary = payload.summary as Record<string, number | string>;
      const tvLeft = Number(summary.tvPanelLeftMm);
      const middleCount = Math.max(1, Number(summary.middleColumnCount) || 1);
      const middleWidth = Number(summary.middleColumnWidthMm)
        || (Number(summary.tvPanelRightMm) - tvLeft) / middleCount;
      const railHalf = (normalized.frameOption || '3030') === '3030' ? 15 : 10;
      const lift = Number(summary.baseHeightMm) || 0;
      const boardThickness = Number(summary.panelThicknessMm) || (railHalf === 15 ? 18 : 12);
      const lowerTop = Number(summary.tvSeatRailTopMm) || (Number(summary.tvShelfTopMm) - boardThickness);
      const upperBottom = Number(summary.tvGapTopMm);
      const frameTop = lightCustomFrameDimensions(normalized).heightMm;
      const frontZ = lightCustomFrameDimensions(normalized).depthMm / 2;
      const totalColumns = normalized.columns || (tvFlankStart * 2 + middleCount);
      const addTvBandDoors = (
        keyPrefix: 'tv-stand-bottom-band' | 'tv-stand-top-band',
        outerBottom: number,
        outerTop: number,
        innerBottom: number,
        innerTop: number,
        railCenterY: number,
        postMatch: (post: DIYSceneItem) => boolean,
      ) => {
        if (innerTop - innerBottom < 60) return;
        for (let bay = 0; bay < middleCount; bay++) {
          const left = tvLeft + bay * middleWidth;
          const right = tvLeft + (bay + 1) * middleWidth;
          const leftPost = working.find((item) => item.kind === 'profile'
            && item.rotation[2] === 90 && item.position[2] > 0 && Math.abs(item.position[0] - left) < 0.5
            && postMatch(item));
          const rightPost = working.find((item) => item.kind === 'profile'
            && item.rotation[2] === 90 && item.position[2] > 0 && Math.abs(item.position[0] - right) < 0.5
            && postMatch(item));
          const spanRail = working.find((item) => item.kind === 'profile'
            && item.rotation[2] === 0 && item.position[2] > 0
            && Math.abs((item.position[1] || 0) - railCenterY) < 12
            && item.position[0] > left && item.position[0] < right);
          const bandOpening: CabinetDoorOpening = {
            has3030Frame: railHalf === 15,
            has2047Frame: normalized.frameOption === '2047_2020',
            profileIds: [leftPost?.id, rightPost?.id, spanRail?.id].filter((id): id is string => Boolean(id)),
            outer: { left: left - railHalf, right: right + railHalf, bottom: outerBottom, top: outerTop },
            inner: { left: left + railHalf, right: right - railHalf, bottom: innerBottom, top: innerTop },
            boundaryCenters: { left, right },
            columnIndex: tvFlankStart + bay,
            columnCount: totalColumns,
            frontZ,
            key: `${keyPrefix}:${bay}:${left.toFixed(1)}:${right.toFixed(1)}`,
          };
          const mode = resolveDoorMode(tvFlankStart + bay, bandOpening.outer.right - bandOpening.outer.left);
          const bandTemplate: DIYSceneItem = {
            ...createItem('cabinet_door', working.length),
            doorMaterial,
            thickness: CABINET_DOOR_DEPTH_MM,
            doorOverlay: normalized.doorOverlay || 'full',
            doorLeafMode: mode.leafMode,
            openingSide: mode.side,
            colorId: doorColorId,
            ...(doorMaterial === 'pegboard' ? { pegHolePattern: 'ikea' as const } : {}),
            ...(doorFinish ? { finish: doorFinish } : {}),
          };
          const bandDoors = buildSheetSizedCabinetDoors(bandOpening, { ...bandTemplate, id: makeId() });
          if (bandDoors.length) working = [...working, ...bandDoors];
          else warnings.push('door:size');
        }
      };
      addTvBandDoors(
        'tv-stand-bottom-band',
        lift,
        lowerTop,
        lift + 2 * railHalf,
        lowerTop - 2 * railHalf,
        lift + railHalf,
        (post) => post.position[1] - (post.length || 0) / 2 <= lift + 25,
      );
      if (frameTop - upperBottom >= 100) {
        addTvBandDoors(
          'tv-stand-top-band',
          upperBottom - railHalf,
          frameTop,
          upperBottom,
          frameTop - 2 * railHalf,
          frameTop - railHalf,
          (post) => post.position[1] + (post.length || 0) / 2 >= frameTop - 25,
        );
      }
    }
    if (!working.some(item => item.kind === 'cabinet_door')) warnings.push('door:missing');
  }

  const accessoryColorId = resolveLightCustomAccessoryColorId(
    normalized,
    processCatalog,
    normalized.kind === 'mirror' ? 'anodizable_accessory' : 'accessory',
  );
  // Screws are steel: anodized-only frame colors cannot be painted on them, so
  // they stay natural while the profile and the L / corner plates match.
  const screwAccessoryColorId = mirrorColorSupportsPaintedScrews(accessoryColorId, processCatalog)
    ? accessoryColorId
    : 'natural';
  const mirrorFrameScrewColorId = mirrorColorSupportsPaintedScrews(normalized.profileColorId, processCatalog)
    ? normalized.profileColorId
    : 'natural';
  working = working.map((item) => {
    if (item.catalogPreviewOnly) return item;
    if (item.kind === 'marine_board') {
      return { ...item, colorId: boardColorId, ...(selectProductSurface('marine_board', boardColorId, undefined, undefined, processCatalog) || {}) };
    }
    if (normalized.kind === 'mirror') {
      if (item.kind === 'l_connector' || item.kind === 'end_cap') {
        return { ...item, ...fitDesignerColor(item, { colorId: accessoryColorId }, processCatalog) };
      }
      if (item.kind === 'screw') {
        if (findManualNut(item.variantId) || item.variantId === '10_2020_m5x12_st') {
          return { ...item, colorId: 'natural', ...clearProductSurface };
        }
        const targetColorId = item.linkedHoleId ? mirrorFrameScrewColorId : screwAccessoryColorId;
        return { ...item, ...fitDesignerColor(item, { colorId: targetColorId }, processCatalog) };
      }
      return item;
    }
    // TROFAST linear supports are already finished and priced in the template.
    // Panel supports are added afterwards, including on a TROFAST inset back.
    const panelHardware = isBoardShelfSupport(item) || isNo3ShelfBracket(item);
    if ((editable && (isConnectionAccessoryKind(item.kind) || item.kind === 'screw'))
      || (panelHardware && normalized.kind !== 'display_rack_3_0')) {
      const targetColorId = item.kind === 'screw' ? screwAccessoryColorId : accessoryColorId;
      return { ...item, ...fitDesignerColor(item, { colorId: targetColorId }, processCatalog) };
    }
    return item;
  });
  const capMode = rackEndCapMode(payload.source, payload.summary);
  if (capMode) working = working.map(item => item.kind === 'profile' ? { ...item, endCapMode: capMode } : item);
  working = synchronizeDesignerSceneItems(normalizeManufacturingMeasurements(working));

  // Use the finished support plane for both the inset top panels and the wrapped TV shelf.
  if (normalized.kind === 'tv_stand') {
    const screen = TV_STAND_SCREEN_SIZE_MM[normalized.tvSize || '55'];
    const boardTopY = Number(payload.summary.tvShelfTopMm);
    const tvCenterX = (Number(payload.summary.tvPanelLeftMm) + Number(payload.summary.tvPanelRightMm)) / 2;
    if (Number.isFinite(boardTopY) && Number.isFinite(tvCenterX) && screen) {
      const footHeight = TV_STAND_BOTTOM_CLEARANCE_MM;
      const footCenterY = boardTopY + footHeight / 2;
      const footXOffset = screen.width * 0.3;
      working = [...working, {
        id: makeId(),
        kind: 'plate',
        name: `${normalized.tvSize}" TV visual reference`,
        position: [
          tvCenterX,
          boardTopY + screen.height / 2 + TV_STAND_BOTTOM_CLEARANCE_MM,
          0,
        ],
        rotation: [0, 0, 0],
        colorId: 'black',
        quantity: 1,
        width: screen.width,
        height: screen.height,
        thickness: 60,
        catalogPreviewOnly: true,
        remark: '电视视觉参考（非制造件）',
      } as DIYSceneItem];
      // Two visual-only support feet sitting on the TV shelf, near the edges
      // (20% / 80% of the screen width) and filling the 80mm clearance below
      // the screen, with a 200mm front-to-back span for a believable stand.
      [-1, 1].forEach((sign) => {
        working = [...working, {
          id: makeId(),
          kind: 'plate',
          name: `${normalized.tvSize}" TV foot visual reference`,
          position: [tvCenterX + sign * footXOffset, footCenterY, 0],
          rotation: [0, 0, 0],
          colorId: 'black',
          quantity: 1,
          width: 50,
          height: footHeight,
          thickness: 200,
          catalogPreviewOnly: true,
          remark: '电视撑脚视觉参考（非制造件）',
        } as DIYSceneItem];
      });
    }
  }

  // Use the actual placement (a short cabinet can fall back to the top) and
  // the whole support plane even when the deck is split into several panels.
  if (normalized.kind === 'printer_rack') {
    const printer = getPrinterModelGroup(normalized.printerModelId);
    const modelId = normalized.printerModelId ?? printer.id;
    const brand = getPrinterBrandMeta(printer.brandId);
    const centerX = payload.summary.printerPlacement === 'on_top' ? 0 : Number(payload.summary.printerBayCenterXMm);
    const deckTopY = Number(payload.summary.printerDeckHeightMm);
    if (Number.isFinite(centerX) && Number.isFinite(deckTopY)) {
      const centerZ = 0;
      working = [
        ...working,
        {
          id: makeId(),
          kind: 'plate',
          name: `${brand.name.en} ${printer.name} 3D printer visual reference`,
          position: [centerX, Number((deckTopY + printer.heightMm / 2).toFixed(2)), centerZ],
          rotation: [0, 0, 0],
          colorId: 'british_grey',
          quantity: 1,
          width: printer.widthMm,
          height: printer.heightMm,
          thickness: printer.depthMm,
          catalogPreviewOnly: true,
          printerPreview: { modelId, part: 'body' },
          lockedPosition: true,
          remark: `${brand.name.cn} ${printer.name} 打印机视觉参考（${printer.widthMm}×${printer.depthMm}×${printer.heightMm}mm，非制造件）`,
        } as DIYSceneItem,
        {
          id: makeId(),
          kind: 'plate',
          name: `${printer.name} front glass visual reference`,
          position: [
            centerX,
            Number((deckTopY + printer.heightMm * 0.52).toFixed(2)),
            centerZ + printer.depthMm / 2 - 3,
          ],
          rotation: [0, 0, 0],
          colorId: 'black',
          quantity: 1,
          width: Math.max(120, Math.round(printer.widthMm * 0.72)),
          height: Math.max(120, Math.round(printer.heightMm * 0.62)),
          thickness: 6,
          catalogPreviewOnly: true,
          printerPreview: { modelId, part: 'window' },
          lockedPosition: true,
          remark: '打印机前视窗视觉参考（非制造件）',
        } as DIYSceneItem,
      ];
      if (normalized.printerTopAms) {
        const amsWidth = Math.min(368, Math.round(printer.widthMm * 0.9));
        const amsDepth = Math.min(283, Math.round(printer.depthMm * 0.72));
        working = [
          ...working,
          {
            id: makeId(),
            kind: 'plate',
            name: `${printer.name} top AMS visual reference`,
            position: [
              centerX,
              Number((deckTopY + printer.heightMm + PRINTER_TOP_AMS_HEIGHT_MM / 2).toFixed(2)),
              centerZ,
            ],
            rotation: [0, 0, 0],
            colorId: 'silver',
            quantity: 1,
            width: amsWidth,
            height: PRINTER_TOP_AMS_HEIGHT_MM,
            thickness: amsDepth,
            catalogPreviewOnly: true,
            printerPreview: { modelId, part: 'ams' },
            lockedPosition: true,
            remark: `顶置多色供料盒视觉参考（+${PRINTER_TOP_AMS_HEIGHT_MM}mm，非制造件）`,
          } as DIYSceneItem,
        ];
      }
    }
  }

  return { normalized, payload, items: working, check: completed.check, warnings };
};

export const inspectDisplayRackConnectionCandidates = (source: DIYSceneItem[]) => {
  const connections = displayRackPhysicalConnections(source);
  const probe = createItem('connector', source.length, '3030');
  const placements = accessoryPlacementCandidates(probe, source);
  const obstacles = displayRackConnectionObstacles(source);
  return connections.map((connection) => {
    const targetIds = new Set([connection.joint.first.id, connection.joint.second.id]);
    const pairPlacements = placements.filter((candidate) => (
      candidate.targetProfileIds.length === 2
      && candidate.targetProfileIds.every((id) => targetIds.has(id))
    ));
    const safePlacements = pairPlacements.filter((candidate) => (
      !connectorSeatBoxes(candidate).some((box) => (
        obstacles.some((obstacle) => orientedBoxesOverlap(box, obstacle, 0.001))
      ))
    ));
    return {
      jointKey: connection.joint.key,
      branchProfileId: connection.branchProfile.id,
      carrierProfileId: connection.carrierProfile.id,
      carrierStationMm: connection.carrierStationMm,
      candidateCount: pairPlacements.length,
      safeCandidateCount: safePlacements.length,
    };
  });
};

const profileAxisGap = (first: ProfileBox, second: ProfileBox): ProfileAxisGap | null => {
  const firstIntervals = profileWorldIntervals(first);
  const secondIntervals = profileWorldIntervals(second);
  const gaps = firstIntervals.map((interval, axisIndex) => intervalGap(interval, secondIntervals[axisIndex]));
  const separatedAxes = gaps
    .map((gap, axisIndex) => ({ gap, axisIndex: axisIndex as 0 | 1 | 2 }))
    .filter((entry) => entry.gap > PROFILE_CONTACT_TOLERANCE);
  if (separatedAxes.length !== 1) return null;
  const { gap: distance, axisIndex } = separatedAxes[0];
  if (distance > 12) return null;

  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  firstIntervals.forEach((firstInterval, currentAxisIndex) => {
    const secondInterval = secondIntervals[currentAxisIndex];
    const worldAxis = WORLD_DIMENSION_AXES[currentAxisIndex];
    if (currentAxisIndex === axisIndex) {
      if (firstInterval.max < secondInterval.min) {
        start.addScaledVector(worldAxis, firstInterval.max);
        end.addScaledVector(worldAxis, secondInterval.min);
      } else {
        start.addScaledVector(worldAxis, firstInterval.min);
        end.addScaledVector(worldAxis, secondInterval.max);
      }
      return;
    }
    const overlapStart = Math.max(firstInterval.min, secondInterval.min);
    const overlapEnd = Math.min(firstInterval.max, secondInterval.max);
    if (overlapEnd < overlapStart) return;
    const midpoint = (overlapStart + overlapEnd) / 2;
    start.addScaledVector(worldAxis, midpoint);
    end.addScaledVector(worldAxis, midpoint);
  });
  return { axisIndex, distance, start, end };
};

const boxFaceSide = (axisIndex: number, direction: number): ProfileSide | null => {
  if (axisIndex === 1) return direction > 0 ? 'A' : 'C';
  if (axisIndex === 2) return direction > 0 ? 'B' : 'D';
  return null;
};

const centeredModuleOffsets = (span: number, count: number) => (
  Array.from({ length: Math.max(1, count) }, (_, index) => (
    span / 2 - ((index + 0.5) * span) / Math.max(1, count)
  ))
);

const profileFaceSlotAnchors = (
  item: DIYSceneItem,
  box: ProfileBox,
  axisIndex: number,
  direction: number,
) => {
  if (axisIndex === 0) {
    const dimensions = profileDimensions(item);
    const { columns, rows } = getProfileTapGrid(item.variantId);
    return profileSectionCenters(dimensions.height, rows, item.variantId, SCENE_SCALE).flatMap((vertical) => (
      centeredModuleOffsets(dimensions.width, columns).map((depth) => (
        box.axes[1].clone().multiplyScalar(vertical).addScaledVector(box.axes[2], depth)
      ))
    ));
  }

  const side = boxFaceSide(axisIndex, direction);
  if (!side) return [new THREE.Vector3()];
  const grooveCount = getProfileGrooveCount(item.variantId, side);
  if (grooveCount <= 0) return [];
  const span = axisIndex === 1 ? box.halfSizes[2] * 2 : box.halfSizes[1] * 2;
  const tangentAxis = axisIndex === 1 ? box.axes[2] : box.axes[1];
  return profileSectionCenters(span, grooveCount, item.variantId, SCENE_SCALE).map((offset) => tangentAxis.clone().multiplyScalar(offset));
};

const getCandidatePlaneNormal = (
  movingBox: ProfileBox,
  targetBox: ProfileBox,
  targetNormal: THREE.Vector3,
  targetPoint: THREE.Vector3,
  currentMovingAnchor: THREE.Vector3,
) => {
  const cross = new THREE.Vector3().crossVectors(targetBox.axes[0], movingBox.axes[0]);
  if (cross.lengthSq() > 1e-5) {
    cross.normalize();
    if (Math.abs(targetNormal.dot(cross)) > 0.995) return null;
    return cross;
  }

  const sidePlaneNormal = new THREE.Vector3().crossVectors(targetBox.axes[0], targetNormal);
  if (sidePlaneNormal.lengthSq() > 1e-5) return sidePlaneNormal.normalize();
  return [targetBox.axes[1], targetBox.axes[2]]
    .map((axis) => ({ axis, distance: Math.abs(targetPoint.clone().sub(currentMovingAnchor).dot(axis)) }))
    .sort((first, second) => first.distance - second.distance)[0].axis.clone();
};

export const findTeeConnectorPortSnap = (
  moving: THREE.Group,
  movingItem: DIYSceneItem,
  items: DIYSceneItem[],
  groups: Map<string, THREE.Group>,
  maxDistance: number,
  constrainAxis?: THREE.Vector3,
): (ProfileSnap & { full3DSocket?: boolean }) | null => {
  if (movingItem.kind !== 'profile') return null;
  const series = profileAccessorySeries(movingItem);
  if (!series) return null;
  const movingBox = profileBox(movingItem, moving);
  let best: { priority: number; distance: number; snap: ProfileSnap & { full3DSocket?: boolean } } | null = null;

  items.forEach((targetItem) => {
    if (targetItem.kind !== 'tee_connector' || (targetItem.accessoryProfileSize || '2020') !== series) return;
    const targetGroup = groups.get(targetItem.id);
    const tee = teeConnectorWorldPorts(
      targetGroup
        ? { ...targetItem, position: scenePositionToMm(targetGroup.position) }
        : targetItem,
    );
    tee.ports.forEach(({ portIndex, normal, faceCenter }) => {
      if (Math.abs(movingBox.axes[0].dot(normal)) < 0.98) return;
      const movingEndSide = movingBox.axes[0].dot(normal) > 0 ? -1 : 1;
      const movingEndPoint = movingBox.center.clone().addScaledVector(movingBox.axes[0], movingEndSide * movingBox.halfSizes[0]);
      const deltaFromFace = movingEndPoint.clone().sub(faceCenter);
      const axialGap = deltaFromFace.dot(normal);
      const lateralVec = deltaFromFace.clone().addScaledVector(normal, -axialGap);
      const lateralGap = lateralVec.length();
      const socketPosition = faceCenter.clone().addScaledVector(normal, movingBox.halfSizes[0]);
      const patchSize = new THREE.Vector3(
        Math.abs(normal.x) > 0.5 ? 0.03 : tee.moduleSize,
        Math.abs(normal.y) > 0.5 ? 0.03 : tee.moduleSize,
        Math.abs(normal.z) > 0.5 ? 0.03 : tee.moduleSize,
      );

      // 1) Full 3D fixed port-socket lock when the profile end enters the port cone:
      //    seats coaxially and flush onto the No.9 three-way connector port in one step.
      const axialCapture = Math.max(maxDistance, tee.moduleSize * 0.95);
      const lateralCapture = Math.max(maxDistance * 0.85, tee.moduleSize * 0.65);
      if (Math.abs(axialGap) <= axialCapture && lateralGap <= lateralCapture) {
        const socketDistance = moving.position.distanceTo(socketPosition);
        if ((!best || best.priority > 0 || socketDistance < best.distance)
          && !profileCollides(moving, movingItem, socketPosition, items, groups)) {
          best = {
            priority: 0,
            distance: socketDistance,
            snap: {
              position: socketPosition,
              point: faceCenter.clone(),
              label: 'end',
              alignment: 'center',
              key: `tee-socket:${movingItem.id}:${targetItem.id}:${portIndex}`,
              targetItemId: targetItem.id,
              targetName: targetItem.name,
              targetPort: `TEE-PORT-${portIndex + 1}`,
              movingPort: `END-${movingEndSide > 0 ? 'R' : 'L'}`,
              targetEndDistances: { left: 0, right: 0 },
              flushFaces: [{ center: faceCenter.clone(), size: patchSize }],
              full3DSocket: true,
            },
          };
        }
      }

      // 2) Pure 1D axial alignment with the tee connector port (either sliding
      //    laterally to match the port centerline, or sliding axially to the face).
      if (constrainAxis) {
        const unitAxis = constrainAxis.clone().normalize();
        const alongPort = Math.abs(unitAxis.dot(normal)) > 0.92;
        if (!alongPort && axialGap >= -tee.moduleSize * 0.45 && axialGap <= tee.moduleSize * 3.5) {
          const axialDelta = tee.center.clone().sub(moving.position).dot(unitAxis);
          if (Math.abs(axialDelta) <= Math.max(maxDistance, tee.moduleSize * 0.75)) {
            const candidatePosition = moving.position.clone().addScaledVector(unitAxis, axialDelta);
            if ((!best || (best.priority > 1 || (best.priority === 1 && Math.abs(axialDelta) < best.distance)))
              && !profileCollides(moving, movingItem, candidatePosition, items, groups)) {
              best = {
                priority: 1,
                distance: Math.abs(axialDelta),
                snap: {
                  position: candidatePosition,
                  point: faceCenter.clone(),
                  label: 'offset',
                  alignment: 'center',
                  key: `tee-coaxial:${movingItem.id}:${targetItem.id}:${portIndex}`,
                  targetItemId: targetItem.id,
                  targetName: targetItem.name,
                  targetPort: `TEE-AXIS-${portIndex + 1}`,
                  movingPort: `END-${movingEndSide > 0 ? 'R' : 'L'}`,
                  targetEndDistances: { left: 0, right: 0 },
                  flushFaces: [{ center: faceCenter.clone(), size: patchSize }],
                },
              };
            }
          }
        }
      }
    });
  });
  return best?.snap || null;
};

export const findAxialDirectContactSnap = (
  moving: THREE.Group,
  movingItem: DIYSceneItem,
  items: DIYSceneItem[],
  groups: Map<string, THREE.Group>,
  axis: THREE.Vector3,
  maxDistance: number,
): ProfileSnap | null => {
  if (movingItem.kind !== 'profile') return null;
  const axisIndex = Math.abs(axis.x) > 0.5 ? 0 : Math.abs(axis.y) > 0.5 ? 1 : 2;
  const movingBox = profileBox(movingItem, moving);
  const movingIntervals = profileWorldIntervals(movingBox);
  const movingCross = Math.max(profileDimensions(movingItem).width, profileDimensions(movingItem).height);
  let best: { distance: number; snap: ProfileSnap } | null = null;

  const targetBoxFor = (targetItem: DIYSceneItem, targetGroup: THREE.Group): ProfileBox | null => {
    if (targetItem.kind === 'profile') return profileBox(targetItem, targetGroup);
    if (targetItem.kind === 'tee_connector') {
      return { ...teeConnectorBoxFromItem(targetItem), center: targetGroup.position.clone() };
    }
    if (targetItem.kind === 'plate' || targetItem.kind === 'pegboard' || targetItem.kind === 'marine_board') {
      const w = Math.max(1, targetItem.width || 100) / SCENE_SCALE / 2;
      const h = Math.max(1, targetItem.height || 100) / SCENE_SCALE / 2;
      const t = Math.max(1, targetItem.thickness || 12) / SCENE_SCALE / 2;
      return {
        center: targetGroup.position.clone(),
        axes: [
          new THREE.Vector3(1, 0, 0).applyQuaternion(targetGroup.quaternion).normalize(),
          new THREE.Vector3(0, 1, 0).applyQuaternion(targetGroup.quaternion).normalize(),
          new THREE.Vector3(0, 0, 1).applyQuaternion(targetGroup.quaternion).normalize(),
        ],
        halfSizes: [w, h, t],
      };
    }
    return null;
  };

  items.forEach((targetItem) => {
    if (targetItem.id === movingItem.id) return;
    const targetGroup = groups.get(targetItem.id);
    if (!targetGroup) return;
    const targetBox = targetBoxFor(targetItem, targetGroup);
    if (!targetBox) return;
    const targetIntervals = profileWorldIntervals(targetBox);
    const otherAxesOverlap = ([0, 1, 2] as const)
      .filter((idx) => idx !== axisIndex)
      .every((idx) => intervalGap(movingIntervals[idx], targetIntervals[idx]) <= movingCross * 0.25);
    if (!otherAxesOverlap) return;

    const contactDeltas: Array<{ delta: number; contactCoord: number; edge: 'min' | 'max' }> = [
      {
        delta: targetIntervals[axisIndex].min - movingIntervals[axisIndex].max,
        contactCoord: targetIntervals[axisIndex].min,
        edge: 'max',
      },
      {
        delta: targetIntervals[axisIndex].max - movingIntervals[axisIndex].min,
        contactCoord: targetIntervals[axisIndex].max,
        edge: 'min',
      },
    ];
    contactDeltas.forEach(({ delta, contactCoord, edge }) => {
      const distance = Math.abs(delta);
      if (distance > maxDistance || (best && distance >= best.distance)) return;
      const candidatePosition = moving.position.clone();
      candidatePosition.setComponent(axisIndex, candidatePosition.getComponent(axisIndex) + delta);
      if (profileCollides(moving, movingItem, candidatePosition, items, groups)) return;
      const shiftedBox = profileBox(movingItem, moving, candidatePosition);
      if (orientedBoxesGap(shiftedBox, targetBox) > 0.0025) return;

      const patchCenter = new THREE.Vector3();
      const patchSize = new THREE.Vector3(0.03, 0.03, 0.03);
      ([0, 1, 2] as const).forEach((idx) => {
        if (idx === axisIndex) {
          patchCenter.setComponent(idx, contactCoord);
          patchSize.setComponent(idx, 0.025);
        } else {
          const lo = Math.max(movingIntervals[idx].min, targetIntervals[idx].min);
          const hi = Math.min(movingIntervals[idx].max, targetIntervals[idx].max);
          patchCenter.setComponent(idx, (lo + hi) / 2);
          patchSize.setComponent(idx, Math.max(0.04, hi - lo));
        }
      });
      best = {
        distance,
        snap: {
          position: candidatePosition,
          point: patchCenter,
          label: 'end',
          alignment: edge === 'min' ? 'start' : 'end',
          key: `contact:${movingItem.id}:${targetItem.id}:${axisIndex}:${edge}`,
          targetItemId: targetItem.id,
          targetName: targetItem.variantId || targetItem.name,
          targetPort: `CONTACT-${edge.toUpperCase()}`,
          movingPort: `CONTACT-${edge.toUpperCase()}`,
          targetEndDistances: { left: 0, right: 0 },
          flushFaces: [{ center: patchCenter, size: patchSize }],
        },
      };
    });
  });
  return best?.snap || null;
};

export const findMagneticProfileSnap = (
  moving: THREE.Group,
  movingItem: DIYSceneItem,
  items: DIYSceneItem[],
  groups: Map<string, THREE.Group>,
  maxDistance = 0.65,
  planeTolerance = 0.06,
  preferredAlignment: SnapAlignment = 'auto',
  constrainAxis?: THREE.Vector3,
): ProfileSnap | null => {
  if (movingItem.kind !== 'profile') return null;
  const movingBox = profileBox(movingItem, moving);
  const unitConstrainAxis = constrainAxis ? constrainAxis.clone().normalize() : null;
  let best: { priority: number; distance: number; snap: ProfileSnap } | null = null;

  items.forEach((targetItem) => {
    if (targetItem.id === movingItem.id || targetItem.kind !== 'profile') return;
    const target = groups.get(targetItem.id);
    if (!target) return;
    const targetBox = profileBox(targetItem, target);

    targetBox.axes.forEach((targetNormalAxis, targetAxisIndex) => {
      [-1, 1].forEach((targetDirection) => {
        const targetNormal = targetNormalAxis.clone().multiplyScalar(targetDirection);
        const targetFaceCenter = targetBox.center.clone().addScaledVector(
          targetNormal,
          targetBox.halfSizes[targetAxisIndex],
        );
        const targetSlotAnchors = profileFaceSlotAnchors(targetItem, targetBox, targetAxisIndex, targetDirection);
        if (!targetSlotAnchors.length) return;

        movingBox.axes.forEach((movingNormalAxis, movingAxisIndex) => {
          [-1, 1].forEach((movingDirection) => {
            const movingNormal = movingNormalAxis.clone().multiplyScalar(movingDirection);
            if (targetNormal.dot(movingNormal) > -0.995) return;
            const perpendicularProfiles = Math.abs(targetBox.axes[0].dot(movingBox.axes[0])) < 0.05;
            // Support both end-of-moving onto side-of-stationary AND side-of-moving
            // onto end-of-stationary (e.g. dragging a vertical post into a rail end).
            if (perpendicularProfiles && ((movingAxisIndex === 0) === (targetAxisIndex === 0))) return;
            const movingFaceOffset = movingNormal.clone().multiplyScalar(movingBox.halfSizes[movingAxisIndex]);
            const movingSlotAnchors = profileFaceSlotAnchors(movingItem, movingBox, movingAxisIndex, movingDirection);
            if (!movingSlotAnchors.length) return;
            const targetLongitudinalOffsets: Array<{ offset: number; alignment: ProfileSnap['alignment'] }> = targetAxisIndex === 0
              ? [{ offset: 0, alignment: 'center' }]
              : (() => {
                if (perpendicularProfiles) {
                  const movingHalfAlongTarget = movingBox.axes.reduce(
                    (sum, axis, axisIndex) => sum + Math.abs(axis.dot(targetBox.axes[0])) * movingBox.halfSizes[axisIndex],
                    0,
                  );
                  // Two standard flush L-joints:
                  // 1) the moving profile sits just inside the target end;
                  // 2) it caps the target end from the outside.
                  // Both align actual outside faces, rather than aligning
                  // centre-lines or stepping by a whole nominal module.
                  return [-1, 1].flatMap((endDirection) => {
                    const endPlane = endDirection * targetBox.halfSizes[0];
                    return [
                      {
                        offset: endPlane - endDirection * movingHalfAlongTarget,
                        alignment: 'start' as const,
                      },
                      {
                        offset: endPlane + endDirection * movingHalfAlongTarget,
                        alignment: 'end' as const,
                      },
                    ];
                  });
                }
                const [targetWidthMm, targetHeightMm] = profileSize(targetItem.variantId);
                const [movingWidthMm, movingHeightMm] = profileSize(movingItem.variantId);
                const moduleStep = Math.min(
                  targetWidthMm,
                  targetHeightMm,
                  movingWidthMm,
                  movingHeightMm,
                ) / SCENE_SCALE;
                return [-1, 1].flatMap((endDirection) => {
                  const endPlane = endDirection * targetBox.halfSizes[0];
                  return [
                    { offset: endPlane - moduleStep, alignment: 'start' as const },
                    { offset: endPlane, alignment: 'center' as const },
                    { offset: endPlane + moduleStep, alignment: 'end' as const },
                  ];
                });
              })();
            const movingLongitudinalOffsets: Array<{ offset: number; alignment?: ProfileSnap['alignment'] }> = (
              perpendicularProfiles && targetAxisIndex === 0 && movingAxisIndex !== 0
            )
              ? (() => {
                const targetHalfAlongMoving = targetBox.axes.reduce(
                  (sum, axis, axisIndex) => sum + Math.abs(axis.dot(movingBox.axes[0])) * targetBox.halfSizes[axisIndex],
                  0,
                );
                return [-1, 1].flatMap((endDirection) => {
                  const endPlane = endDirection * movingBox.halfSizes[0];
                  return [
                    { offset: endPlane - endDirection * targetHalfAlongMoving, alignment: 'start' as const },
                    { offset: endPlane + endDirection * targetHalfAlongMoving, alignment: 'end' as const },
                  ];
                });
              })()
              : [{ offset: 0 }];
            const filteredLongitudinalOffsets = preferredAlignment === 'auto'
              ? targetLongitudinalOffsets
              : targetLongitudinalOffsets.filter((entry) => entry.alignment === preferredAlignment);

            targetSlotAnchors.forEach((targetSlotAnchor, targetSlotIndex) => filteredLongitudinalOffsets.forEach(({ offset: longitudinalOffset, alignment }) => {
              const targetPoint = targetFaceCenter.clone()
                .add(targetSlotAnchor)
                .addScaledVector(targetBox.axes[0], longitudinalOffset);
              movingSlotAnchors.forEach((movingSlotAnchor, movingSlotIndex) => movingLongitudinalOffsets.forEach(({ offset: movingLongOffset, alignment: movingAlign }) => {
              const effectiveMovingAnchorOffset = movingFaceOffset.clone()
                .add(movingSlotAnchor)
                .addScaledVector(movingBox.axes[0], movingLongOffset);
              const currentMovingAnchor = movingBox.center.clone().add(effectiveMovingAnchorOffset);
              const planeNormal = getCandidatePlaneNormal(
                movingBox,
                targetBox,
                targetNormal,
                targetPoint,
                currentMovingAnchor,
              );
              if (!planeNormal || Math.abs(targetPoint.clone().sub(currentMovingAnchor).dot(planeNormal)) > Math.max(planeTolerance, maxDistance)) return;
              const rawCandidatePosition = targetPoint.clone().sub(effectiveMovingAnchorOffset);
              let candidatePosition = rawCandidatePosition;
              if (unitConstrainAxis) {
                const axialDelta = rawCandidatePosition.clone().sub(moving.position).dot(unitConstrainAxis);
                if (Math.abs(axialDelta) > maxDistance) return;
                const projected = moving.position.clone().addScaledVector(unitConstrainAxis, axialDelta);
                if (rawCandidatePosition.distanceTo(projected) > Math.max(planeTolerance, 0.025)) return;
                candidatePosition = projected;
              }
              const distance = moving.position.distanceTo(candidatePosition);
              const priority = perpendicularProfiles
                ? 0
                : targetAxisIndex === 0 || movingAxisIndex === 0
                  ? 1
                  : 2;
              if (
                distance > maxDistance
                || (best && (priority > best.priority || (priority === best.priority && distance >= best.distance)))
              ) return;
              if (profileCollides(moving, movingItem, candidatePosition, items, groups)) return;
              const effectiveAlignment = movingAlign || alignment;
              const hasOffset = targetSlotAnchor.lengthSq() > 0.001
                || movingSlotAnchor.lengthSq() > 0.001
                || Math.abs(longitudinalOffset) > 0.001
                || Math.abs(movingLongOffset) > 0.001;
              const targetEndDistances = profileEdgeClearances(
                targetBox,
                movingBox,
                candidatePosition,
                perpendicularProfiles,
              );
              best = {
                priority,
                distance,
                snap: {
                  position: candidatePosition,
                  point: targetPoint,
                  label: perpendicularProfiles
                    ? 'end'
                    : hasOffset
                      ? 'offset'
                      : targetAxisIndex === 0 || movingAxisIndex === 0
                        ? 'end'
                        : 'side',
                  alignment: effectiveAlignment,
                  key: [
                    movingItem.id,
                    movingAxisIndex,
                    movingDirection,
                    movingSlotIndex,
                    movingLongOffset.toFixed(4),
                    targetItem.id,
                    targetAxisIndex,
                    targetDirection,
                    targetSlotIndex,
                    longitudinalOffset.toFixed(4),
                    effectiveAlignment,
                  ].join(':'),
                  targetItemId: targetItem.id,
                  targetName: targetItem.variantId || targetItem.name,
                  targetPort: targetAxisIndex === 0
                    ? `END-${targetDirection > 0 ? 'R' : 'L'}`
                    : `${boxFaceSide(targetAxisIndex, targetDirection) || 'FACE'}-P${targetSlotIndex + 1}`,
                  movingPort: movingAxisIndex === 0
                    ? `END-${movingDirection > 0 ? 'R' : 'L'}`
                    : `${boxFaceSide(movingAxisIndex, movingDirection) || 'FACE'}-P${movingSlotIndex + 1}`,
                  targetEndDistances,
                },
              };
              }));
            }));
          });
        });
      });
    });
  });
  return best?.snap || null;
};

const findAxisFlushSnap = (
  moving: THREE.Group,
  movingItem: DIYSceneItem,
  items: DIYSceneItem[],
  groups: Map<string, THREE.Group>,
  axis: THREE.Vector3,
  maxDistance: number,
): ProfileSnap | null => {
  if (movingItem.kind !== 'profile') return null;
  const axisIndex = Math.abs(axis.x) > 0.5 ? 0 : Math.abs(axis.y) > 0.5 ? 1 : 2;
  const movingBox = profileBox(movingItem, moving);
  const movingIntervals = profileWorldIntervals(movingBox);
  const movingCrossSection = Math.max(profileDimensions(movingItem).width, profileDimensions(movingItem).height);
  let best: { distance: number; snap: ProfileSnap } | null = null;

  const face = (box: ProfileBox, intervals: ReturnType<typeof profileWorldIntervals>, edge: 'min' | 'max') => {
    const center = box.center.clone();
    center.setComponent(axisIndex, intervals[axisIndex][edge]);
    const size = new THREE.Vector3(
      Math.max(0.025, intervals[0].max - intervals[0].min),
      Math.max(0.025, intervals[1].max - intervals[1].min),
      Math.max(0.025, intervals[2].max - intervals[2].min),
    );
    size.setComponent(axisIndex, 0.025);
    return { center, size };
  };

  items.forEach((targetItem) => {
    if (targetItem.id === movingItem.id || targetItem.kind !== 'profile') return;
    const target = groups.get(targetItem.id);
    if (!target) return;
    const targetBox = profileBox(targetItem, target);
    const targetIntervals = profileWorldIntervals(targetBox);
    const targetCrossSection = Math.max(profileDimensions(targetItem).width, profileDimensions(targetItem).height);
    const neighborDistance = Math.max(movingCrossSection, targetCrossSection) * 2.05;
    const otherAxes = ([0, 1, 2] as const).filter((index) => index !== axisIndex);
    const isNearby = otherAxes.every((index) => intervalGap(movingIntervals[index], targetIntervals[index]) <= neighborDistance)
      || otherAxes.some((index) => intervalGap(movingIntervals[index], targetIntervals[index]) <= 0.015);
    if (!isNearby) return;

    const pairs: Array<{ movingEdge: 'min' | 'max'; targetEdge: 'min' | 'max' }> = [
      { movingEdge: 'min', targetEdge: 'min' },
      { movingEdge: 'max', targetEdge: 'max' },
      { movingEdge: 'max', targetEdge: 'min' },
      { movingEdge: 'min', targetEdge: 'max' },
    ];
    pairs.forEach(({ movingEdge, targetEdge }) => {
      const delta = targetIntervals[axisIndex][targetEdge] - movingIntervals[axisIndex][movingEdge];
      const distance = Math.abs(delta);
      if (distance > maxDistance || (best && distance >= best.distance)) return;
      const candidatePosition = moving.position.clone();
      candidatePosition.setComponent(axisIndex, candidatePosition.getComponent(axisIndex) + delta);
      if (profileCollides(moving, movingItem, candidatePosition, items, groups)) return;
      const movingFace = face(movingBox, movingIntervals, movingEdge);
      movingFace.center.setComponent(axisIndex, targetIntervals[axisIndex][targetEdge]);
      const targetFace = face(targetBox, targetIntervals, targetEdge);
      best = {
        distance,
        snap: {
          position: candidatePosition,
          point: movingFace.center.clone(),
          label: 'offset',
          alignment: movingEdge === 'min' ? 'start' : 'end',
          key: `flush:${movingItem.id}:${targetItem.id}:${axisIndex}:${movingEdge}:${targetEdge}`,
          targetItemId: targetItem.id,
          targetName: targetItem.variantId || targetItem.name,
          targetPort: `FLUSH-${targetEdge.toUpperCase()}`,
          movingPort: `FLUSH-${movingEdge.toUpperCase()}`,
          targetEndDistances: { left: 0, right: 0 },
          flushFaces: [movingFace, targetFace],
        },
      };
    });
  });
  return best?.snap || null;
};

type ProfileFace = 'top' | 'right' | 'bottom' | 'left';

const getActiveProfileFaces = (variantId = '2020'): Set<ProfileFace> => {
  // Extrusion rotates +90° about Y: section left becomes +Z (B),
  // section right becomes -Z (D). Keep visible slots aligned with machining.
  const faces: Array<[ProfileFace, ProfileSide]> = [
    ['top', 'A'], ['left', 'B'], ['bottom', 'C'], ['right', 'D'],
  ];
  return new Set(faces.filter(([, side]) => getProfileVisualGrooveCount(variantId, side) > 0).map(([face]) => face));
};

const createProfileSectionShape = (
  width: number,
  height: number,
  cellSize: number,
  activeFaces: Set<ProfileFace>,
  xCenters: number[],
  yCenters: number[],
  roundedSector = false,
  totalDepth = cellSize * 0.34,
) => {
  const opening = cellSize * 0.26;
  const shoulder = cellSize * 0.44;
  const inner = cellSize * 0.22;
  const neckDepth = cellSize * 0.09;
  const shoulderDepth = cellSize * 0.18;
  const left = -width / 2;
  const right = width / 2;
  const bottom = -height / 2;
  const top = height / 2;
  const shape = new THREE.Shape();

  shape.moveTo(left, bottom);
  if (activeFaces.has('bottom')) {
    xCenters.forEach((center) => {
      shape.lineTo(center - opening / 2, bottom);
      shape.lineTo(center - opening / 2, bottom + neckDepth);
      shape.lineTo(center - shoulder / 2, bottom + shoulderDepth);
      shape.lineTo(center - inner / 2, bottom + totalDepth);
      shape.lineTo(center + inner / 2, bottom + totalDepth);
      shape.lineTo(center + shoulder / 2, bottom + shoulderDepth);
      shape.lineTo(center + opening / 2, bottom + neckDepth);
      shape.lineTo(center + opening / 2, bottom);
    });
  }
  shape.lineTo(right, bottom);

  if (roundedSector) {
    // R profiles have two slotted flat faces and one continuous
    // quarter-circle outer face, rather than a rounded square shell.
    shape.absarc(left, bottom, Math.min(width, height), 0, Math.PI / 2, false);
    if (activeFaces.has('left')) {
      [...yCenters].reverse().forEach((center) => {
        shape.lineTo(left, center + opening / 2);
        shape.lineTo(left + neckDepth, center + opening / 2);
        shape.lineTo(left + shoulderDepth, center + shoulder / 2);
        shape.lineTo(left + totalDepth, center + inner / 2);
        shape.lineTo(left + totalDepth, center - inner / 2);
        shape.lineTo(left + shoulderDepth, center - shoulder / 2);
        shape.lineTo(left + neckDepth, center - opening / 2);
        shape.lineTo(left, center - opening / 2);
      });
    }
    shape.closePath();
    return shape;
  }

  if (activeFaces.has('right')) {
    yCenters.forEach((center) => {
      shape.lineTo(right, center - opening / 2);
      shape.lineTo(right - neckDepth, center - opening / 2);
      shape.lineTo(right - shoulderDepth, center - shoulder / 2);
      shape.lineTo(right - totalDepth, center - inner / 2);
      shape.lineTo(right - totalDepth, center + inner / 2);
      shape.lineTo(right - shoulderDepth, center + shoulder / 2);
      shape.lineTo(right - neckDepth, center + opening / 2);
      shape.lineTo(right, center + opening / 2);
    });
  }
  shape.lineTo(right, top);

  if (activeFaces.has('top')) {
    [...xCenters].reverse().forEach((center) => {
      shape.lineTo(center + opening / 2, top);
      shape.lineTo(center + opening / 2, top - neckDepth);
      shape.lineTo(center + shoulder / 2, top - shoulderDepth);
      shape.lineTo(center + inner / 2, top - totalDepth);
      shape.lineTo(center - inner / 2, top - totalDepth);
      shape.lineTo(center - shoulder / 2, top - shoulderDepth);
      shape.lineTo(center - opening / 2, top - neckDepth);
      shape.lineTo(center - opening / 2, top);
    });
  }
  shape.lineTo(left, top);

  if (activeFaces.has('left')) {
    [...yCenters].reverse().forEach((center) => {
      shape.lineTo(left, center + opening / 2);
      shape.lineTo(left + neckDepth, center + opening / 2);
      shape.lineTo(left + shoulderDepth, center + shoulder / 2);
      shape.lineTo(left + totalDepth, center + inner / 2);
      shape.lineTo(left + totalDepth, center - inner / 2);
      shape.lineTo(left + shoulderDepth, center - shoulder / 2);
      shape.lineTo(left + neckDepth, center - opening / 2);
      shape.lineTo(left, center - opening / 2);
    });
  }
  shape.closePath();
  return shape;
};

const createRoundedN4SectionShape = (
  width: number,
  height: number,
) => {
  const left = -width / 2;
  const right = width / 2;
  const bottom = -height / 2;
  const top = height / 2;
  const cornerRadius = Math.min(width, height) * 0.275;
  const shape = new THREE.Shape();

  // 2020 N4 "圆形" is the rounded-square section shown in the product
  // drawing: four short flat faces joined by broad corner radii. It is not
  // a circular tube.
  shape.moveTo(left + cornerRadius, bottom);
  shape.lineTo(right - cornerRadius, bottom);
  shape.quadraticCurveTo(right, bottom, right, bottom + cornerRadius);
  shape.lineTo(right, top - cornerRadius);
  shape.quadraticCurveTo(right, top, right - cornerRadius, top);
  shape.lineTo(left + cornerRadius, top);
  shape.quadraticCurveTo(left, top, left, top - cornerRadius);
  shape.lineTo(left, bottom + cornerRadius);
  shape.quadraticCurveTo(left, bottom, left + cornerRadius, bottom);
  shape.closePath();

  const outerInsetX = width * 0.125;
  const outerInsetY = height * 0.125;
  const shoulderX = width * 0.285;
  const shoulderY = height * 0.285;
  const innerX = width * 0.16;
  const innerY = height * 0.16;

  const addVoid = (points: Array<[number, number]>) => {
    const hole = new THREE.Path();
    hole.moveTo(points[0][0], points[0][1]);
    points.slice(1).forEach(([x, y]) => hole.lineTo(x, y));
    hole.closePath();
    shape.holes.push(hole);
  };

  // Four symmetric lightening chambers leave the central tapping boss and
  // its four structural webs visible on the end face.
  addVoid([
    [-shoulderX, top - outerInsetY],
    [shoulderX, top - outerInsetY],
    [shoulderX, top - shoulderY],
    [innerX, innerY],
    [-innerX, innerY],
    [-shoulderX, top - shoulderY],
  ]);
  addVoid([
    [right - outerInsetX, -shoulderY],
    [right - outerInsetX, shoulderY],
    [right - shoulderX, shoulderY],
    [innerX, innerY],
    [innerX, -innerY],
    [right - shoulderX, -shoulderY],
  ]);
  addVoid([
    [shoulderX, bottom + outerInsetY],
    [-shoulderX, bottom + outerInsetY],
    [-shoulderX, bottom + shoulderY],
    [-innerX, -innerY],
    [innerX, -innerY],
    [shoulderX, bottom + shoulderY],
  ]);
  addVoid([
    [left + outerInsetX, shoulderY],
    [left + outerInsetX, -shoulderY],
    [left + shoulderX, -shoulderY],
    [-innerX, -innerY],
    [-innerX, innerY],
    [left + shoulderX, shoulderY],
  ]);

  return shape;
};

// Selection/color changes rebuild scene objects; keep a bounded copy of the
// expensive machining geometry independent of disposable scene meshes.
const aPillarGeometryCache = new Map<string, THREE.BufferGeometry>();
// Both the renderer and CAD exporter use the same section, without the display bevel.
const profileSection = (item: DIYSceneItem) => {
  const [sectionWidth, sectionHeight] = profileSize(item.variantId);
  const width = sectionWidth / SCENE_SCALE;
  const height = sectionHeight / SCENE_SCALE;
  const cellSize = Math.min(width, height);
  const activeFaces = getActiveProfileFaces(item.variantId);

  const columns = Math.max(1, Math.round(width / cellSize));
  const rows = Math.max(1, Math.round(height / cellSize));
  const grooveXCenters = Array.from({ length: columns }, (_, index) => -width / 2 + ((index + 0.5) * width) / columns);
  const grooveYCenters = profileSectionCenters(height, rows, item.variantId, SCENE_SCALE).reverse();
  const tapGrid = getProfileTapGrid(item.variantId);
  const tapXCenters = Array.from({ length: tapGrid.columns }, (_, index) => -width / 2 + ((index + 0.5) * width) / tapGrid.columns);
  const tapYCenters = profileSectionCenters(height, tapGrid.rows, item.variantId, SCENE_SCALE).reverse();
  const roundedSector = item.variantId === '2020R' || item.variantId === '3030R';
  const shape = item.variantId === '2020-N4-RD'
    ? createRoundedN4SectionShape(width, height)
    : createProfileSectionShape(
        width,
        height,
        cellSize,
        roundedSector ? new Set<ProfileFace>(['bottom', 'left']) : activeFaces,
        grooveXCenters,
        grooveYCenters,
        roundedSector,
        // Measured from the 3030-N2 samples. A 10.2 mm blind drill removes
        // 1 mm of metal below the slot, even when smaller than the slot mouth.
        item.variantId === '3030-N2' ? 9.2 / SCENE_SCALE : undefined,
      );

  const boreRadius = (y: number) => item.variantId === '3030-N2' || (item.variantId === '2047' && Math.abs(y) < 0.0001) ? 3.4 / SCENE_SCALE : cellSize * 0.13;
  return { shape, sectionWidth, sectionHeight, width, height, cellSize, roundedSector, tapXCenters, tapYCenters, boreRadius };
};

export const stepProfileSection = (item: DIYSceneItem): StepSection => {
  const { shape, roundedSector, tapXCenters, tapYCenters, boreRadius } = profileSection(item);
  // Display-space section X becomes -Z after rotating the extrusion onto +X.
  const z = (x: number) => x * SCENE_SCALE * (roundedSector ? 1 : -1);
  return {
    outline: shape.getPoints(12).map(point => [point.y * SCENE_SCALE, z(point.x)]),
    holes: tapXCenters.flatMap(x => tapYCenters.map(y => ({ y: y * SCENE_SCALE, z: z(x), radius: boreRadius(y) * SCENE_SCALE }))),
  };
};

const createProfileObject = (
  item: DIYSceneItem,
  selected: boolean,
  transparentProfile = false,
  showMachiningMarks = true,
  machiningEmphasis = 0.72,
  interfering = false,
  linkedScrewHoleIds: ReadonlySet<string> = new Set(),
) => {
  const group = new THREE.Group();
  const length = Math.max(20, item.length || 1000) / SCENE_SCALE;
  const { shape, sectionWidth, sectionHeight, width, height, cellSize, roundedSector, tapXCenters, tapYCenters, boreRadius } = profileSection(item);
  tapXCenters.forEach((x) => tapYCenters.forEach((y) => {
    const bore = new THREE.Path();
    bore.absarc(x, y, boreRadius(y), 0, Math.PI * 2, false);
    shape.holes.push(bore);
  }));

  let geometry: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: Math.min(0.008, cellSize * 0.025),
    bevelThickness: Math.min(0.008, cellSize * 0.025),
    curveSegments: 16,
  });
  // Turn the rounded section so its flat slots face C/D; keep triangle winding.
  if (roundedSector) {
    geometry.rotateY(Math.PI);
    geometry.translate(0, 0, length);
  }
  geometry.rotateY(Math.PI / 2);
  geometry.translate(-length / 2, 0, 0);
  const millingLayout = getAPillarMillingLayout(item.variantId || '2020', item.length || 1000, item.aPillarMilling);
  // Preserve the extrusion's physical outline. The independently clipped
  // milling facets have T-junctions that EdgesGeometry mistakes for visible
  // seams; the real aperture walls already supply the slot's depth/shading.
  const profileOutline = millingLayout ? new THREE.EdgesGeometry(geometry) : undefined;
  if (millingLayout) {
    const cacheKey = JSON.stringify([item.variantId, item.length, millingLayout.spec.id, millingLayout.face]);
    const cached = aPillarGeometryCache.get(cacheKey);
    const milled = cached?.clone() || applyAPillarMillingGeometry(geometry, {
      face: millingLayout.face, lengthMm: item.length || 1000,
      sectionWidthMm: sectionWidth, sectionHeightMm: sectionHeight,
      centersMm: millingLayout.centersMm, columnOffsetsMm: millingLayout.columnOffsetsMm,
      slotWidthMm: millingLayout.widthMm, slotLengthMm: millingLayout.heightMm,
      cutDepthMm: (millingLayout.face === 'A' || millingLayout.face === 'C' ? sectionHeight : sectionWidth) / 2,
      sceneScale: SCENE_SCALE,
    });
    if (!cached && milled !== geometry && milled.getAttribute('position').count <= 600_000) {
      while (aPillarGeometryCache.size && [...aPillarGeometryCache.values()].reduce((sum, entry) => sum + entry.getAttribute('position').count, milled.getAttribute('position').count) > 600_000) {
        const oldest = aPillarGeometryCache.keys().next().value!;
        aPillarGeometryCache.get(oldest)!.dispose();
        aPillarGeometryCache.delete(oldest);
      }
      aPillarGeometryCache.set(cacheKey, milled.clone());
    }
    if (milled !== geometry) { geometry.dispose(); geometry = milled; }
  }
  geometry.computeVertexNormals();

  const body = new THREE.Mesh(
    geometry,
    makeMaterial(item.colorId, selected, item.kind, transparentProfile ? 0.24 : 1, interfering, item.colorHex, item.anodizedFinish),
  );
  body.castShadow = !transparentProfile;
  body.receiveShadow = true;
  body.renderOrder = transparentProfile ? 20 : 0;
  addEdges(
    body,
    item.colorId === 'black' ? '#64748b' : '#6b7280',
    transparentProfile ? 0.22 : 0.55,
    profileOutline,
  );
  group.add(body);

  const grooveCoordinate = (side: ProfileSide, physicalGrooveIndex = 0) => {
    const count = Math.max(1, getProfileGrooveCount(item.variantId, side));
    const index = THREE.MathUtils.clamp(physicalGrooveIndex, 0, count - 1);
    const span = side === 'A' || side === 'C' ? width : height;
    return profileSectionCenters(span, count, item.variantId, SCENE_SCALE)[index];
  };

  if (showMachiningMarks) (item.holes || []).forEach((hole) => {
    const x = -length / 2 + (hole.positionMm / Math.max(20, item.length || 1000)) * length;
    const addHoleMarker = (side: ProfileSide, isEntry: boolean) => {
      const markerType: HoleType = isEntry ? hole.type : 'through';
      const grooveRadius = cellSize * 0.13;
      const specifiedRadius = hole.diameterMm
        ? hole.diameterMm / (2 * SCENE_SCALE)
        : undefined;
      const innerRadius = specifiedRadius ?? (markerType === 'threaded'
        ? Math.min(0.018, grooveRadius * 0.58)
        : Math.min(0.021, grooveRadius * 0.7));
      const outerRadius = isEntry && hole.headDiameterMm ? hole.headDiameterMm / (2 * SCENE_SCALE)
        : specifiedRadius ? innerRadius + 0.003 : markerType === 'countersunk'
        ? Math.max(grooveRadius * 1.28, Math.min(0.036, cellSize * 0.18))
        : grooveRadius * 0.88;
      const marker = new THREE.Group();
      const opening = new THREE.Mesh(
        new THREE.CircleGeometry(innerRadius, 28),
        new THREE.MeshBasicMaterial({
          color: '#0b1017',
          side: THREE.DoubleSide,
          // Machining removes the profile surface. Keep normal occlusion so
          // an opaque profile shows only the opening on the camera-facing
          // wall rather than painting the opposite wall through the body.
          depthTest: true,
          depthWrite: false,
          transparent: machiningEmphasis < 1,
          opacity: Math.max(0.28, machiningEmphasis),
        }),
      );
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(innerRadius, outerRadius, 28),
        new THREE.MeshBasicMaterial({
          color: markerType === 'countersunk' ? '#f59e0b' : markerType === 'threaded' ? '#e11d48' : '#475569',
          side: THREE.DoubleSide,
          depthTest: true,
          depthWrite: false,
          transparent: true,
          opacity: machiningEmphasis,
        }),
      );
      marker.add(rim, opening);
      if (markerType === 'threaded') {
        const dashMaterial = new THREE.MeshBasicMaterial({
          color: '#fecdd3',
          side: THREE.DoubleSide,
          depthTest: true,
          depthWrite: false,
          transparent: true,
          opacity: machiningEmphasis,
        });
        const dashCount = 6;
        const dashArc = (Math.PI * 2) / dashCount;
        for (let dashIndex = 0; dashIndex < dashCount; dashIndex += 1) {
          const dash = new THREE.Mesh(
            new THREE.RingGeometry(
              outerRadius * 0.76,
              outerRadius,
              6,
              1,
              dashIndex * dashArc,
              dashArc * 0.42,
            ),
            dashMaterial,
          );
          dash.position.z = 0.001;
          marker.add(dash);
        }
      }
      marker.position.x = x;
      const crossPosition = hole.offsetMm == null ? grooveCoordinate(hole.side, getHolePhysicalGrooveIndex(hole, item.variantId))
        : hole.offsetMm / SCENE_SCALE;
      // The marker's +Z points out of the selected face. Show measured walls
      // under the surface in X-ray mode, terminating a blind hole at its floor.
      if (isEntry && transparentProfile && specifiedRadius) {
        const depth = hole.depthMm != null ? hole.depthMm/SCENE_SCALE : (side === 'A' || side === 'C' ? height : width);
        const shoulder = (hole.headDepthMm || 0) / SCENE_SCALE;
        const wall = (r1: number, r2: number, start: number, end: number) => {
          if (end <= start) return;
          const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,end-start,28,1,false),
            new THREE.MeshBasicMaterial({color:'#334155', transparent:true, opacity:0.58, side:THREE.DoubleSide,depthWrite:false}));
          sleeve.rotation.x = Math.PI/2;
          sleeve.position.z = -0.012 - (start+end)/2;
          marker.add(sleeve);
        };
        wall(outerRadius,hole.headType === 'cone' ? innerRadius : outerRadius,0,shoulder);
        wall(innerRadius,innerRadius,shoulder,depth);
      }
      if (side === 'A' || side === 'C') {
        marker.position.y = side === 'A' ? height / 2 + 0.012 : -height / 2 - 0.012;
        marker.position.z = crossPosition;
        marker.rotation.x = side === 'A' ? -Math.PI / 2 : Math.PI / 2;
      } else {
        marker.position.y = crossPosition;
        marker.position.z = side === 'B' ? width / 2 + 0.012 : -width / 2 - 0.012;
        if (side === 'D') marker.rotation.y = Math.PI;
      }
      marker.traverse((child) => {
        child.userData.holeDecoration = true;
        child.renderOrder = 125;
      });
      group.add(marker);
    };
    // Once a countersunk hole has its real linked screw, the visible socket
    // head is the manufacturing truth. Do not paint the former amber/black
    // machining helper over it. Empty countersunk holes keep their marker.
    const hasLinkedCountersunkScrew = hole.type === 'countersunk' && linkedScrewHoleIds.has(hole.id);
    if (!hasLinkedCountersunkScrew) {
      addHoleMarker(hole.side, true);
      if (hole.depthMm == null) addHoleMarker(OPPOSITE_PROFILE_SIDE[hole.side], false);
    }
  });

  const addTappingMarkers = (end: 'left' | 'right') => {
    const endX = end === 'left' ? -length / 2 - 0.018 : length / 2 + 0.018;
    const normalRotation = end === 'left' ? -Math.PI / 2 : Math.PI / 2;
    tapXCenters.forEach((sectionX) => tapYCenters.forEach((sectionY) => {
      const marker = new THREE.Group();
      const centerRadius = Math.min(cellSize * 0.065, 0.016);
      const outerRadius = Math.min(cellSize * 0.145, 0.032);
      const opening = new THREE.Mesh(
        new THREE.CircleGeometry(centerRadius, 28),
        new THREE.MeshBasicMaterial({
          color: '#111827',
          side: THREE.DoubleSide,
          depthTest: true,
          depthWrite: false,
          transparent: machiningEmphasis < 1,
          opacity: Math.max(0.3, machiningEmphasis),
        }),
      );
      marker.add(opening);
      const tapDashMaterial = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: false,
        transparent: true,
        opacity: machiningEmphasis,
      });
      const dashCount = 6;
      const dashArc = (Math.PI * 2) / dashCount;
      for (let dashIndex = 0; dashIndex < dashCount; dashIndex += 1) {
        marker.add(new THREE.Mesh(
          new THREE.RingGeometry(
            outerRadius * 0.76,
            outerRadius,
            6,
            1,
            dashIndex * dashArc,
            dashArc * 0.46,
          ),
          tapDashMaterial,
        ));
      }
      marker.position.set(endX, sectionY, -sectionX);
      marker.rotation.y = normalRotation;
      marker.traverse((child) => {
        child.userData.tappingDecoration = true;
        child.renderOrder = transparentProfile ? 50 : 18;
      });
      group.add(marker);
    }));
  };

  if (showMachiningMarks && item.tappingLeft) addTappingMarkers('left');
  if (showMachiningMarks && item.tappingRight) addTappingMarkers('right');
  if (selected) addSelectionOutline(group);
  if (interfering) addInterferenceOutline(group);
  addSelectionHitbox(group, new THREE.BoxGeometry(length + 0.012, height + 0.018, width + 0.018));
  return group;
};

export const createBoardObject = (item: DIYSceneItem, selected: boolean) => {
  const group = new THREE.Group();
  const width = Math.max(1, item.width || 900) / SCENE_SCALE;
  const height = Math.max(1, item.height || 500) / SCENE_SCALE;
  const thickness = Math.max(1, item.thickness || 2) / SCENE_SCALE;
  const perforated = isDesignerPegboard(item) && !designerPegGeometryError(item);
  const contours = item.boardCutouts && boardCutoutContours(item.width!, item.height!, item.boardCutouts);
  let geometry: THREE.BufferGeometry;
  if (contours) {
    const path = (points: [number, number][]) => points.map(([x, y]) => new THREE.Vector2(x / SCENE_SCALE, y / SCENE_SCALE));
    const face = new THREE.Shape(path(contours.outline));
    face.holes = contours.cutouts.map(loop => new THREE.Path(path(loop)));
    geometry = new THREE.ExtrudeGeometry(face, { depth: thickness, bevelEnabled: false }).translate(0, 0, -thickness / 2);
  } else {
    geometry = perforated
      ? createPegboardGeometry(Math.max(1, item.width || 900), Math.max(1, item.height || 500), Math.max(1, item.thickness || 2), SCENE_SCALE, designerPegSpec(item))
      : new THREE.BoxGeometry(width, height, thickness);
  }
  const board = new THREE.Mesh(geometry, makeMaterial(item.colorId, selected, item.kind, 1, false, item.colorHex, item.anodizedFinish));
  if (item.catalogPreviewOnly && item.printerPreview?.part === 'window') {
    // Keep the glass flush with the specified chassis depth without z-fighting.
    board.material.polygonOffset = true;
    board.material.polygonOffsetFactor = -1;
    board.material.polygonOffsetUnits = -1;
  }
  board.castShadow = true;
  board.receiveShadow = true;
  const outline = perforated ? new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, thickness)) : undefined;
  addEdges(board, item.kind === 'marine_board' ? '#5b3b2d' : '#334155', 0.55, outline);
  group.add(board);
  if (selected) addSelectionOutline(group);
  addSelectionHitbox(group, new THREE.BoxGeometry(width, height, Math.max(thickness + 0.16, 0.18)));
  return group;
};

const createCabinetDoorObject = (
  item: DIYSceneItem,
  selected: boolean,
  showInternalHardware = false,
) => {
  const group = new THREE.Group();
  const width = Math.max(1, item.width || 496) / SCENE_SCALE;
  const height = Math.max(1, item.height || 1996) / SCENE_SCALE;
  const materialKind: DIYItemKind = item.doorMaterial === 'marine'
    ? 'marine_board'
    : item.doorMaterial === 'pegboard' ? 'pegboard' : 'plate';
  const panelThicknessMm = item.doorMaterial === 'marine'
    ? Math.max(12, item.thickness || 18)
    : item.doorMaterial === 'pegboard'
      ? CABINET_DOOR_DEPTH_MM
      : 2;
  const panel = createBoardObject({
    ...item,
    kind: materialKind,
    thickness: panelThicknessMm,
    pegHolePattern: item.doorMaterial === 'pegboard' ? 'ikea' : undefined,
  }, false);
  group.add(panel);

  if (item.doorMaterial === 'aluminum') {
    const frameWidth = Math.min(0.55, Math.max(0.16, Math.min(width, height) * 0.07));
    const frameDepth = CABINET_DOOR_DEPTH_MM / SCENE_SCALE;
    const frameMaterial = makeMaterial(item.colorId, selected, 'profile');
    const addFrameBar = (barWidth: number, barHeight: number, x: number, y: number) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(barWidth, barHeight, frameDepth), frameMaterial);
      bar.position.set(x, y, 0);
      bar.castShadow = true;
      addEdges(bar, '#475569');
      group.add(bar);
    };
    addFrameBar(frameWidth, height, -width / 2 + frameWidth / 2, 0);
    addFrameBar(frameWidth, height, width / 2 - frameWidth / 2, 0);
    addFrameBar(Math.max(0.01, width - frameWidth * 2), frameWidth, 0, -height / 2 + frameWidth / 2);
    addFrameBar(Math.max(0.01, width - frameWidth * 2), frameWidth, 0, height / 2 - frameWidth / 2);
  }

  const renderedThickness = cabinetDoorRenderedThickness(item) / SCENE_SCALE;
  const hingeOnLeft = (item.openingSide || 'left') === 'left';
  const hingeX = (hingeOnLeft ? -1 : 1) * (width / 2 - 0.035);
  const handleX = (hingeOnLeft ? 1 : -1) * Math.max(0, width / 2 - doorHandleMm.inset / SCENE_SCALE);
  const hardwareZ = renderedThickness / 2 + 0.035;
  const overlayColor = item.doorOverlay === 'inset' ? '#8b5cf6' : item.doorOverlay === 'half' ? '#f59e0b' : '#2563eb';
  const hardwareMaterial = new THREE.MeshStandardMaterial({
    color: overlayColor,
    metalness: 0.76,
    roughness: 0.22,
    emissive: new THREE.Color(selected ? '#0ea5e9' : '#000000'),
    emissiveIntensity: selected ? 0.24 : 0,
  });
  if (showInternalHardware) {
    getDoorHingePositions(item.height || 1996).forEach((positionMm) => {
      const y = -height / 2 + positionMm / SCENE_SCALE;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 24), hardwareMaterial);
      cup.rotation.x = Math.PI / 2;
      cup.position.set(hingeX, y, hardwareZ);
      const armLength = item.doorOverlay === 'full' ? 0.2 : item.doorOverlay === 'half' ? 0.14 : 0.08;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLength, 0.055, 0.045), hardwareMaterial);
      arm.position.set(hingeX + (hingeOnLeft ? 1 : -1) * armLength / 2, y, hardwareZ);
      group.add(cup, arm);
    });
  }
  const handle = new THREE.Mesh(
    new THREE.CapsuleGeometry(doorHandleMm.radius / SCENE_SCALE, Math.min(1.4, Math.max(0.35, height * 0.12)), 6, 14),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.84, roughness: 0.2 }),
  );
  handle.geometry.computeBoundingBox();
  handle.userData.doorHandle = true;
  handle.position.set(handleX, 0, renderedThickness / 2 + doorHandleMm.offset / SCENE_SCALE);
  group.add(handle);

  if (selected) addSelectionOutline(group);
  addSelectionHitbox(group, new THREE.BoxGeometry(width, height, Math.max(renderedThickness + 0.18, 0.22)));
  return group;
};

export const createAccessoryObject = (
  item: DIYSceneItem,
  selected: boolean,
  showInternalHardware = false,
  linkedHoleType?: HoleType,
  linkedHoleSeat?: DrillHole['fastenerSeat'],
) => {
  if (isNo3ShelfBracket(item)) return createNo3ShelfBracketObject(item, selected, item.colorHex || COLOR_HEX[item.colorId]);
  if (hasImportedSourceMesh(item) || isStoolItem(item)) {
    return createStoolAccessoryObject(item, selected, showInternalHardware, linkedHoleType, linkedHoleSeat);
  }
  const group = new THREE.Group();
  const material = makeMaterial(item.colorId, selected, item.kind, 1, false, item.colorHex, item.anodizedFinish);
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#1f2937',
    metalness: 0.82,
    roughness: 0.25,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: '#aeb7c2',
    metalness: 0.9,
    roughness: 0.2,
  });
  const screwColor = item.colorId && item.colorId !== 'natural' ? (item.colorHex || COLOR_HEX[item.colorId] || '#aeb7c2') : null;
  const screwHeadMaterial = new THREE.MeshStandardMaterial({
    // Keep the exposed socket ring visibly silver even without an HDR
    // environment map; very high metalness made it read as a black helper dot.
    color: screwColor || '#eef2f6',
    metalness: screwColor ? 0.72 : 0.55,
    roughness: screwColor ? 0.28 : 0.24,
    emissive: new THREE.Color(selected ? '#64748b' : '#000000'),
    emissiveIntensity: selected ? 0.16 : 0,
    depthTest: !showInternalHardware,
    depthWrite: !showInternalHardware,
  });
  const screwShaftMaterial = new THREE.MeshStandardMaterial({
    color: screwColor || '#aeb7c2',
    metalness: screwColor ? 0.8 : 0.9,
    roughness: screwColor ? 0.26 : 0.22,
    emissive: new THREE.Color(selected ? '#475569' : '#000000'),
    emissiveIntensity: selected ? 0.12 : 0,
    depthTest: !showInternalHardware,
    depthWrite: !showInternalHardware,
  });
  const manualNut = item.kind === 'screw' ? findManualNut(item.variantId) : undefined;
  let hitboxSize = new THREE.Vector3(0.65, 0.65, 0.65);

  const addFrontHole = (x: number, y: number, z: number, radius = 0.055, color = '#64748b') => {
    const hole = new THREE.Mesh(
      new THREE.TorusGeometry(radius, Math.max(0.004, radius * 0.16), 8, 28),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        depthTest: !showInternalHardware,
        depthWrite: false,
      }),
    );
    hole.position.set(x, y, z);
    hole.userData.accessoryDecoration = true;
    hole.renderOrder = 105;
    group.add(hole);
  };

  const addSurfaceHole = (
    position: THREE.Vector3,
    normalAxis: 'x' | 'y' | 'z',
    radius: number,
    stretch = 1,
  ) => {
    const recess = new THREE.Mesh(
      new THREE.TorusGeometry(radius, Math.max(0.004, radius * 0.16), 8, 30),
      new THREE.MeshBasicMaterial({
        color: '#64748b',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        depthTest: !showInternalHardware,
        depthWrite: false,
      }),
    );
    recess.position.copy(position);
    if (normalAxis === 'x') {
      recess.rotation.y = Math.PI / 2;
      recess.scale.y = stretch;
    } else if (normalAxis === 'y') {
      recess.rotation.x = -Math.PI / 2;
      recess.scale.y = stretch;
    } else {
      recess.scale.y = stretch;
    }
    recess.userData.accessoryDecoration = true;
    recess.renderOrder = 106;
    group.add(recess);
    return recess;
  };

  const addSetScrew = (x: number, y: number, surfaceZ: number, radius: number) => {
    const screwHeight = Math.max(0.035, radius * 0.9);
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, screwHeight, 20),
      steel,
    );
    screw.rotation.x = Math.PI / 2;
    screw.position.set(x, y, surfaceZ + screwHeight / 2);
    const socket = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.3, Math.max(0.003, radius * 0.07), 6, 6),
      new THREE.MeshBasicMaterial({
        color: '#64748b',
        transparent: true,
        opacity: 0.84,
        depthTest: !showInternalHardware,
        depthWrite: false,
      }),
    );
    socket.position.set(x, y, surfaceZ + screwHeight + 0.002);
    socket.userData.accessoryDecoration = true;
    socket.renderOrder = 107;
    group.add(screw, socket);
  };

  if (item.kind === 'end_cap') {
    const [profileWidthMm, profileHeightMm] = profileSize(item.variantId || item.accessoryProfileSize || '2020');
    const capThickness = Math.max(2, item.thickness || END_CAP_THICKNESS_MM) / SCENE_SCALE;
    const profileWidth = profileWidthMm / SCENE_SCALE;
    const profileHeight = profileHeightMm / SCENE_SCALE;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(capThickness, profileHeight, profileWidth, 1, 1, 1),
      material,
    );
    // CAP20SQ2020-style caps have a visible face plate plus a smaller locating
    // plug that enters the profile end. The plug direction depends on which
    // end is capped, while the outside face keeps the same profile rotation.
    const outwardSign = item.attachedEnd === 'left' ? -1 : 1;
    const plugDepth = THREE.MathUtils.clamp(Math.min(profileWidth, profileHeight) * 0.28, 0.04, 0.12);
    const plug = new THREE.Mesh(
      new THREE.BoxGeometry(
        plugDepth,
        Math.max(0.05, profileHeight * 0.58),
        Math.max(0.05, profileWidth * 0.58),
      ),
      material.clone(),
    );
    plug.position.x = -outwardSign * (capThickness / 2 + plugDepth / 2);
    const locatorRing = new THREE.Mesh(
      new THREE.TorusGeometry(Math.min(profileWidth, profileHeight) * 0.18, 0.012, 8, 28),
      steel,
    );
    locatorRing.rotation.y = Math.PI / 2;
    locatorRing.position.x = plug.position.x - outwardSign * (plugDepth / 2 + 0.004);
    group.add(cap, plug, locatorRing);
    const { columns, rows } = getProfileTapGrid(item.variantId || item.accessoryProfileSize || '2020');
    const moduleWidth = profileWidth / columns;
    const moduleHeight = profileHeight / rows;
    for (let column = 0; column < columns; column += 1) {
      for (let row = 0; row < rows; row += 1) {
        const y = profileSectionCenters(profileHeight, rows, item.variantId, SCENE_SCALE).slice().reverse()[row];
        const z = (column - (columns - 1) / 2) * moduleWidth;
        const radius = Math.min(moduleWidth, moduleHeight) * 0.16;
        addSurfaceHole(new THREE.Vector3(outwardSign * (capThickness / 2 + 0.002), y, z), 'x', radius);
        const countersink = new THREE.Mesh(
          new THREE.TorusGeometry(radius * 1.25, Math.max(0.006, radius * 0.18), 8, 28),
          steel,
        );
        countersink.rotation.y = Math.PI / 2;
        countersink.position.set(outwardSign * (capThickness / 2 + 0.004), y, z);
        countersink.userData.accessoryDecoration = true;
        group.add(countersink);
      }
    }
    hitboxSize.set(capThickness + plugDepth + 0.12, profileHeight + 0.1, profileWidth + 0.1);
  } else if (item.kind === 'shelf_support') {
    if (item.shelfSupportType === 'drawer_slide_pair' && isFlatPushSlide(item)) {
      addFlatPushSlides(group, hitboxSize, item.width!, item.length!, SCENE_SCALE);
    } else if (item.shelfSupportType === 'drawer_slide_pair') {
      const pairCenterDistance = Math.max(40, item.width || 727) / SCENE_SCALE;
      const railHeight = Math.max(20, item.height || 45) / SCENE_SCALE;
      const railLength = Math.max(100, item.length || item.thickness || 400) / SCENE_SCALE;
      const railThickness = 13 / SCENE_SCALE;
      const slideSteel = new THREE.MeshStandardMaterial({
        color: '#aeb7c2',
        metalness: 0.9,
        roughness: 0.22,
      });
      [-1, 1].forEach((side) => {
        const sideGroup = new THREE.Group();
        sideGroup.position.x = side * pairCenterDistance / 2;
        const outer = new THREE.Mesh(
          new THREE.BoxGeometry(railThickness, railHeight, railLength),
          slideSteel,
        );
        const middle = new THREE.Mesh(
          new THREE.BoxGeometry(railThickness * 0.72, railHeight * 0.7, railLength * 0.88),
          slideSteel.clone(),
        );
        middle.position.z = railLength * 0.035;
        const inner = new THREE.Mesh(
          new THREE.BoxGeometry(railThickness * 0.44, railHeight * 0.42, railLength * 0.76),
          slideSteel.clone(),
        );
        inner.position.z = railLength * 0.07;
        sideGroup.add(outer, middle, inner);
        [-0.32, 0, 0.32].forEach((offset) => {
          const mountingHole = new THREE.Mesh(
            new THREE.TorusGeometry(0.022, 0.006, 8, 24),
            darkMetal.clone(),
          );
          mountingHole.rotation.y = Math.PI / 2;
          mountingHole.position.set(side * (railThickness / 2 + 0.003), 0, railLength * offset);
          sideGroup.add(mountingHole);
        });
        group.add(sideGroup);
      });
      hitboxSize.set(pairCenterDistance + railThickness + 0.1, railHeight + 0.1, railLength + 0.1);
    } else if (item.shelfSupportType === 'linear_shaft') {
      const diameter = Math.max(1, item.shaftDiameterMm || item.width || 8) / SCENE_SCALE;
      const shaftLength = Math.max(1, item.length || item.thickness || 400) / SCENE_SCALE;
      const shaftMaterial = new THREE.MeshStandardMaterial({
        color: '#eef2f6',
        metalness: 0.92,
        roughness: 0.16,
      });
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(diameter / 2, diameter / 2, shaftLength, 32),
        shaftMaterial,
      );
      shaft.rotation.z = Math.PI / 2;
      group.add(shaft);
      hitboxSize.set(shaftLength + 0.08, diameter + 0.1, diameter + 0.1);
    } else if (
      item.shelfSupportType === 'shaft_support_sk8'
      || item.shelfSupportType === 'shaft_support_shf8'
    ) {
      const isSk8 = item.shelfSupportType === 'shaft_support_sk8';
      const overallX = Math.max(1, item.thickness || (isSk8 ? 14 : 10)) / SCENE_SCALE;
      const overallY = Math.max(1, item.width || (isSk8 ? 42 : 43)) / SCENE_SCALE;
      const overallZ = Math.max(1, item.height || (isSk8 ? 32.8 : 24)) / SCENE_SCALE;
      const boreRadius = Math.max(2, (item.shaftDiameterMm || 8) / 2) / SCENE_SCALE;
      const baseHeight = isSk8 ? 0.065 : 0.055;
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(overallX, baseHeight, overallZ),
        material,
      );
      base.position.y = -overallY * 0.42;
      group.add(base);
      if (isSk8) {
        const upright = new THREE.Mesh(
          new THREE.BoxGeometry(overallX, overallY * 0.78, overallZ * 0.46),
          material.clone(),
        );
        upright.position.set(0, -overallY * 0.17, 0);
        group.add(upright);
      } else {
        const flange = new THREE.Mesh(
          new THREE.BoxGeometry(overallX, overallY * 0.92, 0.06),
          material.clone(),
        );
        flange.position.set(0, -overallY * 0.12, -overallZ * 0.34);
        group.add(flange);
      }
      const sleeveLength = Math.max(overallX * 1.02, 0.1);
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(boreRadius * 1.9, boreRadius * 1.9, sleeveLength, 28),
        material.clone(),
      );
      sleeve.rotation.z = Math.PI / 2;
      group.add(sleeve);
      const bore = new THREE.Mesh(
        new THREE.TorusGeometry(boreRadius, Math.max(0.006, boreRadius * 0.18), 8, 28),
        darkMetal,
      );
      bore.rotation.y = Math.PI / 2;
      group.add(bore);
      const mountingZ = overallZ * 0.3;
      [-1, 1].forEach((direction) => {
        const mountingHole = new THREE.Mesh(
          new THREE.TorusGeometry(0.025, 0.006, 8, 24),
          darkMetal.clone(),
        );
        mountingHole.rotation.x = Math.PI / 2;
        mountingHole.position.set(0, -overallY * 0.42 - baseHeight / 2 - 0.002, direction * mountingZ);
        group.add(mountingHole);
      });
      hitboxSize.set(overallX + 0.12, overallY + 0.1, overallZ + 0.12);
    } else {
      const width = Math.max(1, item.width || 14) / SCENE_SCALE;
      const height = Math.max(1, item.height || 8) / SCENE_SCALE;
      const depth = Math.max(1, item.thickness || 400) / SCENE_SCALE;
      const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      group.add(body);
      hitboxSize.set(width + 0.1, height + 0.1, depth + 0.1);
    }
  } else if (item.kind === 'foot') {
    // M8 heavy-duty leveling cup foot: rubber sole on floor (Y=0), flared cup,
    // full-height threaded stem meeting the post bottom at `overallHeight` with
    // a flush top thrust washer + hex jam nut, plus threaded engagement inside the post bore.
    const threadDiameter = Number((item.accessoryThreadSize || 'M8').slice(1)) / SCENE_SCALE;
    const overallHeight = THREE.MathUtils.clamp((item.height || 50) / SCENE_SCALE, 0.35, 1.25);
    const cupRadius = THREE.MathUtils.clamp((item.width || 40) / SCENE_SCALE / 2, 0.16, 0.3);
    const cupHeight = THREE.MathUtils.clamp(cupRadius * 0.48, 0.07, 0.12);
    // 82 mm M8 cup foot: 50 mm visible below the post + 32 mm stem threaded into the post bore.
    const boreInsert = item.attachedProfileIds?.length ? 0.32 : 0;
    const stemBottom = cupHeight * 0.65;
    const stemHeight = Math.max(0.18, overallHeight + boreInsert - stemBottom);
    const rubber = new THREE.MeshStandardMaterial({ color: '#20242a', metalness: 0.05, roughness: 0.78 });
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(cupRadius * 0.78, cupRadius, cupHeight, 40),
      steel.clone(),
    );
    cup.position.y = cupHeight / 2 + 0.015;
    const sole = new THREE.Mesh(
      new THREE.CylinderGeometry(cupRadius * 0.98, cupRadius * 0.98, 0.03, 40),
      rubber,
    );
    sole.position.y = 0.015;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(threadDiameter / 2, threadDiameter / 2, stemHeight, 28),
      steel.clone(),
    );
    stem.position.y = stemBottom + stemHeight / 2;
    const nutRadius = Math.max(threadDiameter * 1.05, 0.072);
    const lowerNut = new THREE.Mesh(
      new THREE.CylinderGeometry(nutRadius, nutRadius, 0.06, 6),
      steel.clone(),
    );
    lowerNut.position.y = cupHeight + 0.04;
    // Top thrust washer & jam nut seat flush against the bottom of the upright profile at Y = overallHeight
    const topWasherRadius = Math.max(nutRadius * 1.35, 0.125);
    const topWasher = new THREE.Mesh(
      new THREE.CylinderGeometry(topWasherRadius, topWasherRadius, 0.024, 32),
      steel.clone(),
    );
    topWasher.position.y = overallHeight - 0.012;
    const topJamNut = new THREE.Mesh(
      new THREE.CylinderGeometry(nutRadius, nutRadius, 0.06, 6),
      steel.clone(),
    );
    topJamNut.position.y = Math.max(cupHeight + 0.11, overallHeight - 0.054);
    group.add(cup, sole, stem, lowerNut, topWasher, topJamNut);
    const threadSpan = Math.max(0.08, topJamNut.position.y - 0.04 - (lowerNut.position.y + 0.04));
    const ringCount = Math.max(5, Math.min(16, Math.round(threadSpan / 0.042)));
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(threadDiameter / 2 + 0.0035, 0.0038, 6, 20),
        steel,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = lowerNut.position.y + 0.045 + (ringIndex / Math.max(1, ringCount - 1)) * Math.max(0.04, threadSpan - 0.01);
      group.add(ring);
    }
    hitboxSize.set(cupRadius * 2 + 0.1, overallHeight + 0.1, cupRadius * 2 + 0.1);
  } else if (item.kind === 'caster') {
    // Twin-wheel threaded-stem caster whose top swivel plate + lock nut seat
    // flush against the post bottom at `overallHeight` (80 mm default), with
    // the M8 threaded stem entering the post's tapped end bore.
    const threadDiameter = Number((item.accessoryThreadSize || 'M8').slice(1)) / SCENE_SCALE;
    const overallHeight = THREE.MathUtils.clamp((item.height || 80) / SCENE_SCALE, 0.65, 1.15);
    const bodyColor = item.colorId === 'beige' ? '#d9d1bf' : '#171717';
    const plastic = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.04, roughness: 0.68 });
    const tire = new THREE.MeshStandardMaterial({ color: item.colorId === 'beige' ? '#9ca3af' : '#111827', metalness: 0.05, roughness: 0.78 });
    const wheelRadius = 0.25;
    const wheelThickness = 0.105;
    [-1, 1].forEach((zDirection) => {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelThickness, 36),
        tire,
      );
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(0, wheelRadius, zDirection * 0.12);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius * 0.42, wheelRadius * 0.42, wheelThickness + 0.008, 30),
        plastic,
      );
      hub.rotation.x = Math.PI / 2;
      hub.position.copy(wheel.position);
      group.add(wheel, hub);
    });
    const housingHeight = Math.max(0.24, overallHeight - wheelRadius * 1.45 - 0.15);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, housingHeight, 0.34), plastic.clone());
    housing.position.y = wheelRadius * 1.45 + housingHeight / 2;
    const swivel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 28), steel);
    swivel.position.y = overallHeight - 0.105;
    const topFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.024, 28), steel.clone());
    topFlange.position.y = overallHeight - 0.012;
    const nut = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.max(0.072, threadDiameter * 1.05), Math.max(0.072, threadDiameter * 1.05), 0.048, 6),
      steel.clone(),
    );
    nut.position.y = overallHeight - 0.042;
    const boreInsert = item.attachedProfileIds?.length ? 0.16 : 0.08;
    const studHeight = 0.14 + boreInsert;
    const stud = new THREE.Mesh(
      new THREE.CylinderGeometry(threadDiameter / 2, threadDiameter / 2, studHeight, 24),
      steel,
    );
    stud.position.y = overallHeight - 0.07 + studHeight / 2;
    group.add(housing, swivel, topFlange, stud, nut);
    for (let ringIndex = 0; ringIndex < 5; ringIndex += 1) {
      const threadRing = new THREE.Mesh(
        new THREE.TorusGeometry(threadDiameter / 2 + 0.004, 0.004, 6, 20),
        steel,
      );
      threadRing.rotation.x = Math.PI / 2;
      threadRing.position.y = overallHeight + 0.015 + ringIndex * 0.032;
      group.add(threadRing);
    }
    if (item.hasBrake) {
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.055, 0.16), plastic.clone());
      brake.rotation.z = -0.24;
      brake.position.set(-0.21, wheelRadius * 1.7, 0);
      group.add(brake);
    }
    hitboxSize.set(0.62, overallHeight + 0.18, 0.55);
  } else if (item.kind === 'connector') {
    // No.1 follows the supplied die-cast corner-seat reference. Its base and
    // upright span the full profile width; 2020 uses 20/28 mm seating lengths
    // and 3030 uses 30/30 mm. This is intentionally a substantial cast seat,
    // not the previous paper-thin triangular plate.
    const profileModule = Number((item.accessoryProfileSize || '2020').slice(0, 2)) / SCENE_SCALE;
    const horizontalLength = Math.max(1, item.width || (profileModule * SCENE_SCALE)) / SCENE_SCALE;
    const verticalLength = Math.max(1, item.height || (profileModule * SCENE_SCALE)) / SCENE_SCALE;
    const depth = Math.max(1, item.thickness || (profileModule * SCENE_SCALE)) / SCENE_SCALE;
    const wallThickness = THREE.MathUtils.clamp(profileModule * 0.18, 0.026, 0.06);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(horizontalLength, wallThickness, depth),
      material,
    );
    const upright = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, verticalLength, depth),
      material.clone(),
    );
    base.position.set(horizontalLength / 2, wallThickness / 2, 0);
    upright.position.set(wallThickness / 2, verticalLength / 2, 0);
    group.add(base, upright);

    // Two side gussets reproduce the open-center die-cast form while keeping
    // both perpendicular seating faces continuous across the profile width.
    const webShape = new THREE.Shape();
    webShape.moveTo(wallThickness, wallThickness);
    webShape.lineTo(horizontalLength * 0.82, wallThickness);
    webShape.lineTo(wallThickness, verticalLength * 0.82);
    webShape.closePath();
    const ribDepth = THREE.MathUtils.clamp(depth * 0.12, 0.018, 0.04);
    [-1, 1].forEach((side) => {
      const rib = new THREE.Mesh(
        new THREE.ExtrudeGeometry(webShape, {
          depth: ribDepth,
          bevelEnabled: true,
          bevelSegments: 2,
          bevelSize: Math.min(0.008, ribDepth * 0.2),
          bevelThickness: Math.min(0.006, ribDepth * 0.16),
        }),
        material.clone(),
      );
      rib.position.z = side > 0 ? depth / 2 - ribDepth : -depth / 2;
      group.add(rib);
    });

    const holeRadius = THREE.MathUtils.clamp(profileModule * 0.15, 0.02, 0.052);
    const baseHoleX = horizontalLength * 0.58;
    const uprightHoleY = verticalLength * 0.58;
    addSurfaceHole(new THREE.Vector3(baseHoleX, wallThickness + 0.004, 0), 'y', holeRadius, 1.08);
    addSurfaceHole(new THREE.Vector3(wallThickness + 0.004, uprightHoleY, 0), 'x', holeRadius, 1.08);
    // Each socket-head screw is normal to the profile face it fastens. One
    // points through the base, the other through the upright.
    [
      { position: new THREE.Vector3(baseHoleX, wallThickness + 0.006, 0), axis: 'y' as const },
      { position: new THREE.Vector3(wallThickness + 0.006, uprightHoleY, 0), axis: 'x' as const },
    ].forEach(({ position, axis }) => {
      const headHeight = Math.max(0.026, holeRadius * 0.78);
      const headRadius = holeRadius * 0.82;
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(headRadius, headRadius, headHeight, 24),
        steel.clone(),
      );
      const socket = new THREE.Mesh(
        new THREE.TorusGeometry(holeRadius * 0.29, Math.max(0.0025, holeRadius * 0.07), 6, 6),
        new THREE.MeshBasicMaterial({ color: '#475569', depthTest: !showInternalHardware, depthWrite: false }),
      );
      if (axis === 'y') {
        head.position.copy(position).add(new THREE.Vector3(0, headHeight / 2, 0));
        socket.rotation.x = -Math.PI / 2;
        socket.position.copy(position).add(new THREE.Vector3(0, headHeight + 0.002, 0));
      } else {
        head.rotation.z = Math.PI / 2;
        head.position.copy(position).add(new THREE.Vector3(headHeight / 2, 0, 0));
        socket.rotation.y = Math.PI / 2;
        socket.position.copy(position).add(new THREE.Vector3(headHeight + 0.002, 0, 0));
      }
      head.userData.accessoryDecoration = true;
      socket.userData.accessoryDecoration = true;
      socket.renderOrder = 107;
      group.add(head, socket);
    });
    hitboxSize.set(horizontalLength + 0.12, verticalLength + 0.12, depth + 0.14);
  } else if (item.kind === 'extruded_connector') {
    // No.2 follows the supplied 5020 press-extruded reference. The two seating
    // legs are always 50 mm long; the extrusion spans the full 15/20/30 mm
    // width of the corresponding profile family.
    const horizontalLength = THREE.MathUtils.clamp((item.width || 50) / SCENE_SCALE, 0.45, 0.58);
    const verticalLength = THREE.MathUtils.clamp((item.height || 50) / SCENE_SCALE, 0.45, 0.58);
    const profileModule = Number((item.accessoryProfileSize || '2020').slice(0, 2)) / SCENE_SCALE;
    const depth = THREE.MathUtils.clamp((item.thickness || profileModule * SCENE_SCALE) / SCENE_SCALE, 0.145, 0.32);
    const wallThickness = THREE.MathUtils.clamp(profileModule * 0.22, 0.032, 0.07);
    const horizontal = new THREE.Mesh(
      new THREE.BoxGeometry(horizontalLength, wallThickness, depth),
      material,
    );
    const vertical = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, verticalLength, depth),
      material.clone(),
    );
    horizontal.position.set(horizontalLength / 2, wallThickness / 2, 0);
    vertical.position.set(wallThickness / 2, verticalLength / 2, 0);
    const webShape = new THREE.Shape();
    webShape.moveTo(wallThickness, wallThickness);
    webShape.lineTo(horizontalLength * 0.76, wallThickness);
    webShape.lineTo(wallThickness, verticalLength * 0.76);
    webShape.closePath();
    const webDepth = Math.max(depth * 0.7, 0.1);
    const web = new THREE.Mesh(
      new THREE.ExtrudeGeometry(webShape, {
        depth: webDepth,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: Math.min(0.012, wallThickness * 0.18),
        bevelThickness: Math.min(0.008, wallThickness * 0.14),
      }),
      material.clone(),
    );
    web.position.z = -webDepth / 2;
    group.add(horizontal, vertical, web);
    const holeRadius = THREE.MathUtils.clamp(profileModule * 0.14, 0.02, 0.06);
    const horizontalHoleX = horizontalLength * 0.58;
    const verticalHoleY = verticalLength * 0.58;
    addSurfaceHole(new THREE.Vector3(horizontalHoleX, wallThickness + 0.004, 0), 'y', holeRadius, 1.12);
    addSurfaceHole(new THREE.Vector3(wallThickness + 0.004, verticalHoleY, 0), 'x', holeRadius, 1.12);
    // The reference uses one socket-head fastener on each seating leg. Add a
    // restrained cap and hex socket rather than a large decorative screw.
    [
      { position: new THREE.Vector3(horizontalHoleX, wallThickness + 0.008, 0), axis: 'y' as const },
      { position: new THREE.Vector3(wallThickness + 0.008, verticalHoleY, 0), axis: 'x' as const },
    ].forEach(({ position, axis }) => {
      const headHeight = Math.max(0.025, holeRadius * 0.7);
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(holeRadius * 0.78, holeRadius * 0.78, headHeight, 24),
        steel.clone(),
      );
      const socket = new THREE.Mesh(
        new THREE.TorusGeometry(holeRadius * 0.28, Math.max(0.0025, holeRadius * 0.07), 6, 6),
        new THREE.MeshBasicMaterial({ color: '#475569', depthTest: !showInternalHardware, depthWrite: false }),
      );
      if (axis === 'y') {
        head.position.copy(position).add(new THREE.Vector3(0, headHeight / 2, 0));
        socket.rotation.x = -Math.PI / 2;
        socket.position.copy(position).add(new THREE.Vector3(0, headHeight + 0.002, 0));
      } else {
        head.rotation.z = Math.PI / 2;
        head.position.copy(position).add(new THREE.Vector3(headHeight / 2, 0, 0));
        socket.rotation.y = Math.PI / 2;
        socket.position.copy(position).add(new THREE.Vector3(headHeight + 0.002, 0, 0));
      }
      head.userData.accessoryDecoration = true;
      socket.userData.accessoryDecoration = true;
      socket.renderOrder = 107;
      group.add(head, socket);
    });
    hitboxSize.set(horizontalLength + 0.14, verticalLength + 0.14, depth + 0.16);
  } else if (item.kind === 'l_connector') {
    const width = THREE.MathUtils.clamp((item.width || 60) / SCENE_SCALE, 0.4, 1.45);
    const height = THREE.MathUtils.clamp((item.height || 60) / SCENE_SCALE, 0.4, 1.45);
    const profileModule = getAccessoryGeometryModuleSize(
      'l_connector',
      item.accessoryProfileSize || '2020',
    ) / SCENE_SCALE;
    // Each L-plate arm fills the complete profile module. The group origin is
    // the centre of the two-profile contact—not the centre of the L's bounding
    // square—so neither arm drifts half a width off its target extrusion.
    const armWidth = profileModule;
    const plateThickness = THREE.MathUtils.clamp((item.thickness || 2) / SCENE_SCALE, 0.02, 0.1);
    // The No.7 L plate is one flat blank with two arms at 90° in the same
    // plane, so it must be a single extruded L polygon. Two crossed boxes left
    // the outer corner square empty, which read as two separate strips butted
    // together instead of one bent-free one-piece plate.
    const halfArm = armWidth / 2;
    const lShape = new THREE.Shape([
      new THREE.Vector2(-halfArm, -halfArm),
      new THREE.Vector2(width, -halfArm),
      new THREE.Vector2(width, halfArm),
      new THREE.Vector2(halfArm, halfArm),
      new THREE.Vector2(halfArm, height),
      new THREE.Vector2(-halfArm, height),
    ]);
    const lPlate = new THREE.Mesh(
      new THREE.ExtrudeGeometry(lShape, { depth: plateThickness, bevelEnabled: false }),
      material,
    );
    lPlate.position.z = -plateThickness / 2;
    group.add(lPlate);
    const faceZ = plateThickness / 2 + 0.008;
    const holeRadius = Math.min(0.065, armWidth * 0.13);
    const boltPoints = [
      new THREE.Vector2(width * 0.34, 0),
      new THREE.Vector2(width * 0.72, 0),
      new THREE.Vector2(0, height * 0.34),
      new THREE.Vector2(0, height * 0.72),
    ];
    boltPoints.forEach((point) => {
      addFrontHole(point.x, point.y, faceZ, holeRadius);
      addSetScrew(point.x, point.y, faceZ + 0.002, holeRadius);
    });
    hitboxSize.set(width + armWidth + 0.12, height + armWidth + 0.12, plateThickness + 0.16);
  } else if (item.kind === 't_connector') {
    // No.7 T plate is a flat four-hole profile joining plate. It is distinct
    // from No.9, which is a three-dimensional internal corner connector.
    const width = THREE.MathUtils.clamp((item.width || 60) / SCENE_SCALE, 0.4, 1.45);
    const height = THREE.MathUtils.clamp((item.height || 65) / SCENE_SCALE, 0.42, 1.55);
    const profileModule = getAccessoryGeometryModuleSize(
      't_connector',
      item.accessoryProfileSize || '2020',
    ) / SCENE_SCALE;
    // As with the L plate, every part of the T must be supported by one of the
    // two target profiles. The crossbar is centred on the contact and the stem
    // begins at it, with both using the complete matched-profile width.
    const armWidth = profileModule;
    const plateThickness = THREE.MathUtils.clamp((item.thickness || 2) / SCENE_SCALE, 0.02, 0.12);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(width, armWidth, plateThickness), material);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(armWidth, height, plateThickness), material.clone());
    crossbar.position.set(0, 0, 0);
    stem.position.set(0, height / 2, 0);
    group.add(crossbar, stem);
    const faceZ = plateThickness / 2 + 0.008;
    const holeRadius = THREE.MathUtils.clamp(profileModule * 0.13, 0.02, 0.065);
    const boltPoints = [
      new THREE.Vector2(-width * 0.31, 0),
      new THREE.Vector2(width * 0.31, 0),
      new THREE.Vector2(0, height * 0.34),
      new THREE.Vector2(0, height * 0.72),
    ];
    boltPoints.forEach((point) => {
      addFrontHole(point.x, point.y, faceZ, holeRadius);
      addSetScrew(point.x, point.y, faceZ + 0.002, holeRadius);
    });
    hitboxSize.set(width + 0.14, height + armWidth + 0.14, plateThickness + 0.16);
  } else if (item.kind === 'hidden_connector') {
    // No.5 follows the supplied single-hole slot-connector reference: two
    // shallow cast strips disappear into perpendicular T-slots, leaving one
    // flush socket on each arm visible at the corner.
    const length = THREE.MathUtils.clamp((item.width || 28) / SCENE_SCALE, 0.24, 0.82);
    const armWidth = THREE.MathUtils.clamp((item.height || 8.4) / SCENE_SCALE, 0.07, 0.18);
    const depth = THREE.MathUtils.clamp((item.thickness || 2.8) / SCENE_SCALE, 0.022, 0.08);
    const lShape = new THREE.Shape();
    lShape.moveTo(0, 0);
    lShape.lineTo(length, 0);
    lShape.lineTo(length, armWidth);
    lShape.lineTo(armWidth, armWidth);
    lShape.lineTo(armWidth, length);
    lShape.lineTo(0, length);
    lShape.closePath();
    const casting = new THREE.Mesh(
      new THREE.ExtrudeGeometry(lShape, {
        depth,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: Math.min(0.008, depth * 0.18),
        bevelThickness: Math.min(0.006, depth * 0.16),
      }),
      material,
    );
    casting.position.z = -depth / 2;
    group.add(casting);

    const holeRadius = THREE.MathUtils.clamp(armWidth * 0.27, 0.02, 0.045);
    const horizontalHoleX = length * 0.58;
    const verticalHoleY = length * 0.58;
    [
      new THREE.Vector2(horizontalHoleX, armWidth / 2),
      new THREE.Vector2(armWidth / 2, verticalHoleY),
    ].forEach((point) => {
      addSurfaceHole(new THREE.Vector3(point.x, point.y, depth / 2 + 0.004), 'z', holeRadius);
      const hexSocket = new THREE.Mesh(
        new THREE.TorusGeometry(holeRadius * 0.42, Math.max(0.0025, holeRadius * 0.09), 6, 6),
        new THREE.MeshBasicMaterial({
          color: '#475569',
          transparent: true,
          opacity: 0.88,
          depthTest: !showInternalHardware,
          depthWrite: false,
        }),
      );
      hexSocket.position.set(point.x, point.y, depth / 2 + 0.008);
      hexSocket.userData.accessoryDecoration = true;
      hexSocket.renderOrder = 107;
      group.add(hexSocket);
    });
    hitboxSize.set(length + 0.1, length + 0.1, depth + 0.1);
  } else if (item.kind === 'tee_connector') {
    // No.9 is a true series-sized end-connection cube: 1515 = 15mm³,
    // 2020 = 20mm³, and 3030 = 30mm³. Three perpendicular profiles seat on
    // local +X/-Y/+Z; the opposite three faces remain visible and carry the
    // round installation openings shown in the physical reference.
    const coreSizeMm = Number((item.accessoryProfileSize || '2020').slice(0, 2));
    const coreSize = coreSizeMm / SCENE_SCALE;
    const core = new THREE.Mesh(new THREE.BoxGeometry(coreSize, coreSize, coreSize), material);
    group.add(core);
    const holeRadius = coreSize * 0.23;
    const addVisiblePort = (normal: THREE.Vector3) => {
      const facePosition = normal.clone().multiplyScalar(coreSize / 2 + 0.004);
      const faceQuaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        normal,
      );
      const opening = new THREE.Mesh(
        new THREE.CircleGeometry(holeRadius * 0.82, 32),
        new THREE.MeshStandardMaterial({
          color: '#59636e',
          metalness: 0.72,
          roughness: 0.32,
          side: THREE.DoubleSide,
        }),
      );
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(holeRadius * 0.82, holeRadius, 32),
        new THREE.MeshStandardMaterial({
          color: '#cbd2d9',
          metalness: 0.78,
          roughness: 0.24,
          side: THREE.DoubleSide,
        }),
      );
      opening.position.copy(facePosition);
      rim.position.copy(facePosition).addScaledVector(normal, 0.0015);
      opening.quaternion.copy(faceQuaternion);
      rim.quaternion.copy(faceQuaternion);
      opening.userData.accessoryDecoration = true;
      rim.userData.accessoryDecoration = true;
      opening.renderOrder = 106;
      rim.renderOrder = 107;
      group.add(opening, rim);
    };
    addVisiblePort(new THREE.Vector3(-1, 0, 0));
    addVisiblePort(new THREE.Vector3(0, 1, 0));
    addVisiblePort(new THREE.Vector3(0, 0, -1));
    hitboxSize.set(coreSize + 0.14, coreSize + 0.14, coreSize + 0.14);
  } else if (manualNut) {
    const half = manualNut.acrossFlatsMm / (2 * SCENE_SCALE);
    const height = manualNut.thicknessMm / SCENE_SCALE;
    const bore = new THREE.Path();
    bore.absarc(0, 0, Number(manualNut.threadSize.slice(1)) / (2 * SCENE_SCALE), 0, Math.PI * 2, true);
    // A stepped slot nut, centered on the threaded bore.
    for (const [width, base] of [[half, -height / 2], [half * 0.72, 0]]) {
      const outline = new THREE.Shape();
      outline.moveTo(-half, -width);
      outline.lineTo(half, -width);
      outline.lineTo(half, width);
      outline.lineTo(-half, width);
      outline.closePath();
      outline.holes.push(bore);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: height / 2, bevelEnabled: false }), steel);
      body.rotation.x = -Math.PI / 2;
      body.position.y = base;
      group.add(body);
    }
    hitboxSize.set(2 * half, height, 2 * half);
  } else if (item.kind === 'screw') {
    // Keep short catalog screws physically short in the scene. In particular,
    // wardrobe M6×8 screws must stop before the perpendicular countersunk bore
    // instead of being visually stretched to the former 16mm minimum.
    const screwLength = THREE.MathUtils.clamp((item.height || 35) / SCENE_SCALE, 0.06, 1.2);
    const manual = findManualScrew(item.variantId);
    const shaftRadius = manual ? Number(manual.threadSize.slice(1)) / (2 * SCENE_SCALE)
      : THREE.MathUtils.clamp((item.width || 12) / SCENE_SCALE * 0.28, 0.025, 0.07);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(shaftRadius, shaftRadius, screwLength, 24),
      screwShaftMaterial,
    );
    // Local origin is the underside of the head; the shaft always travels
    // toward -Y through the source profile and into the mating tapped profile.
    shaft.position.y = -screwLength / 2;
    const headRadius = shaftRadius * 1.85;
    const isButtonHead = item.screwHead === 'button_socket';
    const isFlatHead = item.screwHead === 'flat_socket';
    const headHeight = isFlatHead
      ? Math.max(0.022, shaftRadius * 0.62)
      : Math.max(0.045, shaftRadius * 1.45);
    const headGeometry = isButtonHead
      ? new THREE.SphereGeometry(headRadius, 28, 14)
      : new THREE.CylinderGeometry(headRadius, headRadius, headHeight, 28);
    const head = new THREE.Mesh(headGeometry, screwHeadMaterial);
    if (isButtonHead) head.scale.set(1, headHeight / (headRadius * 2), 1);
    head.position.y = headHeight / 2;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.96, headRadius * 0.96, Math.max(0.018, headHeight * 0.2), 28),
      screwHeadMaterial,
    );
    collar.position.y = Math.max(0.009, headHeight * 0.1);
    const socket = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.38, headRadius * 0.38, 0.008, 6),
      new THREE.MeshBasicMaterial({ color: '#263342' }),
    );
    socket.position.y = headHeight + 0.006;
    // A through-hole/button-head connection is hidden inside the extrusion in
    // the ordinary assembly view: the customer should see only the circular
    // through-hole opening on the profile surface. Counterbore/countersunk
    // connections keep their seated socket head visible. Translucent
    // inspection restores every head plus the complete internal shaft.
    if (showInternalHardware || manual) group.add(shaft);
    if (showInternalHardware || linkedHoleType !== 'through') {
      group.add(collar, head, socket);
    }
    const screwOrderSpec = designerScrewOrderSpec(item);
    if ((showInternalHardware || manual) && screwOrderSpec.includesElasticFastener) {
      // 3030 M8×20 button-head kits include a spring T-slot fastener, not a
      // loose washer. Model the shallow rectangular nut across the groove so
      // translucent inspection reads like the physical connection reference.
      const fastenerThickness = Math.max(0.026, shaftRadius * 0.42);
      const springFastener = new THREE.Mesh(
        new THREE.BoxGeometry(headRadius * 2.65, fastenerThickness, headRadius * 1.5),
        darkMetal.clone(),
      );
      springFastener.position.y = -Math.max(0.025, shaftRadius * 0.58);
      const springTabs = [-1, 1].map((side) => {
        const tab = new THREE.Mesh(
          new THREE.BoxGeometry(headRadius * 0.52, fastenerThickness * 0.72, headRadius * 0.46),
          steel.clone(),
        );
        tab.position.set(side * headRadius * 1.02, springFastener.position.y - fastenerThickness * 0.34, 0);
        tab.rotation.z = side * 0.18;
        return tab;
      });
      group.add(springFastener, ...springTabs);
    }
    hitboxSize.set(headRadius * 2.6, screwLength + headHeight + 0.16, headRadius * 2.6);
  }
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (item.kind === 'screw') {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((meshMaterial) => {
          meshMaterial.depthTest = !showInternalHardware;
          meshMaterial.depthWrite = !showInternalHardware;
        });
        child.renderOrder = 124;
      }
      child.castShadow = true;
      child.receiveShadow = true;
      if (!child.userData.accessoryDecoration) {
        addEdges(
          child,
          item.kind === 'screw' ? '#64748b' : '#475569',
          item.kind === 'screw' ? 0.5 : 0.55,
        );
      }
    }
  });
  if (selected) addSelectionOutline(group);
  addSelectionHitbox(group, new THREE.BoxGeometry(hitboxSize.x, hitboxSize.y, hitboxSize.z));
  return group;
};

type TransformGizmoInternals = TransformControls & {
  _gizmo?: {
    gizmo: Record<string, THREE.Group>;
    picker: Record<string, THREE.Group>;
  };
};

const customizeTranslateGizmo = (transform: TransformControls) => {
  const internals = transform as TransformGizmoInternals;
  const translateGizmo = internals._gizmo?.gizmo.translate;
  const translatePicker = internals._gizmo?.picker.translate;
  if (!translateGizmo || !translatePicker) return;

  const removePlaneHandles = (container: THREE.Group) => {
    container.children.slice().forEach((child) => {
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Line)) return;
      if (child.name === 'XY' || child.name === 'YZ' || child.name === 'XZ' || child.name === 'XYZ') {
        container.remove(child);
        child.geometry.dispose();
      }
    });
  };

  // Keep both the positive and negative X/Y/Z arrows. Movement is deliberately
  // axis-only; plane and free-center handles remain unavailable.
  removePlaneHandles(translateGizmo);
  removePlaneHandles(translatePicker);
};

const createProfileLengthHandles = () => {
  const root = new THREE.Group();
  root.name = 'profile-length-handles';
  root.visible = false;

  ([-1, 1] as const).forEach((side) => {
    const handle = new THREE.Group();
    handle.userData.lengthHandleSide = side;

    const blackMaterial = new THREE.MeshBasicMaterial({
      color: '#111827',
      depthTest: false,
      transparent: true,
      opacity: 0.96,
    });
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.035), blackMaterial);
    stem.position.x = side * 0.21;
    stem.renderOrder = 120;

    const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.095, 0.19, 16), blackMaterial.clone());
    arrow.position.x = side * 0.48;
    arrow.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    arrow.renderOrder = 120;

    const pickerMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    pickerMaterial.colorWrite = false;
    const picker = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.28), pickerMaterial);
    picker.position.x = side * 0.3;
    picker.userData.lengthHandleSide = side;
    handle.add(stem, arrow, picker);
    root.add(handle);
  });
  return root;
};

const setProfileLengthHandleHighlight = (handles: THREE.Group, highlightedSide: -1 | 1 | null) => {
  handles.children.forEach((handle) => {
    const side = handle.userData.lengthHandleSide as -1 | 1;
    handle.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child.userData.lengthHandleSide !== undefined) return;
      const material = child.material as THREE.MeshBasicMaterial;
      if (!material?.color || material.colorWrite === false) return;
      material.color.set(side === highlightedSide ? '#f59e0b' : '#111827');
    });
  });
};

const syncProfileLengthHandles = (
  handles: THREE.Group,
  profileGroup: THREE.Group | undefined,
  item: DIYSceneItem | undefined,
  lengthOverride?: number,
  positionOverride?: THREE.Vector3,
) => {
  if (!profileGroup || !item || item.kind !== 'profile') {
    handles.visible = false;
    return;
  }
  const length = lengthOverride ?? profileDimensions(item).length;
  handles.visible = true;
  handles.position.copy(positionOverride || profileGroup.position);
  handles.quaternion.copy(profileGroup.quaternion);
  handles.children.forEach((handle) => {
    const side = handle.userData.lengthHandleSide as -1 | 1;
    handle.position.set(side * length / 2, 0, 0);
  });
};

type ProfileMeasurementOverlay = {
  id: string;
  kind: 'length' | 'clearance' | 'gap';
  label: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
  labelPoint: { x: number; y: number };
};

type ProfileConnectionOverlay = {
  id: string;
  label: string;
  point: { x: number; y: number };
};

type ProfileRelationOverlay = {
  measurements: ProfileMeasurementOverlay[];
  connections: ProfileConnectionOverlay[];
};

type AccessoryEditJointOverlay = {
  key: string;
  status: AccessoryEditJointStatus;
  point: { x: number; y: number };
};

type ProfileDrawCommit = {
  position: Vec3;
  rotation: Vec3;
  length: number;
};

type AccessoryPlacementOverlay = {
  key: string;
  point: { x: number; y: number };
  placement: AccessoryPlacement;
};

// Screen-space grouping changes hit targets only, never the physical solver.
// Connected components retain all real faces, including XY/XZ/YZ at a corner.
const groupAccessoryPlacementOverlays = (overlays: AccessoryPlacementOverlay[], spacing = 64) => {
  const remaining = new Set(overlays);
  const groups: Array<{ key: string; point: { x: number; y: number }; candidates: AccessoryPlacementOverlay[] }> = [];
  for (const seed of [...overlays].sort((a, b) => a.key.localeCompare(b.key))) {
    if (!remaining.delete(seed)) continue;
    const candidates = [seed];
    for (let i = 0; i < candidates.length; i++) {
      for (const candidate of remaining) {
        if (Math.hypot(candidate.point.x - candidates[i].point.x, candidate.point.y - candidates[i].point.y) < spacing) {
          remaining.delete(candidate);
          candidates.push(candidate);
        }
      }
    }
    candidates.sort((a, b) => a.key.localeCompare(b.key));
    groups.push({ key: candidates.map(candidate => candidate.key).join('|'), candidates, point: {
      x: candidates.reduce((sum, candidate) => sum + candidate.point.x, 0) / candidates.length,
      y: candidates.reduce((sum, candidate) => sum + candidate.point.y, 0) / candidates.length,
    } });
  }
  return groups;
};

const accessoryPlacementFaceLabel = (placement: AccessoryPlacement) => {
  const normal = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(
    ...placement.rotation.map(THREE.MathUtils.degToRad) as Vec3,
  ));
  const values = [normal.x, normal.y, normal.z];
  const axis = values.reduce((best, value, index) => Math.abs(value) > Math.abs(values[best]) ? index : best, 0);
  return `${['YZ', 'XZ', 'XY'][axis]} · ${values[axis] >= 0 ? '+' : '−'}${['X', 'Y', 'Z'][axis]}`;
};

const ThreeAssembly: React.FC<{
  columnPicker?: LightColumnPicker;
  lightPresetId?: string;
  doorsHidden?: boolean;
  onToggleDoorsHidden?: () => void;
  toggleColumnDoorRef?: React.MutableRefObject<((columnKey: string) => void) | null>;
  onOpenColumnsChange?: (openColumns: string[]) => void;
  items: DIYSceneItem[];
  cornerSide?: 'left' | 'right';
  selectedId: string | null;
  selectedIds: string[];
  rotationLabels: [string, string, string];
  rotationMenuTitle: string;
  interactionLabels: {
    sceneRotation: string;
    orbit: string;
    pan: string;
    zoom: string;
    part: string;
    interferenceWarning: string;
  };
  snapLabels: {
    end: string;
    side: string;
    offset: string;
    clearance: string;
    leftSpace: string;
    rightSpace: string;
  };
  alignmentLabels: {
    title: string;
    auto: string;
    start: string;
    center: string;
    end: string;
    connectedTo: string;
  };
  accessorySnapLabel: string;
  renderErrorLabel: string;
  deleteLabel: string;
  frameAllLabel: string;
  resetViewLabel: string;
  fillScrewsLabel: string;
  fillScrewsHint: string;
  connectionGenerationLabels: {
    title: string;
    hint: string;
    cornerBracket: string;
    slotConnector: string;
    drillTap: string;
    chooseType: string;
    applyAll: string;
    deleteAll: string;
    exit: string;
    addable: string;
    replaceable: string;
    installed: string;
  };
  displayLabels: {
    openDoors: string;
    closeDoors: string;
    hideDoors: string;
    showDoors: string;
    toggleDoor: string;
    transparentProfiles: string;
    machiningMarks: string;
    machiningLegend: string;
    through: string;
    countersunk: string;
    threaded: string;
    tapping: string;
  };
  drillMode: boolean;
  drillEditorLabels: { position: string; left: string; right: string; confirm: string; cancel: string };
  operationLabels: { length: string; dimensionLength: string; move: string; connectionReady: string; apply: string; invalidLength: string };
  profileDrawTemplate: DIYSceneItem | null;
  profileDrawLabels: { hint: string; invalid: string; restore: string };
  accessoryPlacementTemplate: DIYSceneItem | null;
  accessoryPlacementLabels: { hint: string; invalid: string; success: string; restore: string; chooseFace: string; face: string; faceHint: string; installFace: string; closeFaces: string };
  onSelect: (id: string | null, additive?: boolean) => void;
  onSelectionChange: (ids: string[]) => void;
  onTransform: (
    id: string,
    position: Vec3,
    rotation: Vec3,
    placement?: AccessoryPlacement | null,
    duplicate?: boolean,
  ) => void;
  // One grouped move for a shift/box multi-selection. Every entry receives the
  // same world delta, so relative spacing inside the selection is preserved and
  // the whole gesture stays a single undoable commit.
  onTransformMany: (
    entries: Array<{ id: string; position: Vec3; rotation: Vec3 }>,
    duplicate?: boolean,
  ) => void;
  onResizeProfile: (id: string, length: number, position: Vec3) => void;
  onRotateQuarterTurn: (id: string, axisIndex: RotationAxisIndex) => void;
  onDelete: (id: string) => void;
  onFillScrews: () => void;
  onGenerateConnections: (mode: DIYAutoConnectionMode) => void;
  onDeleteConnections: (mode: DIYAutoConnectionMode) => void;
  onApplyConnectionAtJoint: (mode: DIYAutoConnectionMode, jointKey: string) => void;
  onPlaceHole: (id: string, side: ProfileSide, positionMm: number, displayGrooveIndex: number, physicalGrooveIndex: number) => void;
  onCancelDrillMode: () => void;
  onCommitProfileDraw: (draft: ProfileDrawCommit) => void;
  onExitProfileDraw: () => void;
  onCommitAccessoryPlacement: (template: DIYSceneItem, placement: AccessoryPlacement) => boolean;
  onExitAccessoryPlacement: () => void;
  onRepairInterference?: () => void;
  repairInterferenceLabel?: string;
  showHumanScale?: boolean;
}> = ({
  items: allItems,
  cornerSide,
  selectedId,
  selectedIds,
  rotationLabels,
  rotationMenuTitle,
  interactionLabels,
  snapLabels,
  alignmentLabels = {
    title: 'Snap',
    auto: 'Auto',
    start: 'Start',
    center: 'Center',
    end: 'End',
    connectedTo: 'Connected to',
  },
  accessorySnapLabel,
  renderErrorLabel,
  deleteLabel,
  frameAllLabel,
  resetViewLabel,
  fillScrewsLabel,
  fillScrewsHint,
  connectionGenerationLabels,
  displayLabels,
  drillMode,
  drillEditorLabels,
  operationLabels,
  profileDrawTemplate,
  profileDrawLabels,
  accessoryPlacementTemplate,
  accessoryPlacementLabels,
  onSelect,
  onSelectionChange,
  onTransform,
  onTransformMany,
  onResizeProfile,
  onRotateQuarterTurn,
  onDelete,
  onFillScrews,
  onGenerateConnections,
  onDeleteConnections,
  onApplyConnectionAtJoint,
  onPlaceHole,
  onCancelDrillMode,
  onCommitProfileDraw,
  onExitProfileDraw,
  onCommitAccessoryPlacement,
  onExitAccessoryPlacement,
  onRepairInterference,
  repairInterferenceLabel = '一键修复干涉',
  showHumanScale = false,
  lightPresetId,
  doorsHidden = false,
  onToggleDoorsHidden,
  toggleColumnDoorRef,
  onOpenColumnsChange,
  columnPicker,
}) => {
  const lightMode = !!lightPresetId;
  const lightModeRef = useRef(lightMode);
  lightModeRef.current = lightMode;
  const hasLightDoors = useMemo(() => lightMode && allItems.some(i => i.kind === 'cabinet_door'), [lightMode, allItems]);
  const items = useMemo(() => doorsHidden ? allItems.filter(i => i.kind !== 'cabinet_door') : allItems, [allItems, doorsHidden]);
  const [doorPreview] = useState(() => new LightDoorPreview());
  const [doorAction, setDoorAction] = useState<'open' | 'close' | null>(null);
  const [openColumnKeys, setOpenColumnKeys] = useState<string[]>([]);
  const columnPickerRef = useRef(columnPicker);
  const syncDoorPreviewUi = () => {
    setDoorAction(doorPreview.action);
    const nextOpenCols = columnPickerRef.current?.columns
      .filter(c => doorPreview.isColumnOpen(c.key))
      .map(c => c.key) || [];
    setOpenColumnKeys(prev => (prev.join('|') === nextOpenCols.join('|') ? prev : nextOpenCols));
    onOpenColumnsChange?.(nextOpenCols);
  };
  const toggleDoor = (id?: string) => {
    doorPreview.toggle(performance.now(), id);
    syncDoorPreviewUi();
  };
  const toggleColumnDoors = (columnKey: string) => {
    doorPreview.toggleColumn(performance.now(), columnKey);
    syncDoorPreviewUi();
  };
  if (toggleColumnDoorRef) toggleColumnDoorRef.current = toggleColumnDoors;
  const hoverColumnRef = useRef<ReturnType<typeof createLightColumnMarker> | null>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [sourceRenderStats, setSourceRenderStats] = useState({ total: 0, rendered: 0, hidden: 0 });
  const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [snapHint, setSnapHint] = useState<string | null>(null);
  const snapHintTimerRef = useRef<number>(0);
  const [snapAlignment, setSnapAlignment] = useState<SnapAlignment>('auto');
  const [transparentProfiles, setTransparentProfiles] = useState(false);
  const [showMachiningMarks, setShowMachiningMarks] = useState(true);
  const [connectionMenuOpen, setConnectionMenuOpen] = useState(false);
  const [accessoryEditMode, setAccessoryEditMode] = useState<DIYAutoConnectionMode | null>(null);
  const [accessoryEditOverlay, setAccessoryEditOverlay] = useState<AccessoryEditJointOverlay[]>([]);
  const [holeDraft, setHoleDraft] = useState<{
    itemId: string;
    side: ProfileSide;
    displayGrooveIndex: number;
    physicalGrooveIndex: number;
    valueMm: number;
    lengthMm: number;
    x: number;
    y: number;
  } | null>(null);
  const [selectionRect, setSelectionRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [operationEditor, setOperationEditor] = useState<{
    kind: 'length' | 'move';
    itemId: string;
    valueMm: number;
    draftValue?: string;
    error?: string;
    x: number;
    y: number;
    fixedEnd?: Vec3;
    axis?: Vec3;
    side?: -1 | 1;
    startPosition?: Vec3;
    direction?: Vec3;
    dragging?: boolean;
    // Present only when the move editor drives a multi-selection drag: every
    // listed item shifts by the same entered distance along the same axis.
    moveTargetIds?: string[];
    targetStartPositions?: Vec3[];
  } | null>(null);
  const operationInputRef = useRef<HTMLInputElement>(null);
  const [profileRelationOverlay, setProfileRelationOverlay] = useState<ProfileRelationOverlay>({
    measurements: [],
    connections: [],
  });
  const [profileDrawOverlay, setProfileDrawOverlay] = useState<{
    x: number;
    y: number;
    length: number;
    extending: boolean;
    axis?: 'X' | 'Y' | 'Z';
    snapped?: boolean;
    invalid?: boolean;
  } | null>(null);
  const [accessoryPlacementOverlay, setAccessoryPlacementOverlay] = useState<AccessoryPlacementOverlay[]>([]);
  const [hoveredAccessoryPlacementKey, setHoveredAccessoryPlacementKey] = useState<string | null>(null);
  const [accessoryFaceChoice, setAccessoryFaceChoice] = useState<{ keys: string[]; point: { x: number; y: number } } | null>(null);
  const [selectedAccessoryFaceKey, setSelectedAccessoryFaceKey] = useState<string | null>(null);
  const accessoryPlacementGroups = useMemo(() => groupAccessoryPlacementOverlays(accessoryPlacementOverlay), [accessoryPlacementOverlay]);
  const accessoryFaceChoices = accessoryFaceChoice
    ? accessoryPlacementOverlay.filter(candidate => accessoryFaceChoice.keys.includes(candidate.key))
      .sort((a, b) => a.key.localeCompare(b.key))
    : [];
  const [accessoryPlacementMessage, setAccessoryPlacementMessage] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const collidingProfileIds = useMemo(() => findCollidingProfileIds(items), [items]);
  const selectedSceneItem = selectedId ? items.find((item) => item.id === selectedId) : undefined;
  const sceneRef = useRef<THREE.Scene | null>(null);
  const studioRef = useRef<ReturnType<typeof createLightCustomStudio> | null>(null);
  const initialStudioView = useRef(false);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const transformAnchorRef = useRef<THREE.Object3D | null>(null);
  const lengthHandlesRef = useRef<THREE.Group | null>(null);
  const contentRef = useRef<THREE.Group | null>(null);
  const humanScaleRef = useRef<ReturnType<typeof createHumanScaleLayout> | null>(null);

  useEffect(() => () => {
    window.clearTimeout(snapHintTimerRef.current);
  }, []);
  useEffect(() => {
    if (renderError) setRenderError(renderErrorLabel);
  }, [renderErrorLabel]);
  const groupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const lastFrameSignatureRef = useRef('');
  const lastFrameItemIdsRef = useRef<string[]>([]);
  const itemsRef = useRef(items);
  const selectedIdsRef = useRef(selectedIds);
  const onSelectRef = useRef(onSelect);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onTransformRef = useRef(onTransform);
  const onTransformManyRef = useRef(onTransformMany);
  // Ids of the items currently driven by one grouped multi-selection gizmo.
  const multiMoveIdsRef = useRef<string[]>([]);
  const onResizeProfileRef = useRef(onResizeProfile);
  const onRotateQuarterTurnRef = useRef(onRotateQuarterTurn);
  const onDeleteRef = useRef(onDelete);
  const onPlaceHoleRef = useRef(onPlaceHole);
  const onCancelDrillModeRef = useRef(onCancelDrillMode);
  const onApplyConnectionAtJointRef = useRef(onApplyConnectionAtJoint);
  const profileDrawTemplateRef = useRef(profileDrawTemplate);
  const onCommitProfileDrawRef = useRef(onCommitProfileDraw);
  const onExitProfileDrawRef = useRef(onExitProfileDraw);
  const accessoryPlacementTemplateRef = useRef(accessoryPlacementTemplate);
  const onCommitAccessoryPlacementRef = useRef(onCommitAccessoryPlacement);
  const onExitAccessoryPlacementRef = useRef(onExitAccessoryPlacement);
  const hoveredAccessoryPlacementKeyRef = useRef(hoveredAccessoryPlacementKey);
  const accessoryEditModeRef = useRef(accessoryEditMode);
  const drillModeRef = useRef(drillMode);
  const snapLabelsRef = useRef(snapLabels);
  const alignmentLabelsRef = useRef(alignmentLabels);
  const snapAlignmentRef = useRef(snapAlignment);
  const operationLabelsRef = useRef(operationLabels);
  const drillEditorLabelsRef = useRef(drillEditorLabels);

  const fitContentToView = (requestedDirection: THREE.Vector3) => {
    const content = contentRef.current;
    const camera = cameraRef.current;
    const orbit = orbitRef.current;
    if (!content || !camera || !orbit) return;
    if (content.children.length === 0) {
      orbit.target.set(0, 4, 0);
      const direction = requestedDirection.lengthSq() > 0.001
        ? requestedDirection.clone().normalize()
        : new THREE.Vector3(14, 11, 16).normalize();
      camera.position.copy(orbit.target).add(direction.multiplyScalar(Math.sqrt(14 ** 2 + 11 ** 2 + 16 ** 2)));
      camera.up.set(0, 1, 0);
      camera.near = 0.02;
      camera.far = 200;
      orbit.maxDistance = DEFAULT_ORBIT_MAX_DISTANCE;
      camera.updateProjectionMatrix();
      orbit.update();
      return;
    }
    const bounds = new THREE.Box3().setFromObject(content);
    if (bounds.isEmpty()) return;
    // Frame the complete trial motion even before the door starts to open.
    // Use the closed leaf coordinates so repeated frame-all never adds travel twice.
    const trial = lightModeRef.current && itemsRef.current.find(isFlatPushSlide);
    if (trial) {
      const leaf = itemsRef.current.find(i => i.kind === 'cabinet_door');
      if (leaf?.width) bounds.max.z = Math.max(bounds.max.z,
        (leaf.position[2] + cabinetDoorRenderedThickness(leaf) / 2 + leaf.width) / SCENE_SCALE);
      const front = itemsRef.current.find(i => i.kind === 'marine_board' && i.id.includes('-drawer-front-'));
      if (front && trial.length) bounds.max.z = Math.max(bounds.max.z,
        (front.position[2] + (front.thickness || 18) / 2 + flatRunnerPreviewTravel(trial.length)) / SCENE_SCALE);
    }
    const scale = humanScaleRef.current;
    if (scale?.group.visible) {
      scale.furniture.copy(bounds);
      scale.includeHeight(bounds);
    }
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) return;
    const direction = requestedDirection.clone();
    if (direction.lengthSq() < 0.001) direction.set(1, 0.75, 1);
    direction.normalize();
    const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.max(0.1, camera.aspect));
    let distance = studioViewDistance(bounds, direction, verticalHalfFov, horizontalHalfFov, VIEW_FIT_PADDING);
    if (scale?.group.visible) distance = scale.fit(camera, sphere.center, direction, distance, VIEW_FIT_PADDING);

    // OrbitControls clamps the camera during update(). A fixed 55-unit cap
    // silently pulled large or spatially separated imports back inside the
    // content bounds after Frame all/Reset view had calculated a valid fit.
    // Scale the manual zoom range from the complete assembly instead, leaving
    // several fitted-view widths of extra zoom-out travel for inspection.
    orbit.maxDistance = Math.max(
      DEFAULT_ORBIT_MAX_DISTANCE,
      distance * 4,
      sphere.radius * 8,
    );
    orbit.target.copy(sphere.center);
    camera.position.copy(sphere.center).add(direction.multiplyScalar(distance));
    camera.up.set(0, 1, 0);
    camera.near = 0.02;
    camera.far = Math.max(200, orbit.maxDistance * 2, distance + sphere.radius * 4);
    camera.updateProjectionMatrix();
    orbit.update();
  };

  const frameAll = () => {
    const camera = cameraRef.current;
    const orbit = orbitRef.current;
    if (!camera || !orbit) return;
    fitContentToView(camera.position.clone().sub(orbit.target));
  };

  const resetView = () => {
    if (lightModeRef.current && itemsRef.current.some(isFlatPushSlide)) {
      const hinge = itemsRef.current.find(i => i.kind === 'cabinet_door')?.openingSide;
      fitContentToView(new THREE.Vector3(hinge === 'right' ? -9 : 9, 7, 16));
      return;
    }
    // Look into the open side of an L instead of through its return.
    fitContentToView(lightMode && !cornerSide
      ? new THREE.Vector3(-5, 3, 16)
      : new THREE.Vector3(cornerSide === 'right' ? -14 : 14, 11, 16));
  };

  useEffect(() => {
    if (!lightMode) return;
    setContextMenu(null);
    setOperationEditor(null);
    setAccessoryEditMode(null);
    setTransparentProfiles(false);
    setHoleDraft(null);
  }, [lightMode]);

  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => {
    if (items.length) return;
    setContextMenu(null);
    setOperationEditor(null);
    setAccessoryEditMode(null);
    setSnapHint(null);
  }, [items.length]);
  useEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onSelectionChangeRef.current = onSelectionChange; }, [onSelectionChange]);
  useEffect(() => { onTransformRef.current = onTransform; }, [onTransform]);
  useEffect(() => { onTransformManyRef.current = onTransformMany; }, [onTransformMany]);
  useEffect(() => { onResizeProfileRef.current = onResizeProfile; }, [onResizeProfile]);
  useEffect(() => { onRotateQuarterTurnRef.current = onRotateQuarterTurn; }, [onRotateQuarterTurn]);
  useEffect(() => { onDeleteRef.current = onDelete; }, [onDelete]);
  useEffect(() => { onPlaceHoleRef.current = onPlaceHole; }, [onPlaceHole]);
  useEffect(() => { onCancelDrillModeRef.current = onCancelDrillMode; }, [onCancelDrillMode]);
  useEffect(() => { onApplyConnectionAtJointRef.current = onApplyConnectionAtJoint; }, [onApplyConnectionAtJoint]);
  useEffect(() => {
    accessoryEditModeRef.current = accessoryEditMode;
    if (!accessoryEditMode) setAccessoryEditOverlay([]);
  }, [accessoryEditMode]);
  useEffect(() => {
    drillModeRef.current = drillMode;
    if (!drillMode) setHoleDraft(null);
  }, [drillMode]);
  useEffect(() => { snapLabelsRef.current = snapLabels; }, [snapLabels]);
  useEffect(() => { alignmentLabelsRef.current = alignmentLabels; }, [alignmentLabels]);
  useEffect(() => { snapAlignmentRef.current = snapAlignment; }, [snapAlignment]);
  useEffect(() => { operationLabelsRef.current = operationLabels; }, [operationLabels]);
  useEffect(() => { drillEditorLabelsRef.current = drillEditorLabels; }, [drillEditorLabels]);
  useEffect(() => { profileDrawTemplateRef.current = profileDrawTemplate; }, [profileDrawTemplate]);
  useEffect(() => { onCommitProfileDrawRef.current = onCommitProfileDraw; }, [onCommitProfileDraw]);
  useEffect(() => { onExitProfileDrawRef.current = onExitProfileDraw; }, [onExitProfileDraw]);
  useEffect(() => {
    accessoryPlacementTemplateRef.current = accessoryPlacementTemplate;
    setAccessoryFaceChoice(null);
    setSelectedAccessoryFaceKey(null);
    setHoveredAccessoryPlacementKey(null);
  }, [accessoryPlacementTemplate]);
  useEffect(() => { onCommitAccessoryPlacementRef.current = onCommitAccessoryPlacement; }, [onCommitAccessoryPlacement]);
  useEffect(() => { onExitAccessoryPlacementRef.current = onExitAccessoryPlacement; }, [onExitAccessoryPlacement]);
  useEffect(() => { hoveredAccessoryPlacementKeyRef.current = hoveredAccessoryPlacementKey; }, [hoveredAccessoryPlacementKey]);
  useEffect(() => {
    if (accessoryPlacementTemplate) return;
    setAccessoryPlacementOverlay([]);
    setHoveredAccessoryPlacementKey(null);
    setAccessoryPlacementMessage(null);
    if (orbitRef.current) orbitRef.current.enabled = true;
    if (transformRef.current) transformRef.current.enabled = true;
    if (rendererRef.current) rendererRef.current.domElement.style.cursor = '';
  }, [accessoryPlacementTemplate]);
  useEffect(() => {
    if (profileDrawTemplate) return;
    const preview = sceneRef.current?.getObjectByName('profile-draw-preview');
    if (preview) preview.visible = false;
    if (orbitRef.current) orbitRef.current.enabled = true;
    if (transformRef.current) transformRef.current.enabled = true;
    if (rendererRef.current) rendererRef.current.domElement.style.cursor = '';
    setProfileDrawOverlay(null);
  }, [profileDrawTemplate]);

  const applyHoleDraft = () => {
    if (!holeDraft) return;
    const positionMm = THREE.MathUtils.clamp(
      Math.round(holeDraft.valueMm),
      5,
      Math.max(5, holeDraft.lengthMm - 5),
    );
    onSelectRef.current(holeDraft.itemId);
    onPlaceHoleRef.current(
      holeDraft.itemId,
      holeDraft.side,
      positionMm,
      holeDraft.displayGrooveIndex,
      holeDraft.physicalGrooveIndex,
    );
    setHoleDraft(null);
  };

  const applyOperationEditor = () => {
    if (!operationEditor) return;
    const editor = operationEditor;
    const draftValue = editor.draftValue?.trim() ?? String(editor.valueMm);
    const parsedValue = Number(draftValue);
    const resizedItem = itemsRef.current.find(item => item.id === editor.itemId);
    const maximumLength = resizedItem ? getSurfaceMaxLength(resizedItem) : MAX_PROFILE_LENGTH_MM;
    if (
      editor.kind === 'length'
      && (
        draftValue === ''
        || !Number.isFinite(parsedValue)
        || parsedValue < MIN_PROFILE_LENGTH_MM
        || parsedValue > maximumLength
      )
    ) {
      setOperationEditor((current) => current ? {
        ...current,
        error: resizedItem?.surfaceProcess ? `21–${maximumLength} mm` : operationLabels.invalidLength,
        dragging: false,
      } : current);
      window.requestAnimationFrame(() => {
        operationInputRef.current?.focus();
        operationInputRef.current?.select();
      });
      return;
    }
    // Close only after validation so an invalid draft remains editable.
    setOperationEditor(null);
    if (
      editor.kind === 'length'
      && editor.fixedEnd
      && editor.axis
      && editor.side
    ) {
      const lengthMm = Math.round(parsedValue);
      const fixedEnd = new THREE.Vector3(...editor.fixedEnd);
      const axis = new THREE.Vector3(...editor.axis).normalize();
      const position = fixedEnd.addScaledVector(axis, editor.side * (lengthMm / SCENE_SCALE) / 2);
      onResizeProfileRef.current(
        editor.itemId,
        lengthMm,
        scenePositionToMm(position),
      );
    }
    if (
      editor.kind === 'move'
      && editor.direction
      && editor.moveTargetIds
      && editor.moveTargetIds.length > 1
      && editor.targetStartPositions
    ) {
      // Exact-value entry for a grouped move: every member starts from its own
      // pre-drag position and takes the same signed distance along the axis.
      const direction = new THREE.Vector3(...editor.direction).normalize();
      const moveValueMm = Number.isFinite(parsedValue) ? parsedValue : editor.valueMm;
      const entries = editor.moveTargetIds.flatMap((id, index) => {
        const start = editor.targetStartPositions?.[index];
        const item = itemsRef.current.find((entry) => entry.id === id);
        if (!start || !item) return [];
        const position = new THREE.Vector3(...start).addScaledVector(direction, moveValueMm / SCENE_SCALE);
        return [{ id, position: scenePositionToMm(position), rotation: item.rotation }];
      });
      if (entries.length > 1) onTransformManyRef.current(entries, false);
      return;
    }
    if (
      editor.kind === 'move'
      && editor.startPosition
      && editor.direction
    ) {
      const item = itemsRef.current.find((entry) => entry.id === editor.itemId);
      if (item) {
        const start = new THREE.Vector3(...editor.startPosition);
        const direction = new THREE.Vector3(...editor.direction).normalize();
        const moveValueMm = Number.isFinite(parsedValue) ? parsedValue : editor.valueMm;
        const position = start.addScaledVector(direction, moveValueMm / SCENE_SCALE);
        onTransformRef.current(
          editor.itemId,
          scenePositionToMm(position),
          item.rotation,
          undefined,
          false,
        );
      }
    }
  };

  useEffect(() => {
    if (operationEditor?.kind !== 'length' || operationEditor.dragging !== false) return;
    window.requestAnimationFrame(() => {
      operationInputRef.current?.focus();
      operationInputRef.current?.select();
    });
  }, [operationEditor?.kind, operationEditor?.itemId, operationEditor?.dragging]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    // Large assemblies must keep their material contrast at every zoom level.
    // Distance fog made profiles, panels, and accessories fade into the background.
    scene.fog = null;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 200);
    camera.position.set(14, 11, 16);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      setRenderError(null);
    } catch (error) {
      console.error('Unable to initialize the 3D designer', error);
      setRenderError(renderErrorLabel);
      return;
    }
    // Limit the initial WebGL framebuffer on high-density phones.
    const mobileCanvas = window.matchMedia('(max-width: 768px) and (pointer: coarse)').matches;
    const studio = createLightCustomStudio(
      scene,
      mobileCanvas,
      renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'),
    );
    studioRef.current = studio;
    initialStudioView.current = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobileCanvas ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.065;
    orbit.rotateSpeed = 0.62;
    orbit.zoomSpeed = 0.82;
    orbit.panSpeed = 0.72;
    orbit.screenSpacePanning = true;
    orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    orbit.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
    orbit.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    orbit.target.set(0, 4, 0);
    orbit.maxDistance = DEFAULT_ORBIT_MAX_DISTANCE;
    orbit.minDistance = 0.75;

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setMode('translate');
    transform.setSize(0.78);
    const helper = transform.getHelper();
    scene.add(helper);
    // Keep movement controls on a scene-level anchor, but always align that
    // anchor with the selected item's geometric centre. Profile length handles
    // stay at the two ends, so the colored movement arrows cannot migrate onto
    // and compete with a black resize handle for pointer input.
    const transformAnchor = new THREE.Object3D();
    transformAnchor.name = 'transform-center-anchor';
    scene.add(transformAnchor);
    customizeTranslateGizmo(transform);
    // Translation is handled by the explicit left-button axis gesture below.
    // Disconnect the built-in listeners so a left drag only moves when our
    // picker has already confirmed one of the six axis arrows; otherwise the
    // same left drag remains camera orbit.
    transform.disconnect();
    const getTransformTarget = () => transform.object?.userData.targetObject as THREE.Group | undefined;
    const updateTransformAnchor = () => {
      // A multi-selection gizmo sits at the centre of the whole selection, so
      // it must follow the average of every moving member instead of a single
      // target object. Single selection keeps its exact object centre.
      const multiIds = multiMoveIdsRef.current;
      if (multiIds.length > 1) {
        const centre = new THREE.Vector3();
        let counted = 0;
        multiIds.forEach((id) => {
          const group = groupsRef.current.get(id);
          if (!group) return;
          centre.add(group.position);
          counted += 1;
        });
        if (counted > 0) transformAnchor.position.copy(centre.divideScalar(counted));
        return;
      }
      const target = getTransformTarget();
      if (!target) return;
      target.getWorldPosition(transformAnchor.position);
    };
    renderer.domElement.style.touchAction = 'none';
    const lengthHandles = createProfileLengthHandles();
    scene.add(lengthHandles);
    const snapGuide = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.028, 10, 40),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.95, depthTest: false }),
    );
    snapGuide.visible = false;
    snapGuide.renderOrder = 100;
    scene.add(snapGuide);
    const snapPreview = new THREE.Group();
    const snapPreviewFill = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: '#0ea5e9',
        transparent: true,
        opacity: 0.11,
        depthTest: false,
        depthWrite: false,
      }),
    );
    const snapPreviewOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.98,
        depthTest: false,
      }),
    );
    snapPreviewFill.renderOrder = 97;
    snapPreviewOutline.renderOrder = 98;
    snapPreview.add(snapPreviewFill, snapPreviewOutline);
    snapPreview.visible = false;
    scene.add(snapPreview);
    const connectionHighlightGeometry = new THREE.BoxGeometry(1, 1, 1);
    const connectionHighlightEdgeGeometry = new THREE.EdgesGeometry(connectionHighlightGeometry);
    const connectionHighlightMaterial = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.14,
      depthTest: false,
      depthWrite: false,
    });
    const connectionHighlightEdgeMaterial = new THREE.LineBasicMaterial({
      color: '#d97706',
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    const connectionHighlightMeshes = Array.from({ length: 8 }, () => {
      const group = new THREE.Group();
      const fill = new THREE.Mesh(connectionHighlightGeometry, connectionHighlightMaterial);
      const outline = new THREE.LineSegments(connectionHighlightEdgeGeometry, connectionHighlightEdgeMaterial);
      fill.renderOrder = 110;
      outline.renderOrder = 111;
      group.add(fill, outline);
      group.visible = false;
      scene.add(group);
      return group;
    });
    const flushAlignmentMeshes = Array.from({ length: 2 }, () => {
      const group = new THREE.Group();
      const fill = new THREE.Mesh(
        connectionHighlightGeometry,
        new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          transparent: true,
          opacity: 0.28,
          depthTest: false,
          depthWrite: false,
        }),
      );
      const outline = new THREE.LineSegments(
        connectionHighlightEdgeGeometry,
        new THREE.LineBasicMaterial({
          color: '#d97706',
          transparent: true,
          opacity: 1,
          depthTest: false,
        }),
      );
      fill.renderOrder = 112;
      outline.renderOrder = 113;
      group.add(fill, outline);
      group.visible = false;
      scene.add(group);
      return group;
    });
    const accessoryEditHighlightGeometry = new THREE.BoxGeometry(1, 1, 1);
    const accessoryEditHighlightMeshes = Array.from({ length: 32 }, () => {
      const mesh = new THREE.Mesh(
        accessoryEditHighlightGeometry,
        new THREE.MeshBasicMaterial({
          color: '#a855f7',
          transparent: true,
          opacity: 0.68,
          depthTest: false,
          depthWrite: false,
        }),
      );
      mesh.visible = false;
      mesh.renderOrder = 116;
      scene.add(mesh);
      return mesh;
    });
    const accessoryPlacementHighlightGeometry = new THREE.BoxGeometry(1, 1, 1);
    const accessoryPlacementHighlightMeshes = Array.from({ length: 64 }, () => {
      const mesh = new THREE.Mesh(
        accessoryPlacementHighlightGeometry,
        new THREE.MeshBasicMaterial({
          color: '#a855f7',
          transparent: true,
          opacity: 0.54,
          depthTest: false,
          depthWrite: false,
        }),
      );
      mesh.visible = false;
      mesh.renderOrder = 118;
      scene.add(mesh);
      return mesh;
    });
    const accessoryPlacementPreview = new THREE.Group();
    accessoryPlacementPreview.name = 'accessory-placement-preview';
    accessoryPlacementPreview.visible = false;
    scene.add(accessoryPlacementPreview);
    let transformWasDragging = false;
    let transformDragActive = false;
    let transformSnapLock: ProfileSnap | null = null;
    let transformSnapPointerPosition: THREE.Vector3 | null = null;
    let transformSnapSuppressed = false;
    let transformSnapRearmAt = 0;
    let snapVisualHideTimer: number | null = null;
    const onDraggingChanged = (event: { value: unknown }) => {
      orbit.enabled = !event.value;
      transformDragActive = Boolean(event.value);
      if (event.value) {
        transformWasDragging = true;
        transformSnapLock = null;
        transformSnapPointerPosition = null;
        transformSnapSuppressed = false;
        transformSnapRearmAt = 0;
      } else {
        transformSnapLock = null;
        transformSnapPointerPosition = null;
        transformSnapSuppressed = false;
        transformSnapRearmAt = 0;
      }
    };
    const getSnapTolerances = (position: THREE.Vector3) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const distance = Math.max(1, camera.position.distanceTo(position));
      const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * distance;
      const worldPerPixel = visibleHeight / Math.max(1, rect.height);
      return {
        // Keep the attraction radius usable when the whole assembly is framed,
        // while requiring the two candidate connection planes to remain close.
        // A practical release band and short re-arm delay prevent pointer
        // jitter from flashing the joint while still allowing an easy pull-away.
        maxDistance: THREE.MathUtils.clamp(worldPerPixel * 118, 1.35, 6.8),
        planeTolerance: THREE.MathUtils.clamp(worldPerPixel * 22, 0.1, 0.42),
        releaseDistance: THREE.MathUtils.clamp(worldPerPixel * 34, 0.24, 0.75),
      };
    };
    const getProfileSnapTolerances = (position: THREE.Vector3, item: DIYSceneItem) => {
      const screenTolerances = getSnapTolerances(position);
      const dimensions = profileDimensions(item);
      // JLCFA-style feel: stay continuous until the connection is already very
      // close, then settle into a narrow zero band that is easy to cross in
      // either direction and does not pull from far away.
      const crossSectionSize = Math.max(dimensions.width, dimensions.height);
      const maxDistance = Math.max(0.085, crossSectionSize * 0.72);
      return {
        maxDistance: Math.min(screenTolerances.maxDistance, maxDistance),
        planeTolerance: Math.min(screenTolerances.planeTolerance, Math.max(0.032, crossSectionSize * 0.2)),
        flushDistance: Math.min(screenTolerances.maxDistance, Math.max(0.065, crossSectionSize * 0.36)),
        releaseDistance: Math.min(screenTolerances.releaseDistance, Math.max(0.085, crossSectionSize * 0.55)),
      };
    };
    const showSnapVisual = (snap: ProfileSnap, _object: THREE.Group, _item: DIYSceneItem) => {
      if (snapVisualHideTimer !== null) {
        window.clearTimeout(snapVisualHideTimer);
        snapVisualHideTimer = null;
      }
      // Keep profile snapping as quiet as the JLCFA reference. The live signed
      // distance reaches 0.0 mm and the real contact patch appears on the two
      // touching faces; a large cyan ghost and detached target ring obscure
      // both the joint and the profile's exact position.
      snapGuide.visible = false;
      snapPreview.visible = false;
      flushAlignmentMeshes.forEach((mesh, index) => {
        const face = snap.flushFaces?.[index];
        if (!face) {
          mesh.visible = false;
          return;
        }
        mesh.position.copy(face.center);
        mesh.scale.copy(face.size);
        mesh.visible = true;
      });
      setSnapHint(null);
    };
    const hideSnapVisual = (delayMs = 0) => {
      if (snapVisualHideTimer !== null) window.clearTimeout(snapVisualHideTimer);
      const hide = () => {
        snapGuide.visible = false;
        snapPreview.visible = false;
        flushAlignmentMeshes.forEach((mesh) => { mesh.visible = false; });
        snapVisualHideTimer = null;
      };
      if (delayMs > 0) snapVisualHideTimer = window.setTimeout(hide, delayMs);
      else hide();
    };
    let profileRelationSignature = '';
    let lastProfileRelationUpdateAt = 0;
    let accessoryEditSignature = '';
    let lastAccessoryEditUpdateAt = 0;
    let accessoryPlacementSignature = '';
    let accessoryPlacementTemplateSignature = '';
    let lastAccessoryPlacementUpdateAt = 0;
    const projectRelationPoint = (point: THREE.Vector3) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const projected = point.clone().project(camera);
      if (projected.z < -1 || projected.z > 1) return null;
      return {
        x: ((projected.x + 1) / 2) * rect.width,
        y: ((1 - projected.y) / 2) * rect.height,
      };
    };
    const relationLineOffset = (axis: THREE.Vector3, amount: number) => {
      const cameraDirection = camera.getWorldDirection(new THREE.Vector3()).normalize();
      const offset = new THREE.Vector3().crossVectors(axis, cameraDirection);
      if (offset.lengthSq() < 1e-5) offset.copy(new THREE.Vector3(0, 1, 0).cross(axis));
      if (offset.lengthSq() < 1e-5) offset.set(0, 0, 1);
      return offset.normalize().multiplyScalar(amount);
    };
    const updateAccessoryEditVisuals = (force = false) => {
      const now = performance.now();
      if (!force && now - lastAccessoryEditUpdateAt < 48) return;
      lastAccessoryEditUpdateAt = now;
      const mode = accessoryEditModeRef.current;
      if (!mode) {
        accessoryEditHighlightMeshes.forEach((mesh) => { mesh.visible = false; });
        if (accessoryEditSignature) {
          accessoryEditSignature = '';
          setAccessoryEditOverlay([]);
        }
        return;
      }
      const source = itemsRef.current;
      const joints = autoConnectionJoints(source).slice(0, accessoryEditHighlightMeshes.length);
      const overlay = joints.flatMap((joint, index) => {
        const status = accessoryEditJointStatus(source, joint, mode);
        const mesh = accessoryEditHighlightMeshes[index];
        const material = mesh.material as THREE.MeshBasicMaterial;
        const color = status === 'installed' ? '#10b981' : status === 'replace' ? '#f97316' : '#a855f7';
        material.color.set(color);
        material.opacity = status === 'installed' ? 0.52 : 0.7;
        mesh.position.copy(joint.contact.point);
        mesh.scale.set(
          Math.max(0.16, joint.contact.size.x + 0.06),
          Math.max(0.16, joint.contact.size.y + 0.06),
          Math.max(0.16, joint.contact.size.z + 0.06),
        );
        mesh.visible = true;
        const point = projectRelationPoint(joint.contact.point);
        return point ? [{ key: joint.key, status, point }] : [];
      });
      accessoryEditHighlightMeshes.slice(joints.length).forEach((mesh) => { mesh.visible = false; });
      const nextSignature = JSON.stringify(overlay.map((entry) => [
        entry.key,
        entry.status,
        Math.round(entry.point.x),
        Math.round(entry.point.y),
      ]));
      if (nextSignature !== accessoryEditSignature) {
        accessoryEditSignature = nextSignature;
        setAccessoryEditOverlay(overlay);
      }
    };
    const updateAccessoryPlacementVisuals = (force = false) => {
      const now = performance.now();
      if (!force && now - lastAccessoryPlacementUpdateAt < 48) return;
      lastAccessoryPlacementUpdateAt = now;
      const template = accessoryPlacementTemplateRef.current;
      if (!template) {
        accessoryPlacementHighlightMeshes.forEach((mesh) => { mesh.visible = false; });
        accessoryPlacementPreview.visible = false;
        if (accessoryPlacementSignature) {
          accessoryPlacementSignature = '';
          setAccessoryPlacementOverlay([]);
        }
        return;
      }
      const candidates = availableAccessoryPlacementCandidates(template, itemsRef.current)
        .slice(0, accessoryPlacementHighlightMeshes.length);
      const moduleSize = Number((template.accessoryProfileSize || '2020').slice(0, 2)) / SCENE_SCALE;
      const overlay = candidates.flatMap((placement, index) => {
        const marker = accessoryPlacementHighlightMeshes[index];
        marker.position.copy(placement.position);
        marker.rotation.set(
          THREE.MathUtils.degToRad(placement.rotation[0]),
          THREE.MathUtils.degToRad(placement.rotation[1]),
          THREE.MathUtils.degToRad(placement.rotation[2]),
        );
        marker.scale.setScalar(THREE.MathUtils.clamp(moduleSize * 0.76, 0.14, 0.34));
        marker.visible = true;
        const point = projectRelationPoint(placement.position);
        return point ? [{ key: placement.key, point, placement }] : [];
      });
      accessoryPlacementHighlightMeshes.slice(candidates.length).forEach((mesh) => { mesh.visible = false; });
      const groupedKeys = new Set(groupAccessoryPlacementOverlays(overlay)
        .filter(group => group.candidates.length > 1)
        .flatMap(group => group.candidates.map(candidate => candidate.key)));
      candidates.forEach((candidate, index) => {
        accessoryPlacementHighlightMeshes[index].visible = !groupedKeys.has(candidate.key)
          || candidate.key === hoveredAccessoryPlacementKeyRef.current;
      });

      const templateSignature = [template.kind, template.accessoryProfileSize, template.width, template.height, template.thickness].join(':');
      if (templateSignature !== accessoryPlacementTemplateSignature) {
        accessoryPlacementPreview.children.slice().forEach((child) => {
          accessoryPlacementPreview.remove(child);
          disposeObject(child);
        });
        const previewObject = createAccessoryObject(template, false);
        previewObject.traverse((child) => {
          if (!(child instanceof THREE.Mesh) || child.userData.selectionProxy) return;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          const cloned = materials.map((material) => {
            const nextMaterial = material.clone();
            if ('color' in nextMaterial) (nextMaterial as THREE.MeshBasicMaterial).color.set('#22d3ee');
            nextMaterial.transparent = true;
            nextMaterial.opacity = 0.7;
            nextMaterial.depthTest = false;
            nextMaterial.depthWrite = false;
            return nextMaterial;
          });
          child.material = Array.isArray(child.material) ? cloned : cloned[0];
          child.renderOrder = 119;
        });
        accessoryPlacementPreview.add(previewObject);
        accessoryPlacementTemplateSignature = templateSignature;
      }
      const hovered = candidates.find((candidate) => candidate.key === hoveredAccessoryPlacementKeyRef.current);
      if (hovered) {
        accessoryPlacementPreview.position.copy(hovered.position);
        accessoryPlacementPreview.rotation.set(
          THREE.MathUtils.degToRad(hovered.rotation[0]),
          THREE.MathUtils.degToRad(hovered.rotation[1]),
          THREE.MathUtils.degToRad(hovered.rotation[2]),
        );
        accessoryPlacementPreview.visible = true;
      } else {
        accessoryPlacementPreview.visible = false;
      }
      const nextSignature = JSON.stringify(overlay.map((entry) => [
        entry.key,
        Math.round(entry.point.x),
        Math.round(entry.point.y),
      ]));
      if (nextSignature !== accessoryPlacementSignature) {
        accessoryPlacementSignature = nextSignature;
        setAccessoryPlacementOverlay(overlay);
      }
    };
    const updateProfileRelationVisuals = (force = false) => {
      const now = performance.now();
      if (!force && now - lastProfileRelationUpdateAt < 48) return;
      lastProfileRelationUpdateAt = now;
      const selectedObject = getTransformTarget();
      const selectedItemId = selectedObject?.userData.itemId as string | undefined;
      const selectedItem = selectedItemId
        ? itemsRef.current.find((entry) => entry.id === selectedItemId)
        : undefined;
      if (!selectedObject || selectedItem?.kind !== 'profile') {
        connectionHighlightMeshes.forEach((mesh) => { mesh.visible = false; });
        if (profileRelationSignature) {
          profileRelationSignature = '';
          setProfileRelationOverlay({ measurements: [], connections: [] });
        }
        return;
      }

      const selectedBox = profileBox(selectedItem, selectedObject);
      const measurementWorld: Array<{
        id: string;
        kind: ProfileMeasurementOverlay['kind'];
        label: string;
        start: THREE.Vector3;
        end: THREE.Vector3;
      }> = [];
      const relationOffset = relationLineOffset(selectedBox.axes[0], 0.95);
      measurementWorld.push({
        id: `${selectedItem.id}:length`,
        kind: 'length',
        label: `${operationLabelsRef.current.dimensionLength}: ${Math.round(selectedBox.halfSizes[0] * 2 * SCENE_SCALE)} mm`,
        start: selectedBox.center.clone().addScaledVector(selectedBox.axes[0], -selectedBox.halfSizes[0]).add(relationOffset),
        end: selectedBox.center.clone().addScaledVector(selectedBox.axes[0], selectedBox.halfSizes[0]).add(relationOffset),
      });

      const contacts: Array<{
        item: DIYSceneItem;
        box: ProfileBox;
        contact: ProfileContact;
      }> = [];
      const nearestGaps = new Map<number, { item: DIYSceneItem; gap: ProfileAxisGap }>();
      itemsRef.current.forEach((targetItem) => {
        if (targetItem.id === selectedItem.id || targetItem.kind !== 'profile') return;
        const targetObject = groupsRef.current.get(targetItem.id);
        if (!targetObject) return;
        const targetBox = profileBox(targetItem, targetObject);
        const contact = profileContact(selectedBox, targetBox);
        if (contact) contacts.push({ item: targetItem, box: targetBox, contact });
        const gap = profileAxisGap(selectedBox, targetBox);
        if (!gap) return;
        const current = nearestGaps.get(gap.axisIndex);
        if (!current || gap.distance < current.gap.distance) nearestGaps.set(gap.axisIndex, { item: targetItem, gap });
      });

      connectionHighlightMeshes.forEach((mesh, index) => {
        const relation = contacts[index];
        if (!relation) {
          mesh.visible = false;
          return;
        }
        mesh.position.copy(relation.contact.point);
        mesh.scale.set(
          Math.max(0.025, relation.contact.size.x + 0.012),
          Math.max(0.025, relation.contact.size.y + 0.012),
          Math.max(0.025, relation.contact.size.z + 0.012),
        );
        mesh.visible = true;
      });

      contacts.slice(0, 3).forEach(({ item: targetItem, box: targetBox }, contactIndex) => {
        const movingHalfAlongTarget = selectedBox.axes.reduce(
          (sum, axis, axisIndex) => sum + Math.abs(axis.dot(targetBox.axes[0])) * selectedBox.halfSizes[axisIndex],
          0,
        );
        const selectedCenterAlongTarget = selectedBox.center.clone().sub(targetBox.center).dot(targetBox.axes[0]);
        const negativeDistance = Math.max(0, targetBox.halfSizes[0] + selectedCenterAlongTarget - movingHalfAlongTarget);
        const positiveDistance = Math.max(0, targetBox.halfSizes[0] - selectedCenterAlongTarget - movingHalfAlongTarget);
        const offset = relationLineOffset(targetBox.axes[0], 0.22 + contactIndex * 0.1);
        if (negativeDistance > PROFILE_CONTACT_TOLERANCE) {
          measurementWorld.push({
            id: `${selectedItem.id}:${targetItem.id}:negative-clearance`,
            kind: 'clearance',
            label: `${Math.round(negativeDistance * SCENE_SCALE)} mm`,
            start: targetBox.center.clone().addScaledVector(targetBox.axes[0], -targetBox.halfSizes[0]).add(offset),
            end: targetBox.center.clone().addScaledVector(targetBox.axes[0], selectedCenterAlongTarget - movingHalfAlongTarget).add(offset),
          });
        }
        if (positiveDistance > PROFILE_CONTACT_TOLERANCE) {
          measurementWorld.push({
            id: `${selectedItem.id}:${targetItem.id}:positive-clearance`,
            kind: 'clearance',
            label: `${Math.round(positiveDistance * SCENE_SCALE)} mm`,
            start: targetBox.center.clone().addScaledVector(targetBox.axes[0], selectedCenterAlongTarget + movingHalfAlongTarget).add(offset),
            end: targetBox.center.clone().addScaledVector(targetBox.axes[0], targetBox.halfSizes[0]).add(offset),
          });
        }
      });

      [...nearestGaps.values()]
        .sort((first, second) => first.gap.distance - second.gap.distance)
        .slice(0, 3)
        .forEach(({ item: targetItem, gap }) => {
          measurementWorld.push({
            id: `${selectedItem.id}:${targetItem.id}:gap:${gap.axisIndex}`,
            kind: 'gap',
            label: `${Math.round(gap.distance * SCENE_SCALE)} mm`,
            start: gap.start,
            end: gap.end,
          });
        });

      const projectedMeasurements = measurementWorld.flatMap((measurement) => {
        const start = projectRelationPoint(measurement.start);
        const end = projectRelationPoint(measurement.end);
        return start && end ? [{ ...measurement, start, end }] : [];
      });
      const viewportRect = renderer.domElement.getBoundingClientRect();
      const occupiedLabels: Array<{ x: number; y: number }> = [];
      const measurements = projectedMeasurements.map((measurement, measurementIndex) => {
        let x = (measurement.start.x + measurement.end.x) / 2;
        let y = (measurement.start.y + measurement.end.y) / 2;
        if (measurement.kind === 'length') y -= 64;
        if (measurement.kind === 'gap') y += 14;
        let attempt = 0;
        while (occupiedLabels.some((occupied) => Math.abs(occupied.x - x) < 82 && Math.abs(occupied.y - y) < 28) && attempt < 6) {
          attempt += 1;
          const direction = attempt % 2 === 0 ? 1 : -1;
          y += direction * (18 + Math.ceil(attempt / 2) * 8);
          x += ((measurementIndex + attempt) % 2 === 0 ? 1 : -1) * 8;
        }
        x = THREE.MathUtils.clamp(x, 58, Math.max(58, viewportRect.width - 58));
        y = THREE.MathUtils.clamp(y, 20, Math.max(20, viewportRect.height - 20));
        occupiedLabels.push({ x, y });
        return { ...measurement, labelPoint: { x, y } };
      });
      const connections: ProfileRelationOverlay['connections'] = [];
      const nextOverlay = { measurements, connections };
      const nextSignature = JSON.stringify({
        measurements: measurements.map((measurement) => [
          measurement.id,
          measurement.label,
          Math.round(measurement.start.x),
          Math.round(measurement.start.y),
          Math.round(measurement.end.x),
          Math.round(measurement.end.y),
          Math.round(measurement.labelPoint.x),
          Math.round(measurement.labelPoint.y),
        ]),
        connections: connections.map((connection) => [
          connection.id,
          Math.round(connection.point.x),
          Math.round(connection.point.y),
        ]),
      });
      if (nextSignature !== profileRelationSignature) {
        profileRelationSignature = nextSignature;
        setProfileRelationOverlay(nextOverlay);
      }
    };
    const retainSnapLock = (
      lock: ProfileSnap | null,
      pointerPositionAtSnap: THREE.Vector3 | null,
      rawPosition: THREE.Vector3,
      releaseDistance: number,
      moving: THREE.Group,
      movingItem: DIYSceneItem,
      collisionItems: DIYSceneItem[] = itemsRef.current,
    ) => {
      if (!lock || !pointerPositionAtSnap || rawPosition.distanceTo(pointerPositionAtSnap) > releaseDistance) return null;
      if (profileCollides(moving, movingItem, lock.position, collisionItems, groupsRef.current)) return null;
      return lock;
    };
    const onObjectChange = () => {
      if (!transformDragActive) {
        hideSnapVisual();
        return;
      }
      const object = getTransformTarget();
      const itemId = object?.userData.itemId as string | undefined;
      const item = itemId ? itemsRef.current.find((entry) => entry.id === itemId) : undefined;
      if (!object || !item || item.kind !== 'profile') {
        hideSnapVisual();
        return;
      }
      const tolerances = getProfileSnapTolerances(object.position, item);
      const rawPosition = object.position.clone();
      const retainedLock = retainSnapLock(
        transformSnapLock,
        transformSnapPointerPosition,
        rawPosition,
        tolerances.releaseDistance,
        object,
        item,
      );
      if (transformSnapLock && !retainedLock) {
        transformSnapLock = null;
        transformSnapPointerPosition = null;
        transformSnapSuppressed = true;
        transformSnapRearmAt = Date.now() + 180;
      }
      if (transformSnapSuppressed && Date.now() >= transformSnapRearmAt) transformSnapSuppressed = false;
      const candidateSnap = transformSnapSuppressed
        ? null
        : findMagneticProfileSnap(
          object,
          item,
          itemsRef.current,
          groupsRef.current,
          tolerances.maxDistance,
          tolerances.planeTolerance,
          snapAlignmentRef.current,
        );
      const snap = retainedLock || candidateSnap;
      if (snap) {
        if (!retainedLock) transformSnapPointerPosition = rawPosition.clone();
        transformSnapLock = snap;
        object.position.copy(snap.position);
        syncProfileLengthHandles(lengthHandles, object, item);
        showSnapVisual(snap, object, item);
        return;
      }
      transformSnapLock = null;
      transformSnapPointerPosition = null;
      syncProfileLengthHandles(lengthHandles, object, item);
      hideSnapVisual(260);
      setSnapHint(null);
    };
    const onTransformMouseUp = () => {
      const object = getTransformTarget();
      const itemId = object?.userData.itemId as string | undefined;
      if (!object || !itemId) return;
      onTransformRef.current(
        itemId,
        scenePositionToMm(object.position),
        [
          Math.round(THREE.MathUtils.radToDeg(object.rotation.x)),
          Math.round(THREE.MathUtils.radToDeg(object.rotation.y)),
          Math.round(THREE.MathUtils.radToDeg(object.rotation.z)),
        ],
      );
      hideSnapVisual(650);
      window.clearTimeout(snapHintTimerRef.current);
      snapHintTimerRef.current = window.setTimeout(() => setSnapHint(null), 1000);
    };
    transform.addEventListener('dragging-changed', onDraggingChanged);
    transform.addEventListener('objectChange', onObjectChange);
    transform.addEventListener('mouseUp', onTransformMouseUp);

    // 1:1 architectural 175 cm (17.5 scene units) human scale reference figure
    const humanScaleGroup = new THREE.Group();
    humanScaleGroup.name = 'human-scale-reference';
    humanScaleGroup.visible = false;
    const silhouetteMat = new THREE.MeshBasicMaterial({
      color: '#bcc3bc',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const bodyMesh = new THREE.Mesh(humanScaleGeometry(), silhouetteMat);
    bodyMesh.raycast = () => {};
    humanScaleGroup.add(bodyMesh);
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 160;
    labelCanvas.height = 56;
    const labelCtx = labelCanvas.getContext('2d');
    if (labelCtx) {
      labelCtx.fillStyle = '#5c6963';
      labelCtx.font = 'bold 28px sans-serif';
      labelCtx.textAlign = 'center';
      labelCtx.textBaseline = 'middle';
      labelCtx.fillText('175 cm', 80, 28);
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.scale.set(2.8, 0.98, 1);
      labelSprite.position.set(0, -0.75, 0);
      labelSprite.raycast = () => {};
      humanScaleGroup.add(labelSprite);
    }
    scene.add(humanScaleGroup);
    const humanScale = createHumanScaleLayout(humanScaleGroup);
    humanScaleRef.current = humanScale;
    const placeHumanScale = () => humanScale.place(camera);
    orbit.addEventListener('change', placeHumanScale);

    const content = new THREE.Group();
    scene.add(content);

    // Continuous profile drawing uses a scene-level preview so it can follow
    // the pointer without becoming a selectable/BOM item before confirmation.
    const profileDrawPreview = new THREE.Group();
    profileDrawPreview.visible = false;
    profileDrawPreview.name = 'profile-draw-preview';
    profileDrawPreview.renderOrder = 125;
    scene.add(profileDrawPreview);
    const profileDrawPlane = new THREE.Plane();
    let profileDrawSignature = '';
    let profileDrawWasActive = false;
    let profileDrawAnchor: THREE.Vector3 | null = null;
    let profileDrawAxis = new THREE.Vector3(1, 0, 0);
    let profileDrawSignedLength = 0.4;
    let profileDrawLength = 0.4;
    let profileDrawAnchorPointer = new THREE.Vector2();
    let profileDrawPointerTravel = 0;
    let profileDrawCurrentRotation = new THREE.Euler();
    let profileDrawBlocked = false;
    let profileDrawStartSnap: ProfileDrawSnapPoint | null = null;
    let profileDrawPreviousMember: {
      anchor: THREE.Vector3;
      end: THREE.Vector3;
      axis: THREE.Vector3;
      quaternion: THREE.Quaternion;
    } | null = null;

    // Free-draw connection feedback is intentionally a small amber contact
    // patch, matching the ordinary profile-to-profile joint visualization.
    // It communicates the physical intersection without the old oversized
    // check-mark badge obscuring the member.
    const profileDrawContactMaterial = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.38,
      depthTest: false,
      depthWrite: false,
    });
    const profileDrawContactEdgeMaterial = new THREE.LineBasicMaterial({
      color: '#d97706',
      transparent: true,
      opacity: 0.98,
      depthTest: false,
    });
    const profileDrawContactGeometry = new THREE.BoxGeometry(1, 1, 1);
    const profileDrawContactEdgeGeometry = new THREE.EdgesGeometry(profileDrawContactGeometry);
    const profileDrawContactHighlights = Array.from({ length: 2 }, () => {
      const group = new THREE.Group();
      const fill = new THREE.Mesh(profileDrawContactGeometry, profileDrawContactMaterial);
      const outline = new THREE.LineSegments(profileDrawContactEdgeGeometry, profileDrawContactEdgeMaterial);
      fill.renderOrder = 126;
      outline.renderOrder = 127;
      group.add(fill, outline);
      group.visible = false;
      scene.add(group);
      return group;
    });

    const resetProfileDrawDraft = () => {
      profileDrawAnchor = null;
      profileDrawSignedLength = 0.4;
      profileDrawLength = 0.4;
      profileDrawPointerTravel = 0;
      profileDrawBlocked = false;
      profileDrawStartSnap = null;
      profileDrawPreviousMember = null;
      profileDrawContactHighlights.forEach((highlight) => { highlight.visible = false; });
      setProfileDrawOverlay(null);
    };

    const ensureProfileDrawPreview = () => {
      const template = profileDrawTemplateRef.current;
      if (!template || template.kind !== 'profile') {
        profileDrawPreview.visible = false;
        resetProfileDrawDraft();
        profileDrawSignature = '';
        return null;
      }
      const signature = [template.variantId, template.colorId, template.rotation.join(',')].join(':');
      if (signature !== profileDrawSignature) {
        profileDrawPreview.children.slice().forEach((child) => {
          profileDrawPreview.remove(child);
          disposeObject(child);
        });
        const previewItem: DIYSceneItem = {
          ...template,
          id: 'profile-draw-preview',
          length: 40,
          holes: [],
          tappingLeft: false,
          tappingRight: false,
          lockedPosition: false,
          attachedProfileIds: undefined,
          attachmentKey: undefined,
        };
        const object = createProfileObject(previewItem, true, false, false, 1, false);
        object.traverse((child) => {
          child.userData.profileDrawPreview = true;
          if (child instanceof THREE.Mesh) {
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            materials.forEach((material) => {
              material.transparent = true;
              material.opacity = Math.min(material.opacity, 0.76);
              material.depthWrite = false;
            });
            child.renderOrder = 125;
          }
        });
        profileDrawPreview.add(object);
        profileDrawPreview.rotation.set(
          THREE.MathUtils.degToRad(template.rotation[0]),
          THREE.MathUtils.degToRad(template.rotation[1]),
          THREE.MathUtils.degToRad(template.rotation[2]),
        );
        profileDrawCurrentRotation.copy(profileDrawPreview.rotation);
        profileDrawAxis.set(1, 0, 0).applyEuler(profileDrawPreview.rotation).normalize();
        profileDrawSignature = signature;
      }
      profileDrawPreview.visible = true;
      return profileDrawPreview.children[0] as THREE.Group | undefined;
    };

    const setProfileDrawPreviewLength = (length: number) => {
      const object = ensureProfileDrawPreview();
      if (!object) return;
      profileDrawLength = THREE.MathUtils.clamp(length, 0.21, 30);
      object.scale.set(profileDrawLength / 0.4, 1, 1);
    };

    const pointer = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const hoverColumn = createLightColumnMarker(scene, SCENE_SCALE, false);
    hoverColumnRef.current = hoverColumn;
    raycaster.params.Line.threshold = 0.025;
    const resizePlane = new THREE.Plane();
    const movePlane = new THREE.Plane();
    type LengthResizeState = {
      item: DIYSceneItem;
      object: THREE.Group;
      pointerId: number;
      side: -1 | 1;
      startPoint: THREE.Vector3;
      startLength: number;
      axis: THREE.Vector3;
      fixedEnd: THREE.Vector3;
      validLength: number;
      validPosition: THREE.Vector3;
      validPositionMm: Vec3;
      dragValue: ResizeDragValue;
      contacts: ResizeContact[];
      acquireMm: number;
    };
    let lengthResizeState: LengthResizeState | null = null;
    type FreeMoveState = {
      item: DIYSceneItem;
      // Single selection moves the item group itself; a multi-selection move
      // drives the scene-level centre anchor and copies its delta onto every
      // member of `moveTargets`.
      object: THREE.Object3D;
      moveTargets?: Array<{ item: DIYSceneItem; object: THREE.Group; startPosition: THREE.Vector3 }>;
      pointerId: number;
      startPoint: THREE.Vector3;
      startPosition: THREE.Vector3;
      dragOriginPosition: THREE.Vector3;
      validPosition: THREE.Vector3;
      moved: boolean;
      axis: THREE.Vector3;
      startRotation: THREE.Quaternion;
      accessoryPlacement?: AccessoryPlacement | null;
      snapLock?: ProfileSnap | null;
      snapPointerPosition?: THREE.Vector3 | null;
      snapSuppressed?: boolean;
      snapRearmAt?: number;
      sourceAttachmentKey?: string;
      duplicateOnCommit: boolean;
    };
    let freeMoveState: FreeMoveState | null = null;
    let marqueeState: { pointerId: number; startX: number; startY: number; currentX: number; currentY: number } | null = null;
    let pointerStart: {
      x: number; y: number; button: number;
      doorId?: string; doorHandle?: boolean; pointerId?: number; moved?: boolean;
    } | null = null;
    let rightPointerMoved = false;
    const setPointerRay = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
    };
    const profileDrawPointerPoint = (clientX: number, clientY: number) => {
      setPointerRay(clientX, clientY);
      const templatePosition = profileDrawTemplateRef.current?.position || [0, 0, 0];
      if (!profileDrawAnchor) {
        // Empty-space drawing starts on one stable XZ construction plane.
        // The previous camera-facing plane looked flat but silently introduced
        // depth/height offsets, making four members miss one another at closure.
        profileDrawPlane.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, templatePosition[1] / SCENE_SCALE, 0),
        );
        const groundPoint = raycaster.ray.intersectPlane(profileDrawPlane, new THREE.Vector3());
        if (groundPoint) return groundPoint;
      }
      const cameraDirection = camera.getWorldDirection(new THREE.Vector3()).normalize();
      const planePoint = profileDrawAnchor || new THREE.Vector3(
        templatePosition[0],
        templatePosition[1],
        templatePosition[2],
      ).multiplyScalar(1 / SCENE_SCALE);
      profileDrawPlane.setFromNormalAndCoplanarPoint(cameraDirection, planePoint);
      return raycaster.ray.intersectPlane(profileDrawPlane, new THREE.Vector3());
    };
    const getItemIdFromObject = (object: THREE.Object3D | null) => {
      let current = object;
      while (current && !current.userData.itemId) current = current.parent;
      return (current?.userData.itemId as string) || null;
    };
    const getContentHit = (clientX: number, clientY: number) => {
      setPointerRay(clientX, clientY);
      const hits = raycaster.intersectObjects(content.children, true);
      return hits.find((hit) => (
        !hit.object.userData.selectionProxy
        && !hit.object.userData.selectionDecoration
        && !hit.object.userData.tappingDecoration
        && !hit.object.userData.holeDecoration
      ))
        || hits.find((hit) => (
          !hit.object.userData.selectionDecoration
          && !hit.object.userData.tappingDecoration
          && !hit.object.userData.holeDecoration
        ))
        || null;
    };
    type ProfileDrawSnapPoint = {
      point: THREE.Vector3;
      size: THREE.Vector3;
      quaternion: THREE.Quaternion;
      normal?: THREE.Vector3;
      targetAxis?: THREE.Vector3;
      targetEndDirection?: THREE.Vector3;
      sideButtAtEnd?: boolean;
      targetProfileId?: string;
      endFace?: boolean;
    };
    const showProfileDrawContact = (index: number, snap: ProfileDrawSnapPoint | null) => {
      const highlight = profileDrawContactHighlights[index];
      if (!snap) {
        highlight.visible = false;
        return;
      }
      highlight.position.copy(snap.point);
      highlight.quaternion.copy(snap.quaternion);
      highlight.scale.copy(snap.size);
      highlight.visible = true;
    };
    const getProfileDrawSnapPoint = (clientX: number, clientY: number): ProfileDrawSnapPoint | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      // A structural endpoint has more than one useful 90-degree start. The
      // centre seats the next profile across the top/end face; the four edge
      // points butt it against one of the side faces while keeping both outer
      // ends flush. Treat them as separate screen-space magnets instead of
      // letting one large centre target steal every near-end pointer gesture.
      const endpointSnap = itemsRef.current
        .filter((entry) => entry.kind === 'profile')
        .flatMap((entry) => {
          const object = groupsRef.current.get(entry.id);
          if (!object) return [];
          const dimensions = profileDimensions(entry);
          const targetAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(object.quaternion).normalize();
          return [-1, 1].flatMap((side) => {
            const endDirection = targetAxis.clone().multiplyScalar(side);
            const endLocalX = side * dimensions.length / 2;
            const localCandidates = [
              {
                localPoint: new THREE.Vector3(endLocalX, 0, 0),
                localNormal: new THREE.Vector3(side, 0, 0),
                sideButtAtEnd: false,
                size: new THREE.Vector3(
                  0.055,
                  Math.max(0.09, dimensions.height * 0.72),
                  Math.max(0.09, dimensions.width * 0.72),
                ),
              },
              {
                localPoint: new THREE.Vector3(endLocalX, dimensions.height / 2, 0),
                localNormal: new THREE.Vector3(0, 1, 0),
                sideButtAtEnd: true,
                size: new THREE.Vector3(0.07, 0.045, Math.max(0.09, dimensions.width * 0.62)),
              },
              {
                localPoint: new THREE.Vector3(endLocalX, -dimensions.height / 2, 0),
                localNormal: new THREE.Vector3(0, -1, 0),
                sideButtAtEnd: true,
                size: new THREE.Vector3(0.07, 0.045, Math.max(0.09, dimensions.width * 0.62)),
              },
              {
                localPoint: new THREE.Vector3(endLocalX, 0, dimensions.width / 2),
                localNormal: new THREE.Vector3(0, 0, 1),
                sideButtAtEnd: true,
                size: new THREE.Vector3(0.07, Math.max(0.09, dimensions.height * 0.62), 0.045),
              },
              {
                localPoint: new THREE.Vector3(endLocalX, 0, -dimensions.width / 2),
                localNormal: new THREE.Vector3(0, 0, -1),
                sideButtAtEnd: true,
                size: new THREE.Vector3(0.07, Math.max(0.09, dimensions.height * 0.62), 0.045),
              },
            ];
            return localCandidates.map((candidate) => {
              const point = object.localToWorld(candidate.localPoint.clone());
              const projected = point.clone().project(camera);
              const screenX = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
              const screenY = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;
              return {
                snap: {
                  point,
                  size: candidate.size,
                  quaternion: object.quaternion.clone(),
                  normal: candidate.localNormal.applyQuaternion(object.quaternion).normalize(),
                  targetAxis: targetAxis.clone(),
                  targetEndDirection: endDirection.clone(),
                  sideButtAtEnd: candidate.sideButtAtEnd,
                  targetProfileId: entry.id,
                  endFace: !candidate.sideButtAtEnd,
                },
                distance: Math.hypot(clientX - screenX, clientY - screenY),
                visible: projected.z >= -1 && projected.z <= 1,
              };
            });
          });
        })
        .filter((entry) => entry.visible && entry.distance <= 30)
        .sort((first, second) => first.distance - second.distance)[0]?.snap;
      if (endpointSnap) return endpointSnap;
      const teePortSnap = itemsRef.current
        .filter((entry) => entry.kind === 'tee_connector')
        .flatMap((entry) => {
          const object = groupsRef.current.get(entry.id);
          if (!object) return [];
          const tee = teeConnectorWorldPorts({ ...entry, position: scenePositionToMm(object.position) });
          return tee.ports.map(({ normal, faceCenter }) => {
            const projected = faceCenter.clone().project(camera);
            const screenX = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
            const screenY = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;
            const patchSize = new THREE.Vector3(
              Math.abs(normal.x) > 0.5 ? 0.045 : Math.max(0.09, tee.moduleSize * 0.78),
              Math.abs(normal.y) > 0.5 ? 0.045 : Math.max(0.09, tee.moduleSize * 0.78),
              Math.abs(normal.z) > 0.5 ? 0.045 : Math.max(0.09, tee.moduleSize * 0.78),
            );
            return {
              snap: {
                point: faceCenter,
                size: patchSize,
                quaternion: new THREE.Quaternion(),
                normal: normal.clone(),
                sideButtAtEnd: true,
                endFace: false,
              } satisfies ProfileDrawSnapPoint,
              distance: Math.hypot(clientX - screenX, clientY - screenY),
              visible: projected.z >= -1 && projected.z <= 1,
            };
          });
        })
        .filter((entry) => entry.visible && entry.distance <= 28)
        .sort((first, second) => first.distance - second.distance)[0]?.snap;
      if (teePortSnap) return teePortSnap;
      const hit = getContentHit(clientX, clientY);
      const itemId = hit ? getItemIdFromObject(hit.object) : null;
      const item = itemId ? itemsRef.current.find((entry) => entry.id === itemId) : undefined;
      const object = itemId ? groupsRef.current.get(itemId) : undefined;
      if (!hit || item?.kind !== 'profile' || !object) return null;

      const dimensions = profileDimensions(item);
      const localHit = object.worldToLocal(hit.point.clone());
      const crossSection = Math.max(dimensions.width, dimensions.height);
      const targetAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(object.quaternion).normalize();
      let localPoint = localHit.clone();
      let localSize = new THREE.Vector3(0.055, Math.max(0.09, dimensions.height * 0.72), Math.max(0.09, dimensions.width * 0.72));

      // End faces take precedence near either end. Elsewhere keep the clicked
      // longitudinal station and settle onto the nearest physical side face.
      const endDistance = Math.abs(Math.abs(localHit.x) - dimensions.length / 2);
      const yDistance = Math.abs(Math.abs(localHit.y) - dimensions.height / 2);
      const zDistance = Math.abs(Math.abs(localHit.z) - dimensions.width / 2);
      const isEndFace = endDistance <= Math.min(yDistance, zDistance) + crossSection * 0.18;
      const sideNearEnd = !isEndFace && endDistance <= crossSection * 1.35;
      const targetEndSide = localHit.x < 0 ? -1 : 1;
      if (isEndFace) {
        localPoint.set(localHit.x < 0 ? -dimensions.length / 2 : dimensions.length / 2, 0, 0);
      } else if (yDistance <= zDistance) {
        localPoint.set(
          sideNearEnd
            ? targetEndSide * dimensions.length / 2
            : THREE.MathUtils.clamp(localHit.x, -dimensions.length / 2, dimensions.length / 2),
          localHit.y < 0 ? -dimensions.height / 2 : dimensions.height / 2,
          0,
        );
        localSize = new THREE.Vector3(Math.max(0.09, Math.min(crossSection, 0.24)), 0.045, Math.max(0.09, dimensions.width * 0.72));
      } else {
        localPoint.set(
          sideNearEnd
            ? targetEndSide * dimensions.length / 2
            : THREE.MathUtils.clamp(localHit.x, -dimensions.length / 2, dimensions.length / 2),
          0,
          localHit.z < 0 ? -dimensions.width / 2 : dimensions.width / 2,
        );
        localSize = new THREE.Vector3(Math.max(0.09, Math.min(crossSection, 0.24)), Math.max(0.09, dimensions.height * 0.72), 0.045);
      }
      let point = object.localToWorld(localPoint.clone());

      // If the click is close to an already established joint, snap to that
      // exact shared contact instead of an arbitrary point on either profile.
      const box = profileBox(item, object);
      let nearestJoint: ProfileContact | null = null;
      let nearestJointDistance = Infinity;
      itemsRef.current.forEach((otherItem) => {
        if (otherItem.id === item.id || otherItem.kind !== 'profile') return;
        const otherObject = groupsRef.current.get(otherItem.id);
        if (!otherObject) return;
        const contact = profileContact(box, profileBox(otherItem, otherObject));
        if (!contact) return;
        const distance = contact.point.distanceTo(hit.point);
        if (distance < nearestJointDistance && distance <= crossSection * 1.2) {
          nearestJointDistance = distance;
          nearestJoint = contact;
        }
      });
      if (nearestJoint) {
        point = nearestJoint.point.clone();
        localSize = nearestJoint.size.clone().max(new THREE.Vector3(0.045, 0.045, 0.045));
        return { point, size: localSize, quaternion: new THREE.Quaternion() };
      }
      const localNormal = isEndFace
        ? new THREE.Vector3(localHit.x < 0 ? -1 : 1, 0, 0)
        : yDistance <= zDistance
          ? new THREE.Vector3(0, localHit.y < 0 ? -1 : 1, 0)
          : new THREE.Vector3(0, 0, localHit.z < 0 ? -1 : 1);
      return {
        point,
        size: localSize,
        quaternion: object.quaternion.clone(),
        normal: localNormal.applyQuaternion(object.quaternion).normalize(),
        targetAxis,
        targetEndDirection: sideNearEnd ? targetAxis.clone().multiplyScalar(targetEndSide) : undefined,
        sideButtAtEnd: sideNearEnd,
        targetProfileId: item.id,
        endFace: isEndFace,
      };
    };
    const getProfileDrawContinuationSnap = (clientX: number, clientY: number): ProfileDrawSnapPoint | null => {
      if (!profileDrawPreviousMember) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      const projected = profileDrawPreviousMember.end.clone().project(camera);
      if (projected.z < -1 || projected.z > 1) return null;
      const screenX = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
      const screenY = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;
      if (Math.hypot(clientX - screenX, clientY - screenY) > 28) return null;
      return {
        point: profileDrawPreviousMember.end.clone(),
        size: new THREE.Vector3(0.08, 0.08, 0.08),
        quaternion: profileDrawPreviousMember.quaternion.clone(),
        normal: profileDrawPreviousMember.axis.clone(),
        targetAxis: profileDrawPreviousMember.axis.clone(),
        targetEndDirection: profileDrawPreviousMember.axis.clone(),
        };
    };
    const profileDrawQuaternionForAxis = (axis: THREE.Vector3) => {
      const template = profileDrawTemplateRef.current;
      if (!template || template.kind !== 'profile') return new THREE.Quaternion();
      const baseQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        THREE.MathUtils.degToRad(template.rotation[0]),
        THREE.MathUtils.degToRad(template.rotation[1]),
        THREE.MathUtils.degToRad(template.rotation[2]),
      ));
      const baseAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(baseQuaternion).normalize();
      return new THREE.Quaternion().setFromUnitVectors(baseAxis, axis).multiply(baseQuaternion);
    };
    const profileDrawPreviewAxisForSnap = (snap: ProfileDrawSnapPoint) => {
      const worldAxes = [
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
      ];
      if (snap.sideButtAtEnd && snap.normal) {
        const normal = snap.normal.clone().normalize();
        const closestAxis = worldAxes
          .map((axis) => ({ axis, alignment: axis.dot(normal) }))
          .sort((first, second) => Math.abs(second.alignment) - Math.abs(first.alignment))[0];
        return closestAxis.axis.clone().multiplyScalar(closestAxis.alignment < 0 ? -1 : 1);
      }

      // The centre of an existing end face starts a new perpendicular member,
      // never a parallel continuation. Pick the perpendicular world axis that
      // is clearest in the current camera so the 40mm ghost communicates the
      // same 90-degree joint that the following click will actually create.
      const targetAxis = snap.targetAxis?.clone().normalize();
      const candidates = targetAxis
        ? worldAxes.filter((axis) => Math.abs(axis.dot(targetAxis)) < 0.15)
        : worldAxes;
      const projectedOrigin = snap.point.clone().project(camera);
      return (candidates.length ? candidates : worldAxes)
        .map((axis) => {
          const projectedEnd = snap.point.clone().add(axis).project(camera);
          const screenLength = Math.hypot(
            projectedEnd.x - projectedOrigin.x,
            projectedEnd.y - projectedOrigin.y,
          );
          return { axis, screenLength };
        })
        .sort((first, second) => second.screenLength - first.screenLength)[0].axis.clone();
    };
    const profileDrawEffectiveAnchor = (
      axis: THREE.Vector3,
      quaternion = profileDrawQuaternionForAxis(axis),
      anchor: THREE.Vector3 | null = profileDrawAnchor,
      startSnap: ProfileDrawSnapPoint | null = profileDrawStartSnap,
    ) => {
      if (!anchor) return null;
      const normal = startSnap?.normal;
      if (!normal) return anchor.clone();
      const template = profileDrawTemplateRef.current;
      if (!template || template.kind !== 'profile') return anchor.clone();
      const dimensions = profileDimensions(template);
      const localY = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize();
      const localZ = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize();
      const effectiveAnchor = anchor.clone();
      // A centre end-face hotspot carries the next member across the target
      // face, so offset its centreline by half of the new cross-section. A
      // side hotspot instead uses the side face itself as the new member's
      // butt end and therefore needs no offset along that same normal.
      if (Math.abs(normal.dot(axis)) <= 0.92) {
        const crossHalfExtent = Math.abs(localY.dot(normal)) * dimensions.height / 2
          + Math.abs(localZ.dot(normal)) * dimensions.width / 2;
        effectiveAnchor.addScaledVector(normal, crossHalfExtent + 0.001);
      }
      if (startSnap?.sideButtAtEnd && startSnap.targetEndDirection) {
        // The side hotspot represents a perpendicular member whose end is
        // flush with the selected target end. Move its centreline back by its
        // own half-section along the target length; otherwise its body extends
        // past the corner even though the clicked side face is correct.
        const endDirection = startSnap.targetEndDirection;
        const endHalfExtent = Math.abs(localY.dot(endDirection)) * dimensions.height / 2
          + Math.abs(localZ.dot(endDirection)) * dimensions.width / 2;
        effectiveAnchor.addScaledVector(endDirection, -endHalfExtent);
      }
      return effectiveAnchor;
    };
    const profileDrawCandidateCollides = (
      axis: THREE.Vector3,
      signedLength: number,
      quaternion = profileDrawQuaternionForAxis(axis),
    ) => {
      const template = profileDrawTemplateRef.current;
      if (!profileDrawAnchor || !template || template.kind !== 'profile') return false;
      const direction = signedLength < 0 ? -1 : 1;
      const length = THREE.MathUtils.clamp(Math.abs(signedLength), 0.21, 30);
      const effectiveAnchor = profileDrawEffectiveAnchor(axis, quaternion) || profileDrawAnchor;
      const center = effectiveAnchor.clone().addScaledVector(axis, direction * length / 2);
      const rotation = new THREE.Euler().setFromQuaternion(quaternion, 'XYZ');
      const candidate: DIYSceneItem = {
        ...template,
        id: 'profile-draw-candidate',
        position: [center.x * SCENE_SCALE, center.y * SCENE_SCALE, center.z * SCENE_SCALE],
        rotation: [
          THREE.MathUtils.radToDeg(rotation.x),
          THREE.MathUtils.radToDeg(rotation.y),
          THREE.MathUtils.radToDeg(rotation.z),
        ],
        length: length * SCENE_SCALE,
      };
      return profileItemCollides(candidate, itemsRef.current);
    };
    const setProfileDrawPreviewBlocked = (blocked: boolean) => {
      profileDrawBlocked = blocked;
      profileDrawPreview.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
          if (!(material instanceof THREE.MeshStandardMaterial)) return;
          material.emissive.set(blocked ? '#ef4444' : '#000000');
          material.emissiveIntensity = blocked ? 0.72 : 0;
        });
      });
    };
    const setProfileDrawAxisFromPointer = (clientX: number, clientY: number) => {
      if (!profileDrawAnchor) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const pointerDelta = new THREE.Vector2(
        clientX - profileDrawAnchorPointer.x,
        clientY - profileDrawAnchorPointer.y,
      );
      profileDrawPointerTravel = pointerDelta.length();
      if (profileDrawPointerTravel < 5) return;

      const anchorNdc = profileDrawAnchor.clone().project(camera);
      const anchorScreen = new THREE.Vector2(
        (anchorNdc.x * 0.5 + 0.5) * rect.width,
        (-anchorNdc.y * 0.5 + 0.5) * rect.height,
      );
      const candidates = [
        { name: 'X' as const, axis: new THREE.Vector3(1, 0, 0) },
        { name: 'Y' as const, axis: new THREE.Vector3(0, 1, 0) },
        { name: 'Z' as const, axis: new THREE.Vector3(0, 0, 1) },
      ].map((candidate) => {
        const projected = profileDrawAnchor!.clone().add(candidate.axis).project(camera);
        const screenVector = new THREE.Vector2(
          (projected.x * 0.5 + 0.5) * rect.width - anchorScreen.x,
          (-projected.y * 0.5 + 0.5) * rect.height - anchorScreen.y,
        );
        const pixelsPerWorld = screenVector.length();
        const direction = pixelsPerWorld > 0.001 ? screenVector.clone().divideScalar(pixelsPerWorld) : new THREE.Vector2();
        const projectedDistance = pointerDelta.dot(direction);
        const signedLength = THREE.MathUtils.clamp(
          projectedDistance / Math.max(0.001, pixelsPerWorld),
          -30,
          30,
        );
        const quaternion = profileDrawQuaternionForAxis(candidate.axis);
        const targetAxis = profileDrawStartSnap?.targetAxis;
        const perpendicularToTarget = Boolean(targetAxis && Math.abs(candidate.axis.dot(targetAxis)) < 0.15);
        const sideNormal = profileDrawStartSnap?.sideButtAtEnd ? profileDrawStartSnap.normal : undefined;
        // At a side-edge hotspot, follow the selected side normal so the new
        // profile butts into that face. At the centre end-face hotspot, retain
        // the broader 90-degree preference and let pointer direction choose
        // between the two perpendicular world axes.
        const preferredBySnap = sideNormal
          ? Math.abs(candidate.axis.dot(sideNormal)) > 0.92
          : perpendicularToTarget;
        return {
          ...candidate,
          pixelsPerWorld,
          projectedDistance,
          signedLength,
          quaternion,
          perpendicularToTarget,
          preferredBySnap,
          collides: profileDrawCandidateCollides(candidate.axis, signedLength, quaternion),
          score: pixelsPerWorld < 2 ? -1 : Math.abs(projectedDistance) / Math.max(1, profileDrawPointerTravel),
        };
      }).sort((first, second) => (
        // A snapped structural start is always previewed as its physically
        // intended 90-degree joint. Do not let a parallel direction win merely
        // because its temporary collision score happens to be lower.
        Number(second.preferredBySnap) - Number(first.preferredBySnap)
        || Number(first.collides) - Number(second.collides)
        || second.score - first.score
      ));
      const preferredCandidates = profileDrawStartSnap
        ? candidates.filter((candidate) => candidate.preferredBySnap)
        : candidates;
      const best = preferredCandidates.find((candidate) => !candidate.collides)
        || preferredCandidates[0]
        || candidates.find((candidate) => !candidate.collides)
        || candidates[0];
      if (!best || best.score < 0) return;
      profileDrawAxis.copy(best.axis);
      profileDrawSignedLength = best.signedLength;
      profileDrawPreview.quaternion.copy(best.quaternion);
      profileDrawCurrentRotation.setFromQuaternion(profileDrawPreview.quaternion, 'XYZ');
    };
    const updateProfileDrawPreview = (clientX: number, clientY: number) => {
      const template = profileDrawTemplateRef.current;
      if (!template || template.kind !== 'profile') return;
      const point = profileDrawPointerPoint(clientX, clientY);
      if (!point) return;
      const rect = renderer.domElement.getBoundingClientRect();
      let snapped = false;
      if (!profileDrawAnchor) {
        const startSnap = getProfileDrawContinuationSnap(clientX, clientY) || getProfileDrawSnapPoint(clientX, clientY);
        const contentHit = getContentHit(clientX, clientY);
        const hitItemId = contentHit ? getItemIdFromObject(contentHit.object) : null;
        const hitItem = hitItemId ? itemsRef.current.find((entry) => entry.id === hitItemId) : undefined;
        // A board/accessory under the pointer must not masquerade as a valid
        // profile connection. Keep the sample near the cursor until the user
        // reaches a real profile or moves back to empty drawing space.
        const blockedByNonProfile = Boolean(contentHit && hitItem?.kind !== 'profile' && !(startSnap && hitItem?.kind === 'tee_connector'));
        snapped = Boolean(startSnap);
        showProfileDrawContact(0, startSnap);
        showProfileDrawContact(1, null);
        setProfileDrawPreviewLength(0.4);
        if (startSnap) {
          const previewAxis = profileDrawPreviewAxisForSnap(startSnap);
          const previewQuaternion = profileDrawQuaternionForAxis(previewAxis);
          const effectiveAnchor = profileDrawEffectiveAnchor(
            previewAxis,
            previewQuaternion,
            startSnap.point,
            startSnap,
          ) || startSnap.point;
          profileDrawAxis.copy(previewAxis);
          profileDrawPreview.quaternion.copy(previewQuaternion);
          profileDrawCurrentRotation.setFromQuaternion(previewQuaternion, 'XYZ');
          profileDrawPreview.position.copy(effectiveAnchor).addScaledVector(previewAxis, 0.2);
        } else {
          profileDrawPreview.position.copy(point).addScaledVector(profileDrawAxis, 0.2);
        }
        profileDrawPreview.visible = !blockedByNonProfile;
        setProfileDrawPreviewBlocked(false);
      } else {
        setProfileDrawAxisFromPointer(clientX, clientY);
        const endSnap = getProfileDrawSnapPoint(clientX, clientY);
        if (endSnap) {
          const direction = profileDrawSignedLength < 0 ? -1 : 1;
          const effectiveAnchor = profileDrawEffectiveAnchor(
            profileDrawAxis,
            profileDrawPreview.quaternion,
          ) || profileDrawAnchor;
          const targetPoint = endSnap.point.clone();
          // Closing a frame on another profile's endpoint is not a
          // centerline-to-centerline operation. Stop the new member at the
          // target's nearest side face so the two solids touch without sharing
          // the target's half cross-section (normally 10mm for 2020).
          if (endSnap.endFace && endSnap.targetProfileId && endSnap.normal
            && Math.abs(endSnap.normal.dot(profileDrawAxis)) < 0.92) {
            const targetProfile = itemsRef.current.find((entry) => (
              entry.id === endSnap.targetProfileId && entry.kind === 'profile'
            ));
            if (targetProfile) {
              const targetExtent = projectedBoxExtent(profileBoxFromItem(targetProfile), profileDrawAxis);
              targetPoint.addScaledVector(profileDrawAxis, -direction * (targetExtent + 0.001));
            }
          }
          const fromAnchor = targetPoint.sub(effectiveAnchor);
          const projected = fromAnchor.dot(profileDrawAxis);
          const perpendicular = fromAnchor.clone().addScaledVector(profileDrawAxis, -projected).length();
          const templateDimensions = profileDimensions(template);
          if (Math.abs(projected) >= 0.21 && perpendicular <= Math.max(templateDimensions.width, templateDimensions.height) * 0.8) {
            profileDrawSignedLength = THREE.MathUtils.clamp(projected, -30, 30);
            snapped = true;
            showProfileDrawContact(1, endSnap);
          } else {
            showProfileDrawContact(1, null);
          }
        } else {
          showProfileDrawContact(1, null);
        }
        const direction = profileDrawSignedLength < 0 ? -1 : 1;
        const length = THREE.MathUtils.clamp(Math.abs(profileDrawSignedLength), 0.21, 30);
        setProfileDrawPreviewLength(length);
        const effectiveAnchor = profileDrawEffectiveAnchor(profileDrawAxis, profileDrawPreview.quaternion) || profileDrawAnchor;
        profileDrawPreview.position.copy(effectiveAnchor).addScaledVector(profileDrawAxis, direction * length / 2);
        setProfileDrawPreviewBlocked(profileDrawCandidateCollides(profileDrawAxis, profileDrawSignedLength));
      }
      const axisName = Math.abs(profileDrawAxis.x) > 0.5 ? 'X' : Math.abs(profileDrawAxis.y) > 0.5 ? 'Y' : 'Z';
      setProfileDrawOverlay({
        x: THREE.MathUtils.clamp(clientX - rect.left + 62, 76, Math.max(76, rect.width - 76)),
        y: THREE.MathUtils.clamp(clientY - rect.top - 54, 28, Math.max(28, rect.height - 36)),
        length: Math.round((profileDrawAnchor ? profileDrawLength : 0.4) * SCENE_SCALE),
        extending: Boolean(profileDrawAnchor),
        axis: profileDrawAnchor ? axisName : undefined,
        snapped,
        invalid: profileDrawBlocked,
      });
      renderer.domElement.style.cursor = 'crosshair';
    };
    const getHitItemId = (clientX: number, clientY: number) => {
      const hit = getContentHit(clientX, clientY);
      return hit ? getItemIdFromObject(hit.object) : null;
    };
    const rayHitsDifferentItem = (clientX: number, clientY: number, currentItemId?: string) => {
      const hitItemId = getHitItemId(clientX, clientY);
      return Boolean(hitItemId && hitItemId !== currentItemId);
    };
    const getOperationEditorPosition = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      const placeRight = localX < rect.width * 0.62;
      const placeBelow = localY < rect.height * 0.42;
      return {
        x: THREE.MathUtils.clamp(localX + (placeRight ? 190 : -190), 125, Math.max(125, rect.width - 125)),
        y: THREE.MathUtils.clamp(localY + (placeBelow ? 96 : -136), 20, Math.max(20, rect.height - 92)),
      };
    };
    const getMoveEditorEdgePosition = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      // Once the axis gesture ends, park the compact exact-value editor at
      // the opposite viewport edge. It remains close enough to reach without
      // covering the profile and its contact/measurement information.
      return {
        x: localX < rect.width / 2 ? Math.max(98, rect.width - 98) : 98,
        y: THREE.MathUtils.clamp(localY, 46, Math.max(46, rect.height - 46)),
      };
    };
    const getAxisRelationMm = (
      item: DIYSceneItem,
      object: THREE.Group,
      position: THREE.Vector3,
      axis: THREE.Vector3,
      snap?: ProfileSnap | null,
    ) => {
      if (snap) return 0;
      const movingBox = profileBox(item, object, position);
      let nearest: number | null = null;
      itemsRef.current.forEach((targetItem) => {
        if (targetItem.id === item.id || targetItem.kind !== 'profile') return;
        const targetObject = groupsRef.current.get(targetItem.id);
        if (!targetObject) return;
        const targetBox = profileBox(targetItem, targetObject);
        const currentAxis = Math.abs(axis.x) > 0.5 ? 0 : Math.abs(axis.y) > 0.5 ? 1 : 2;
        const movingIntervals = profileWorldIntervals(movingBox);
        const targetIntervals = profileWorldIntervals(targetBox);
        const otherAxesOverlap = ([0, 1, 2] as const)
          .filter((axisIndex) => axisIndex !== currentAxis)
          .every((axisIndex) => intervalGap(movingIntervals[axisIndex], targetIntervals[axisIndex]) < 0.18);
        if (!otherAxesOverlap) return;
        const movingInterval = movingIntervals[currentAxis];
        const targetInterval = targetIntervals[currentAxis];
        const candidates = [
          targetInterval.min - movingInterval.max,
          targetInterval.max - movingInterval.min,
        ];
        candidates.forEach((worldDelta) => {
          const signedMm = worldDelta * (axis.getComponent(currentAxis) < 0 ? -1 : 1) * SCENE_SCALE;
          if (nearest === null || Math.abs(signedMm) < Math.abs(nearest)) nearest = signedMm;
        });
      });
      return nearest === null ? null : Math.round(nearest);
    };
    const setLiveProfileInterference = (object: THREE.Group, interfering: boolean) => {
      const body = object.children.find((child) => (
        child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial
      )) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
      if (body) {
        body.material.emissive.set(interfering ? '#ef4444' : '#2563eb');
        body.material.emissiveIntensity = interfering ? 0.68 : 0.42;
      }
      object.traverse((child) => {
        if (!(child instanceof THREE.LineSegments) || !child.userData.selectionDecoration) return;
        const material = child.material as THREE.LineBasicMaterial;
        material.color.set(interfering ? '#dc2626' : '#0ea5e9');
      });
    };
    const onPointerDown = (event: PointerEvent) => {
      hoverColumn.show();
      // A second touch belongs to OrbitControls. Neither finger should
      // toggle a leaf when a pinch ends.
      if (studioRef.current && !event.isPrimary) {
        pointerStart = null;
        return;
      }
      setOperationEditor(null);
      hideSnapVisual();
      if (event.button === 2) rightPointerMoved = false;
      if (event.button === 0 && accessoryPlacementTemplateRef.current) {
        setAccessoryFaceChoice(null);
        setSelectedAccessoryFaceKey(null);
        setHoveredAccessoryPlacementKey(null);
        pointerStart = { x: event.clientX, y: event.clientY, button: event.button };
        orbit.enabled = false;
        transform.enabled = false;
        renderer.domElement.style.cursor = 'crosshair';
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (event.button === 0 && profileDrawTemplateRef.current?.kind === 'profile') {
        updateProfileDrawPreview(event.clientX, event.clientY);
        const point = profileDrawPointerPoint(event.clientX, event.clientY);
        if (point) {
          if (!profileDrawAnchor) {
            const startSnap = getProfileDrawContinuationSnap(event.clientX, event.clientY)
              || getProfileDrawSnapPoint(event.clientX, event.clientY);
            const contentHit = getContentHit(event.clientX, event.clientY);
            const hitItemId = contentHit ? getItemIdFromObject(contentHit.object) : null;
            const hitItem = hitItemId ? itemsRef.current.find((entry) => entry.id === hitItemId) : undefined;
            if (contentHit && hitItem?.kind !== 'profile' && !(startSnap && hitItem?.kind === 'tee_connector')) {
              orbit.enabled = false;
              transform.enabled = false;
              pointerStart = null;
              event.preventDefault();
              event.stopImmediatePropagation();
              return;
            }
            profileDrawAnchor = (startSnap?.point || point).clone();
            profileDrawStartSnap = startSnap;
            profileDrawAnchorPointer.set(event.clientX, event.clientY);
            profileDrawPointerTravel = 0;
            profileDrawSignedLength = 0.4;
            showProfileDrawContact(0, startSnap);
            updateProfileDrawPreview(event.clientX, event.clientY);
          } else if (profileDrawPointerTravel >= 7 && !profileDrawBlocked) {
            const length = THREE.MathUtils.clamp(Math.round(profileDrawLength * SCENE_SCALE), 21, MAX_PROFILE_LENGTH_MM);
            const direction = profileDrawSignedLength < 0 ? -1 : 1;
            const effectiveAnchor = profileDrawEffectiveAnchor(profileDrawAxis, profileDrawPreview.quaternion) || profileDrawAnchor;
            const center = effectiveAnchor.clone().addScaledVector(profileDrawAxis, direction * (length / SCENE_SCALE) / 2);
            onCommitProfileDrawRef.current({
              position: scenePositionToMm(center),
              rotation: [
                Math.round(THREE.MathUtils.radToDeg(profileDrawCurrentRotation.x)),
                Math.round(THREE.MathUtils.radToDeg(profileDrawCurrentRotation.y)),
                Math.round(THREE.MathUtils.radToDeg(profileDrawCurrentRotation.z)),
              ],
              length,
            });
            profileDrawPreviousMember = {
              anchor: effectiveAnchor.clone(),
              end: effectiveAnchor.clone().addScaledVector(profileDrawAxis, direction * (length / SCENE_SCALE)),
              axis: profileDrawAxis.clone().multiplyScalar(direction),
              quaternion: profileDrawPreview.quaternion.clone(),
            };
            profileDrawAnchor = null;
            profileDrawSignedLength = 0.4;
            profileDrawLength = 0.4;
            profileDrawPointerTravel = 0;
            profileDrawStartSnap = null;
            profileDrawContactHighlights.forEach((highlight) => { highlight.visible = false; });
            updateProfileDrawPreview(event.clientX, event.clientY);
          }
        }
        orbit.enabled = false;
        transform.enabled = false;
        pointerStart = null;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (event.button === 0 && !lightModeRef.current && lengthHandles.visible) {
        setPointerRay(event.clientX, event.clientY);
        const handleHit = raycaster.intersectObjects(lengthHandles.children, true)[0];
        if (handleHit) {
          let handleObject: THREE.Object3D | null = handleHit.object;
          while (handleObject && handleObject.userData.lengthHandleSide === undefined) handleObject = handleObject.parent;
          const side = handleObject?.userData.lengthHandleSide as -1 | 1 | undefined;
          const object = getTransformTarget();
          const itemId = object?.userData.itemId as string | undefined;
          const item = itemId ? itemsRef.current.find((entry) => entry.id === itemId) : undefined;
          if (side && object && item?.kind === 'profile') {
            const startLength = profileDimensions(item).length;
            const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(object.quaternion).normalize();
            const cameraDirection = camera.getWorldDirection(new THREE.Vector3()).normalize();
            resizePlane.setFromNormalAndCoplanarPoint(cameraDirection, handleHit.point);
            const startPoint = raycaster.ray.intersectPlane(resizePlane, new THREE.Vector3());
            if (startPoint) {
              const fixedEnd = object.position.clone().addScaledVector(axis, -side * startLength / 2);
              const toResizeBox = (profile: DIYSceneItem): ResizeBox => {
                const box = profileBoxFromItem(profile);
                return {
                  id: profile.id,
                  center: box.center.toArray().map(value => value * SCENE_SCALE) as Vec3,
                  axes: box.axes.map(value => value.toArray()) as ResizeBox['axes'],
                  halfSizes: box.halfSizes.map(value => value * SCENE_SCALE) as Vec3,
                };
              };
              const sourceBox = toResizeBox(item);
              const startLengthMm = Math.round(startLength * SCENE_SCALE);
              lengthResizeState = {
                item,
                object,
                pointerId: event.pointerId,
                side,
                startPoint,
                startLength,
                axis,
                fixedEnd,
                validLength: startLength,
                validPosition: object.position.clone(),
                validPositionMm: [...item.position] as Vec3,
                dragValue: { lengthMm: startLengthMm, continuousLengthMm: startLengthMm, contact: null },
                contacts: findProfileResizeContacts(
                  sourceBox,
                  fixedEnd.toArray().map(value => value * SCENE_SCALE) as Vec3,
                  axis.clone().multiplyScalar(side).toArray() as Vec3,
                  itemsRef.current.filter(entry => entry.kind === 'profile').map(toResizeBox),
                ),
                acquireMm: Math.min(6, Math.max(sourceBox.halfSizes[1], sourceBox.halfSizes[2]) * 0.4),
              };
              const editorPosition = getOperationEditorPosition(event.clientX, event.clientY);
              setOperationEditor({
                kind: 'length',
                itemId: item.id,
                valueMm: startLengthMm,
                draftValue: String(startLengthMm),
                x: editorPosition.x,
                y: editorPosition.y,
                fixedEnd: [fixedEnd.x, fixedEnd.y, fixedEnd.z],
                axis: [axis.x, axis.y, axis.z],
                side,
                dragging: true,
              });
              orbit.enabled = false;
              transform.enabled = false;
              renderer.domElement.setPointerCapture?.(event.pointerId);
              pointerStart = null;
              event.preventDefault();
              event.stopImmediatePropagation();
              return;
            }
          }
        }
      }
      // Drill mode owns the click: the transform gizmo is detached, but its
      // picker meshes are still raycast-able (three does not skip invisible
      // objects), so skip the axis pick outright or it would swallow the
      // surface click the customer is using to describe the hole.
      if (event.button === 0 && !lightModeRef.current && !isMoveGizmoSuppressed(drillModeRef.current)) {
        setPointerRay(event.clientX, event.clientY);
        const translatePicker = (transform as TransformGizmoInternals)._gizmo?.picker.translate;
        const transformHandleHit = translatePicker
          ? raycaster.intersectObjects(translatePicker.children, true)[0]
          : undefined;
        if (transformHandleHit) {
          const axisName = transformHandleHit.object.name;
          const baseAxis = axisName === 'X'
            ? new THREE.Vector3(1, 0, 0)
            : axisName === 'Y'
              ? new THREE.Vector3(0, 1, 0)
              : axisName === 'Z'
                ? new THREE.Vector3(0, 0, 1)
                : null;
          const selectedObject = getTransformTarget();
          const selectedItemId = selectedObject?.userData.itemId as string | undefined;
          const item = selectedItemId ? itemsRef.current.find((entry) => entry.id === selectedItemId) : undefined;
          // A grouped multi-selection move reuses the same axis gesture: the
          // centre anchor is dragged and every selected member receives the
          // identical world delta.
          const multiIds = multiMoveIdsRef.current;
          const multiTargets = multiIds.length > 1
            ? getGroupMoveTargets<DIYSceneItem>(itemsRef.current, multiIds).flatMap((targetItem) => {
              const targetObject = groupsRef.current.get(targetItem.id);
              return targetObject
                ? [{ item: targetItem, object: targetObject, startPosition: targetObject.position.clone() }]
                : [];
            })
            : [];
          const isGroupMove = multiTargets.length > 1;
          const anchorObject: THREE.Object3D | undefined = isGroupMove ? transformAnchor : selectedObject;
          const anchorItem = isGroupMove ? multiTargets[multiTargets.length - 1].item : item;
          // Any hit on a member of the current selection still counts as a
          // grab of the selection gizmo; only a foreign item in front blocks it.
          const hitItemId = getHitItemId(event.clientX, event.clientY);
          const blockedByOtherItem = isGroupMove
            ? Boolean(hitItemId && !multiIds.includes(hitItemId))
            : Boolean(hitItemId && hitItemId !== selectedItemId);
          if (baseAxis && anchorObject && anchorItem && !blockedByOtherItem) {
            // The translate gizmo has two arrows per axis. Use the picked side
            // as a signed direction so each handle represents one of the six
            // explicit movements: ±X, ±Y, and ±Z.
            const directionSign = transformHandleHit.point
              .clone()
              .sub(anchorObject.position)
              .dot(baseAxis) < 0 ? -1 : 1;
            const axis = baseAxis.multiplyScalar(directionSign);
            const cameraDirection = camera.getWorldDirection(new THREE.Vector3()).normalize();
            movePlane.setFromNormalAndCoplanarPoint(cameraDirection, transformHandleHit.point);
            const startPoint = raycaster.ray.intersectPlane(movePlane, new THREE.Vector3());
            if (startPoint) {
              const editorPosition = getOperationEditorPosition(event.clientX, event.clientY);
              const anchorStartPosition = anchorObject.position.clone();
              freeMoveState = {
                item: anchorItem,
                object: anchorObject,
                ...(isGroupMove ? { moveTargets: multiTargets } : {}),
                pointerId: event.pointerId,
                startPoint,
                startPosition: anchorStartPosition,
                dragOriginPosition: anchorStartPosition.clone(),
                validPosition: anchorStartPosition.clone(),
                moved: false,
                axis,
                startRotation: anchorObject.quaternion.clone(),
                accessoryPlacement: null,
                snapLock: null,
                snapPointerPosition: null,
                snapSuppressed: false,
                snapRearmAt: 0,
                sourceAttachmentKey: anchorItem.lockedPosition ? anchorItem.attachmentKey : undefined,
                // Shift-drag duplicates. Single selection keeps its historical
                // profile-only rule; a group duplicates everything it moves.
                duplicateOnCommit: isGroupMove
                  ? event.shiftKey
                  : event.shiftKey && anchorItem.kind === 'profile',
              };
              if (!freeMoveState.duplicateOnCommit) {
                setOperationEditor({
                  kind: 'move',
                  itemId: anchorItem.id,
                  valueMm: 0,
                  x: editorPosition.x,
                  y: editorPosition.y,
                  startPosition: [anchorStartPosition.x, anchorStartPosition.y, anchorStartPosition.z],
                  direction: [axis.x, axis.y, axis.z],
                  dragging: true,
                  ...(isGroupMove ? {
                    moveTargetIds: multiTargets.map((target) => target.item.id),
                    targetStartPositions: multiTargets.map((target) => [
                      target.startPosition.x,
                      target.startPosition.y,
                      target.startPosition.z,
                    ] as Vec3),
                  } : {}),
                });
              }
              orbit.enabled = false;
              transform.enabled = false;
              renderer.domElement.setPointerCapture?.(event.pointerId);
              pointerStart = null;
              event.preventDefault();
              event.stopImmediatePropagation();
              return;
            }
          }
        }
      }
      if (event.button === 0 && !lightModeRef.current && event.shiftKey && !getHitItemId(event.clientX, event.clientY)) {
        const rect = renderer.domElement.getBoundingClientRect();
        const startX = event.clientX - rect.left;
        const startY = event.clientY - rect.top;
        marqueeState = {
          pointerId: event.pointerId,
          startX,
          startY,
          currentX: startX,
          currentY: startY,
        };
        setSelectionRect({ left: startX, top: startY, width: 0, height: 0 });
        orbit.enabled = false;
        transform.enabled = false;
        renderer.domElement.setPointerCapture?.(event.pointerId);
        pointerStart = null;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      pointerStart = { x: event.clientX, y: event.clientY, button: event.button };
      if (event.button === 0) {
        if (doorPreview.action && !event.shiftKey && !drillModeRef.current) {
          // Capture the actual frontmost part now. A moving leaf may already
          // have cleared this pixel by the time the user releases the button.
          setPointerRay(event.clientX, event.clientY);
          const doorHit = doorPreview.hit(getHitItemId(event.clientX, event.clientY));
          pointerStart.doorId = doorHit?.id;
          pointerStart.doorHandle = doorHit ? doorPreview.hitsHandle(doorHit.id, raycaster.ray, SCENE_SCALE) : false;
          pointerStart.pointerId = event.pointerId;
        }
        setContextMenu(null);
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (pointerStart && pointerStart.pointerId === event.pointerId &&
        Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 7) {
        pointerStart.moved = true;
      }
      if (marqueeState) {
        const rect = renderer.domElement.getBoundingClientRect();
        marqueeState.currentX = event.clientX - rect.left;
        marqueeState.currentY = event.clientY - rect.top;
        setSelectionRect({
          left: Math.min(marqueeState.startX, marqueeState.currentX),
          top: Math.min(marqueeState.startY, marqueeState.currentY),
          width: Math.abs(marqueeState.currentX - marqueeState.startX),
          height: Math.abs(marqueeState.currentY - marqueeState.startY),
        });
        event.preventDefault();
        return;
      }
      if (pointerStart?.button === 2 && (event.buttons & 2) !== 0) {
        const rightDragDistance = Math.hypot(
          event.clientX - pointerStart.x,
          event.clientY - pointerStart.y,
        );
        if (rightDragDistance > 7) {
          rightPointerMoved = true;
          setContextMenu(null);
        }
      }
      if (profileDrawTemplateRef.current?.kind === 'profile') {
        updateProfileDrawPreview(event.clientX, event.clientY);
        orbit.enabled = false;
        event.preventDefault();
        return;
      }
      if (freeMoveState) {
        const state = freeMoveState;
        setPointerRay(event.clientX, event.clientY);
        const currentPoint = raycaster.ray.intersectPlane(movePlane, new THREE.Vector3());
        if (!currentPoint) return;
        const movement = currentPoint.clone().sub(state.startPoint);
        // The reference designer advances arrow drags on a 5 mm workshop
        // grid (+55, +105, -25, ...); holding Alt switches to 0.5 mm fine steps
        // and bypasses magnetic capture for deliberate micro-positioning.
        const dragStepMm = event.altKey ? 0.5 : 5;
        const axisDistanceMm = Math.round(movement.dot(state.axis) * SCENE_SCALE / dragStepMm) * dragStepMm;
        const axisDistance = axisDistanceMm / SCENE_SCALE;
        movement.copy(state.axis).multiplyScalar(axisDistance);
        if (movement.lengthSq() < 1e-7) return;
        state.moved = true;
        const nextPosition = state.startPosition.clone().add(movement);
        state.object.position.copy(nextPosition);
        if (state.moveTargets && state.moveTargets.length > 1) {
          // Grouped move: every member takes exactly the same world delta, so
          // the arrangement inside the selection is preserved. Magnetic
          // per-profile snapping is deliberately skipped here because a group
          // has no single contact face to snap.
          // Fellow members of the same selection are excluded from the check:
          // their stored item positions are still the pre-drag ones, and a
          // group always keeps its own internal spacing by construction.
          const movingIds = new Set(state.moveTargets.map((target) => target.item.id));
          const collisionItems = itemsRef.current.filter((item) => !movingIds.has(item.id));
          state.moveTargets.forEach((target) => {
            target.object.position.copy(target.startPosition).add(movement);
            if (target.item.kind === 'profile') {
              setLiveProfileInterference(
                target.object,
                profileItemCollides(
                  { ...target.item, position: scenePositionToMm(target.object.position) },
                  collisionItems,
                ),
              );
            }
          });
          state.validPosition.copy(nextPosition);
          syncProfileLengthHandles(lengthHandles, undefined, undefined);
          const groupDistanceMm = Number(
            (nextPosition.clone().sub(state.dragOriginPosition).dot(state.axis) * SCENE_SCALE).toFixed(1),
          );
          const viewportRect = renderer.domElement.getBoundingClientRect();
          const anchorPoint = projectRelationPoint(transformAnchor.position);
          const anchorX = anchorPoint?.x ?? event.clientX - viewportRect.left;
          const anchorY = anchorPoint?.y ?? event.clientY - viewportRect.top;
          setOperationEditor((current) => (
            current?.kind === 'move' && current.itemId === state.item.id
              ? {
                ...current,
                valueMm: groupDistanceMm,
                x: THREE.MathUtils.clamp(
                  anchorX + (anchorX < viewportRect.width * 0.68 ? 88 : -88),
                  48,
                  Math.max(48, viewportRect.width - 48),
                ),
                y: THREE.MathUtils.clamp(
                  anchorY + (anchorY < viewportRect.height * 0.72 ? 62 : -62),
                  18,
                  Math.max(18, viewportRect.height - 28),
                ),
                dragging: true,
              }
              : current
          ));
          event.preventDefault();
          return;
        }
        if (state.item.kind === 'profile') {
          const collisionItems = itemsRef.current;
          // Single selection always drags the item group itself, so every
          // snap/interference helper can keep its THREE.Group contract.
          const movedObject = state.object as THREE.Group;
          const tolerances = getProfileSnapTolerances(movedObject.position, state.item);
          const retainedLock = retainSnapLock(
            state.snapLock || null,
            state.snapPointerPosition || null,
            nextPosition,
            tolerances.releaseDistance,
            movedObject,
            state.item,
            collisionItems,
          );
          if (state.snapLock && !retainedLock) {
            // Consume the extra pointer travel used to overcome the magnetic
            // detent. Re-anchor at the held position so releasing a flush face
            // never makes the profile jump to the raw pointer position.
            const releasedPosition = state.snapLock.position.clone();
            state.startPoint.copy(currentPoint);
            state.startPosition.copy(releasedPosition);
            nextPosition.copy(releasedPosition);
            state.object.position.copy(releasedPosition);
            state.snapLock = null;
            state.snapPointerPosition = null;
            state.snapSuppressed = true;
            state.snapRearmAt = Date.now() + 180;
          }
          if (state.snapSuppressed && Date.now() >= (state.snapRearmAt || 0)) state.snapSuppressed = false;
          const candidateSnap: (ProfileSnap & { full3DSocket?: boolean }) | null = state.snapSuppressed || event.altKey
            ? null
            : findTeeConnectorPortSnap(
              movedObject,
              state.item,
              collisionItems,
              groupsRef.current,
              tolerances.maxDistance,
              state.axis,
            ) || findAxialDirectContactSnap(
              movedObject,
              state.item,
              collisionItems,
              groupsRef.current,
              state.axis,
              tolerances.maxDistance,
            ) || findMagneticProfileSnap(
              movedObject,
              state.item,
              collisionItems,
              groupsRef.current,
              tolerances.maxDistance,
              tolerances.planeTolerance,
              snapAlignmentRef.current,
              state.axis,
            ) || findAxisFlushSnap(
              movedObject,
              state.item,
              collisionItems,
              groupsRef.current,
              state.axis,
              tolerances.flushDistance,
            );
          const snap = (retainedLock as (ProfileSnap & { full3DSocket?: boolean }) | null) || candidateSnap;
          const resolvedSnapPosition = snap
            ? snap.full3DSocket
              ? snap.position.clone()
              : state.startPosition.clone().addScaledVector(
                state.axis,
                snap.position.clone().sub(state.startPosition).dot(state.axis),
              )
            : null;
          const snapFollowsAxis = Boolean(
            snap
            && resolvedSnapPosition
            && (snap.full3DSocket || snap.position.distanceToSquared(resolvedSnapPosition) < 1e-6),
          );
          if (snap && resolvedSnapPosition && snapFollowsAxis) {
            if (!retainedLock) state.snapPointerPosition = nextPosition.clone();
            state.snapLock = snap;
            nextPosition.copy(resolvedSnapPosition);
            state.object.position.copy(nextPosition);
            showSnapVisual(snap, movedObject, state.item);
            if (snap.full3DSocket) {
              setSnapHint(`${accessorySnapLabel} · ${snap.targetName}`);
            }
          } else {
            state.snapLock = null;
            state.snapPointerPosition = null;
            hideSnapVisual(260);
            setSnapHint(null);
          }
          setLiveProfileInterference(
            state.object as THREE.Group,
            profileCollides(state.object as THREE.Group, state.item, nextPosition, collisionItems, groupsRef.current),
          );
        } else if (isConnectionAccessoryKind(state.item.kind)) {
          const tolerances = getSnapTolerances(state.object.position);
          const candidatePlacement = findAccessoryPlacement(
            state.item,
            itemsRef.current,
            nextPosition,
            null,
            THREE.MathUtils.clamp(tolerances.maxDistance * 0.55, 0.55, 2.4),
          );
          const isOriginalPlacement = Boolean(
            candidatePlacement
            && state.sourceAttachmentKey
            && (
              candidatePlacement.key === state.sourceAttachmentKey
              || candidatePlacement.key.startsWith(`${state.sourceAttachmentKey}:`)
              || state.sourceAttachmentKey.startsWith(`${candidatePlacement.key}:`)
            )
          );
          const axialPlacementPosition = candidatePlacement
            ? state.startPosition.clone().addScaledVector(
              state.axis,
              Math.max(0, candidatePlacement.position.clone().sub(state.startPosition).dot(state.axis)),
            )
            : null;
          const placement = candidatePlacement && !isOriginalPlacement && axialPlacementPosition
            && candidatePlacement.position.distanceToSquared(axialPlacementPosition) < 1e-8
            ? { ...candidatePlacement, position: axialPlacementPosition }
            : null;
          state.accessoryPlacement = placement;
          if (placement) {
            nextPosition.copy(placement.position);
            state.object.position.copy(nextPosition);
            state.object.rotation.set(
              THREE.MathUtils.degToRad(placement.rotation[0]),
              THREE.MathUtils.degToRad(placement.rotation[1]),
              THREE.MathUtils.degToRad(placement.rotation[2]),
            );
            snapGuide.position.copy(placement.position);
            snapGuide.quaternion.copy(camera.quaternion);
            snapGuide.visible = true;
            snapPreview.visible = false;
            setSnapHint(`${accessorySnapLabel} · ${placement.targetProfileIds.length}`);
          } else {
            state.object.quaternion.copy(state.startRotation);
            hideSnapVisual(260);
            setSnapHint(null);
          }
        }
        state.validPosition.copy(nextPosition);
        syncProfileLengthHandles(lengthHandles, state.object as THREE.Group, state.item);
        const moveDistanceMm = Number(
          (nextPosition.clone().sub(state.dragOriginPosition).dot(state.axis) * SCENE_SCALE).toFixed(1),
        );
        const viewportRect = renderer.domElement.getBoundingClientRect();
        const anchorPoint = projectRelationPoint(transformAnchor.position);
        const anchorX = anchorPoint?.x ?? event.clientX - viewportRect.left;
        const anchorY = anchorPoint?.y ?? event.clientY - viewportRect.top;
        const liveLabelX = THREE.MathUtils.clamp(
          anchorX + (anchorX < viewportRect.width * 0.68 ? 88 : -88),
          48,
          Math.max(48, viewportRect.width - 48),
        );
        const liveLabelY = THREE.MathUtils.clamp(
          anchorY + (anchorY < viewportRect.height * 0.72 ? 62 : -62),
          18,
          Math.max(18, viewportRect.height - 28),
        );
        setOperationEditor((current) => (
          current?.kind === 'move' && current.itemId === state.item.id
            ? {
              ...current,
              valueMm: moveDistanceMm,
              x: liveLabelX,
              y: liveLabelY,
              dragging: true,
            }
            : current
        ));
        event.preventDefault();
        return;
      }
      const state = lengthResizeState;
      if (!state) {
        if (event.buttons !== 0) return;
        setPointerRay(event.clientX, event.clientY);
        const handleHit = lengthHandles.visible
          ? raycaster.intersectObjects(lengthHandles.children, true)[0]
          : undefined;
        let hoveredLengthSide: -1 | 1 | null = null;
        if (handleHit) {
          let handleObject: THREE.Object3D | null = handleHit.object;
          while (handleObject && handleObject.userData.lengthHandleSide === undefined) handleObject = handleObject.parent;
          hoveredLengthSide = handleObject?.userData.lengthHandleSide as -1 | 1 | null;
        }
        setProfileLengthHandleHighlight(lengthHandles, hoveredLengthSide);
        // Same reason as pointerdown: never arm the (now hidden) move gizmo
        // while the customer is describing a hole.
        const translatePicker = isMoveGizmoSuppressed(drillModeRef.current)
          ? undefined
          : (transform as TransformGizmoInternals)._gizmo?.picker.translate;
        const transformHandleHit = !hoveredLengthSide && translatePicker
          ? raycaster.intersectObjects(translatePicker.children, true)[0]
          : undefined;
        transform.axis = transformHandleHit?.object.name === 'X'
          || transformHandleHit?.object.name === 'Y'
          || transformHandleHit?.object.name === 'Z'
          ? transformHandleHit.object.name
          : null;
        const picker = columnPickerRef.current;
        const canPreview = event.target === renderer.domElement && !event.shiftKey && !hoveredLengthSide && !transform.axis;
        const door = canPreview && doorPreview.action ? doorPreview.hover(raycaster) : undefined;
        const bay = picker && canPreview
          ? door
            ? picker.columns.find(c => c.key === door.column)
            : pickLightColumn(raycaster.ray, picker, SCENE_SCALE, colKey => doorPreview.isColumnOpen(colKey))
          : undefined;
        hoverColumn.show(
          bay === picker?.selected ? undefined : bay,
          Boolean(picker?.overlay && bay && !doorPreview.isColumnOpen(bay.key)),
        );
        renderer.domElement.style.cursor = hoveredLengthSide || transform.axis ? 'grab' : door || bay ? 'pointer' : '';
        return;
      }
      setPointerRay(event.clientX, event.clientY);
      const currentPoint = raycaster.ray.intersectPlane(resizePlane, new THREE.Vector3());
      if (!currentPoint) return;
      const deltaMm = currentPoint.clone().sub(state.startPoint).dot(state.axis) * state.side * SCENE_SCALE;
      state.startPoint.copy(currentPoint);
      state.dragValue = advanceProfileResize(
        state.dragValue, deltaMm, state.contacts,
        MIN_PROFILE_LENGTH_MM, getSurfaceMaxLength(state.item), state.acquireMm, event.altKey,
      );
      const nextLengthMm = state.dragValue.lengthMm;
      const nextLength = nextLengthMm / SCENE_SCALE;
      const positionMm = resizeCenterFromFixedEnd(
        state.fixedEnd.toArray().map(value => value * SCENE_SCALE) as Vec3,
        state.axis.clone().multiplyScalar(state.side).toArray() as Vec3,
        nextLengthMm,
      );
      const nextPosition = new THREE.Vector3(...positionMm).multiplyScalar(1 / SCENE_SCALE);
      const candidate: DIYSceneItem = {
        ...state.item,
        length: nextLengthMm,
        position: positionMm,
      };
      state.validLength = nextLength;
      state.validPosition.copy(nextPosition);
      state.validPositionMm = positionMm;
      state.object.position.copy(nextPosition);
      state.object.scale.set(nextLength / state.startLength, 1, 1);
      setLiveProfileInterference(state.object, profileItemCollides(candidate, itemsRef.current));
      syncProfileLengthHandles(lengthHandles, state.object, state.item, nextLength, nextPosition);
      const contact = state.dragValue.contact;
      const target = contact ? itemsRef.current.find(entry => entry.id === contact.targetId) : undefined;
      const patch = target ? profileContact(profileBoxFromItem(candidate), profileBoxFromItem(target)) : null;
      if (contact && patch) {
        showSnapVisual({
          position: nextPosition, point: patch.point, label: 'end', alignment: 'end',
          key: `RESIZE:${state.item.id}:${contact.targetId}`, targetItemId: contact.targetId,
          targetName: target?.name || '', targetPort: '', movingPort: '',
          targetEndDistances: { left: 0, right: 0 },
          flushFaces: [{ center: patch.point, size: patch.size }],
        }, state.object, state.item);
        setSnapHint(contact.gapMm < 0.05
          ? `${operationLabelsRef.current.connectionReady} · 0.0 mm`
          : `${contact.gapMm.toFixed(1)} mm`);
      } else {
        hideSnapVisual();
        setSnapHint(null);
      }
      const editorPosition = getOperationEditorPosition(event.clientX, event.clientY);
      setOperationEditor((current) => ({
        kind: 'length',
        itemId: state.item.id,
        valueMm: nextLengthMm,
        draftValue: current?.kind === 'length' && current.itemId === state.item.id && current.error
          ? current.draftValue
          : String(nextLengthMm),
        x: editorPosition.x,
        y: editorPosition.y,
        fixedEnd: [state.fixedEnd.x, state.fixedEnd.y, state.fixedEnd.z],
        axis: [state.axis.x, state.axis.y, state.axis.z],
        side: state.side,
        dragging: true,
      }));
      event.preventDefault();
    };
    const onPointerUp = (event: PointerEvent) => {
      if (profileDrawTemplateRef.current?.kind === 'profile') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (marqueeState) {
        const state = marqueeState;
        marqueeState = null;
        transform.enabled = true;
        orbit.enabled = true;
        if (renderer.domElement.hasPointerCapture?.(state.pointerId)) {
          renderer.domElement.releasePointerCapture?.(state.pointerId);
        }
        const left = Math.min(state.startX, state.currentX);
        const right = Math.max(state.startX, state.currentX);
        const top = Math.min(state.startY, state.currentY);
        const bottom = Math.max(state.startY, state.currentY);
        const dragDistance = Math.hypot(state.currentX - state.startX, state.currentY - state.startY);
        setSelectionRect(null);
        if (dragDistance > 7) {
          const viewport = renderer.domElement.getBoundingClientRect();
          const selectedByRect = [...groupsRef.current.entries()].filter(([, group]) => {
            const bounds = new THREE.Box3().setFromObject(group);
            if (bounds.isEmpty()) return false;
            const corners = [
              new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.min.z),
              new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.max.z),
              new THREE.Vector3(bounds.min.x, bounds.max.y, bounds.min.z),
              new THREE.Vector3(bounds.min.x, bounds.max.y, bounds.max.z),
              new THREE.Vector3(bounds.max.x, bounds.min.y, bounds.min.z),
              new THREE.Vector3(bounds.max.x, bounds.min.y, bounds.max.z),
              new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.min.z),
              new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.max.z),
            ].map((corner) => corner.project(camera));
            if (!corners.some((corner) => corner.z >= -1 && corner.z <= 1)) return false;
            const xs = corners.map((corner) => ((corner.x + 1) / 2) * viewport.width);
            const ys = corners.map((corner) => ((1 - corner.y) / 2) * viewport.height);
            const projectedLeft = Math.min(...xs);
            const projectedRight = Math.max(...xs);
            const projectedTop = Math.min(...ys);
            const projectedBottom = Math.max(...ys);
            return projectedRight >= left && projectedLeft <= right && projectedBottom >= top && projectedTop <= bottom;
          }).map(([id]) => id);
          onSelectionChangeRef.current([...new Set([...selectedIdsRef.current, ...selectedByRect])]);
        }
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (freeMoveState) {
        const state = freeMoveState;
        freeMoveState = null;
        state.object.position.copy(state.validPosition);
        transform.enabled = true;
        orbit.enabled = true;
        if (renderer.domElement.hasPointerCapture?.(state.pointerId)) {
          renderer.domElement.releasePointerCapture?.(state.pointerId);
        }
        const groupMove = state.moveTargets && state.moveTargets.length > 1
          ? state.moveTargets
          : null;
        if (state.moved) {
          if (groupMove) {
            // One grouped commit keeps the whole gesture a single undo step and
            // preserves every relative offset inside the selection.
            onTransformManyRef.current(
              groupMove.map((target) => ({
                id: target.item.id,
                position: scenePositionToMm(target.object.position),
                rotation: target.item.rotation,
              })),
              state.duplicateOnCommit,
            );
          } else {
            const committedRotation = state.accessoryPlacement?.rotation || state.item.rotation;
            onTransformRef.current(
              state.item.id,
              scenePositionToMm(state.validPosition),
              committedRotation,
              state.accessoryPlacement,
              state.duplicateOnCommit,
            );
          }
        }
        const movement = state.validPosition.clone().sub(state.dragOriginPosition);
        const editorPosition = getMoveEditorEdgePosition(event.clientX, event.clientY);
        const movedDistanceMm = Number((movement.dot(state.axis) * SCENE_SCALE).toFixed(1));
        const offAxisBaseOrigin = state.validPosition.clone().addScaledVector(
          state.axis,
          -movedDistanceMm / SCENE_SCALE,
        );
        const baseMoveEditor = {
          kind: 'move' as const,
          itemId: state.item.id,
          valueMm: movedDistanceMm,
          startPosition: [offAxisBaseOrigin.x, offAxisBaseOrigin.y, offAxisBaseOrigin.z] as Vec3,
          direction: [state.axis.x, state.axis.y, state.axis.z] as Vec3,
          dragging: false,
        };
        if (state.duplicateOnCommit) {
          setOperationEditor(null);
        } else if (groupMove) {
          setOperationEditor({
            ...baseMoveEditor,
            x: editorPosition.x,
            y: editorPosition.y,
            moveTargetIds: groupMove.map((target) => target.item.id),
            targetStartPositions: groupMove.map((target) => [
              target.startPosition.x,
              target.startPosition.y,
              target.startPosition.z,
            ] as Vec3),
          });
        } else {
          setOperationEditor((current) => (
            current?.kind === 'move' && current.itemId === state.item.id
              ? {
                ...current,
                valueMm: movedDistanceMm,
                startPosition: [offAxisBaseOrigin.x, offAxisBaseOrigin.y, offAxisBaseOrigin.z] as Vec3,
                dragging: false,
              }
              : {
                ...baseMoveEditor,
                x: editorPosition.x,
                y: editorPosition.y,
              }
          ));
        }
        hideSnapVisual(650);
        window.clearTimeout(snapHintTimerRef.current);
        snapHintTimerRef.current = window.setTimeout(() => setSnapHint(null), 1400);
        transformWasDragging = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (lengthResizeState) {
        const state = lengthResizeState;
        lengthResizeState = null;
        // Keep the committed preview until React replaces this group's geometry;
        // resetting its scale here briefly restores the pre-drag length.
        state.object.position.copy(state.validPosition);
        transform.enabled = true;
        orbit.enabled = true;
        if (renderer.domElement.hasPointerCapture?.(state.pointerId)) {
          renderer.domElement.releasePointerCapture?.(state.pointerId);
        }
        onResizeProfileRef.current(
          state.item.id,
          state.dragValue.lengthMm,
          state.validPositionMm,
        );
        setOperationEditor((current) => (
          current?.kind === 'length' && current.itemId === state.item.id
            ? {
              ...current,
              valueMm: state.dragValue.lengthMm,
              draftValue: String(state.dragValue.lengthMm),
              dragging: false,
              error: undefined,
            }
            : current
        ));
        hideSnapVisual(260);
        window.clearTimeout(snapHintTimerRef.current);
        snapHintTimerRef.current = window.setTimeout(() => setSnapHint(null), 1400);
        transformWasDragging = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const start = pointerStart;
      pointerStart = null;
      if (!start) return;
      const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      if (accessoryPlacementTemplateRef.current) {
        orbit.enabled = true;
        transform.enabled = true;
        renderer.domElement.style.cursor = 'crosshair';
        if (start.button === 0 && distance <= 7) {
          const hit = getContentHit(start.x, start.y);
          const itemId = hit ? getItemIdFromObject(hit.object) : null;
          const item = itemId ? itemsRef.current.find((entry) => entry.id === itemId) : undefined;
          if (item?.kind === 'profile') {
            const rect = renderer.domElement.getBoundingClientRect();
            setAccessoryPlacementMessage({
              text: accessoryPlacementLabels.invalid,
              x: THREE.MathUtils.clamp(start.x - rect.left + 18, 120, Math.max(120, rect.width - 120)),
              y: THREE.MathUtils.clamp(start.y - rect.top - 24, 32, Math.max(32, rect.height - 44)),
            });
            window.setTimeout(() => setAccessoryPlacementMessage(null), 1800);
          }
        }
        return;
      }
      if (start.button === 0 && drillModeRef.current && distance <= 7) {
        let validHoleSurface = false;
        const hit = getContentHit(event.clientX, event.clientY);
        const itemId = hit ? getItemIdFromObject(hit.object) : null;
        const item = itemId ? itemsRef.current.find((entry) => entry.id === itemId) : undefined;
        const object = itemId ? groupsRef.current.get(itemId) : undefined;
        if (hit && !hit.object.userData.selectionProxy && item?.kind === 'profile' && object) {
          const dimensions = profileDimensions(item);
          const localPoint = object.worldToLocal(hit.point.clone());
          const endDistance = Math.abs(Math.abs(localPoint.x) - dimensions.length / 2);
          const yDistance = Math.abs(Math.abs(localPoint.y) - dimensions.height / 2);
          const zDistance = Math.abs(Math.abs(localPoint.z) - dimensions.width / 2);
          if (endDistance >= Math.min(yDistance, zDistance)) {
            validHoleSurface = true;
            const side: ProfileSide = yDistance <= zDistance
              ? (localPoint.y >= 0 ? 'A' : 'C')
              : (localPoint.z >= 0 ? 'B' : 'D');
            const grooveCount = Math.max(1, getProfileGrooveCount(item.variantId, side));
            const span = side === 'A' || side === 'C' ? dimensions.width : dimensions.height;
            const crossCoordinate = side === 'A' || side === 'C' ? localPoint.z : localPoint.y;
            const physicalGrooveIndex = profileSectionCenters(span, grooveCount, item.variantId, SCENE_SCALE)
              .map((coordinate, index) => ({ index, distance: Math.abs(coordinate - crossCoordinate) }))
              .sort((first, second) => first.distance - second.distance)[0].index;
            const displayGrooveIndex = physicalGrooveToDisplay(side, physicalGrooveIndex, grooveCount);
            const positionMm = THREE.MathUtils.clamp(
              Math.round((localPoint.x + dimensions.length / 2) * SCENE_SCALE),
              5,
              Math.max(5, (item.length || 1000) - 5),
            );
            const rect = renderer.domElement.getBoundingClientRect();
            onSelectRef.current(item.id);
            setHoleDraft({
              itemId: item.id,
              side,
              displayGrooveIndex,
              physicalGrooveIndex,
              valueMm: positionMm,
              lengthMm: item.length || 1000,
              x: THREE.MathUtils.clamp(event.clientX - rect.left, 150, Math.max(150, rect.width - 150)),
              y: THREE.MathUtils.clamp(event.clientY - rect.top - 76, 58, Math.max(58, rect.height - 126)),
            });
          }
        }
        if (!validHoleSurface) {
          setHoleDraft(null);
          onCancelDrillModeRef.current();
        }
        event.preventDefault();
        return;
      }
      if (start.button === 2) {
        rightPointerMoved = distance > 7;
        return;
      }
      if (transformWasDragging) {
        transformWasDragging = false;
        return;
      }
      if (distance > 7 || start.moved || event.type === 'pointercancel') return;
      // Use the original pointer-down coordinate for click selection. OrbitControls
      // may rotate the camera by a tiny amount between down/up, which previously
      // made narrow profiles and end caps appear to dodge the pointer.
      const picker = columnPickerRef.current;
      if (start.button === 0 && !event.shiftKey && event.type === 'pointerup') {
        const door = start.doorId && start.pointerId === event.pointerId ? doorPreview.hit(start.doorId) : undefined;
        if (door) {
          const hasColumn = Boolean(picker && door.column !== undefined);
          if (!hasColumn || start.doorHandle || doorPreview.isOpen(door.id)) {
            toggleDoor(door.id);
          } else if (picker!.selected?.key !== door.column) {
            picker!.onSelect(door.column!, '3d');
          } else {
            toggleDoor(door.id);
          }
          return;
        }
        if (picker) {
          setPointerRay(start.x, start.y);
          const bay = pickLightColumn(raycaster.ray, picker, SCENE_SCALE, colKey => doorPreview.isColumnOpen(colKey));
          picker.onSelect(bay?.key ?? null, '3d');
          return;
        }
        if (lightModeRef.current) return;
      }
      if (lightModeRef.current) return;
      onSelectRef.current(getHitItemId(start.x, start.y), event.shiftKey);
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      if (lightModeRef.current) {
        rightPointerMoved = false;
        setContextMenu(null);
        return;
      }
      if (rightPointerMoved) {
        rightPointerMoved = false;
        return;
      }
      const itemId = getHitItemId(event.clientX, event.clientY);
      if (!itemId) {
        setContextMenu(null);
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      onSelectRef.current(itemId);
      setContextMenu({
        id: itemId,
        x: THREE.MathUtils.clamp(event.clientX - rect.left, 8, Math.max(8, rect.width - 154)),
        y: THREE.MathUtils.clamp(event.clientY - rect.top, 8, Math.max(8, rect.height - 174)),
      });
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown, { capture: true });
    // The numeric editor can appear while an axis pointer is still down.
    // Listen on window capture so releasing over that editor always completes
    // the canvas gesture instead of leaving a stale item in drag state.
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    const onProfileDrawKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (drillModeRef.current) {
          setHoleDraft(null);
          onCancelDrillModeRef.current();
        }
        if (profileDrawTemplateRef.current) {
          resetProfileDrawDraft();
          profileDrawPreview.visible = false;
          orbit.enabled = true;
          transform.enabled = true;
          renderer.domElement.style.cursor = '';
          onExitProfileDrawRef.current();
        }
        if (accessoryPlacementTemplateRef.current) {
          accessoryPlacementTemplateRef.current = null;
          accessoryPlacementPreview.visible = false;
          accessoryPlacementHighlightMeshes.forEach((mesh) => { mesh.visible = false; });
          setAccessoryPlacementOverlay([]);
          setHoveredAccessoryPlacementKey(null);
          setAccessoryPlacementMessage(null);
          orbit.enabled = true;
          transform.enabled = true;
          renderer.domElement.style.cursor = '';
          onExitAccessoryPlacementRef.current();
        }
        return;
      }

      // Camera-aligned keyboard arrow nudging with smart magnetic contact/port snap.
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) return;
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey) return;
      if (drillModeRef.current || profileDrawTemplateRef.current || accessoryPlacementTemplateRef.current) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement
        || target instanceof HTMLTextAreaElement
        || target instanceof HTMLSelectElement
        || (target instanceof HTMLElement && target.isContentEditable)
      ) return;
      if (
        document.querySelector('dialog[open], [aria-modal="true"]')
        || (target instanceof Element && target.closest('[role="dialog"]'))
      ) return;

      const selectedIds = selectedIdsRef.current;
      if (!selectedIds.length) return;
      const multiIds = multiMoveIdsRef.current;
      const isGroup = multiIds.length > 1;
      const primaryId = selectedIds[selectedIds.length - 1];
      const primaryItem = itemsRef.current.find((entry) => entry.id === primaryId);
      const primaryGroup = primaryId ? groupsRef.current.get(primaryId) : undefined;
      if (!isGroup && (!primaryItem || !primaryGroup || (primaryItem.lockedPosition && !isMovableAccessoryKind(primaryItem.kind)))) return;

      const rect = renderer.domElement.getBoundingClientRect();
      const originWorld = isGroup ? transformAnchor.position.clone() : primaryGroup!.position.clone();
      const worldBasis = [
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 0, 1),
      ];
      let nudgeAxis: THREE.Vector3;
      if (event.key === 'PageUp' || event.key === 'PageDown') {
        nudgeAxis = new THREE.Vector3(0, event.key === 'PageUp' ? 1 : -1, 0);
      } else {
        const originNdc = originWorld.clone().project(camera);
        const projections = worldBasis.map((axis, index) => {
          const tipNdc = originWorld.clone().addScaledVector(axis, 0.25).project(camera);
          return {
            index,
            axis,
            dx: (tipNdc.x - originNdc.x) * rect.width * 0.5,
            dy: (tipNdc.y - originNdc.y) * rect.height * 0.5,
          };
        });
        const horiz = [...projections].sort((a, b) => Math.abs(b.dx) - Math.abs(a.dx))[0];
        const vert = projections
          .filter((entry) => entry.index !== horiz.index)
          .sort((a, b) => Math.abs(b.dy) - Math.abs(a.dy))[0] || projections[1];
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const sign = (horiz.dx >= 0 ? 1 : -1) * (event.key === 'ArrowRight' ? 1 : -1);
          nudgeAxis = horiz.axis.clone().multiplyScalar(sign);
        } else {
          const sign = (vert.dy >= 0 ? 1 : -1) * (event.key === 'ArrowUp' ? 1 : -1);
          nudgeAxis = vert.axis.clone().multiplyScalar(sign);
        }
      }

      event.preventDefault();
      const stepMm = event.altKey ? 0.5 : event.shiftKey ? 10 : 1;
      const stepWorld = stepMm / SCENE_SCALE;
      if (isGroup) {
        const targets = getGroupMoveTargets<DIYSceneItem>(itemsRef.current, multiIds);
        if (targets.length < 2) return;
        onTransformManyRef.current(
          targets.map((entry) => ({
            id: entry.id,
            position: scenePositionToMm(
              new THREE.Vector3(...entry.position).divideScalar(SCENE_SCALE).addScaledVector(nudgeAxis, stepWorld),
            ),
            rotation: entry.rotation,
          })),
          false,
        );
        return;
      }

      const item = primaryItem!;
      const object = primaryGroup!;
      const currentPos = new THREE.Vector3(...item.position).divideScalar(SCENE_SCALE);
      let finalPos = currentPos.clone().addScaledVector(nudgeAxis, stepWorld);
      if (item.kind === 'profile' && !event.altKey) {
        const previousPos = object.position.clone();
        object.position.copy(finalPos);
        const snapWindow = Math.max(0.016, stepWorld * 0.75);
        const teeSnap = findTeeConnectorPortSnap(
          object,
          item,
          itemsRef.current,
          groupsRef.current,
          Math.max(0.035, stepWorld * 1.35),
          nudgeAxis,
        );
        const contactSnap = findAxialDirectContactSnap(
          object,
          item,
          itemsRef.current,
          groupsRef.current,
          nudgeAxis,
          snapWindow,
        ) || findMagneticProfileSnap(
          object,
          item,
          itemsRef.current,
          groupsRef.current,
          snapWindow,
          0.025,
          snapAlignmentRef.current,
          nudgeAxis,
        );
        object.position.copy(previousPos);
        const chosen = teeSnap || contactSnap;
        // Only snap forward along the requested arrow direction so pressing the
        // opposite arrow immediately separates from an existing flush contact.
        if (chosen && chosen.position.clone().sub(currentPos).dot(nudgeAxis) > 1e-4) {
          finalPos = chosen.position.clone();
          showSnapVisual(chosen, object, item);
          hideSnapVisual(700);
        }
      }
      setOperationEditor(null);
      onTransformRef.current(item.id, scenePositionToMm(finalPos), item.rotation, undefined, false);
    };
    window.addEventListener('keydown', onProfileDrawKeyDown);

    const resize = () => {
      const rect = mount.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      if (width < 2 || height < 2) return;
      const aspectChanged = camera.aspect !== width / height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      if (aspectChanged && humanScaleGroup.visible) frameAll();
    };
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(mount);
    if (!resizeObserver) window.addEventListener('resize', resize);
    resize();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animationFrame = 0;
    const animate = () => {
      const profileDrawActive = profileDrawTemplateRef.current?.kind === 'profile';
      if (profileDrawActive && !profileDrawWasActive) {
        profileDrawWasActive = true;
        resetProfileDrawDraft();
      } else if (!profileDrawActive && profileDrawWasActive) {
        profileDrawWasActive = false;
        resetProfileDrawDraft();
        profileDrawPreview.visible = false;
        // Re-entering free draw from a freshly selected profile must start
        // from that profile's own orientation, not the last branch direction.
        profileDrawSignature = '';
      }
      orbit.update();
      updateTransformAnchor();
      updateProfileRelationVisuals();
      updateAccessoryEditVisuals();
      updateAccessoryPlacementVisuals();
      if (lengthHandles.visible) {
        const helperDistance = camera.position.distanceTo(lengthHandles.position);
        const helperScale = THREE.MathUtils.clamp(helperDistance * 0.075, 0.34, 1.35);
        lengthHandles.children.forEach((handle) => handle.scale.setScalar(helperScale));
      }
      if (snapGuide.visible) {
        const guideDistance = camera.position.distanceTo(snapGuide.position);
        snapGuide.scale.setScalar(THREE.MathUtils.clamp(guideDistance * 0.055, 0.75, 2.6));
      }
      const doorsMoved = doorPreview.step(performance.now(), reducedMotion.matches);
      if (doorsMoved && humanScaleGroup.visible) {
        humanScale.furniture.setFromObject(content);
        placeHumanScale();
      }
      if (
        doorsMoved
        || transform.dragging
        || Boolean(freeMoveState)
        || Boolean(lengthResizeState)
      ) {
        studioRef.current?.refreshShadow();
      }
      renderer.render(scene, camera);
      animationFrame = requestAnimationFrame(animate);
    };
    animate();

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    orbitRef.current = orbit;
    transformRef.current = transform;
    transformAnchorRef.current = transformAnchor;
    lengthHandlesRef.current = lengthHandles;
    contentRef.current = content;

    return () => {
      cancelAnimationFrame(animationFrame);
      if (snapVisualHideTimer !== null) window.clearTimeout(snapVisualHideTimer);
      resizeObserver?.disconnect();
      if (!resizeObserver) window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, { capture: true });
      hoverColumn.dispose();
      hoverColumnRef.current = null;
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onProfileDrawKeyDown);
      transform.removeEventListener('dragging-changed', onDraggingChanged);
      transform.removeEventListener('objectChange', onObjectChange);
      transform.removeEventListener('mouseUp', onTransformMouseUp);
      transform.detach();
      transform.dispose();
      scene.remove(transformAnchor);
      disposeObject(lengthHandles);
      scene.remove(lengthHandles);
      snapGuide.geometry.dispose();
      (snapGuide.material as THREE.Material).dispose();
      disposeObject(snapPreview);
      scene.remove(snapPreview);
      disposeObject(profileDrawPreview);
      scene.remove(profileDrawPreview);
      profileDrawContactHighlights.forEach((highlight) => scene.remove(highlight));
      profileDrawContactGeometry.dispose();
      profileDrawContactEdgeGeometry.dispose();
      profileDrawContactMaterial.dispose();
      profileDrawContactEdgeMaterial.dispose();
      connectionHighlightMeshes.forEach((mesh) => scene.remove(mesh));
      connectionHighlightGeometry.dispose();
      connectionHighlightEdgeGeometry.dispose();
      connectionHighlightMaterial.dispose();
      connectionHighlightEdgeMaterial.dispose();
      accessoryEditHighlightMeshes.forEach((mesh) => {
        scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
      });
      accessoryEditHighlightGeometry.dispose();
      accessoryPlacementHighlightMeshes.forEach((mesh) => {
        scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
      });
      accessoryPlacementHighlightGeometry.dispose();
      disposeObject(accessoryPlacementPreview);
      scene.remove(accessoryPlacementPreview);
      orbit.removeEventListener('change', placeHumanScale);
      orbit.dispose();
      disposeObject(content);
      studio.dispose();
      studioRef.current = null;
      disposeObject(humanScaleGroup);
      scene.remove(humanScaleGroup);
      humanScaleRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      orbitRef.current = null;
      transformRef.current = null;
      transformAnchorRef.current = null;
      lengthHandlesRef.current = null;
      contentRef.current = null;
      groupsRef.current.clear();
    };
  }, []);

  useEffect(() => {
    columnPickerRef.current = columnPicker;
    hoverColumnRef.current?.show();
    if (!sceneRef.current || !columnPicker?.selected) return;
    const marker = createLightColumnMarker(sceneRef.current, SCENE_SCALE, true);
    const selectedOpen = openColumnKeys.includes(columnPicker.selected.key);
    marker.show(columnPicker.selected, columnPicker.overlay && !selectedOpen);
    return marker.dispose;
  }, [columnPicker, openColumnKeys]);

  useEffect(() => {
    const humanGroup = humanScaleRef.current?.group;
    const visible = lightMode && showHumanScale && items.length > 0;
    if (!humanGroup || humanGroup.visible === visible) return;
    humanGroup.visible = visible;
    if (!visible) cameraRef.current?.clearViewOffset();
    if (lightMode && items.length && !initialStudioView.current) frameAll();
  }, [lightMode, showHumanScale, items.length]);

  useEffect(() => {
    const content = contentRef.current;
    const transform = transformRef.current;
    const transformAnchor = transformAnchorRef.current;
    const lengthHandles = lengthHandlesRef.current;
    if (!content || !transform || !transformAnchor || !lengthHandles) return;
    transform.detach();
    lengthHandles.visible = false;
    content.children.slice().forEach((child) => {
      content.remove(child);
      disposeObject(child);
    });
    const groups = new Map<string, THREE.Group>();
    const selectedSet = new Set<string>(selectedIds);
    const collidingSet = findCollidingProfileIds(items);
    const linkedScrewHoleIdsByProfile = new Map<string, Set<string>>();
    items.forEach((item) => {
      if (item.kind !== 'screw' || !item.linkedProfileId || !item.linkedHoleId) return;
      const linkedHoleIds = linkedScrewHoleIdsByProfile.get(item.linkedProfileId) || new Set<string>();
      linkedHoleIds.add(item.linkedHoleId);
      linkedScrewHoleIdsByProfile.set(item.linkedProfileId, linkedHoleIds);
    });
    const sourceStats = { total: items.filter(hasImportedSourceMesh).length, rendered: 0, hidden: 0 };
    const showMultiSelectionOutline = selectedIds.length > 1;
    items.forEach((item) => {
      if (hasImportedSourceMesh(item) && (item.importedBomOnly || item.sourceMesh?.source.visible === false)) {
        sourceStats.hidden += 1;
        return;
      }
      // BOM-only parts (mirror-frame screws & nuts) stay priced but unrendered.
      if (item.hiddenInScene) {
        sourceStats.hidden += 1;
        return;
      }
      const itemIsSelected = selectedSet.has(item.id);
      const showSelectionOutline = showMultiSelectionOutline && itemIsSelected;
      const machiningEmphasis = selectedIds.length === 0
        ? 0.72
        : selectedSet.has(item.id)
          ? 1
          : 0.24;
      const group = item.kind === 'profile'
        ? createProfileObject(
          item,
          showSelectionOutline,
          transparentProfiles || Boolean(accessoryEditMode),
          showMachiningMarks,
          machiningEmphasis,
          collidingSet.has(item.id),
          linkedScrewHoleIdsByProfile.get(item.id),
        )
        : item.kind === 'plate' || item.kind === 'pegboard' || item.kind === 'marine_board'
          ? createBoardObject(item, showSelectionOutline)
          : item.kind === 'cabinet_door'
            ? createCabinetDoorObject(item, itemIsSelected, transparentProfiles)
          : createAccessoryObject(
            item,
            showSelectionOutline,
            transparentProfiles || Boolean(accessoryEditMode),
            item.kind === 'screw' && item.linkedProfileId && item.linkedHoleId
              ? items.find((candidate) => candidate.id === item.linkedProfileId && candidate.kind === 'profile')
                ?.holes?.find((hole) => hole.id === item.linkedHoleId)?.type
              : undefined,
            item.kind === 'screw' ? items.find(candidate => candidate.id === item.linkedProfileId)
              ?.holes?.find(hole => hole.id === item.linkedHoleId)?.fastenerSeat : undefined,
          );
      if (hasImportedSourceMesh(item)) {
        let visibleMesh = false;
        group.traverseVisible(child => {
          if (!(child instanceof THREE.Mesh) || child.userData.selectionProxy || child.userData.selectionDecoration) return;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          if (child.geometry.getAttribute('position')?.count && materials.some(material => material.visible && material.colorWrite && material.opacity > 0)) visibleMesh = true;
        });
        if (visibleMesh) sourceStats.rendered += 1;
      }
      group.userData.itemId = item.id;
      group.traverse((child) => {
        child.userData.itemId = item.id;
      });
      group.position.set(item.position[0] / SCENE_SCALE, item.position[1] / SCENE_SCALE, item.position[2] / SCENE_SCALE);
      group.rotation.set(
        THREE.MathUtils.degToRad(item.rotation[0]),
        THREE.MathUtils.degToRad(item.rotation[1]),
        THREE.MathUtils.degToRad(item.rotation[2]),
      );
      content.add(group);
      groups.set(item.id, group);
    });
    studioRef.current?.update(content, items);
    setSourceRenderStats(sourceStats);
    groupsRef.current = groups;
    const selected = selectedId ? groups.get(selectedId) : undefined;
    const selectedItem = selectedId ? items.find((item) => item.id === selectedId) : undefined;
    const selectedCanMove = Boolean(
      selectedItem
      && (!selectedItem.lockedPosition || isMovableAccessoryKind(selectedItem.kind))
    );
    // A shift/box multi-selection gets the same translate gizmo, parked at the
    // centre of everything that can actually move. Auto-generated end caps and
    // cabinet doors stay out because they are owned by their host item.
    const multiMoveTargets = selectedIds.length > 1
      ? getGroupMoveTargets<DIYSceneItem>(items, selectedIds).flatMap((item) => {
        const group = groups.get(item.id);
        return group ? [{ item, group }] : [];
      })
      : [];
    multiMoveIdsRef.current = multiMoveTargets.map((entry) => entry.item.id);
    // Drill mode is a "point at the face you want drilled" gesture: the customer
    // aims at a profile surface to pick side/groove/distance. The coloured
    // translate gizmo and the length handles sit exactly on that surface, so
    // they would swallow the click and mis-place the hole. Suppress both while
    // placing holes; they come back the moment drill mode ends.
    const suppressManipulators = lightMode || isMoveGizmoSuppressed(drillMode);
    if (!suppressManipulators && selected && selectedIds.length === 1 && selectedCanMove) {
      transformAnchor.position.copy(selected.position);
      transformAnchor.userData.targetObject = selected;
      transform.attach(transformAnchor);
    } else if (!suppressManipulators && multiMoveTargets.length > 1) {
      const centre = new THREE.Vector3();
      multiMoveTargets.forEach((entry) => centre.add(entry.group.position));
      transformAnchor.position.copy(centre.divideScalar(multiMoveTargets.length));
      transformAnchor.userData.targetObject = undefined;
      transform.attach(transformAnchor);
    } else {
      transformAnchor.userData.targetObject = undefined;
    }
    syncProfileLengthHandles(
      lengthHandles,
      !suppressManipulators && selectedIds.length === 1 ? selected : undefined,
      !suppressManipulators && selectedIds.length === 1 ? selectedItem : undefined,
    );

    // Auto-fit only when scene membership gains a new *primary* item. Deleting
    // one or more items (including cascaded accessories, caps, and linked
    // screws) must preserve the customer's current zoom, orbit, and camera
    // target. Property edits and 90° rotations already preserve the same view.
    // Editing a hole on an existing profile can cascade auto-generated screws
    // (or connectors) into the scene; those are side effects of a property
    // edit, not a deliberate "add a part" gesture, so they must not re-frame
    // the camera and make the viewport jump.
    const frameSignature = items.map((item) => item.id).join('|');
    const previousItemIds = new Set(lastFrameItemIdsRef.current);
    const addedSceneItem = items.some((item) => !previousItemIds.has(item.id) && !item.autoGenerated);
    if (initialStudioView.current && items.length) {
      resetView();
      initialStudioView.current = false;
    } else if (
      items.length > 0
      && frameSignature !== lastFrameSignatureRef.current
      && addedSceneItem
      && !profileDrawTemplateRef.current
      && !accessoryPlacementTemplateRef.current
    ) {
      if ((lightMode && (!previousItemIds.size || items.some(isFlatPushSlide))) || (cornerSide && !items.some(item => previousItemIds.has(item.id)))) resetView();
      else frameAll();
    }
    lastFrameSignatureRef.current = frameSignature;
    lastFrameItemIdsRef.current = items.map((item) => item.id);
    // Compute the studio and initial camera from the closed assembly first.
    doorPreview.bind(lightPresetId, allItems, groups, columnPickerRef.current?.columns || [], SCENE_SCALE);
    const scale = humanScaleRef.current;
    if (scale?.group.visible && cameraRef.current) {
      scale.furniture.setFromObject(content);
      scale.place(cameraRef.current);
    }
    syncDoorPreviewUi();
  }, [items, allItems, selectedId, selectedIds, showMachiningMarks, transparentProfiles, accessoryEditMode, drillMode, cornerSide, lightMode, lightPresetId, doorPreview]);

  const installAccessoryFace = (candidate: AccessoryPlacementOverlay) => {
    if (!accessoryPlacementTemplate) return;
    const installed = onCommitAccessoryPlacementRef.current(accessoryPlacementTemplate, candidate.placement);
    if (installed) {
      setAccessoryPlacementOverlay(current => current.filter(entry => entry.key !== candidate.key));
      setAccessoryFaceChoice(current => current ? { ...current, keys: current.keys.filter(key => key !== candidate.key) } : null);
      setSelectedAccessoryFaceKey(null);
      setHoveredAccessoryPlacementKey(null);
      hoveredAccessoryPlacementKeyRef.current = null;
    }
    setAccessoryPlacementMessage({
      text: installed ? accessoryPlacementLabels.success : accessoryPlacementLabels.invalid,
      x: THREE.MathUtils.clamp(candidate.point.x, 120, Math.max(120, (mountRef.current?.clientWidth || 320) - 120)),
      y: Math.max(32, candidate.point.y - 30),
    });
    window.setTimeout(() => setAccessoryPlacementMessage(null), 1500);
  };

  return (
    <div
      className="relative h-[52vh] min-h-[380px] max-h-[620px] w-full bg-[#DFDCD9] sm:h-[62vh] xl:h-full xl:min-h-0 xl:max-h-none"
      data-testid="diy-assembly-viewport"
      onPointerDown={() => {
        if (operationEditor) setOperationEditor(null);
      }}
    >
      <div ref={mountRef} className="absolute inset-0 overflow-hidden" data-testid="diy-3d-canvas" />
      {sourceRenderStats.total > 0 && <div data-testid="diy-source-render-count" className={`pointer-events-none absolute left-3 z-20 rounded-xl bg-white/95 px-3 py-2 text-xs font-bold text-slate-700 shadow ${profileDrawTemplate || accessoryPlacementTemplate || drillMode ? 'top-44' : 'top-28'}`}>
        原模型部件已绘制 {sourceRenderStats.rendered}/{sourceRenderStats.total}
        {sourceRenderStats.hidden > 0 && ` · 主动隐藏 ${sourceRenderStats.hidden}`}
      </div>}
      {selectionRect && (
        <div
          className="pointer-events-none absolute z-40 border-2 border-sky-500 bg-sky-400/15"
          style={selectionRect}
          data-testid="diy-selection-marquee"
        />
      )}
      {profileDrawTemplate && profileDrawOverlay && (
        <div
          className={`pointer-events-none absolute z-[42] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border bg-white/95 px-3 py-2 text-[11px] font-black shadow-xl backdrop-blur ${profileDrawOverlay.invalid ? 'border-red-400 text-red-600' : 'border-blue-300 text-slate-800'}`}
          style={{ left: profileDrawOverlay.x, top: profileDrawOverlay.y }}
          data-testid="diy-profile-draw-length"
        >
          {profileDrawOverlay.length} mm
          {profileDrawOverlay.axis && (
            <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-600">
              {profileDrawOverlay.axis}
            </span>
          )}
          {profileDrawOverlay.snapped && (
            <span className="ml-2 text-[9px] text-amber-600">●</span>
          )}
          {profileDrawOverlay.invalid && (
            <span className="ml-2 text-[9px]">{profileDrawLabels.invalid}</span>
          )}
          <span className="ml-2 text-[9px] text-blue-600">
            {profileDrawOverlay.extending ? '2 / 2' : '1 / 2'}
          </span>
        </div>
      )}
      {profileDrawTemplate && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-[41] w-[min(520px,calc(100%-24px))] -translate-x-1/2 rounded-2xl border border-blue-200 bg-white/95 px-4 py-2.5 text-center text-[10px] font-black leading-relaxed text-slate-700 shadow-xl backdrop-blur">
          {profileDrawLabels.hint}
        </div>
      )}
      {accessoryPlacementTemplate && (
        <div
          className="pointer-events-none absolute left-1/2 top-3 z-[43] w-[min(560px,calc(100%-24px))] -translate-x-1/2 rounded-2xl border border-purple-200 bg-white/95 px-4 py-2.5 text-center text-[10px] font-black leading-relaxed text-slate-700 shadow-xl backdrop-blur"
          data-testid="diy-accessory-placement-hint"
        >
          {accessoryPlacementLabels.hint}
        </div>
      )}
      {accessoryPlacementTemplate && accessoryPlacementGroups.filter(group => !group.candidates.some(candidate => accessoryFaceChoices.some(choice => choice.key === candidate.key))).map((group) => (
        <button
          key={group.key}
          type="button"
          aria-label={group.candidates.length > 1 ? `${accessoryPlacementLabels.chooseFace} · ${group.candidates.length}` : accessoryPlacementLabels.hint}
          aria-haspopup={group.candidates.length > 1 ? 'dialog' : undefined}
          data-testid={group.candidates.length > 1 ? 'diy-accessory-placement-cluster' : 'diy-accessory-placement-candidate'}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onPointerEnter={() => {
            setHoveredAccessoryPlacementKey(group.candidates.length === 1 ? group.candidates[0].key : null);
            setAccessoryPlacementMessage(null);
          }}
          onPointerLeave={() => setHoveredAccessoryPlacementKey(selectedAccessoryFaceKey)}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (group.candidates.length > 1) {
              setAccessoryFaceChoice({ keys: group.candidates.map(candidate => candidate.key), point: group.point });
              setSelectedAccessoryFaceKey(null);
              setHoveredAccessoryPlacementKey(null);
            } else {
              installAccessoryFace(group.candidates[0]);
            }
          }}
          className={`absolute z-[44] flex h-11 w-11 items-center justify-center -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 text-sm font-black text-white shadow-[0_0_0_7px_rgba(168,85,247,0.2)] transition ${
            group.candidates.some(candidate => hoveredAccessoryPlacementKey === candidate.key)
              ? 'scale-125 border-cyan-100 bg-cyan-400/90 shadow-[0_0_0_9px_rgba(34,211,238,0.22)]'
              : 'border-purple-200 bg-purple-600/80 hover:scale-110 hover:bg-purple-500'
          }`}
          style={{ left: group.point.x, top: group.point.y }}
        >{group.candidates.length > 1 ? group.candidates.length : null}</button>
      ))}
      {accessoryPlacementTemplate && accessoryFaceChoice && accessoryFaceChoices.length > 0 && (
        <div
          role="dialog"
          aria-label={accessoryPlacementLabels.chooseFace}
          data-testid="diy-accessory-face-picker"
          onPointerDown={event => event.stopPropagation()}
          onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setAccessoryFaceChoice(null); setSelectedAccessoryFaceKey(null); setHoveredAccessoryPlacementKey(null); } }}
          className="absolute z-[46] w-[280px] max-w-[calc(100%-24px)] rounded-2xl border border-purple-200 bg-white p-3 shadow-2xl"
          style={{
            left: THREE.MathUtils.clamp(accessoryFaceChoice.point.x + 28, 12, Math.max(12, (mountRef.current?.clientWidth || 320) - 292)),
            top: THREE.MathUtils.clamp(accessoryFaceChoice.point.y - 40, 60, Math.max(60, (mountRef.current?.clientHeight || 380) - 320)),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-black text-purple-900">{accessoryPlacementLabels.chooseFace} · {accessoryFaceChoices.length}</div>
            <button type="button" aria-label={accessoryPlacementLabels.closeFaces} onClick={() => { setAccessoryFaceChoice(null); setSelectedAccessoryFaceKey(null); setHoveredAccessoryPlacementKey(null); }} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xl text-slate-500 hover:bg-slate-100">×</button>
          </div>
          <p className="mb-2 text-[11px] font-bold leading-relaxed text-slate-500">{accessoryPlacementLabels.faceHint}</p>
          <div className="max-h-[168px] space-y-2 overflow-y-auto" onPointerLeave={() => setHoveredAccessoryPlacementKey(selectedAccessoryFaceKey)}>
            {accessoryFaceChoices.map((candidate, index) => (
              <button
                key={candidate.key}
                type="button"
                data-testid="diy-accessory-face-option"
                aria-pressed={selectedAccessoryFaceKey === candidate.key}
                onPointerEnter={() => setHoveredAccessoryPlacementKey(candidate.key)}
                onFocus={() => setHoveredAccessoryPlacementKey(candidate.key)}
                onClick={() => { setSelectedAccessoryFaceKey(candidate.key); setHoveredAccessoryPlacementKey(candidate.key); }}
                className={`block min-h-12 w-full rounded-xl border-2 px-3 py-2 text-left ${selectedAccessoryFaceKey === candidate.key ? 'border-cyan-500 bg-cyan-50' : 'border-slate-100 bg-slate-50 hover:border-cyan-300'}`}
              >
                <span className="block text-xs font-black text-slate-800">{accessoryPlacementLabels.face} {index + 1} · {accessoryPlacementFaceLabel(candidate.placement)}</span>
                <span className="mt-1 block text-[10px] font-bold text-slate-500">{candidate.placement.targetProfileIds.map(id => items.find(item => item.id === id)).filter(Boolean).map(item => `${item!.variantId} · ${item!.length}mm`).join(' ↔ ')}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="diy-accessory-face-install"
            disabled={!accessoryFaceChoices.some(candidate => candidate.key === selectedAccessoryFaceKey)}
            onClick={() => { const candidate = accessoryFaceChoices.find(choice => choice.key === selectedAccessoryFaceKey); if (candidate) installAccessoryFace(candidate); }}
            className="mt-3 min-h-11 w-full rounded-xl bg-purple-600 px-3 py-2 text-sm font-black text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >{accessoryPlacementLabels.installFace}</button>
        </div>
      )}
      {accessoryPlacementTemplate && accessoryPlacementMessage && (
        <div
          className={`pointer-events-none absolute z-[45] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border bg-white/95 px-3 py-2 text-[11px] font-black shadow-xl backdrop-blur ${
            accessoryPlacementMessage.text === accessoryPlacementLabels.invalid
              ? 'border-amber-300 text-amber-700'
              : 'border-emerald-300 text-emerald-700'
          }`}
          style={{ left: accessoryPlacementMessage.x, top: accessoryPlacementMessage.y }}
          role="status"
        >
          {accessoryPlacementMessage.text}
        </div>
      )}
      {profileRelationOverlay.measurements.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 z-[12] h-full w-full overflow-visible"
          aria-hidden="true"
          data-testid="diy-profile-dimensions"
        >
          {profileRelationOverlay.measurements.filter((measurement) => measurement.kind !== 'length').map((measurement) => {
            const color = measurement.kind === 'gap' ? '#475569' : '#0284c7';
            return (
              <g key={measurement.id}>
                <line
                  x1={measurement.start.x}
                  y1={measurement.start.y}
                  x2={measurement.end.x}
                  y2={measurement.end.y}
                  stroke={color}
                  strokeWidth="1.5"
                  strokeDasharray={measurement.kind === 'length' ? undefined : '4 4'}
                />
                <circle cx={measurement.start.x} cy={measurement.start.y} r="3" fill={color} />
                <circle cx={measurement.end.x} cy={measurement.end.y} r="3" fill={color} />
              </g>
            );
          })}
        </svg>
      )}
      {profileRelationOverlay.measurements.map((measurement) => (
        <div
          key={`${measurement.id}:label`}
          className={`pointer-events-none absolute z-[13] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border bg-white/95 px-2.5 py-1 text-[11px] font-black shadow-md backdrop-blur ${
            measurement.kind === 'gap'
              ? 'border-slate-300 text-slate-700'
              : 'border-sky-400 text-slate-800'
          }`}
          style={{
            left: measurement.labelPoint.x,
            top: measurement.labelPoint.y,
          }}
        >
          {measurement.label}
        </div>
      ))}
      {accessoryEditMode && accessoryEditOverlay.map((joint) => {
        const label = joint.status === 'installed'
          ? connectionGenerationLabels.installed
          : joint.status === 'replace'
            ? connectionGenerationLabels.replaceable
            : connectionGenerationLabels.addable;
        const symbol = joint.status === 'installed' ? '✓' : joint.status === 'replace' ? '↻' : '+';
        return (
          <button
            key={`${accessoryEditMode}:${joint.key}`}
            type="button"
            data-testid={`diy-accessory-joint-${joint.status}`}
            aria-label={label}
            title={label}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onApplyConnectionAtJointRef.current(accessoryEditMode, joint.key);
            }}
            className={`absolute z-[18] flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg border-2 text-sm font-black text-white shadow-[0_0_0_5px_rgba(168,85,247,0.18)] transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-white ${
              joint.status === 'installed'
                ? 'border-emerald-200 bg-emerald-500/90 shadow-[0_0_0_5px_rgba(16,185,129,0.18)]'
                : joint.status === 'replace'
                  ? 'border-orange-200 bg-orange-500/90 shadow-[0_0_0_5px_rgba(249,115,22,0.2)]'
                  : 'border-purple-200 bg-purple-600/90'
            }`}
            style={{ left: joint.point.x, top: joint.point.y }}
          >
            {symbol}
          </button>
        );
      })}
      {!lightMode && selectedSceneItem && selectedIds.length === 1 && !selectedSceneItem.lockedPosition && !drillMode && (
        <div
          className="absolute left-3 top-28 z-20 w-[190px] rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-xl backdrop-blur"
          data-testid="diy-scene-rotation-toolbar"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="mb-2 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500">
            <Rotate3D className="h-3.5 w-3.5 text-blue-600" />
            {interactionLabels.sceneRotation}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {rotationLabels.map((label, axisIndex) => (
              <button
                key={label}
                type="button"
                title={label}
                aria-label={label}
                data-testid={`diy-scene-rotate-${axisIndex}`}
                onClick={() => onRotateQuarterTurnRef.current(selectedSceneItem.id, axisIndex as RotationAxisIndex)}
                className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-1 text-[9px] font-black text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: ['#ef4444', '#22c55e', '#3b82f6'][axisIndex] }}
                />
                90°
              </button>
            ))}
          </div>
        </div>
      )}
      {collidingProfileIds.size > 0 && (
        <div
          className="pointer-events-auto absolute bottom-3 right-3 z-30 flex max-w-[390px] flex-col items-center gap-2 rounded-2xl border border-red-300 bg-red-50/95 px-4 py-2.5 text-center text-[11px] font-black leading-relaxed text-red-700 shadow-xl backdrop-blur"
          data-testid="diy-interference-warning"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <span>{collidingProfileIds.size} × {interactionLabels.interferenceWarning}</span>
          {onRepairInterference && (
            <button
              type="button"
              data-testid="diy-repair-interference-btn"
              onClick={onRepairInterference}
              className="rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:bg-red-500"
            >
              {repairInterferenceLabel}
            </button>
          )}
        </div>
      )}
      {collidingProfileIds.size === 0 && (
        <div
          className="pointer-events-none absolute bottom-3 right-3 z-20 max-w-[calc(100%-24px)] rounded-2xl border border-slate-700 bg-slate-950/95 px-3 py-3 text-white shadow-2xl shadow-slate-950/25"
          data-testid="diy-scene-control-hint"
        >
          <div className="flex flex-wrap items-center gap-2">
            <MousePointer2 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-black leading-none">
              {[...(doorAction ? [displayLabels.toggleDoor] : []), interactionLabels.orbit, interactionLabels.pan, interactionLabels.zoom].map((label) => (
                <span key={label} className="whitespace-nowrap rounded-lg border border-white/15 bg-white/10 px-2 py-1.5">
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      {holeDraft && (
        <div
          className="absolute z-40 w-[280px] -translate-x-1/2 rounded-2xl border border-blue-200 bg-white/95 p-3 shadow-2xl backdrop-blur"
          style={{ left: holeDraft.x, top: holeDraft.y }}
          onPointerDown={(event) => event.stopPropagation()}
          data-testid="diy-hole-position-editor"
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
              {drillEditorLabels.position}
            </span>
            <span className="rounded-full bg-blue-50 px-2 py-1 text-[9px] font-black text-blue-700">
              {holeDraft.side} · P{holeDraft.physicalGrooveIndex + 1}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <DraftNumberInput
              type="number"
              min={5}
              max={Math.max(5, holeDraft.lengthMm - 5)}
              value={holeDraft.valueMm}
              autoFocus
              aria-label={drillEditorLabels.position}
              onChange={(event) => setHoleDraft((current) => current ? {
                ...current,
                valueMm: Number(event.target.value) || 0,
              } : current)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') applyHoleDraft();
                if (event.key === 'Escape') setHoleDraft(null);
              }}
              className="min-w-0 flex-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-right text-sm font-black text-slate-900 outline-none focus:border-blue-500"
            />
            <span className="text-[10px] font-black text-slate-400">mm</span>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-[10px] font-black text-slate-600">
            <span>{drillEditorLabels.left} {THREE.MathUtils.clamp(Math.round(holeDraft.valueMm), 5, Math.max(5, holeDraft.lengthMm - 5))}mm</span>
            <span className="text-blue-400">↔</span>
            <span>{drillEditorLabels.right} {Math.max(0, holeDraft.lengthMm - THREE.MathUtils.clamp(Math.round(holeDraft.valueMm), 5, Math.max(5, holeDraft.lengthMm - 5)))}mm</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setHoleDraft(null)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-[10px] font-black text-slate-600 hover:bg-slate-50"
            >
              {drillEditorLabels.cancel}
            </button>
            <NumericActionButton
              type="button"
              onClick={applyHoleDraft}
              className="rounded-xl bg-blue-600 px-3 py-2 text-[10px] font-black text-white hover:bg-blue-500"
            >
              {drillEditorLabels.confirm}
            </NumericActionButton>
          </div>
        </div>
      )}
      {operationEditor && (
        <div
          className={`absolute z-40 -translate-x-1/2 border border-sky-300 bg-sky-100/95 font-black text-slate-800 shadow-lg backdrop-blur ${
            operationEditor.kind === 'move' && operationEditor.dragging
              ? 'w-auto rounded-md px-2 py-1 text-[11px]'
              : operationEditor.kind === 'move'
                ? 'w-[184px] rounded-xl px-2 py-2'
                : 'w-[230px] rounded-2xl p-3'
          }`}
          style={{ left: operationEditor.x, top: operationEditor.y }}
          onPointerDown={(event) => event.stopPropagation()}
          data-testid={operationEditor.kind === 'move' && operationEditor.dragging ? 'diy-live-axis-distance' : undefined}
        >
          {operationEditor.kind === 'move' && operationEditor.dragging ? (
            <span>{operationEditor.valueMm > 0 ? '+' : ''}{operationEditor.valueMm.toFixed(1)}mm</span>
          ) : operationEditor.kind === 'move' ? (
            <div className="flex items-center gap-1.5">
              <span className="shrink-0 text-[8px] font-black text-slate-500">
                {operationLabels.move}{operationEditor.moveTargetIds && operationEditor.moveTargetIds.length > 1 ? ` · ${operationEditor.moveTargetIds.length}` : ''}
              </span>
              <DraftNumberInput
                type="number"
                aria-label={operationLabels.move}
                data-testid="diy-operation-value"
                value={operationEditor.valueMm}
                onChange={(event) => setOperationEditor((current) => current ? {
                  ...current,
                  valueMm: Number(event.target.value) || 0,
                } : current)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') applyOperationEditor();
                  if (event.key === 'Escape') setOperationEditor(null);
                }}
                className="w-14 min-w-0 rounded-md border border-blue-200 bg-white px-1.5 py-1 text-right text-[11px] font-black text-slate-900 outline-none focus:border-blue-500"
              />
              <span className="shrink-0 text-[9px] font-black text-slate-400">mm</span>
              <NumericActionButton
                type="button"
                data-testid="diy-operation-apply"
                onClick={() => applyOperationEditor()}
                className="shrink-0 rounded-md bg-blue-600 px-2 py-1 text-[9px] font-black text-white hover:bg-blue-500"
              >
                {operationLabels.apply}
              </NumericActionButton>
            </div>
          ) : (
            <>
              <div className="mb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">
                {operationEditor.kind === 'length' ? operationLabels.length : operationLabels.move}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  ref={operationInputRef}
                  type="text"
                  inputMode="numeric"
                  aria-label={operationEditor.kind === 'length' ? operationLabels.length : operationLabels.move}
                  data-testid="diy-operation-value"
                  value={operationEditor.draftValue ?? String(operationEditor.valueMm)}
                  onChange={(event) => setOperationEditor((current) => current ? {
                    ...current,
                    draftValue: event.target.value,
                    error: undefined,
                  } : current)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') applyOperationEditor();
                    if (event.key === 'Escape') setOperationEditor(null);
                  }}
                  className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-right text-xs font-black text-slate-900 outline-none focus:border-blue-500"
                />
                <span className="text-[10px] font-black text-slate-400">mm</span>
                <NumericActionButton
                  type="button"
                  data-testid="diy-operation-apply"
                  onClick={() => applyOperationEditor()}
                  className="rounded-lg bg-blue-600 px-2 py-1.5 text-[10px] font-black text-white hover:bg-blue-500"
                >
                  {operationLabels.apply}
                </NumericActionButton>
              </div>
              {operationEditor.error && (
                <div
                  role="alert"
                  data-testid="diy-operation-error"
                  className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[9px] font-black leading-relaxed text-red-600"
                >
                  {operationEditor.error}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {accessoryEditMode && !connectionMenuOpen && (
        <div
          className="absolute right-3 top-28 z-30 flex items-center gap-1.5 rounded-2xl border border-purple-300 bg-white/95 p-1.5 shadow-xl backdrop-blur"
          data-testid="diy-accessory-edit-status"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <span className="rounded-xl bg-purple-100 px-2.5 py-2 text-[10px] font-black text-purple-800">
            {accessoryEditMode === 'corner_bracket'
              ? connectionGenerationLabels.cornerBracket
              : accessoryEditMode === 'slot_connector'
                ? connectionGenerationLabels.slotConnector
                : connectionGenerationLabels.drillTap}
          </span>
          <button
            type="button"
            data-testid="diy-apply-all-accessory-joints-toolbar"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onGenerateConnections(accessoryEditMode);
            }}
            onClick={(event) => {
              // Keyboard activation has detail 0 and does not emit the pointer
              // gesture above. Mouse/pointer activation is handled on down so
              // the canvas cannot consume the action first.
              if (event.detail === 0) onGenerateConnections(accessoryEditMode);
            }}
            className="rounded-xl bg-purple-600 px-2.5 py-2 text-[10px] font-black text-white transition hover:bg-purple-500"
          >
            {connectionGenerationLabels.applyAll}
          </button>
          <button
            type="button"
            data-testid="diy-delete-all-accessory-joints-toolbar"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onDeleteConnections(accessoryEditMode);
            }}
            onClick={(event) => {
              if (event.detail === 0) onDeleteConnections(accessoryEditMode);
            }}
            className="rounded-xl border border-rose-300 bg-white px-2.5 py-2 text-[10px] font-black text-rose-600 transition hover:bg-rose-50"
          >
            {connectionGenerationLabels.deleteAll}
          </button>
          <button
            type="button"
            data-testid="diy-exit-accessory-edit-toolbar"
            aria-label={connectionGenerationLabels.exit}
            title={connectionGenerationLabels.exit}
            onClick={() => setAccessoryEditMode(null)}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-sm font-black text-slate-500 transition hover:bg-slate-50"
          >
            ×
          </button>
        </div>
      )}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
        {hasLightDoors && (
          <div className="flex items-center overflow-hidden rounded-xl border border-brand-200 bg-white/95 shadow-lg backdrop-blur">
            {doorAction && (
              <button
                type="button"
                data-testid="diy-toggle-doors"
                onClick={() => toggleDoor()}
                title={doorAction === 'close' ? displayLabels.closeDoors : displayLabels.openDoors}
                aria-label={doorAction === 'close' ? displayLabels.closeDoors : displayLabels.openDoors}
                className="flex items-center gap-1.5 border-r border-brand-100 px-3 py-2 text-[11px] font-black text-brand-700 transition hover:bg-brand-50"
              >
                {doorAction === 'close' ? <DoorClosed size={15} /> : <DoorOpen size={15} />}
                <span className="hidden md:inline">{doorAction === 'close' ? displayLabels.closeDoors : displayLabels.openDoors}</span>
              </button>
            )}
            {onToggleDoorsHidden && (
              <button
                type="button"
                data-testid="diy-toggle-doors-hidden"
                aria-pressed={doorsHidden}
                onClick={onToggleDoorsHidden}
                title={doorsHidden ? displayLabels.showDoors : displayLabels.hideDoors}
                aria-label={doorsHidden ? displayLabels.showDoors : displayLabels.hideDoors}
                className={`flex items-center gap-1.5 px-3 py-2 text-[11px] font-black transition ${
                  doorsHidden
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-700 hover:bg-brand-50 hover:text-brand-700'
                }`}
              >
                {doorsHidden ? <Eye size={15} /> : <EyeOff size={15} />}
                <span className="hidden md:inline">{doorsHidden ? displayLabels.showDoors : displayLabels.hideDoors}</span>
              </button>
            )}
          </div>
        )}
        {!lightMode && (
          <button
            type="button"
            onClick={() => setTransparentProfiles((current) => !current)}
            title={displayLabels.transparentProfiles}
            aria-label={displayLabels.transparentProfiles}
            aria-pressed={transparentProfiles}
            data-testid="diy-transparent-profiles"
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-black shadow-lg backdrop-blur transition ${
              transparentProfiles
                ? 'border-sky-400 bg-sky-500 text-white'
                : 'border-slate-200 bg-white/95 text-slate-700 hover:border-sky-300 hover:text-sky-700'
            }`}
          >
            <Eye className="h-4 w-4" />
            <span className="hidden md:inline">{displayLabels.transparentProfiles}</span>
          </button>
        )}
        <button
          type="button"
          onClick={resetView}
          title={resetViewLabel}
          aria-label={resetViewLabel}
          data-testid="diy-reset-view"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] font-black text-slate-700 shadow-lg backdrop-blur transition hover:border-blue-300 hover:text-blue-700"
        >
          <Home className="h-4 w-4" />
          <span className="hidden sm:inline">{resetViewLabel}</span>
        </button>
        <button
          type="button"
          onClick={frameAll}
          title={frameAllLabel}
          aria-label={frameAllLabel}
          data-testid="diy-frame-all"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] font-black text-slate-700 shadow-lg backdrop-blur transition hover:border-blue-300 hover:text-blue-700"
        >
          <Box className="h-4 w-4" />
          <span className="hidden sm:inline">{frameAllLabel}</span>
        </button>
      </div>
      {contextMenu && (
        <div
          className="absolute z-30 w-36 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div className="px-2 pb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">{rotationMenuTitle}</div>
          {rotationLabels.map((label, axisIndex) => (
            <button
              key={label}
              onClick={() => {
                onRotateQuarterTurnRef.current(contextMenu.id, axisIndex as RotationAxisIndex);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-black text-slate-700 transition hover:bg-blue-50 hover:text-blue-700"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: ['#ef4444', '#22c55e', '#3b82f6'][axisIndex] }}
              />
              {label}
            </button>
          ))}
          <div className="my-1 border-t border-slate-100" />
          <button
            onClick={() => {
              onDeleteRef.current(contextMenu.id);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-black text-red-600 transition hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />{deleteLabel}
          </button>
        </div>
      )}
      {snapHint && (
        <div className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 rounded-full bg-sky-500 px-4 py-2 text-[11px] font-black text-white shadow-xl shadow-sky-500/30 ${collidingProfileIds.size > 0 ? 'bottom-28' : 'bottom-4'}`}>
          {snapHint}
        </div>
      )}
      {!lightMode && showMachiningMarks && (
        <div className="designer-legend pointer-events-none absolute bottom-3 left-3 z-20 rounded-2xl border border-white/80 bg-white/88 px-3 py-2 shadow-lg backdrop-blur">
          <div className="mb-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-slate-400">
            {displayLabels.machiningLegend}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] font-black text-slate-600">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-slate-500 bg-slate-950" />
              {displayLabels.through}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-full border-[3px] border-amber-500 bg-slate-950" />
              {displayLabels.countersunk}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-full border-2 border-dashed border-rose-500 bg-slate-950" />
              {displayLabels.threaded}
            </span>
            <span className="flex items-center gap-1 text-red-600">
              <span className="h-3 w-3 rounded-full border-2 border-dashed border-red-500" />
              {displayLabels.tapping}
            </span>
          </div>
        </div>
      )}
      {renderError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-100 p-8 text-center">
          <div className="max-w-sm rounded-2xl border border-red-200 bg-white p-6 text-sm font-bold text-red-700 shadow-xl">{renderError}</div>
        </div>
      )}
    </div>
  );
};

const getShelfSupportFinishLabel = (item: DIYSceneItem, t: Record<string, string>) => (
  item.finish === 'electrophoretic'
    ? t.shelfSupportElectrophoretic
    : item.finish === 'powder'
      ? t.shelfSupportPowder
      : t.shelfSupportOxidized
);

const getItemLabel = (item: DIYSceneItem, language: Language) => {
  if (item.catalogPreviewOnly && item.originalCartItem) return `${item.originalCartItem.product.name[language]} · ${language === 'cn' ? '商品示意' : 'Catalog preview'}`;
  if (item.catalogPreviewOnly && item.printerPreview) {
    const { part, modelId } = item.printerPreview;
    const model = getPrinterModelGroup(modelId);
    const label = {
      body: { cn: '打印机示意', en: 'Printer preview', jp: 'プリンター見本' },
      window: { cn: '前视窗示意', en: 'Front glass preview', jp: '前面ガラス見本' },
      ams: { cn: '顶置多色盒示意', en: 'Multicolor unit preview', jp: '上部マルチカラー装置見本' },
    }[part]?.[language];
    if (label) return `${getPrinterBrandMeta(model.brandId).name[language]} ${model.name} · ${label}`;
  }
  const t = TEXT[language];
  if (item.kind === 'imported_component') {
    // A source part the owner has identified as a numbered catalog accessory is
    // named by the catalog, not by the source model's own component name, so
    // the scene list and the accessory list say the same thing.
    const linked = getImportedComponentPrice(item).linkedAccessory;
    if (linked) return `${linked.name[language]} · ${getAccessoryRowSeriesLabel(linked, language)}`;
    const base = item.name || item.sourceMesh?.source.componentName || t.importedSourcePart;
    const upgradedWheel = normalizeWheelGrade(item.wheelGrade) === 'upgraded'
      && classifyImportedComponent({
        semanticType: item.sourceMesh?.source.semanticType,
        componentName: item.sourceMesh?.source.componentName || item.name,
        catalogItemId: item.partCatalogRef?.catalogItemId,
        sourceRecordId: item.partCatalogRef?.sourceRecordId,
      }) === 'caster';
    return upgradedWheel ? `${base} · ${t.wheelUpgraded}` : base;
  }
  if (item.kind === 'profile') return `${item.variantId || '2020'} · ${item.length || 0}mm`;
  if (item.kind === 'plate') return `${t.plate} · ${item.width}×${item.height}`;
  if (item.kind === 'pegboard') return `${t.pegboard} · ${item.width}×${item.height}`;
  if (item.kind === 'marine_board' && item.pegHolePattern) return `${t.marine} · ${t.pegboard} · ${item.width}×${item.height}`;
  if (item.kind === 'marine_board') return `${t.marine} · ${item.width}×${item.height}`;
  if (item.kind === 'cabinet_door') {
    const materialLabel = item.doorMaterial === 'marine'
      ? t.doorMarine
      : item.doorMaterial === 'pegboard' ? t.doorPegboard : t.doorAluminum;
    const overlayLabel = item.doorOverlay === 'half'
      ? t.doorHalfOverlay
      : item.doorOverlay === 'inset' ? t.doorInsetOverlay : t.doorFullOverlay;
    const leafLabel = item.doorLeafMode === 'double'
      ? item.doorPairSide === 'right' ? t.doorPairRightLeaf : t.doorPairLeftLeaf
      : t.doorSingleLeaf;
    return `${materialLabel} · ${item.width}×${item.height} · ${leafLabel} · ${overlayLabel} · ${item.openingSide === 'right' ? t.doorRightOpen : t.doorLeftOpen}`;
  }
  if (item.kind === 'shelf_support' && isFlatPushSlide(item)) {
    return `${language === 'cn' ? '平装反弹轨 · 试样一对' : language === 'jp' ? '試作用底付けプッシュレール・左右組' : 'Flat push-to-open runners · trial pair'} · ${item.length} mm`;
  }
  if (item.kind === 'shelf_support') return isBoardShelfSupport(item)
    ? `${item.shelfSupportType === 'board_18mm' ? t.board18ShelfSupport : t.board12ShelfSupport} · ¥${boardShelfSupportPrice(item).toFixed(1)}/${t.kitUnit}`
    : item.shelfSupportType === 'drawer_slide_pair'
      ? `三节滚珠抽屉滑轨 · 左右1套 · ${item.length || item.thickness || 0}mm`
      : item.shelfSupportType === 'linear_shaft'
      ? `Ø${item.shaftDiameterMm || 8}直线光轴 · ${item.length || item.thickness || 0}mm`
      : item.shelfSupportType === 'shaft_support_sk8'
        ? 'SK8单轴支座 · 固定库1:1'
        : item.shelfSupportType === 'shaft_support_shf8'
          ? 'SHF8法兰式支座 · 固定库1:1'
    : `${t.shelfSupport} · ${item.thickness || 0}mm · ${getShelfSupportFinishLabel(item, t)}`;
  if (item.kind === 'connector') return `${t.connector} · ${item.accessoryProfileSize || '2020'}`;
  if (item.kind === 'extruded_connector') return `${t.extrudedConnector} · ${item.accessoryProfileSize || '2020'}`;
  if (item.kind === 'l_connector') return `${t.lConnector} · ${item.accessoryProfileSize || '2020'}`;
  if (item.kind === 't_connector') return `${t.tConnector} · ${item.accessoryProfileSize || '2020'}`;
  if (item.kind === 'hidden_connector') return `${t.hiddenConnector} · ${item.accessoryProfileSize || '2020'}`;
  if (item.kind === 'tee_connector') return `${t.teeConnector} · ${item.accessoryProfileSize || '2020'}`;
  if (item.kind === 'screw') {
    const label = item.screwHead === 'socket_cylinder'
      ? t.socketCylinderScrew
      : item.screwHead === 'flat_socket'
        ? t.flatSocketScrew
      : item.screwHead === 'button_socket'
        ? t.buttonSocketScrew
        : t.screw;
    const orderSpec = designerScrewOrderSpec(item);
    const kitSuffix = orderSpec.includesElasticFastener && item.fastenerSeat !== 'internal_slot' ? ` + ${t.elasticFastener}` : '';
    const manual = findManualScrew(item.variantId);
    if (manual) return manualScrewLabel(manual, language);
    const manualNut = findManualNut(item.variantId);
    if (manualNut) return manualNutLabel(manualNut, language);
    return `${label} · ${orderSpec.threadSize}×${orderSpec.lengthMm}${kitSuffix}${item.linkedHoleId ? ` · ${t.linkedHole}` : ''}`;
  }
  if (item.kind === 'caster') {
    return `${t.caster} · ${item.accessoryThreadSize || 'M8'} · ${item.hasBrake ? t.casterWithBrake : t.casterWithoutBrake}`
      + (normalizeWheelGrade(item.wheelGrade) === 'upgraded' ? ` · ${t.wheelUpgraded}` : '');
  }
  if (item.kind === 'foot') return `${t.foot} · ${Math.round(item.height || 60)}mm`;
  if (item.kind === 'end_cap') {
    const endLabel = item.attachedEnd === 'right' ? t.rightEnd : t.leftEnd;
    return `${t.endCap} · ${item.variantId || item.accessoryProfileSize || '2020'} · ${endLabel}`;
  }
  return t.foot;
};

interface ProjectDisplayGroup {
  key: string;
  items: DIYSceneItem[];
  representative: DIYSceneItem;
  quantity: number;
}

const isGroupableProjectAccessory = (item: DIYSceneItem) => (
  isNo3ShelfBracket(item) || isConnectionAccessoryKind(item.kind)
  || item.kind === 'screw'
  || item.kind === 'foot'
  || item.kind === 'caster'
  || item.kind === 'end_cap'
  || item.kind === 'shelf_support'
);

const projectAccessorySpecKey = (item: DIYSceneItem) => JSON.stringify({
  kind: item.kind,
  name: item.name,
  profileSize: item.accessoryProfileSize || '',
  colorId: item.colorId || '',
  ...surfaceSnapshotFields(item),
  anodizedFinish: item.anodizedFinish,
  finish: item.finish || '',
  shelfSupportType: item.shelfSupportType || '',
  fixedReferenceId: item.fixedReferenceId || '',
  shaftDiameterMm: Number(item.shaftDiameterMm || 0),
  width: Number(item.width || 0),
  height: Number(item.height || 0),
  thickness: Number(item.thickness || 0),
  screwHead: item.screwHead || '',
  accessoryThreadSize: item.accessoryThreadSize || '',
  hasBrake: Boolean(item.hasBrake),
  attachedEnd: item.kind === 'end_cap' ? item.attachedEnd || '' : '',
  accessoryPrice: Number(item.accessoryPrice || 0),
});

const projectProfileSpecKey = (item: DIYSceneItem) => JSON.stringify({
  kind: item.kind,
  variantId: item.variantId || '',
  length: Number(item.length || 0),
  colorId: item.colorId || '',
  ...surfaceSnapshotFields(item),
  aPillarMilling: item.aPillarMilling,
  machining: getRotationallyCanonicalMachiningKey({
    variantId: item.variantId,
    holes: item.holes,
    tappingLeft: item.tappingLeft,
    tappingRight: item.tappingRight,
  }),
});

const groupProjectItemsForDisplay = (sourceItems: DIYSceneItem[]): ProjectDisplayGroup[] => {
  const groups: ProjectDisplayGroup[] = [];
  const groupedIndex = new Map<string, number>();
  sourceItems.forEach((item) => {
    const isGroupable = item.kind === 'profile' || isGroupableProjectAccessory(item);
    if (!isGroupable) {
      groups.push({ key: item.id, items: [item], representative: item, quantity: item.quantity });
      return;
    }
    // Profile scene position/rotation and generated location remarks are not
    // manufacturing differences. The editable source items remain separate;
    // only this project-summary surface is compacted.
    const key = item.kind === 'profile'
      ? projectProfileSpecKey(item)
      : projectAccessorySpecKey(item);
    const existingIndex = groupedIndex.get(key);
    if (existingIndex === undefined) {
      groups.push({ key, items: [item], representative: item, quantity: item.quantity });
      groupedIndex.set(key, groups.length - 1);
      return;
    }
    groups[existingIndex].items.push(item);
    groups[existingIndex].quantity += item.quantity;
  });
  return groups;
};

const getProfileMachiningSummary = (item: DIYSceneItem, language: Language) => {
  if (item.kind !== 'profile') return '';
  const t = TEXT[language];
  const holeCounts = (item.holes || []).reduce<Record<HoleType, number>>((counts, hole) => {
    counts[hole.type] += 1;
    return counts;
  }, { through: 0, countersunk: 0, threaded: 0, custom: 0 });
  const holeSummary = ([
    ['through', t.through],
    ['countersunk', t.countersunk],
    ['threaded', t.threaded],
    ['custom', holeTypeName('custom',language)],
  ] as Array<[HoleType, string]>)
    .filter(([type]) => holeCounts[type] > 0)
    .map(([type, label]) => `${label} ${holeCounts[type]}`);
  const tappingSummary = item.tappingLeft && item.tappingRight
    ? t.bothEndTapping
    : item.tappingLeft
      ? t.leftEndTapping
      : item.tappingRight
        ? t.rightEndTapping
        : '';
  return [...holeSummary, tappingSummary, describeAPillarMilling(item.variantId || '2020', item.length || 1000, item.aPillarMilling, language)].filter(Boolean).join(' · ');
};

const profileFinishForColor = (colorId: string) => (colorId === 'natural' ? 'oxidized' : 'powder');

const getCabinetDoorPricing = (item: DIYSceneItem, user?: User | null) => {
  const membership = normalizeMembershipLevel(user?.membershipLevel);
  const areaSqm = ((item.width || 0) * (item.height || 0)) / 1_000_000;
  const chargedArea = areaSqm > 0 && areaSqm < MIN_BOARD_AREA ? MIN_BOARD_AREA : areaSqm;
  const material = item.doorMaterial || 'aluminum';
  const materialThickness = material === 'marine' ? Math.max(12, item.thickness || 18) : 2;
  const thickness = material === 'marine' ? materialThickness : CABINET_DOOR_DEPTH_MM;
  const unitRate = material === 'aluminum'
    ? (membership === 'vip_plus' ? VIP_PLUS_ALUMINUM_DOOR_PRICE : ALUMINUM_PLATE_PRICE[2])
    : material === 'pegboard'
      ? (membership === 'vip_plus' ? VIP_PLUS_PEGBOARD_DOOR_PRICE : PEGBOARD_PRICE[2])
      : marineRateForItem(item, materialThickness) + (isMarineNaturalColor(item.colorId) ? 0 : MARINE_COLOR_SURCHARGE);
  const hingeCount = getDoorHingePositions(item.height || 0).length;
  const hingeFee = hingeCount * DOOR_HINGE_UNIT_PRICE;
  return {
    areaSqm,
    chargedArea,
    thickness,
    materialThickness,
    unitRate,
    hingeCount,
    hingeFee,
    unitPrice: Number((chargedArea * unitRate + hingeFee).toFixed(1)),
  };
};

export const calculatePrice = (item: DIYSceneItem, user?: User | null) => {
  const quantity = Math.max(1, item.quantity || 1);
  const originalRow = originalCartRowForSceneItem(item);
  if (originalRow) return originalRow.totalPrice;
  if (item.catalogPreviewOnly) return 0;
  if (item.kind === 'profile') {
    const variant = PROFILE_VARIANTS.find((entry) => entry.id === item.variantId) || PROFILE_VARIANTS[0];
    const membership = normalizeMembershipLevel(user?.membershipLevel);
    const material = ((item.length || 1000) / 1000) * getProfilePricePerMeter(variant.id, item.surfaceProcess ? (item.finish || profileFinishForColor(item.colorId)) : profileFinishForColor(item.colorId), membership);
    const milling = ((item.length || 1000) / 1000) * (getAPillarMillingSpec(item.variantId || '2020', item.aPillarMilling?.specId)?.feePerMeter || 0);
    const holes = (item.holes || []).reduce((sum, hole) => sum + (
      hole.type === 'threaded' ? PROFILE_MACHINING_RATES.threaded_hole_count :
      hole.type === 'countersunk' ? PROFILE_MACHINING_RATES.countersunk_count : PROFILE_MACHINING_RATES.through_hole_count
    ), 0);
    const tapping = (sceneTappingPorts(item, 'left').filter(Boolean).length + sceneTappingPorts(item, 'right').filter(Boolean).length)
      * PROFILE_MACHINING_RATES.end_tapping;
    const danger = membership !== 'vip_plus' && (item.length || 0) > 20 && (item.length || 0) <= 100 ? 5 : 0;
    return roundProfilePrice(roundProfilePrice(material + milling + holes + tapping + danger) * quantity);
  }
  if (item.kind === 'plate' || item.kind === 'pegboard' || item.kind === 'marine_board') {
    const area = Math.max(MIN_BOARD_AREA, ((item.width || 0) * (item.height || 0)) / 1_000_000);
    const thickness = item.thickness || (item.kind === 'marine_board' ? 18 : 2);
    const rate = designerBoardRate(item, thickness);
    if (item.kind === 'marine_board') return Number((roundMarineUnitPrice(area * rate) * quantity).toFixed(1));
    return Number((area * rate * quantity).toFixed(1));
  }
  if (item.kind === 'cabinet_door') return getCabinetDoorPricing(item, user).unitPrice * quantity;
  if (item.kind === 'shelf_support') {
    const unitPrice = isBoardShelfSupport(item)
      ? boardShelfSupportPrice(item)
      : isFixedRackHardware(item)
        ? Number(item.accessoryPrice || 0)
        : getShelfSupportUnitPrice(item.thickness || 0, item.finish || 'oxidized');
    return Number((unitPrice * quantity).toFixed(2));
  }
  if (item.kind === 'caster') return Number((getCasterUnitPrice(item) * quantity).toFixed(1));
  if (item.kind === 'foot') return Number((FOOT_UNIT_PRICE * quantity).toFixed(1));
  const membershipLevel = user?.membershipLevel;
  if (item.kind === 'end_cap') return Number((getEndCapUnitPrice(item, membershipLevel) * quantity).toFixed(1));
  // Both hand-picked and hole-linked screws resolve through the same catalog.
  if (item.kind === 'screw') {
    return Number((resolveScrewItemUnitPrice(item, undefined, membershipLevel).unitPrice * quantity).toFixed(2));
  }
  // Imported source components keep their own recorded identity; a part whose
  // price is not confirmed yet stays at ¥0 instead of inventing a number.
  if (item.kind === 'imported_component') {
    return roundKitMoney(getImportedComponentPrice(item, membershipLevel).unitPrice * quantity + kitLinesTotal(getDesignerKitLines(item, 'cn', membershipLevel)));
  }
  const standardAccessoryPrice = getStandardAccessoryUnitPrice(item, membershipLevel);
  return roundKitMoney(Number((((standardAccessoryPrice ?? item.accessoryPrice) || 0) * quantity).toFixed(1)) + kitLinesTotal(getDesignerKitLines(item, 'cn', membershipLevel)));
};

interface NumberFieldProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  deferCommit?: boolean;
  invalidMessage?: string;
  onInvalid?: () => void;
  onChange: (value: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  deferCommit = false,
  invalidMessage,
  onInvalid,
  onChange,
}) => {
  return (
    <label className="block">
      <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">{label}</span>
      <DraftNumberInput type="number" value={value} min={min} max={max} step={step}
        deferCommit={deferCommit}
        onChange={event => onChange(Number(event.target.value))}
        onInvalid={onInvalid}
        title={invalidMessage}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:border-blue-500 focus:ring-blue-100" />
    </label>
  );
};

const withImportedProfileEndTapping = (source: DIYSceneItem[], importedProfileIds: string[]) => {
  const importedIds = new Set(importedProfileIds);
  return source.map((item) => {
    if (item.kind === 'profile' && importedIds.has(item.id)) {
      return { ...item, tappingLeft: true, tappingRight: true };
    }
    // Tapping is now explicitly customer-requested, not owned by a removable cap or tee.
    if (item.kind === 'end_cap' && item.autoAddedTapping
      && item.attachedProfileIds?.some((id) => importedIds.has(id))) {
      return { ...item, autoAddedTapping: false };
    }
    if (item.kind === 'tee_connector' && item.autoTappedEnds?.some(Boolean)
      && item.attachedProfileIds?.some((id) => importedIds.has(id))) {
      return {
        ...item,
        autoTappedEnds: item.attachedProfileIds.map((id, idx) => (importedIds.has(id) ? null : (item.autoTappedEnds?.[idx] ?? null))),
      };
    }
    return item;
  });
};

const removeItemsWithOwnedEndTapping = (source: DIYSceneItem[], requestedIds: Set<string>, removeLinkedHoles = false) => {
  const removedProfileIds = new Set(source
    .filter((item) => requestedIds.has(item.id) && item.kind === 'profile')
    .map((item) => item.id));
  const removalIds = new Set(requestedIds);
  // A linked screw is the clickable representation of its machining hole.
  // The customer chooses whether deleting it also removes its machining hole.
  // Scope by BOTH profile and hole: imported profiles may reuse local hole IDs.
  const removedHoleIdsByProfile = new Map<string, Set<string>>();
  source.forEach((item) => {
    if (!removeLinkedHoles || !requestedIds.has(item.id) || item.kind !== 'screw' || !item.linkedProfileId || !item.linkedHoleId) return;
    const holeIds = removedHoleIdsByProfile.get(item.linkedProfileId) || new Set<string>();
    holeIds.add(item.linkedHoleId);
    removedHoleIdsByProfile.set(item.linkedProfileId, holeIds);
  });
  source.forEach((item) => {
    if (item.kind === 'screw' && item.linkedProfileId && item.linkedHoleId
      && removedHoleIdsByProfile.get(item.linkedProfileId)?.has(item.linkedHoleId)) {
      removalIds.add(item.id);
    }

    if (
      item.attachmentKey?.startsWith('PANEL:')
      && item.attachedProfileIds?.some((attachmentId) => requestedIds.has(attachmentId))
      && isConnectionAccessoryKind(item.kind)
    ) {
      removalIds.add(item.id);
    }
    if (item.kind === 'end_cap' && item.attachedProfileIds?.some((profileId) => removedProfileIds.has(profileId))) {
      removalIds.add(item.id);
    }
    if (item.kind === 'cabinet_door' && item.attachedProfileIds?.some((profileId) => removedProfileIds.has(profileId))) {
      removalIds.add(item.id);
    }
  });
  const removedOwnedCaps = source.filter((item) => (
    removalIds.has(item.id)
    && item.kind === 'end_cap'
    && item.autoAddedTapping
    && item.attachedEnd
    && item.attachedProfileIds?.[0]
  ));
  const removedOwnedTees = source.filter((item) => (
    removalIds.has(item.id)
    && item.kind === 'tee_connector'
    && Boolean(item.autoTappedEnds?.some(Boolean))
    && Boolean(item.attachedProfileIds?.length)
  ));
  const remaining = source.filter((item) => !removalIds.has(item.id));
  return remaining.map((item) => {
    if (item.kind !== 'profile') return item;
    const teeOwnedEnd = (end: 'left' | 'right') => removedOwnedTees.some((tee) => (
      (tee.attachedProfileIds || []).some((pid, idx) => pid === item.id && tee.autoTappedEnds?.[idx] === end)
    ));
    const removeLeft = (
      removedOwnedCaps.some((cap) => cap.attachedProfileIds?.[0] === item.id && cap.attachedEnd === 'left')
      || teeOwnedEnd('left')
    ) && !profileEndStillRequiresTapping(remaining, item, 'left');
    const removeRight = (
      removedOwnedCaps.some((cap) => cap.attachedProfileIds?.[0] === item.id && cap.attachedEnd === 'right')
      || teeOwnedEnd('right')
    ) && !profileEndStillRequiresTapping(remaining, item, 'right');
    return {
      ...item,
      ...(removedHoleIdsByProfile.has(item.id) ? {
        holes: (item.holes || []).filter((hole) => !removedHoleIdsByProfile.get(item.id)!.has(hole.id)),
      } : {}),
      ...(removeLeft ? { tappingLeft: false } : {}),
      ...(removeRight ? { tappingRight: false } : {}),
    };
  });
};

type ImportConflictChoice = 'append' | 'replace' | 'cancel';
type ImportConflictTarget = 'design';
/** `proceed: false` when the design is blocked or the customer declined. */
type ManufacturingReleaseDecision = { proceed: boolean; acknowledgement?: ManufacturingAcknowledgement };

const DIYDesigner: React.FC<DIYDesignerProps> = ({
  language,
  onLanguageChange,
  user,
  cartItemCount,
  cartItems = [],
  onAddBatchToCart,
}) => {
  const t = TEXT[language];
  const profilePricing = useProfileMaterialPricing();
  const navigate = useNavigate();
  const location = useLocation();
  const processPreview = new URLSearchParams(location.search).get('colorProcessPreview') === '1';
  // Pin ownership for this editor session; signing in must not overwrite
  // another account's previously saved draft with the open guest scene.
  const [draftKey] = useState(() => designerDraftKey(user?.id));
  const readWorkingDraft = (key: string) => {
    const restored = readDesignerDraft<DIYSceneItem>(window.localStorage, key);
    const metadata = JSON.parse(window.localStorage.getItem(key) || '{}');
    if (restored.length) {
      const inspected = inspectDesignerImportItems(restored);
      if (!inspected.valid) throw new Error(inspected.issues.map(issue => issue.message).join(' '));
    }
    return { items: synchronizeDesignerSceneItems(normalizeDesignItems(restored)), metadata, failed:false };
  };
  const [initialDraft] = useState(() => {
    try { return readWorkingDraft(draftKey); }
    catch { return { items: [] as DIYSceneItem[], failed: true, metadata: undefined }; }
  });
  // A cart/order snapshot, a template, or a guest returning from login should
  // never silently replace an account's unsaved working copy.
  const incomingCart = location.state?.designerCartRows as CartItem[] | undefined;
  const incomingGuest = !!user && !!location.state?.importGuestDraft;
  const incomingTemplate = new URLSearchParams(location.search).has('template');
  const [holdIncoming, setHoldIncoming] = useState(() => {
    if (!user || !(incomingGuest || incomingCart || incomingTemplate) || initialDraft.metadata?.dirty === false ||
        (!initialDraft.items.length && !initialDraft.metadata?.dirty)) return false;
    const config = incomingCart?.[0]?.config;
    if (location.state?.designerFromCart && config?.designerProjectId === initialDraft.metadata?.project?.localId &&
        config?.designerSnapshot && incomingCart?.every(row => row.config?.designerProjectId === config.designerProjectId)) {
      try {
        const doc = decodeDesignerSnapshot(config.designerSnapshot);
        const copy = normalizeDesignItems(expandImportedSourceGeometries(doc.items,doc.sourceGeometries));
        if (JSON.stringify(copy) === JSON.stringify(initialDraft.items)) return false;
      } catch { /* The import will report an unreadable snapshot after confirmation. */ }
    }
    return true;
  });
  const transferredGuest = useRef<string | null>(null);
  const [items, setItems] = useState<DIYSceneItem[]>(initialDraft.items);
  const { catalog: processCatalog } = useColorProcessCatalog();
  const [draftError, setDraftError] = useState(initialDraft.failed ? t.draftReadFailed : '');
  const [designSource, setDesignSource] = useState<DesignSourceInfo>(() => (
    initialDraft.metadata?.provenance || createDesignSourceInfo('manual_designer')
  ));
  const [finishedFurnitureQuote, setFinishedFurnitureQuote] = useState<FinishedFurnitureQuote | null>(() => normalizeFinishedFurnitureQuote(initialDraft.metadata?.finishedFurniture));
  const [selectedId, setSelectedIdState] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Right-hand project panel scrolls independently on desktop. Selecting a
  // different profile (or toggling multi-selection) must always jump back to
  // the top of the panel so the name/variant/length fields are visible first,
  // instead of inheriting a previous scroll position at the bottom.
  const projectPanelRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    projectPanelRef.current?.scrollTo({ top: 0 });
  }, [selectedId, selectedIds.length]);
  const { confirm: confirmClear, dialog: clearDialog } = useDeleteConfirmation(language, items);
  const [notice, setNotice] = useState(initialDraft.items.length ? t.draftRestored : '');
  const [holeType, setHoleType] = useState<ManualHoleType>('through');
  const [threadSize, setThreadSize] = useState<ThreadSize>('M6');
  const [drillMode, setDrillMode] = useState(false);
  const [drillSetupOpen, setDrillSetupOpen] = useState(false);
  const [profileDrawTemplate, setProfileDrawTemplate] = useState<DIYSceneItem | null>(null);
  const [libraryProfileVariantId, setLibraryProfileVariantId] = useState('2020');
  // Two-level accessory palette: level 1 lists each accessory once, level 2
  // (expanded on click) offers the compatible profile series for that part.
  const [expandedAccessoryKind, setExpandedAccessoryKind] = useState<DIYConnectionKind | null>(null);
  // Province for the landed preview only — never part of the design file.
  const [estimateProvince, setEstimateProvince] = useState('');
  const [accessoryPlacementTemplate, setAccessoryPlacementTemplate] = useState<DIYSceneItem | null>(null);
  const [newDoorLeafMode, setNewDoorLeafMode] = useState<DIYDoorLeafMode>('single');
  const [newDoorOverlay, setNewDoorOverlay] = useState<DIYDoorOverlay>('full');
  const [deleteHolePrompt, setDeleteHolePrompt] = useState<string[] | null>(null);
  const [jsonMenuOpen, setJsonMenuOpen] = useState(false);
  const [projectPanelCollapsed, setProjectPanelCollapsed] = useState(false);
  const [mobileTab, setMobileTab] = useState<'ai' | 'project' | 'library' | 'closed'>('ai');
  const [assistantExternalCommand, setAssistantExternalCommand] = useState<{ id: number; query: string } | null>(null);
  const [moreTools, setMoreTools] = useState(false);
  const [importCheck, setImportCheck] = useState<string[] | null>(null);
  const [maycadImporting, setMaycadImporting] = useState(false);
  const [maycadReview, setMaycadReview] = useState<{ source: string; confidence?: number; warnings: string[] } | null>(null);
  const [maycadProfileReviewPrompt, setMaycadProfileReviewPrompt] = useState<{
    entries: Array<MaycadProfileReview & { variantId: string }>;
    profileIds: string[];
  } | null>(null);
  const [importTappingPrompt, setImportTappingPrompt] = useState<{ source: 'json' | 'maycad'; profileIds: string[] } | null>(null);
  const [importConflictTarget, setImportConflictTarget] = useState<ImportConflictTarget | null>(null);
  /**
   * Set while the customer is reading the design's known-unverified statements.
   * Holding the open prompt means the decision (and the resolver) live in one
   * place, so a rejected gate can never half-run the action it was guarding.
   */
  const [manufacturingReleaseTarget, setManufacturingReleaseTarget] = useState<DesignerManufacturingRelease | null>(null);
  const [manufacturingAcknowledgement, setManufacturingAcknowledgement] = useState<ManufacturingAcknowledgement | null>(initialDraft.metadata?.manufacturingAcknowledgement || null);
  const [projectLink, setProjectLink] = useState<ProjectLink>(() =>
    initialDraft.metadata?.project?.localId ? initialDraft.metadata.project : { localId: makeId() });
  const [sceneKey, setSceneKey] = useState(0);
  const [savedScene, setSavedScene] = useState(() => initialDraft.metadata?.dirty === false || (!items.length && !initialDraft.metadata?.dirty)
    ? {items, designSource, finishedFurnitureQuote, manufacturingAcknowledgement} : null);
  const dirty = !savedScene || items !== savedScene.items || designSource !== savedScene.designSource
    || finishedFurnitureQuote !== savedScene.finishedFurnitureQuote || manufacturingAcknowledgement !== savedScene.manufacturingAcknowledgement;
  // Restoring a template must also restore its pricing and manufacturing context.
  const snapshot = () => ({
    items: cloneItems(items), designSource, finishedFurnitureQuote, manufacturingAcknowledgement, maycadReview,
  });
  type DesignSnapshot = ReturnType<typeof snapshot>;
  const [history, setHistory] = useState<DesignSnapshot[]>([]);
  const [future, setFuture] = useState<DesignSnapshot[]>([]);
  /** The tick box is deliberately not sticky: every prompt starts unticked. */
  const [manufacturingReleaseAcknowledged, setManufacturingReleaseAcknowledged] = useState(false);
  const manufacturingReleaseResolverRef = useRef<((decision: ManufacturingReleaseDecision) => void) | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const maycadImportRef = useRef<HTMLInputElement>(null);
  const loadedTemplateTokenRef = useRef<string | null>(null);
  const loadedSketchUpBridgeRef = useRef<string | null>(null);
  const importConflictResolverRef = useRef<((choice: ImportConflictChoice) => void) | null>(null);

  const selected = items.find((item) => item.id === selectedId) || null;
  const [splitRequest, setSplitRequest] = useState<{ id: string; width: number; height: number; split: PanelSplit }>();
  // Inset supports have a fixed seat for the board they were supplied with.
  const fixedSupportThickness = selected?.kind === 'marine_board' && (
    selected.attachmentKey?.startsWith('PANEL:AUTO-SHELF:inset:') ||
    items.some(item => isBoardShelfSupport(item) && item.attachedProfileIds?.includes(selected.id))
  );
  const selectedFrameProfileIds = selectedIds.filter((id) => items.some((item) => item.id === id && item.kind === 'profile'));
  const cabinetDoorOpenings = useMemo(() => detectCabinetDoorOpenings(
    items,
    selectedFrameProfileIds.length >= 4 ? new Set(selectedFrameProfileIds) : undefined,
  ), [items, selectedFrameProfileIds.join('|')]);
  const newDoor3030Frame = cabinetDoorOpenings.some(opening => opening.has3030Frame);
  const newDoor2047Frame = cabinetDoorOpenings.some(opening => opening.has2047Frame);
  const effectiveNewDoorOverlay = clampDoorOverlayForFrame(newDoorOverlay,
    newDoor3030Frame ? '3030' : newDoor2047Frame ? '2047' : undefined, 'aluminum');
  const plannedDoorCount = useMemo(() => cabinetDoorOpenings.reduce((sum, opening) => sum + buildSheetSizedCabinetDoors(opening, {
    ...createItem('cabinet_door', 0), doorOverlay: effectiveNewDoorOverlay, doorLeafMode: newDoorLeafMode,
  }).length, 0), [cabinetDoorOpenings, effectiveNewDoorOverlay, newDoorLeafMode]);
  const selectedDoorFrame = selected?.kind === 'cabinet_door'
    ? items.filter(i => i.kind === 'profile' && selected.attachedProfileIds?.includes(i.id)) : [];
  const selectedDoor3030Frame = selectedDoorFrame.some(i => i.variantId?.startsWith('3030'));
  const selectedDoor2047Frame = selectedDoorFrame.some(i => i.variantId === '2047');
  const selectedDoorOpening = useMemo(() => {
    if (!selected || selected.kind !== 'cabinet_door') return undefined;
    return cabinetDoorOpenings.find((candidate) => (
      candidate.key === selected.attachmentKey
      || selected.attachmentKey?.startsWith(`${candidate.key}:DOUBLE:`)
      || selected.attachmentKey?.startsWith(`${candidate.key}:ROWS:`)
    )) || cabinetDoorOpenings.find((candidate) => candidate.profileIds.every((id) => selected.attachedProfileIds?.includes(id)));
  }, [selected, cabinetDoorOpenings]);
  const selectedDoorFullDisabled = Boolean(
    selected && selected.kind === 'cabinet_door' && selectedDoorOpening
    && isCabinetDoorHingeOnInteriorPost(selectedDoorOpening, selected.doorPairSide || selected.openingSide || 'left'),
  );
  const legacy2047Inset = selectedDoor2047Frame && selected?.doorOverlay === 'inset';
  const unsupported2047Door = useMemo(() => hasUnsupported2047Door(items), [items]);
  const selectedTapPortCount = selected?.kind === 'profile' ? getProfileTapPortCount(selected.variantId) : 0;
  const selectedTappingMode = selected?.kind === 'profile'
    ? selected.tappingLeft && selected.tappingRight
      ? 'both'
      : selected.tappingLeft
        ? 'left'
        : selected.tappingRight
          ? 'right'
          : 'none'
    : 'none';
  const setSelectedId = (id: string | null) => {
    setSelectedIdState(id);
    setSelectedIds(id ? [id] : []);
  };
  const setSelection = (ids: string[]) => {
    const available = new Set(items.map(item => item.id));
    const unique = [...new Set(ids)].filter(id => available.has(id));
    setSelectedIds(unique);
    setSelectedIdState(unique[unique.length - 1] || null);
  };
  const selectItem = (id: string | null, additive = false) => {
    if (!additive) {
      setSelectedId(id);
      return;
    }
    if (!id) return;
    setSelection(selectedIds.includes(id) ? selectedIds.filter((entry) => entry !== id) : [...selectedIds, id]);
  };
  // The 凳子's tier fasteners are owner-confirmed purchased parts rather than
  // scene items, so the running estimate has to add them explicitly — otherwise
  // the panel would quote one number and the cart would charge another.
  const stoolSupportFasteners = useMemo(() => extraStoolSupportFasteners(items, user?.membershipLevel), [items, user?.membershipLevel]);
  const componentTotal = useMemo(
    () => items.reduce((sum, item) => sum + calculatePrice(item, user), 0) + stoolSupportFasteners.total,
    [items, user, stoolSupportFasteners, profilePricing],
  );
  // Imported source components are read through one shared pricing rule so the
  // panel and the running total can never disagree.
  const selectedImportedPrice = selected && selected.kind === 'imported_component'
    ? getImportedComponentPrice(selected, user?.membershipLevel)
    : null;
  const selectedImportedIsWheel = selectedImportedPrice?.category === 'caster';
  const manualScrews = useMemo(() => items.filter(item => item.kind === 'screw' && findManualScrew(item.variantId)), [items]);
  const manualScrewCount = manualScrews.reduce((count, item) => count + item.quantity, 0);
  // Keep the fixed display_rack_3_0 quote intact (e.g. ¥4500 all-inclusive
  // without adding extra screw charges on top); component_total quotes sum components.
  const total = finishedFurnitureQuote?.pricingModel === 'display_rack_3_0'
    && Number.isFinite(finishedFurnitureQuote.totalPriceCny)
    ? Number(finishedFurnitureQuote.totalPriceCny)
    : componentTotal;
  // Same weight tables and per-province tiers the cart charges, so the number
  // previewed here is the number the order totals once an address exists.
  const shippingEstimate = useMemo(
    () => estimateDesignerShipping(items, total, estimateProvince, user),
    [items, total, estimateProvince, user],
  );
  const screwEstimateCount = useMemo(() => {
    const confirmed = items.filter(item => item.kind === 'screw' && !findManualScrew(item.variantId) && !findManualNut(item.variantId)).map(item => ({
      profileSize: item.accessoryProfileSize || '2020', screwHead: item.screwHead || 'socket_cylinder',
      screwLengthMm: item.height || 35, quantity: item.quantity,
    }));
    if (!confirmed.length && manualScrewCount) return 0;
    const required = profileScrewRequirements(items.filter(item => item.kind === 'profile'));
    const { rows, missing } = reconcileScrewEstimates(confirmed, required);
    return [...rows, ...missing].reduce((sum, row) => sum + row.quantity, 0);
  }, [items, manualScrewCount]);
  const editableProfileIds = useMemo(() => items
    .filter(item => item.kind === 'profile' && !item.catalogPreviewOnly && !hasImportedSourceMesh(item))
    .map(item => item.id), [items]);
  const selectAllProfilesButton = editableProfileIds.length > 1
    && (selectedIds.length !== editableProfileIds.length || !editableProfileIds.every(id => selectedIds.includes(id)))
    && <button type="button" data-testid="diy-select-all-profiles" onClick={() => setSelection(editableProfileIds)}
      className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100">{t.selectAllProfiles}</button>;
  const accessories = useMemo(() => designerAccessorySelection(items), [items]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedAccessories = accessories.all.filter(item => selectedSet.has(item.id));
  const selectAccessories = (parts: DIYSceneItem[]) => setSelection(parts.map(item => item.id));
  const accessorySelectionButton = (parts: DIYSceneItem[], label: string, testId: string) => {
    const active = selectedIds.length === parts.length && parts.every(item => selectedSet.has(item.id));
    return <button type="button" data-testid={testId} aria-pressed={active} onClick={() => selectAccessories(parts)}
      className={`flex-1 rounded-lg px-2 py-2 text-xs font-bold ${active ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}>
      {label}
    </button>;
  };
  const accessoryTools = processCatalog.enabled && accessories.all.length > 0 && (
    <div className="my-3 space-y-2" data-testid="diy-accessory-selection">
      <div className="flex gap-2">
        {accessories.others.length > 0 && accessorySelectionButton(accessories.all, t.selectAllAccessories, 'diy-select-all-accessories')}
        {accessories.screws.length > 0 && accessorySelectionButton(accessories.screws, t.selectAllScrews, 'diy-select-all-screws')}
      </div>
      {accessories.groups.size > 1 && <select className="diy-select" aria-label={t.chooseAccessorySpec}
        data-testid="diy-accessory-spec" value="" onChange={event => {
          const group = event.target.value === 'others' ? accessories.others : accessories.groups.get(event.target.value);
          if (group) selectAccessories(group);
        }}>
        <option value="" disabled>{t.chooseAccessorySpec}</option>
        {accessories.others.length > 0 && accessories.screws.length > 0 && <option value="others">{t.exceptScrews}</option>}
        {Array.from(accessories.groups, ([spec, parts]) => {
          const first = parts[0];
          const label = first.kind === 'screw'
            ? getItemLabel({ ...first, linkedHoleId: undefined }, language)
            : first.kind === 'end_cap' ? `${t.endCap} · ${first.variantId || first.accessoryProfileSize}`
            : first.kind === 'shelf_support' && !isBoardShelfSupport(first) ? `${t.shelfSupport} · ${first.thickness}mm`
            : getItemLabel(first, language);
          return <option key={spec} value={spec}>{label} × {parts.reduce((sum, part) => sum + part.quantity, 0)}</option>;
        })}
      </select>}
    </div>
  );
  const projectDisplayGroups = useMemo(() => groupProjectItemsForDisplay(items), [items]);
  const collidingProfileIds = useMemo(() => findCollidingProfileIds(items), [items]);
  const currency = getCurrency(language);
  const initialUrlParams = new URLSearchParams(location.search);
  const [designerMode, setDesignerMode] = useState<'light' | 'pro'>(() =>
    initialUrlParams.get('mode') === 'light' || Boolean(initialUrlParams.get('preset')) ? 'light' : 'pro',
  );
  const [showHumanScale, setShowHumanScale] = useState<boolean>(() =>
    initialUrlParams.get('mode') === 'light' || Boolean(initialUrlParams.get('preset')),
  );
  const [lastLightConfig, setLightCustomConfig] = useState<LightCustomConfig>(() =>
    getLightCustomPreset(initialUrlParams.get('preset')).defaults,
  );
  const lightCustomConfig = useMemo(() => {
    // Clearing the assembly starts a new panel selection. Undoing the clear
    // restores the original design and its explicitly chosen panels.
    if (!items.length) {
      const defaults = getLightCustomPreset(lastLightConfig.presetId).defaults;
      return { ...lastLightConfig, sidePanels: defaults.sidePanels, sidePanelType: defaults.sidePanelType,
        sidePanelPegboard: defaults.sidePanelPegboard, backPanelOverlay: defaults.backPanelOverlay };
    }
    const params = finishedFurnitureQuote?.parameters;
    return (params?.lightKind === 'wardrobe' || params?.lightKind === 'printer_rack' || params?.lightKind === 'l_corner_rack') && params.lightPresetId
      ? lightCustomConfigFromSummary(params, 'wardrobe') : lastLightConfig;
  }, [finishedFurnitureQuote, lastLightConfig, items.length]);
  const [selectedColumnKey, setSelectedColumnKey] = useState<string | null>(null);
  const [columnPickSignal, setColumnPickSignal] = useState(0);
  const [hideLightDoors, setHideLightDoors] = useState(false);
  const [openDoorColumns, setOpenDoorColumns] = useState<string[]>([]);
  const toggleColumnDoorRef = useRef<((columnKey: string) => void) | null>(null);
  const lightColumns = useMemo(() => designerMode === 'light' && finishedFurnitureQuote?.parameters?.lightKind === 'wardrobe'
    ? lightColumnsFromFrame(lightCustomConfig, items) : [], [designerMode, lightCustomConfig, items, finishedFurnitureQuote]);
  const columnPicker = useMemo<LightColumnPicker | undefined>(() => lightColumns.length ? {
    columns: lightColumns,
    selected: lightColumns.find(c => c.key === selectedColumnKey),
    overlay: !hideLightDoors && lightCustomConfig.doorOverlay !== 'inset',
    onSelect(key, source) {
      setSelectedColumnKey(key);
      if (!key) return;
      setSelectedIdState(null);
      setSelectedIds(ids => ids.length ? [] : ids);
      if (source === '3d') {
        setColumnPickSignal(n => n + 1);
      }
    },
  } : undefined, [lightColumns, selectedColumnKey, hideLightDoors, lightCustomConfig.doorOverlay]);
  useEffect(() => {
    setHideLightDoors(false);
    setSelectedColumnKey(null);
    setOpenDoorColumns([]);
  }, [designerMode, lightCustomConfig.presetId]);
  useEffect(() => {
    if (!columnPicker?.selected) setSelectedColumnKey(null);
    if (!items.some(i => i.kind === 'cabinet_door')) setHideLightDoors(false);
  }, [columnPicker, items]);
  const lightBomRows = useMemo<DesignerBomSummaryRow[]>(() => {
    return projectDisplayGroups
      .filter((g) => !g.representative.catalogPreviewOnly || Boolean(originalCartRowForSceneItem(g.representative)))
      .map((g) => ({
        key: g.key,
        label: getItemLabel(g.representative, language),
        count: g.items.reduce((sum, entry) => sum + (Number(entry.quantity) || 1), 0),
        detail: g.representative.colorNames?.[language] || g.representative.variantId || undefined,
      }));
  }, [projectDisplayGroups, language]);

  const prepareCommit = (next: DIYSceneItem[]) => normalizeManufacturingMeasurements(
    synchronizeDesignerSceneItems(normalizeManufacturingMeasurements(next)),
  );
  const commit = (next: DIYSceneItem[], selection = selectedId) => {
    const synchronized = prepareCommit(next);
    const issue = synchronized.find(part => part.panelFitError && !items.some(old => old.id === part.id && old.panelFitError === part.panelFitError));
    if (issue) showNotice(designerBoardError(issue)!);
    setHistory((current) => [...current.slice(-39), snapshot()]);
    setFuture([]);
    setItems(synchronized);
    if (!synchronized.length) {
      setDesignSource(createDesignSourceInfo('manual_designer'));
      setFinishedFurnitureQuote(null);
      setManufacturingAcknowledgement(null);
      setMaycadReview(null);
    }
    setSelectedId(selection && synchronized.some((item) => item.id === selection) ? selection : null);
  };

  const requestImportConflictChoice = (target: ImportConflictTarget) => (
    new Promise<ImportConflictChoice>((resolve) => {
      importConflictResolverRef.current = resolve;
      setImportConflictTarget(target);
    })
  );

  const resolveImportConflict = (choice: ImportConflictChoice) => {
    const resolver = importConflictResolverRef.current;
    importConflictResolverRef.current = null;
    setImportConflictTarget(null);
    resolver?.(choice);
  };

  /**
   * Both adding to the cart and exporting production JSON require release review.
   *
   * A computed failure always stops the action. The known-unverified statements
   * stop it exactly once: the customer reads them, ticks the box, and from then
   * on the acceptance is remembered *for that exact set of statements* — edit
   * the design until a new statement appears and the gate closes again.
   */
  const confirmManufacturingRelease = (): Promise<ManufacturingReleaseDecision> => {
    const invalidBoard = items.find(item => designerBoardError(item, items));
    if (invalidBoard) {
      showNotice(getItemLabel(invalidBoard, language) + ' · ' + designerBoardError(invalidBoard, items));
      return Promise.resolve({ proceed: false });
    }
    if (inspectDesignerSurfaceSelections(items, processCatalog).length) {
      showNotice('部分型材的颜色、工艺、截面或长度不符合当前目录，请调整后再导出或加购。');
      return Promise.resolve({ proceed: false });
    }
    const release = inspectDesignerManufacturingPrecheck(items);
    const gate = decideDesignerReleaseGate(release, manufacturingAcknowledgement);
    if (gate.action === 'blocked') {
      showNotice(release.blocking.join(' '));
      return Promise.resolve({ proceed: false });
    }
    if (gate.action === 'proceed') return Promise.resolve({ proceed: true, acknowledgement: gate.acknowledgement });
    return new Promise<ManufacturingReleaseDecision>((resolve) => {
      manufacturingReleaseResolverRef.current = resolve;
      setManufacturingReleaseAcknowledged(false);
      setManufacturingReleaseTarget(release);
    });
  };

  const resolveManufacturingRelease = (accepted: boolean) => {
    const resolver = manufacturingReleaseResolverRef.current;
    const release = manufacturingReleaseTarget;
    manufacturingReleaseResolverRef.current = null;
    setManufacturingReleaseTarget(null);
    if (!resolver) return;
    if (!accepted || !release) {
      resolver({ proceed: false });
      return;
    }
    const acknowledgement: ManufacturingAcknowledgement = {
      advisories: release.advisories,
      acknowledgedAt: new Date().toISOString(),
    };
    setManufacturingAcknowledgement(acknowledgement);
    resolver({ proceed: true, acknowledgement });
  };

  const openManufacturingRelease = () => {
    const release = inspectDesignerManufacturingPrecheck(items);
    setManufacturingAcknowledgement(null);
    setManufacturingReleaseTarget(release.applies ? release : null);
  };

  useEffect(() => () => {
    importConflictResolverRef.current?.('cancel');
    importConflictResolverRef.current = null;
    manufacturingReleaseResolverRef.current?.({ proceed: false });
    manufacturingReleaseResolverRef.current = null;
  }, []);

  const applyImportedDesign = async (
    incoming: DIYSceneItem[],
    incomingSource: DesignSourceInfo,
    incomingFinishedFurniture: FinishedFurnitureQuote | null = null,
  ) => {
    const preflight = inspectDesignerImportItems(incoming);
    if (!preflight.valid) throw new Error(preflight.issues.map(issue => issue.message).join('\n'));
    const choice = items.length
      ? await requestImportConflictChoice('design')
      : 'replace';
    if (choice === 'cancel') {
      showNotice(t.importCancelled);
      return null;
    }
    const importedItems = choice === 'append'
      ? rekeyImportedDesignItems(incoming)
      : incoming;
    commit(choice === 'append' ? [...items, ...importedItems] : importedItems, null);
    setDesignSource(choice === 'append'
      ? mergeDesignSourceInfo(designSource, incomingSource)
      : incomingSource);
    setFinishedFurnitureQuote(choice === 'append' ? null : incomingFinishedFurniture);
    setManufacturingAcknowledgement(null);
    return importedItems;
  };

  const updateSelected = (patch: Partial<DIYSceneItem>) => {
    if (!selected) return;
    if (isNo3ShelfBracket(selected) && Object.keys(patch).some(key => ![
      'quantity', 'position', 'rotation', 'remark', 'installationKit', 'kitCustomization', 'colorId', 'colorNames', 'colorHex',
      'colorImageUrl', 'surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'anodizedFinish', 'finish',
    ].includes(key))) return;
    if (selected.catalogPreviewOnly && Object.keys(patch).some(key => !['quantity', 'position', 'rotation', 'remark'].includes(key))) {
      showNotice(language === 'cn' ? '此商品为平铺示意，请在商品详情修改规格。' : 'Edit this catalog product in its product details.');
      return;
    }
    if (hasImportedSourceMesh(selected) && ['kind', 'length', 'width', 'height', 'thickness', 'quantity', 'variantId', 'colorId', 'sourceMesh'].some(key => key in patch)) {
      showNotice('源模型部件保持原始几何；可移动、旋转或复制独立部件。'); return;
    }
    if (patch.colorId && patch.colorId !== selected.colorId) patch = fitDesignerColor(selected, patch, processCatalog);
    const detachLinkedScrew = selected.kind === 'screw'
      && selected.autoGenerated
      && (patch.position !== undefined
        || patch.rotation !== undefined
        || patch.height !== undefined
        || patch.width !== undefined);
    let candidate = {
      ...selected,
      ...patch,
      ...(detachLinkedScrew ? { autoGenerated: false, linkedProfileId: undefined, linkedHoleId: undefined } : {}),
    };
    if (selected.kind === 'profile') {
      const requiresLeftTap = profileEndStillRequiresTapping(items, selected, 'left');
      const requiresRightTap = profileEndStillRequiresTapping(items, selected, 'right');
      if (
        (patch.tappingLeft === false && requiresLeftTap)
        || (patch.tappingRight === false && requiresRightTap)
      ) {
        showNotice(language === 'cn'
          ? '已连接三通、端盖或直锁孔位的端面需保留攻丝；请先移除连接件再取消攻丝。'
          : language === 'jp'
            ? '三方コネクタ・エンドキャップ・直締結に接続中の端面はタップ加工が必要です。'
            : 'Ends connected to a 3-way connector, end cap, or direct fastener joint must stay tapped.');
      }
      candidate = {
        ...candidate,
        aPillarMilling: normalizeAPillarMillingConfig(candidate.variantId || '2020', candidate.aPillarMilling),
        ...(!candidate.surfaceProcess && candidate.aPillarMilling ? { finish: profileFinishForColor(candidate.colorId) as ProfileFinish } : {}),
        tappingLeft: requiresLeftTap ? true : candidate.tappingLeft,
        tappingRight: requiresRightTap ? true : candidate.tappingRight,
      };
    }
    if (selected.kind === 'tee_connector' && patch.lockedPosition === false) {
      const releasedBase = selected.autoTappedEnds?.some(Boolean)
        ? removeItemsWithOwnedEndTapping(items, new Set([selected.id]))
        : items.filter((entry) => entry.id !== selected.id);
      commit([...releasedBase, { ...candidate, autoTappedEnds: undefined }], selected.id);
      return;
    }
    const changesProfileModel = selected.kind === 'profile' && patch.variantId !== undefined;
    if (changesProfileModel && profileItemCollides(candidate, items)) return;
    if (candidate.kind === 'marine_board' && (patch.width != null || patch.height != null)) {
      const { width = 0, height = 0 } = candidate;
      if (width === selected.width && height === selected.height && withinMarineSheet(width, height)) return;
      if (!withinMarineSheet(width, height)) {
        // A cutout or a frame attachment needs its own placement plan. Never
        // duplicate those features on every loose piece.
        const loose = !candidate.lockedPosition && !candidate.attachmentKey && !candidate.attachedProfileIds?.length
          && !candidate.boardCutouts?.length && !candidate.fittedPanel && !candidate.attachedPartIds?.length
          && !items.some(item => item.attachedProfileIds?.includes(selected.id) || item.attachedPartIds?.includes(selected.id));
        const split = loose && planMarineSplit(width, height);
        if (split) setSplitRequest({ id: selected.id, width, height, split });
        else showNotice(designerBoardError(candidate)!);
        return;
      }
    }
    const changingOverlay = patch.thickness !== undefined && selected.kind === 'marine_board'
      && selected.attachmentKey?.startsWith('PANEL:AUTO-SHELF:full:');
    const next = items.map((item) => {
      const changed = item.id === selected.id ? candidate : item;
      if (changingOverlay && (item.id === selected.id || item.attachedProfileIds?.includes(selected.id))
        && changed.remark?.startsWith(`${selected.thickness}mm全盖`)) {
        return { ...changed, remark: changed.remark.replace(/^\d+mm全盖/, `${patch.thickness}mm全盖`) };
      }
      return changed;
    });
    const hasAutoScrews = items.some(item => item.kind === 'screw' && item.autoGenerated);
    commit(selected.kind === 'profile' && patch.holes !== undefined && hasAutoScrews ? withAutoFilledScrews(next) : next, selected.id);
  };

  const selectedSurface = selected ? designerProductSurfaceKind(selected) : null;
  const selectedProductColor = selected && selectedSurface && (processCatalog.enabled || selected.surfaceProcess) && (() => {
    const error = getProductSurfaceError(selectedSurface, selected, productSurfaceDimensions(selected), processCatalog);
    return <>
      <ProductSurfaceSelector preferWaterBased initializeLegacy={false} kind={selectedSurface} language={language}
        value={{ ...surfaceSnapshotFields(selected), colorId: selected.colorId, anodizedFinish: selected.anodizedFinish }}
        onChange={value => updateSelected(value)} />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </>;
  })();

  const updateSelectedDoor = (patch: Partial<DIYSceneItem>) => {
    if (!selected || selected.kind !== 'cabinet_door') return;
    const doorOuterOverlay = patch.doorOverlay
      ? (patch.doorOverlay === 'full' ? 'full' : patch.doorOverlay === 'half' ? 'half' : undefined)
      : selected.doorOuterOverlay ?? (selected.doorOverlay === 'full' ? 'full' : undefined);
    // A pair describes geometry, not a linked property-edit selection.
    updateSelected({
      ...patch,
      doorOuterOverlay,
      ...(selected.doorPairSide ? { openingSide: selected.doorPairSide } : {}),
    });
  };

  const rotateItemQuarterTurn = (itemId: string, axisIndex: RotationAxisIndex) => {
    const item = items.find((entry) => entry.id === itemId);
    if (!item || item.lockedPosition) return;
    const candidate = { ...item, rotation: rotateItemAroundWorldAxis(item, axisIndex) };
    commit(items.map((entry) => entry.id === itemId ? candidate : entry), itemId);
  };

  const rotateSelectedQuarterTurn = (axisIndex: RotationAxisIndex) => {
    if (!selected) return;
    rotateItemQuarterTurn(selected.id, axisIndex);
  };

  const requestDeleteItems = (ids: string[]) => {
    const requested = expandAutoShelfRemovalIds(items, new Set(ids));
    const hasRemainingLinkedHole = items.some(item => requested.has(item.id)
      && item.kind === 'screw' && item.linkedProfileId && item.linkedHoleId
      && !requested.has(item.linkedProfileId)
      && items.some(profile => profile.id === item.linkedProfileId && profile.kind === 'profile'
        && profile.holes?.some(hole => hole.id === item.linkedHoleId)));
    if (hasRemainingLinkedHole) { setDeleteHolePrompt([...requested]); return; }
    commit(removeItemsWithOwnedEndTapping(items, requested), null);
  };

  const finishDeleteItems = (removeLinkedHoles: boolean) => {
    if (!deleteHolePrompt) return;
    commit(removeItemsWithOwnedEndTapping(items, new Set(deleteHolePrompt), removeLinkedHoles), null);
    setDeleteHolePrompt(null);
  };

  const deleteItem = (itemId: string) => requestDeleteItems([itemId]);

  const deleteSelected = () => {
    if (selectedIds.length) requestDeleteItems([...selectedIds]);
  };

  const fillScrews = () => {
    const updated = new Set<string>();
    // Existing screws may have customer-selected paint. Only new links
    // default to natural, and filling again must leave painted ones intact.
    const next = syncLinkedScrews(items);
    const previous = new Map<string, DIYSceneItem>(items.map(item => [item.id, item]));
    for (const screw of next) {
      if (screw.kind !== 'screw') continue;
      const old = previous.get(screw.id);
      if (old && (screw.quantity !== old.quantity || screw.screwHead !== old.screwHead || screw.height !== old.height ||
        screw.position.some((v,i) => v !== old.position[i]) || screw.rotation.some((v,i) => v !== old.rotation[i]))) {
        updated.add(screw.id);
      }
    }
    const linkedKeys = new Set(next
      .filter((item) => item.kind === 'screw' && item.linkedProfileId && item.linkedHoleId)
      .map((item) => `${item.linkedProfileId}:${item.linkedHoleId}`));
    let added = 0;
    items.filter((item) => item.kind === 'profile').forEach((profile) => {
      (profile.holes || []).forEach((hole) => {
        const key = `${profile.id}:${hole.id}`;
        if (!screwHeadForHole(hole) || linkedKeys.has(key)) return;
        const screw = createLinkedScrew(profile, hole, next);
        if (!screw) return;
        next.push(screw);
        linkedKeys.add(key);
        added += 1;
      });
    });
    if (!added && !updated.size) {
      showNotice(t.screwsUpToDate);
      return;
    }
    commit(next, selectedId);
    showNotice(`${t.screwsFilled} · ${added + updated.size}`);
  };

  const applyConnectionMode = (mode: DIYAutoConnectionMode, onlyJointKeys?: Set<string>) => {
    const allJoints = autoConnectionJoints(items);
    const joints = onlyJointKeys
      ? allJoints.filter((joint) => onlyJointKeys.has(joint.key))
      : allJoints;
    if (!joints.length) {
      showNotice(t.noCompatibleConnections);
      return;
    }

    const targetJointKeys = new Set(joints.map((joint) => joint.key));
    const targetDrillTapKeys = new Set(joints.map((joint) => `${joint.key}:DRILL-TAP`));
    const desiredKind: DIYConnectionKind | null = mode === 'corner_bracket'
      ? 'connector'
      : mode === 'slot_connector'
        ? 'hidden_connector'
        : null;
    const detached = mode === 'drill_tap' ? items : detachAssistantJoints(items, targetDrillTapKeys).items;
    let baseItems = detached.flatMap((item) => {
      const attachedToTargetJoint = item.attachmentKey
        ? Array.from(targetJointKeys).some((jointKey) => (
          item.attachmentKey === jointKey || item.attachmentKey.startsWith(`${jointKey}:`)
        ))
        : false;
      if (
        isConnectionAccessoryKind(item.kind)
        && attachedToTargetJoint
        && item.kind !== desiredKind
      ) return [];
      if (item.kind !== 'profile' || mode === 'drill_tap') return [item];
      const holes = (item.holes || []).filter((hole) => !hole.jointKey || !targetDrillTapKeys.has(hole.jointKey));
      return holes.length === (item.holes || []).length ? [item] : [{ ...item, holes }];
    });
    if (mode !== 'drill_tap') {
      const installedDrillTapKeys = new Set(detached.flatMap((item) => (
        item.kind === 'profile' ? (item.holes || []).map((hole) => hole.jointKey).filter(Boolean) : []
      )));
      const removedTapPlans = joints
        .map(drillTapJointPlan)
        .filter((plan): plan is DrillTapJointPlan => Boolean(plan) && installedDrillTapKeys.has(plan!.jointKey));
      const remainingDrillTapKeys = new Set(baseItems.flatMap((item) => (
        item.kind === 'profile' ? (item.holes || []).map((hole) => hole.jointKey).filter(Boolean) : []
      )));
      const remainingTapPlans = allJoints
        .map(drillTapJointPlan)
        .filter((plan): plan is DrillTapJointPlan => Boolean(plan) && remainingDrillTapKeys.has(plan!.jointKey));
      baseItems = baseItems.map((item) => {
        if (item.kind !== 'profile') return item;
        const removedLeft = removedTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd < 0);
        const removedRight = removedTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd > 0);
        if (!removedLeft && !removedRight) return item;
        return {
          ...item,
          tappingLeft: removedLeft && !remainingTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd < 0)
            ? false
            : item.tappingLeft,
          tappingRight: removedRight && !remainingTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd > 0)
            ? false
            : item.tappingRight,
        };
      });
    }

    if (mode === 'drill_tap') {
      const existingJointKeys = new Set(baseItems.flatMap((item) => (
        item.kind === 'profile' ? (item.holes || []).map((hole) => hole.jointKey).filter(Boolean) : []
      )));
      const plans = joints
        .map(drillTapJointPlan)
        .filter((plan): plan is DrillTapJointPlan => Boolean(plan) && !existingJointKeys.has(plan!.jointKey));
      if (!plans.length) {
        showNotice(t.connectionsUpToDate);
        return;
      }
      const nextProfiles = baseItems.map((item) => {
        if (item.kind !== 'profile') return item;
        const drilledPlans = plans.filter((plan) => plan.drilledProfile.id === item.id);
        const tappedPlans = plans.filter((plan) => plan.tappedProfile.id === item.id);
        if (!drilledPlans.length && !tappedPlans.length) return item;
        return {
          ...item,
          holes: [...(item.holes || []), ...drilledPlans.map((plan) => plan.hole)],
          tappingLeft: item.tappingLeft || tappedPlans.some((plan) => plan.tappedEnd < 0),
          tappingRight: item.tappingRight || tappedPlans.some((plan) => plan.tappedEnd > 0),
        };
      });
      commit(withAutoFilledScrews(syncLinkedScrews(nextProfiles)), selectedId);
      showNotice(`${t.connectionsGenerated} · ${plans.length}`);
      return;
    }

    const kind = desiredKind as DIYConnectionKind;
    const validJointKeys = new Set(joints.map((joint) => joint.key));
    const existingKeys = new Set<string>(baseItems
      .filter((item) => item.kind === kind && Boolean(item.attachmentKey))
      .map((item) => item.attachmentKey as string));
    const generated: DIYSceneItem[] = [];
    (['2020', '3030'] as const).forEach((series) => {
      const probe = createItem(kind, 0, series);
      const reserveSeat = reserve3030BracketSeat(baseItems);
      const installed = new Set<string>();
      accessoryPlacementCandidates(probe, baseItems)
        .sort((a, b) => Number(!!b.underRail) - Number(!!a.underRail))
        .filter((placement) => {
          const jointKey = placement.targetProfileIds.slice().sort().join(':JOINT:');
          if (!placement.joint || !validJointKeys.has(jointKey)
            || [...existingKeys].some(key => key === jointKey || key.startsWith(`${jointKey}:`))) return false;
          // A through post offers two valid No.1 seats. Auto-install only
          // one; a customer can still choose the other in manual placement.
          if (series === '3030' && kind === 'connector') {
            if (installed.has(jointKey) || !reserveSeat(placement, placement.key)) return false;
            installed.add(jointKey);
          }
          return true;
        })
        .forEach((placement) => {
          generated.push({
            ...createItem(kind, baseItems.length + generated.length, series),
            position: scenePositionToMm(placement.position),
            rotation: placement.rotation,
            lockedPosition: true,
            autoGenerated: true,
            attachedProfileIds: placement.targetProfileIds,
            attachmentKey: placement.key,
          });
          existingKeys.add(placement.key);
        });
    });
    if (!generated.length) {
      if (baseItems.length !== items.length || baseItems.some((item, index) => item !== items[index])) {
        commit(syncLinkedScrews(baseItems), selectedId);
        showNotice(`${t.connectionsGenerated} · ${joints.length}`);
        return;
      }
      showNotice(t.connectionsUpToDate);
      return;
    }
    commit(syncLinkedScrews([...baseItems, ...generated]), selectedId);
    showNotice(`${t.connectionsGenerated} · ${generated.length}`);
  };

  const generateConnections = (mode: DIYAutoConnectionMode) => applyConnectionMode(mode);

  const deleteConnections = (mode: DIYAutoConnectionMode, onlyJointKeys?: Set<string>) => {
    const allJoints = autoConnectionJoints(items);
    const joints = onlyJointKeys
      ? allJoints.filter((joint) => onlyJointKeys.has(joint.key))
      : allJoints;
    if (!joints.length) {
      showNotice(t.noConnectionsToDelete);
      return;
    }
    const targetJointKeys = new Set(joints.map((joint) => joint.key));
    let deleted = 0;
    let next: DIYSceneItem[] = items;

    if (mode === 'corner_bracket' || mode === 'slot_connector') {
      const kind: DIYConnectionKind = mode === 'corner_bracket' ? 'connector' : 'hidden_connector';
      next = items.filter((item) => {
        const attachmentKey = item.attachmentKey || '';
        const shouldDelete = item.kind === kind
          && Boolean(attachmentKey)
          && [...targetJointKeys].some((jointKey) => (
            attachmentKey === jointKey || attachmentKey.startsWith(`${jointKey}:`)
          ));
        if (shouldDelete) deleted += 1;
        return !shouldDelete;
      });
    } else {
      const targetDrillTapKeys = new Set(joints.map((joint) => `${joint.key}:DRILL-TAP`));
      const detached = detachAssistantJoints(items, targetDrillTapKeys);
      deleted += detached.count;
      const installedDrillTapKeys = new Set(detached.items.flatMap((item) => (
        item.kind === 'profile' ? (item.holes || []).map((hole) => hole.jointKey).filter(Boolean) : []
      )));
      const removedTapPlans = joints
        .map(drillTapJointPlan)
        .filter((plan): plan is DrillTapJointPlan => Boolean(plan) && installedDrillTapKeys.has(plan!.jointKey));
      next = detached.items.map((item) => {
        if (item.kind !== 'profile') return item;
        const holes = (item.holes || []).filter((hole) => {
          const shouldDelete = Boolean(hole.jointKey) && targetDrillTapKeys.has(hole.jointKey!);
          if (shouldDelete) deleted += 1;
          return !shouldDelete;
        });
        return holes.length === (item.holes || []).length ? item : { ...item, holes };
      });
      const remainingDrillTapKeys = new Set(next.flatMap((item) => (
        item.kind === 'profile' ? (item.holes || []).map((hole) => hole.jointKey).filter(Boolean) : []
      )));
      const remainingTapPlans = allJoints
        .map(drillTapJointPlan)
        .filter((plan): plan is DrillTapJointPlan => Boolean(plan) && remainingDrillTapKeys.has(plan!.jointKey));
      next = next.map((item) => {
        if (item.kind !== 'profile') return item;
        const removedLeft = removedTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd < 0);
        const removedRight = removedTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd > 0);
        if (!removedLeft && !removedRight) return item;
        return {
          ...item,
          tappingLeft: removedLeft && !remainingTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd < 0)
            ? false
            : item.tappingLeft,
          tappingRight: removedRight && !remainingTapPlans.some((plan) => plan.tappedProfile.id === item.id && plan.tappedEnd > 0)
            ? false
            : item.tappingRight,
        };
      });
      next = syncLinkedScrews(next);
    }

    if (!deleted) {
      showNotice(t.noConnectionsToDelete);
      return;
    }
    const nextSelectedId = selectedId && next.some((item) => item.id === selectedId) ? selectedId : null;
    commit(next, nextSelectedId);
    showNotice(`${t.connectionsDeleted} · ${deleted}`);
  };

  const applyConnectionAtJoint = (mode: DIYAutoConnectionMode, jointKey: string) => {
    const joint = autoConnectionJoints(items).find((entry) => entry.key === jointKey);
    if (!joint) {
      showNotice(t.noCompatibleConnections);
      return;
    }
    if (accessoryEditJointStatus(items, joint, mode) === 'installed') {
      deleteConnections(mode, new Set([jointKey]));
      return;
    }
    applyConnectionMode(mode, new Set([jointKey]));
  };

  const duplicateSelected = () => {
    if (!selectedIds.length) return;
    const selectedSet = new Set(selectedIds);
    const copies = items
      .filter((item) => selectedSet.has(item.id) && item.kind !== 'end_cap' && item.kind !== 'cabinet_door')
      .map((item) => duplicateSceneItem(item));
    if (!copies.length) return;
    // One shared offset for the whole batch, so a copied multi-selection keeps
    // the arrangement the customer built and lands clear of the originals.
    const duplicates = applyGroupMoveDelta(copies, copies.map((item) => item.id), [80, 80, 0]);
    const next = [...items, ...duplicates];
    commit(next, duplicates[duplicates.length - 1]?.id || null);
    setSelectedIds(duplicates.map((item) => item.id));
  };

  // One grouped transform for a shift/box multi-selection. Every entry already
  // carries its own final position, so the whole gesture becomes a single
  // history step and relative spacing inside the selection survives.
  const transformManyItems = (
    entries: Array<{ id: string; position: Vec3; rotation: Vec3 }>,
    duplicate = false,
  ) => {
    const sources = entries.flatMap((entry) => {
      const item = items.find((candidate) => candidate.id === entry.id);
      return item ? [{ item, entry }] : [];
    });
    if (!sources.length) return;
    if (duplicate) {
      const duplicated = sources.map(({ item, entry }) => ({
        ...duplicateSceneItem(item),
        position: entry.position,
        rotation: entry.rotation,
      }));
      commit([...items, ...duplicated], duplicated[duplicated.length - 1].id);
      setSelectedIds(duplicated.map((item) => item.id));
      return;
    }
    const byId = new Map(sources.map(({ item, entry }) => [item.id, entry]));
    const next = items.map((item) => {
      const entry = byId.get(item.id);
      if (!entry) return item;
      return {
        ...item,
        position: entry.position,
        rotation: entry.rotation,
        // A moved attachment is no longer installed at its old joint.
        ...(isConnectionAccessoryKind(item.kind) || isMovableAccessoryKind(item.kind)
          ? {
            lockedPosition: false,
            attachedProfileIds: undefined,
            attachmentKey: undefined,
            ...(item.kind === 'end_cap' ? { attachedEnd: undefined, autoAddedTapping: false } : {}),
          }
          : {}),
        ...(item.kind === 'screw' && item.autoGenerated
          ? { autoGenerated: false, linkedProfileId: undefined, linkedHoleId: undefined }
          : {}),
      };
    });
    commit(next, sources[sources.length - 1].item.id);
    setSelectedIds(sources.map(({ item }) => item.id));
  };

  // A mixed selection has no single current color or length limit. Showing
  // the first part here would also prevent choosing that color for the rest.
  const batchSurface = (parts: DIYSceneItem[]) => {
    const first = parts[0];
    if (parts.some(item => item.colorId !== first.colorId)) {
      return { value: { colorId: '', colorNames: { cn: '多种颜色', en: 'Multiple colors', jp: '複数の色' } } };
    }
    const value = { ...surfaceSnapshotFields(first), colorId: first.colorId, anodizedFinish: first.anodizedFinish };
    if (parts.every(item => item.surfaceProcess === first.surfaceProcess)) return { value };
    const counts = new Map<string, number>();
    for (const item of parts) {
      const name = processCatalog.processes.find(option => option.id === item.surfaceProcess)?.name[language]
        || (language === 'cn' ? '未指定' : language === 'jp' ? '未指定' : 'Unspecified');
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return {
      value: { colorId: first.colorId, colorNames: first.colorNames },
      summary: <p role="status" className="mt-2 text-xs font-bold text-blue-700">
        {Array.from(counts, ([name, count]) => `${name} × ${count}`).join(' · ')}
      </p>,
    };
  };

  const updateSelectedItems = (patch: Partial<DIYSceneItem>, scope: 'all' | 'profiles' | 'non_profiles' | 'accessories' | ProductSurfaceKind = 'all') => {
    if (!selectedIds.length) return;
    commit(items.map((item) => {
      if (!selectedSet.has(item.id) || (scope === 'profiles' && item.kind !== 'profile') || (scope === 'non_profiles' && item.kind === 'profile')) return item;
      if (scope === 'accessories') {
        if (item.importedBomOnly || !isAccessorySurface(designerProductSurfaceKind(item))) return item;
      } else if (!['all', 'profiles', 'non_profiles'].includes(scope) && designerProductSurfaceKind(item) !== scope) return item;
      if (hasImportedSourceMesh(item) && ['kind', 'length', 'width', 'height', 'thickness', 'quantity', 'variantId', 'colorId', 'sourceMesh'].some(key => key in patch)) return item;
      if (patch.colorId && (item.kind === 'caster' || item.kind === 'foot')) return item;
      return { ...item, ...fitDesignerColor(item, patch, processCatalog) };
    }), selectedIds[selectedIds.length - 1]);
    // commit selects only its primary item. Keep the original selection for
    // subsequent process, finish and cut-end edits.
    setSelection(selectedIds);
  };

  const rotateSelectedItemsQuarterTurn = (axisIndex: RotationAxisIndex) => {
    if (!selectedIds.length) return;
    const selectedSet = new Set(selectedIds);
    const next = items.map((item) => {
      if (!selectedSet.has(item.id)) return item;
      return { ...item, rotation: rotateItemAroundWorldAxis(item, axisIndex) };
    });
    commit(next, selectedIds[selectedIds.length - 1]);
    setSelectedIds([...selectedIds]);
  };

  const addItem = (kind: DIYItemKind, variantId?: string) => {
    if (kind === 'profile') {
      startProfileDrawFromVariant(variantId || libraryProfileVariantId);
      return;
    }
    if (kind === 'cabinet_door') {
      if (!cabinetDoorOpenings.length) {
        showNotice(t.doorNeedFrame);
        return;
      }
      const occupiedOpeningKeys = new Set<string>(items
        .filter((item) => item.kind === 'cabinet_door' && item.attachmentKey)
        .map((item) => item.attachmentKey as string));
      const availableOpenings = cabinetDoorOpenings.filter((opening) => ![...occupiedOpeningKeys].some((key) => (
        key === opening.key || key.startsWith(`${opening.key}:DOUBLE:`) || key.startsWith(`${opening.key}:ROWS:`)
      )));
      if (!availableOpenings.length) {
        showNotice(t.doorAlreadyAdded);
        return;
      }
      const doorGroups = availableOpenings.map((opening, openingIndex) => buildSheetSizedCabinetDoors(opening, {
        ...createItem('cabinet_door', items.length + openingIndex),
        doorOverlay: effectiveNewDoorOverlay,
        doorLeafMode: newDoorLeafMode,
      }));
      const doors = doorGroups.flat();
      if (doorGroups.some(group => !group.length) || !doors.every(cabinetDoorFitsSheet)) {
        showNotice(t.doorSizeUnsupported);
        return;
      }
      commit([...items, ...doors], doors[0].id);
      showNotice(`${t.doorAdded} · ${doors.length}${t.doorLeafUnit}`);
      return;
    }
    if (kind === 'end_cap') {
      if (!selected || selected.kind !== 'profile') {
        showNotice(t.endCapSelectProfile);
        return;
      }
      // Rack ends are managed by the assembly. A missing cap here means a
      // joint/cover occupies that end; manual insertion would double-book it.
      if (selected.endCapMode && getEndCapConfirmedProfileSize(selected)) {
        showNotice(language === 'cn' ? '外露端面已自动配盖，连接或板件遮盖的端面无需加盖。'
          : language === 'jp' ? '露出した端面にはキャップを自動装着します。' : 'Exposed frame ends are already capped automatically.');
        return;
      }
      const occupiedEnds = new Set(items
        .filter((item) => item.kind === 'end_cap' && item.attachedProfileIds?.[0] === selected.id)
        .map((item) => item.attachedEnd));
      const missingEnds = (['left', 'right'] as const).filter((end) => !occupiedEnds.has(end));
      if (!missingEnds.length) {
        showNotice(t.endCapBothOccupied);
        return;
      }
      const [width, height] = profileSize(selected.variantId);
      const endCaps = missingEnds.map((attachedEnd, endIndex) => {
        const placement = endCapPlacementForProfile(selected, attachedEnd);
        const autoAddedTapping = attachedEnd === 'left' ? !selected.tappingLeft : !selected.tappingRight;
        return {
          ...createItem('end_cap', items.length + endIndex, selected.variantId),
          width,
          height,
          thickness: END_CAP_THICKNESS_MM,
          colorId: selected.colorId,
          accessoryPrice: getEndCapUnitPrice({
            variantId: selected.variantId,
            accessoryProfileSize: profileAccessorySeriesFromVariant(selected.variantId),
            colorId: selected.colorId,
            quantity: 1,
          }),
          position: placement.position,
          rotation: placement.rotation,
          attachedEnd,
          autoAddedTapping,
          autoGenerated: true,
          lockedPosition: true,
          attachedProfileIds: [selected.id],
          attachmentKey: placement.key,
        } satisfies DIYSceneItem;
      });
      const updatedProfile = {
        ...selected,
        ...(missingEnds.includes('left') ? { tappingLeft: true } : {}),
        ...(missingEnds.includes('right') ? { tappingRight: true } : {}),
      };
      commit(
        [...items.map((item) => item.id === selected.id ? updatedProfile : item), ...endCaps],
        endCaps[endCaps.length - 1].id,
      );
      showNotice(t.endCapInstalled);
      return;
    }
    // The library keeps one level-1 entry per accessory kind; the picked
    // series travels with the level-2 entry instead of a panel selector.
    let accessorySeries = isConnectionAccessoryKind(kind)
      ? (ACCESSORY_PROFILE_SIZES.includes(variantId as DIYAccessoryProfileSize)
        ? variantId as DIYAccessoryProfileSize
        : getAvailableAccessorySizes(kind)[0])
      : undefined;
    if (isConnectionAccessoryKind(kind)) {
      const hasRequestedSeries = items.some((item) => (
        item.kind === 'profile' && profileAccessorySeries(item) === accessorySeries
      ));
      if (!hasRequestedSeries) {
        const inferredSeries = dominantAccessoryProfileSeries(items, getAvailableAccessorySizes(kind));
        if (inferredSeries) accessorySeries = inferredSeries;
      }
    }
    if (isConnectionAccessoryKind(kind) && !ACCESSORY_PRICES[kind][accessorySeries!]) return;
    if (
      kind === 'connector'
      || kind === 'extruded_connector'
      || kind === 'l_connector'
      || kind === 't_connector'
      || kind === 'tee_connector'
    ) {
      const template = createItem(kind, items.length, accessorySeries);
      setAccessoryPlacementTemplate(template);
      setProfileDrawTemplate(null);
      setDrillMode(false);
      setSelectedId(null);
      if (!availableAccessoryPlacementCandidates(template, items).length) showNotice(t.noCompatibleJoint);
      return;
    }
    let item = createItem(kind, items.length, accessorySeries || variantId);
    const selectedProfileId = selected?.kind === 'profile' ? selected.id : null;
    if (isConnectionAccessoryKind(kind) && selectedProfileId) {
      const placement = findAccessoryPlacement(
        item,
        items,
        new THREE.Vector3(...selected.position).multiplyScalar(1 / SCENE_SCALE),
        selectedProfileId,
      );
      if (placement) {
        item = {
          ...item,
          position: scenePositionToMm(placement.position),
          rotation: placement.rotation,
          lockedPosition: true,
          attachedProfileIds: placement.targetProfileIds,
          attachmentKey: placement.key,
        };
      }
    }
    // Initialize a new part in its creation edit. Selecting a legacy part for inspection must be read-only.
    const surfaceKind = designerProductSurfaceKind(item);
    const surface = item.kind === 'profile' ? selectProfileSurface(item.colorId,undefined,undefined,false,processCatalog)
      : surfaceKind ? selectProductSurface(surfaceKind,item.colorId,undefined,undefined,processCatalog) : null;
    commit([...items, { ...item, ...surface }], item.id);
    if (item.lockedPosition) showNotice(t.accessorySnapped);
  };

  const commitAccessoryPlacement = (template: DIYSceneItem, placement: AccessoryPlacement) => {
    const validPlacement = availableAccessoryPlacementCandidates(template, items).find(candidate => candidate.key === placement.key);
    if (!validPlacement) {
      showNotice(t.accessoryPlacementInvalid);
      return false;
    }
    placement = validPlacement;
    const rawPlaced: DIYSceneItem = {
      ...createItem(template.kind, items.length, template.accessoryProfileSize || template.variantId),
      position: scenePositionToMm(placement.position),
      rotation: placement.rotation,
      lockedPosition: true,
      attachedProfileIds: placement.targetProfileIds,
      attachmentKey: placement.key,
    };
    const { items: adjustedItems, accessory: placed } = applyPlacementAdjustmentsAndTeeTapping(items, rawPlaced, placement);
    let next = adjustedItems;
    const existingIndex = next.findIndex((item) => (
      item.kind === template.kind
      && item.attachmentKey === placement.key
    ));
    if (existingIndex >= 0) {
      next = next.map((item, index) => index === existingIndex ? { ...placed, id: item.id } : item);
    } else {
      next = [...next, placed];
    }
    commit(next, null);
    showNotice(t.accessoryPlacementSuccess);
    return true;
  };

  const installSelectedAccessory = () => {
    if (!selected || !isConnectionAccessoryKind(selected.kind)) return;
    const referencePosition = new THREE.Vector3(...selected.position).multiplyScalar(1 / SCENE_SCALE);
    const placement = findAccessoryPlacement(selected, items, referencePosition);
    if (!placement) {
      showNotice(t.noCompatibleJoint);
      return;
    }
    const rawInstalled: DIYSceneItem = {
      ...selected,
      position: scenePositionToMm(placement.position),
      rotation: placement.rotation,
      lockedPosition: true,
      attachedProfileIds: placement.targetProfileIds,
      attachmentKey: placement.key,
    };
    const withoutSelected = items.filter((entry) => entry.id !== selected.id);
    const { items: adjustedItems, accessory: installed } = applyPlacementAdjustmentsAndTeeTapping(
      withoutSelected,
      rawInstalled,
      placement,
    );
    commit([...adjustedItems, installed], selected.id);
    showNotice(t.accessorySnapped);
  };

  const replaceSelectedAccessory = (kind: DIYConnectionKind) => {
    if (!selected || !isConnectionAccessoryKind(selected.kind)) return;
    const series = selected.accessoryProfileSize || '2020';
    if (!ACCESSORY_PRICES[kind][series]) return;
    const replacement = createItem(kind, 0, series);
    updateSelected({
      kind,
      name: replacement.name,
      width: replacement.width,
      height: replacement.height,
      thickness: replacement.thickness,
      accessoryPrice: replacement.accessoryPrice,
      accessoryProfileSize: series,
    });
  };

  const startProfileDrawFromVariant = (variantId: string) => {
    const template = createItem('profile', items.length, variantId);
    const surface = processCatalog.enabled ? selectProfileSurface(template.colorId, undefined, undefined, false, processCatalog) : null;
    if (processCatalog.enabled && !surface) { showNotice('默认型材颜色当前不可用，请先在后台确认颜色与工艺。'); return; }
    setDrillMode(false);
    setAccessoryPlacementTemplate(null);
    setSelectedId(null);
    setProfileDrawTemplate({
      ...template,
      ...(surface || {}),
      holes: [],
      tappingLeft: false,
      tappingRight: false,
      lockedPosition: false,
      attachedProfileIds: undefined,
      attachmentKey: undefined,
    });
  };

  const restorePointerMode = () => {
    setProfileDrawTemplate(null);
    setAccessoryPlacementTemplate(null);
    setDrillMode(false);
    setDrillSetupOpen(false);
  };

  const commitProfileDraw = (draft: ProfileDrawCommit) => {
    if (!profileDrawTemplate) return;
    if (profileDrawTemplate.surfaceProcess && draft.length > getSurfaceMaxLength(profileDrawTemplate, processCatalog)) {
      showNotice(`此颜色与工艺最长 ${getSurfaceMaxLength(profileDrawTemplate, processCatalog)} mm，请重新设置长度。`);
      return;
    }
    const item: DIYSceneItem = {
      ...createItem('profile', items.length, profileDrawTemplate.variantId),
      name: profileDrawTemplate.name,
      variantId: profileDrawTemplate.variantId,
      colorId: profileDrawTemplate.colorId,
      finish: profileDrawTemplate.finish,
      surfaceProcess: profileDrawTemplate.surfaceProcess,
      surfaceProcessName: profileDrawTemplate.surfaceProcessName, surfaceCutEnd: profileDrawTemplate.surfaceCutEnd, anodizedFinish: profileDrawTemplate.anodizedFinish,
      colorNames: profileDrawTemplate.colorNames, colorHex: profileDrawTemplate.colorHex, colorImageUrl: profileDrawTemplate.colorImageUrl,
      position: draft.position,
      rotation: draft.rotation,
      length: THREE.MathUtils.clamp(Math.round(draft.length), 21, MAX_PROFILE_LENGTH_MM),
      holes: [],
      tappingLeft: false,
      tappingRight: false,
      remark: '',
    };
    // The scene already blocks this visually. Keep the data boundary defensive
    // so stale pointer events can never manufacture overlapping members.
    if (profileItemCollides(item, items)) {
      showNotice(t.freeDrawOverlap);
      return;
    }
    commit(bindProfileToSeatedTeeConnectors([...items, item], item.id), item.id);
  };

  const openDrillSetup = () => {
    if (drillMode) {
      setDrillMode(false);
      return;
    }
    setDrillSetupOpen(true);
  };

  const restoreSnapshot = (entry: DesignSnapshot) => {
    setItems(cloneItems(entry.items));
    setDesignSource(entry.designSource);
    setFinishedFurnitureQuote(entry.finishedFurnitureQuote);
    setManufacturingAcknowledgement(entry.manufacturingAcknowledgement);
    setMaycadReview(entry.maycadReview);
    setSelectedId(null);
    setNotice('');
    if (!entry.items.length) restorePointerMode();
  };

  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setFuture((current) => [snapshot(), ...current.slice(0, 39)]);
    restoreSnapshot(previous);
    setHistory((current) => current.slice(0, -1));
  };

  const redo = () => {
    const next = future[0];
    if (!next) return;
    setHistory((current) => [...current, snapshot()]);
    restoreSnapshot(next);
    setFuture((current) => current.slice(1));
  };

  const handleDesignerShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (deleteHolePrompt) {
      if (event.key === 'Escape') setDeleteHolePrompt(null);
      return;
    }
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
      || target instanceof HTMLSelectElement || (target instanceof HTMLElement && target.isContentEditable)) return;
    if (document.querySelector('dialog[open], [aria-modal="true"]')
      || (target instanceof Element && target.closest('[role="dialog"]'))) return;

    // History belongs to the whole design, even when clearing removed the selection.
    const key = event.key.toLowerCase();
    const historyKey = key === 'z' || (key === 'y' && event.ctrlKey && !event.shiftKey);
    if (historyKey && !event.altKey && event.ctrlKey !== event.metaKey) {
      event.preventDefault();
      if (event.repeat) return;
      if (event.shiftKey || key === 'y') redo();
      else undo();
      return;
    }
    if (designerMode === 'light' || !selectedIds.length) return;
    if ((event.metaKey || event.ctrlKey) && key === 'd') {
      event.preventDefault();
      duplicateSelected();
      return;
    }
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    deleteSelected();
  });

  useEffect(() => {
    window.addEventListener('keydown', handleDesignerShortcut);
    return () => window.removeEventListener('keydown', handleDesignerShortcut);
  }, []);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2600);
  };

  useEffect(() => {
    const parameters = new URLSearchParams(location.search);
    const descriptor = parameters.get('apsImport');
    if (!descriptor || loadedSketchUpBridgeRef.current === descriptor) return;
    loadedSketchUpBridgeRef.current = descriptor;

    const clearImportParameter = () => {
      const remaining = new URLSearchParams(location.search);
      remaining.delete('apsImport');
      const search = remaining.toString();
      navigate({
        pathname: location.pathname,
        search: search ? `?${search}` : '',
      }, { replace: true });
    };
    const match = /^v1\.(\d{1,5})\.([a-f0-9]{48})$/.exec(descriptor);
    const port = match ? Number(match[1]) : 0;
    if (!match || !Number.isInteger(port) || port < 1024 || port > 65535) {
      showNotice(t.sketchupImportInvalid);
      clearImportParameter();
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    showNotice(t.sketchupImportReceiving);
    void (async () => {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/aps-import/${match[2]}`, {
          cache: 'no-store',
          credentials: 'omit',
          mode: 'cors',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const parsed = await response.json();
        if (parsed?.format !== 'mengkaile-diy' || !isSupportedDesignSchemaVersion(parsed?.schemaVersion)) {
          throw new Error(t.jsonImportUnsupported);
        }
        if (!Array.isArray(parsed.items) || !parsed.items.length || parsed.items.length > 20000) {
          throw new Error(t.jsonImportUnsupported);
        }
        // Schema 3 ships one geometry per unique component and points at it, so
        // the shared records are resolved before anything reads a mesh.
        const expandedItems = expandImportedSourceGeometries(
          parsed.items as DIYSceneItem[],
          (parsed as { sourceGeometries?: unknown }).sourceGeometries,
        );
        const importedItems = normalizeDesignItems(expandedItems);
        if (!importedItems.length) throw new Error(t.jsonImportUnsupported);
        const appliedItems = await applyImportedDesign(
          importedItems,
          designSourceFromDocument(parsed, 'sketchup_plugin'),
          normalizeFinishedFurnitureQuote(parsed.finishedFurniture),
        );
        if (!appliedItems) return;
        showNotice(`${t.sketchupImportLoaded} · ${appliedItems.length}`);
      } catch (error) {
        console.warn('Unable to import SketchUp design over the local bridge', error);
        const reason = error instanceof DOMException && error.name === 'AbortError'
          ? '30s timeout'
          : String((error as any)?.message || error);
        showNotice(`${t.sketchupImportFailed}: ${reason}`);
      } finally {
        window.clearTimeout(timeout);
        clearImportParameter();
      }
    })();
  }, [location.search]);

  const applyLightCustomConfig = (nextRawConfig: LightCustomConfig) => {
    const normalized = normalizeLightCustomConfig(nextRawConfig);
    try {
      const { payload, items: materializedItems, check: connectionCheck, warnings } = materializeLightCustomScene(normalized, processCatalog);
      if (!connectionCheck.valid) {
        showNotice(`${t.rackConnectionCheckFailed}：${connectionCheck.issues[0]}`);
        return;
      }
      // Commit controls and geometry together. A failed panel must never leave a smaller, bare frame in the cart.
      if (warnings.length) {
        showNotice(t.lightPanelFitFailed);
        return;
      }
      const sample = normalized.presetId === 'inset-drawer-sample';
      const sampleSwitch = sample !== (lightCustomConfig.presetId === 'inset-drawer-sample');
      const panelsChanged = (normalized.kind === 'l_corner_rack' || sample)
        && JSON.stringify(normalized.sidePanels) !== JSON.stringify(lightCustomConfig.sidePanels);
      const changedOptions = panelsChanged || normalized.edgeOption !== lightCustomConfig.edgeOption
        || (sample && normalized.doorOpeningSide !== lightCustomConfig.doorOpeningSide)
        || JSON.stringify(normalized.columnOptions) !== JSON.stringify(lightCustomConfig.columnOptions);
      if (items.length && (sampleSwitch || (normalized.presetId === lightCustomConfig.presetId && changedOptions))) {
        setHistory(current => [...current.slice(-39), snapshot()]);
      }
      setFuture([]);
      setLightCustomConfig(normalized);
      if (sampleSwitch) setShowHumanScale(!sample);
      setNotice('');
      setManufacturingAcknowledgement(null);
      setItems(materializedItems);
      const templateQuote = normalizeFinishedFurnitureQuote(payload.finishedFurniture);
      setFinishedFurnitureQuote(templateQuote ? { ...templateQuote, parameters: { ...payload.summary } } : null);
      const presetMeta = getLightCustomPreset(normalized.presetId);
      setDesignSource(
        createDesignSourceInfo('parametric_template', {
          modelName: presetMeta.title.cn,
          sourceSummary: `参数化轻定制：${presetMeta.title.cn}`,
        }),
      );
      setSelectedIdState(null);
      setSelectedIds([]);
    } catch (err) {
      console.warn('Unable to regenerate light-custom template', err);
      showNotice(err instanceof Error ? err.message : t.lightPanelFitFailed);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get('template');
    const urlMode = params.get('mode');
    const rawUrlPreset = params.get('preset') as LegacyLightCustomPresetId | null;
    const urlPreset = rawUrlPreset === 'open-rack' && params.get('sample') === 'inset-drawer'
      ? 'inset-drawer-sample' : rawUrlPreset ? normalizeLightCustomPresetId(rawUrlPreset) : null;
    if (holdIncoming) return;
    if (!token && urlMode === 'light' && urlPreset && loadedTemplateTokenRef.current !== `preset:${urlPreset}`) {
      loadedTemplateTokenRef.current = `preset:${urlPreset}`;
      setDesignerMode('light');
      setShowHumanScale(urlPreset !== 'inset-drawer-sample');
      setMobileTab('project');
      setProjectPanelCollapsed(false);
      applyLightCustomConfig(getLightCustomPreset(urlPreset).defaults);
      navigate('/diy-designer', { replace: true });
      return;
    }
    if (!token || loadedTemplateTokenRef.current === token) return;
    loadedTemplateTokenRef.current = token;
    const storageKey = `${DIY_TEMPLATE_STORAGE_PREFIX}${token}`;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const payload = JSON.parse(raw) as ParametricTemplatePayload;
      if (payload.schemaVersion !== 1 || !Array.isArray(payload.items) || !payload.items.length) return;
      const summaryAny = (payload.summary || {}) as Record<string, any>;
      const isLightHandoff = Boolean(summaryAny.lightPresetId) || urlMode === 'light';
      const proCornerWardrobe = !isLightHandoff && payload.source === 'wardrobe' && payload.summary?.layout === 'corner';

      if (isLightHandoff) {
        const reconstructedConfig = lightCustomConfigFromSummary(payload.summary, payload.source, rawUrlPreset);
        const materialized = materializeLightCustomScene(reconstructedConfig, processCatalog);
        if (!materialized.check.valid) {
          console.warn('Cabinet connection self-check failed', materialized.check.issues);
          showNotice(`${t.rackConnectionCheckFailed}：${materialized.check.issues[0]}`);
          return;
        }
        if (materialized.warnings.length) {
          showNotice(t.lightPanelFitFailed);
          return;
        }
        const presetMeta = getLightCustomPreset(reconstructedConfig.presetId);
        setLightCustomConfig(reconstructedConfig);
        setProjectLink({ localId: makeId() });
        setManufacturingAcknowledgement(null);
        setItems(materialized.items);
        const templateQuote = normalizeFinishedFurnitureQuote(materialized.payload.finishedFurniture);
        setFinishedFurnitureQuote(templateQuote ? { ...templateQuote, parameters: { ...materialized.payload.summary } } : null);
        if (urlMode === 'light') {
          setDesignerMode('light');
          setShowHumanScale(reconstructedConfig.presetId !== 'inset-drawer-sample');
          setMobileTab('project');
          setProjectPanelCollapsed(false);
        }
        setDesignSource(
          createDesignSourceInfo('parametric_template', {
            modelName: presetMeta.title.cn,
            sourceSummary: `参数化轻定制：${presetMeta.title.cn}`,
          }),
        );
        setHistory([]);
        setFuture([]);
        setSelectedIdState(null);
        setSelectedIds([]);
        window.localStorage.removeItem(storageKey);
        showNotice(
          payload.source === 'display_rack_3_0'
            ? `${t.rackConnectionCheckPassed} · ${materialized.items.length}`
            : `${t.templateLoaded} · ${materialized.items.length}`,
        );
        navigate('/diy-designer', { replace: true });
        return;
      }

      const { items: completedItems, check: connectionCheck } = completeParametricFurnitureTemplate(payload);
      if (!connectionCheck.valid) {
        console.warn('Cabinet connection self-check failed', connectionCheck.issues);
        showNotice(`${t.rackConnectionCheckFailed}：${connectionCheck.issues[0]}`);
        return;
      }
      setProjectLink({localId:makeId()});
      setManufacturingAcknowledgement(null);
      setItems(normalizeManufacturingMeasurements(completedItems));
      const templateQuote = normalizeFinishedFurnitureQuote(payload.finishedFurniture);
      setFinishedFurnitureQuote(templateQuote ? { ...templateQuote, parameters: { ...payload.summary } } : null);
      setDesignSource(createDesignSourceInfo('parametric_template', {
        modelName: proCornerWardrobe ? 'L 型八百库' : payload.source === 'display_rack_3_0' ? '叶总展示柜 3.0' : String(payload.source || '参数化产品'),
        sourceSummary: `参数化模板：${proCornerWardrobe ? 'L 型八百库' : String(payload.source || 'unknown')}`,
      }));
      setHistory([]);
      setFuture([]);
      setSelectedIdState(null);
      setSelectedIds([]);
      window.localStorage.removeItem(storageKey);
      showNotice(payload.source === 'display_rack_3_0'
        ? `${t.rackConnectionCheckPassed} · ${completedItems.length}`
        : `${t.templateLoaded} · ${completedItems.length}`);
      navigate('/diy-designer', { replace: true });
    } catch (error) {
      console.warn('Unable to load parametric furniture template', error);
    }
  }, [holdIncoming, location.search, navigate, t.rackConnectionCheckFailed, t.rackConnectionCheckPassed, t.templateLoaded]);

  const openedCartRef = useRef<unknown>(null);
  useEffect(() => {
    const rows = (location.state as any)?.designerCartRows as CartItem[] | undefined;
    if (holdIncoming || !rows || openedCartRef.current === rows) return;
    openedCartRef.current = rows;
    try {
      const restored = restoreCartDesign(rows);
      if (!restored.items.length) throw new Error(t.jsonImportUnsupported);
      setDraftError('');
      const config = rows[0]?.config;
      const sameProject = location.state?.designerFromCart && config?.designerProjectId &&
        rows.every(row => row.config?.designerProjectId === config.designerProjectId);
      const own = sameProject && user && String(config.designerProjectOwnerId) === String(user.id);
      setProjectLink(sameProject ? {
        localId:config.designerProjectId, name:config.designerProjectName,
        ...(own && config.designerCloudProjectId && config.designerProjectRevision
          ? {id:config.designerCloudProjectId,revision:config.designerProjectRevision} : {}),
      } : {localId:makeId()});
      setSavedScene(null);
      setManufacturingAcknowledgement(null);
      setItems(synchronizeDesignerSceneItems(restored.items));
      setDesignSource(restored.provenance);
      setFinishedFurnitureQuote(restored.finishedFurniture);
      setHistory([]); setFuture([]); setSelectedIdState(null); setSelectedIds([]);
      showNotice(language === 'cn' ? '已打开购物清单，可修改后重新加入购物车；原订单保持不变。' : 'Design opened. Edit and add to cart to order again.');
      navigate('/diy-designer', { replace: true, state: null });
    } catch (error) {
      setDraftError(`${t.draftReadFailed} ${String(error)}`);
    }
  }, [holdIncoming, location.state]);

  const projectDocument = () => buildDesignDocument(items, language, designSource, finishedFurnitureQuote, {
    shareSourceGeometries: true,
    ...(manufacturingAcknowledgement ? { manufacturingAcknowledgement } : {}),
  });
  const save = () => {
    downloadTextFile(
      JSON.stringify(projectDocument()),
      'application/json;charset=utf-8',
      formatDesignerJsonFilename('mengkaile-design', items, projectLink.name),
    );
    showNotice(t.saved);
  };

  const [draftSavedAt, setDraftSavedAt] = useState('');
  // Unmount/pagehide should only flush pending edits. A clean stale tab
  // must not clobber a newer working copy from a different editor tab.
  const cachedScene = useRef<unknown>();
  const draftVersion = useMemo(() => ({}), [items, designSource, finishedFurnitureQuote, manufacturingAcknowledgement, projectLink, dirty]);
  const persistDraft = (force = false) => {
    if (!force && cachedScene.current === draftVersion) return true;
    if (initialDraft.failed && items === initialDraft.items) return false;
    try {
      writeDesignerDraft(window.localStorage, draftKey, normalizeDesignItems(items), {
        provenance: designSource, finishedFurniture: finishedFurnitureQuote, manufacturingAcknowledgement,
        project: projectLink, dirty,
      });
      if (transferredGuest.current && transferredGuest.current === window.localStorage.getItem(designerDraftKey())) {
        window.localStorage.removeItem(designerDraftKey());
        transferredGuest.current = null;
      }
      cachedScene.current = draftVersion;
      setDraftError('');
      setDraftSavedAt(items.length ? new Date().toLocaleTimeString() : '');
      return true;
    } catch {
      setDraftError(t.draftWriteFailed);
      return false;
    }
  };
  const latestDraftSave = useRef(persistDraft);
  latestDraftSave.current = persistDraft;
  useEffect(() => {
    // Leave a corrupt cache intact until the customer makes an actual change.
    if (initialDraft.failed && items === initialDraft.items) return;
    const timer = window.setTimeout(() => latestDraftSave.current(), 600);
    return () => window.clearTimeout(timer);
  }, [items, designSource, finishedFurnitureQuote, manufacturingAcknowledgement, projectLink, dirty]);
  useEffect(() => {
    const flush = () => {
      latestDraftSave.current();
    };
    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);
  const returnHome = () => { if (persistDraft()) navigate('/'); };

  const projects = useDesignerProjects({
    language, loggedIn: !!user, link: projectLink, dirty, document: projectDocument,
    cancelHandoff: () => navigate('/diy-designer',{replace:true,state:null}),
    login: () => { if (persistDraft(true)) navigate('/login', { state: {returnToDesigner:true} }); },
    saved: (project, copy) => {
      const localId = !copy && cartItems.some(row => row.config?.designerProjectId === projectLink.localId)
        ? projectLink.localId : project.id;
      setProjectLink({id:project.id, localId, name:project.name, revision:project.revision});
      setSavedScene({items, designSource, finishedFurnitureQuote, manufacturingAcknowledgement});
      showNotice(language === 'cn' ? '已保存到账号 · ' + project.name : language === 'jp' ? '保存済み · ' + project.name : 'Saved · ' + project.name);
    },
    rename: project => setProjectLink(prev => ({...prev, name:project.name, revision:project.revision})),
    detach: () => {setProjectLink({localId:makeId()});setSavedScene(null);},
    open: (project, raw) => {
      const doc = raw as ReturnType<typeof projectDocument> | undefined;
      if (project && (!doc || doc.format !== 'mengkaile-diy' || !isSupportedDesignSchemaVersion(doc.schemaVersion) || !Array.isArray(doc.items))) {
        throw new Error(t.jsonImportUnsupported);
      }
      const expanded = doc ? expandImportedSourceGeometries(doc.items as DIYSceneItem[], doc.sourceGeometries) : [];
      if (expanded.length) {
        const check = inspectDesignerImportItems(expanded);
        if (!check.valid) throw new Error(check.issues.map(i=>i.message).join(' '));
      }
      const release = doc?.productionRelease;
      const scene = {
        items: synchronizeDesignerSceneItems(normalizeDesignItems(expanded)),
        designSource: doc ? designSourceFromDocument(doc, 'designer_json') : createDesignSourceInfo('manual_designer'),
        finishedFurnitureQuote: normalizeFinishedFurnitureQuote(doc?.finishedFurniture),
        manufacturingAcknowledgement: release?.acknowledgedAt && Array.isArray(release.acknowledgedAdvisories)
          ? {advisories: release.acknowledgedAdvisories, acknowledgedAt: release.acknowledgedAt} : null,
      };
      setProjectLink(project ? {localId:project.id, id:project.id, name:project.name, revision:project.revision} : {localId:makeId()});
      setItems(scene.items); setDesignSource(scene.designSource); setFinishedFurnitureQuote(scene.finishedFurnitureQuote);
      setManufacturingAcknowledgement(scene.manufacturingAcknowledgement); setSavedScene(scene);
      setHistory([]); setFuture([]); setSelection([]); restorePointerMode(); setImportCheck(null);
      setDeleteHolePrompt(null); setSplitRequest(undefined); setImportTappingPrompt(null);
      setMaycadReview(null); setMaycadProfileReviewPrompt(null); setDraftError(''); setNotice('');
      setSceneKey(n => n + 1); setMoreTools(false);
    },
  });
  const askedToSwitch = useRef(false);
  const [nameGuest, setNameGuest] = useState(false);
  useEffect(() => {
    if (askedToSwitch.current || !(incomingGuest || incomingCart || incomingTemplate)) return;
    askedToSwitch.current = true;
    const proceed = () => {
      if (incomingGuest) {
        const guest = readWorkingDraft(designerDraftKey());
        transferredGuest.current = window.localStorage.getItem(designerDraftKey());
        setItems(guest.items);
        setProjectLink({localId:guest.metadata.project?.localId || makeId()});
        setSavedScene(null);
        setDesignSource(guest.metadata.provenance || createDesignSourceInfo('manual_designer'));
        setFinishedFurnitureQuote(normalizeFinishedFurnitureQuote(guest.metadata.finishedFurniture));
        setManufacturingAcknowledgement(guest.metadata.manufacturingAcknowledgement || null);
        setNameGuest(true);
      }
      setHoldIncoming(false);
    };
    if (holdIncoming) {
      const name = incomingGuest ? '登录前的设计' : incomingCart ? '购物清单' : '家具模板';
      projects.switchTo({name:language === 'cn' ? name : language === 'jp' ? '別のデザイン' : 'Incoming design',handoff:proceed});
    } else if (incomingGuest) {
      try { proceed(); } catch { setDraftError(t.draftReadFailed); }
    }
    // Keep pending handoffs in memory, without replaying them on page refresh.
    if (incomingGuest) navigate('/diy-designer', {replace:true,state:null});
  }, []);
  useEffect(() => {
    if (!nameGuest) return;
    setNameGuest(false);
    persistDraft();
    projects.save();
  }, [nameGuest]);
  const projectGroupId = (projectLink.id && cartItems.find(row =>
    row.config?.designerCloudProjectId === projectLink.id)?.config.designerProjectId) || projectLink.localId;
  const inCart = cartItems.some(row => row.config?.designerProjectId === projectGroupId);
  const cartDisabledReason = isDrawerSampleDesign(items, finishedFurnitureQuote?.parameters)
    || (designerMode === 'light' && lightCustomConfig.presetId === 'inset-drawer-sample')
    ? t.sampleCartUnavailable : undefined;


  const clearDesign = async () => {
    if (!items.length || maycadImporting) return;
    setJsonMenuOpen(false);
    if (!await confirmClear(t.clearMessage.replace('{count}', String(items.length)), {
      title: t.clearTitle, action: t.clearAction,
    })) return;
    // Remove this session's draft before changing the scene. A failed removal
    // must not appear successful only to bring the old design back on reload.
    try {
      writeDesignerDraft(window.localStorage, draftKey, [], { project:projectLink, dirty:true });
    } catch {
      setDraftError(t.clearFailed);
      return;
    }
    setDraftError('');
    setDraftSavedAt('');
    restorePointerMode();
    setMoreTools(false);
    setImportCheck(null);
    commit([], null);
    showNotice(t.cleared);
  };

  const load = () => importRef.current?.click();

  /**
   * Reads the release state without acting on it, for the read-only panel. The
   * ordered actions below all go through `confirmManufacturingRelease`.
   */
  const manufacturingRelease = inspectDesignerManufacturingPrecheck(items);

  const exportJson = async () => {
    const decision = await confirmManufacturingRelease();
    if (!decision.proceed) return;
    const document = buildDesignDocument(items, language, designSource, finishedFurnitureQuote, {
      ...(decision.acknowledgement ? { manufacturingAcknowledgement: decision.acknowledgement } : {}),
    });
    downloadTextFile(
      JSON.stringify({
        format: document.format,
        schemaVersion: document.schemaVersion,
        exportedAt: new Date().toISOString(),
        provenance: document.provenance,
        ...(document.finishedFurniture ? { finishedFurniture: document.finishedFurniture } : {}),
        grooveConvention: document.grooveConvention,
        // The factory sheet carries the release decision, so a released design
        // is never separated from the statements the customer accepted.
        productionRelease: 'productionRelease' in document ? document.productionRelease : undefined,
        production: 'production' in document ? document.production : undefined,
      }, null, 2),
      'application/json;charset=utf-8',
      formatDesignerJsonFilename('mengkaile-production', items, projectLink.name),
    );
  };

  const importJson = (file?: File) => {
    if (!file) return;
    try { validateImportedSourceMeshFileSize(file.size); } catch (error) { showNotice(String(error)); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        let importedItems: DIYSceneItem[] = [];
        if (Array.isArray(parsed?.items)) {
          // Resolve schema 3 shared geometry before the preflight sees the
          // document: the preflight is the import boundary, so it must be shown
          // complete meshes and never a dangling reference.
          const expandedItems = expandImportedSourceGeometries(
            parsed.items as DIYSceneItem[],
            (parsed as { sourceGeometries?: unknown }).sourceGeometries,
          );
          const preflight = inspectDesignerImportItems(expandedItems);
          if (!preflight.valid) throw new Error(preflight.issues.map(issue => issue.message).join('\n'));
          importedItems = normalizeDesignItems(expandedItems);
        } else if (Array.isArray(parsed?.production?.parts) && Array.isArray(parsed?.production?.holes)) {
          const restored = itemsFromProductionWorkbook(parsed.production);
          const preflight = inspectDesignerImportItems(restored);
          if (!preflight.valid) throw new Error(preflight.issues.map(issue => issue.message).join('\n'));
          importedItems = normalizeDesignItems(restored);
        } else if (Array.isArray(parsed?.order_json?.items)) {
          const rows = parsed.order_json.items.map((row: any, index: number) => ({
            id: `order-import-${index}`,
            product: INITIAL_PRODUCTS.find(product => product.id === row.product_id)
              || { id: row.product_id, name: row.product_name, type: row.product_type },
            quantity: row.quantity,
            config: row.config || {},
            totalPrice: row.total_price,
          } as CartItem));
          importedItems = normalizeDesignItems(restoreCartDesign(rows).items);
        }
        if (!importedItems.length) throw new Error(t.jsonImportUnsupported);
        const appliedItems = await applyImportedDesign(
          importedItems,
          designSourceFromJsonFile(parsed, file.name),
          normalizeFinishedFurnitureQuote(parsed.finishedFurniture),
        );
        if (!appliedItems) return;
        const profileIds = appliedItems.filter((item) => item.kind === 'profile').map((item) => item.id);
        setImportTappingPrompt(profileIds.length ? { source: 'json', profileIds } : null);
        setImportCheck(appliedItems.map(item => item.id));
        setMoreTools(false);
        showNotice(`${t.loaded} · ${appliedItems.length}`);
      } catch (error) {
        console.warn('Unable to import DIY design', error);
        showNotice(`${t.jsonImportFailed}: ${String((error as any)?.message || error)}`);
      }
    };
    reader.readAsText(file);
  };

  const importMaycad = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.scene')) {
      showNotice(t.maycadSceneOnly);
      return;
    }
    setMaycadImporting(true);
    setMaycadProfileReviewPrompt(null);
    setImportTappingPrompt(null);
    showNotice(t.maycadImporting);
    try {
      const result = parseMaycadSceneXml(await file.text());
      // MayCAD .scene has no tapping option. Never infer tapping from the
      // source; let the customer make one explicit choice.
      const importedItems = normalizeDesignItems(result.items as DIYSceneItem[]).map((item) => (
        item.kind === 'profile'
          ? { ...item, tappingLeft: false, tappingRight: false }
          : item
      ));
      const appliedItems = await applyImportedDesign(
        importedItems,
        createDesignSourceInfo('maycad_scene', {
          modelName: result.sourceTitle || file.name,
          importedAt: new Date().toISOString(),
          warningsCount: result.warnings.length,
        }),
      );
      if (!appliedItems) return;
      const importedProfileIds = appliedItems
        .filter((item) => item.kind === 'profile')
        .map((item) => item.id);
      setMaycadReview({ source: result.sourceTitle || file.name, confidence: result.confidence, warnings: result.warnings });
      if (result.profileReviews.length) {
        setMaycadProfileReviewPrompt({
          entries: result.profileReviews.map((entry) => ({ ...entry, variantId: entry.suggestedVariantId })),
          profileIds: importedProfileIds,
        });
      } else if (importedProfileIds.length) {
        setImportTappingPrompt({ source: 'maycad', profileIds: importedProfileIds });
      }
      if (result.warnings.length) console.warn('MayCAD import review warnings:', result.warnings);
      showNotice(`${t.maycadLoaded} · ${appliedItems.length}${result.warnings.length ? ` · ⚠ ${result.warnings.length}` : ''}`);
    } catch (error) {
      console.warn('Unable to import MayCAD file', error);
      showNotice(`${t.maycadImportFailed}: ${String((error as any)?.message || error)}`);
    } finally {
      setMaycadImporting(false);
    }
  };

  const confirmMaycadProfileMappings = () => {
    if (!maycadProfileReviewPrompt) return;
    const confirmedVariantByItemId = new Map<string, string>();
    const ignoredIds = new Set<string>();
    maycadProfileReviewPrompt.entries.forEach((entry) => {
      entry.itemIds.forEach((itemId) => {
        if (entry.variantId === '__ignore__') ignoredIds.add(itemId);
        else confirmedVariantByItemId.set(itemId, entry.variantId);
      });
    });
    const confirmedItems = items.filter(item => !ignoredIds.has(item.id)).map((item) => {
      const variantId = confirmedVariantByItemId.get(item.id);
      return variantId ? { ...item, variantId, name: variantId } : item;
    });
    commit(confirmedItems, null);
    const profileIds = maycadProfileReviewPrompt.profileIds.filter(id => !ignoredIds.has(id));
    setMaycadProfileReviewPrompt(null);
    setMaycadReview((current) => current ? {
      ...current,
      warnings: current.warnings.filter((warning) => !warning.includes('请核对型材型号')),
    } : current);
    if (profileIds.length) setImportTappingPrompt({ source: 'maycad', profileIds });
    showNotice(`${t.maycadProfileReviewApplied} · ${confirmedVariantByItemId.size}`);
  };

  const applyTappingToAllImportedProfiles = () => {
    if (!importTappingPrompt) return;
    commit(withImportedProfileEndTapping(items, importTappingPrompt.profileIds), null);
    const updatedCount = importTappingPrompt.profileIds.length;
    setImportTappingPrompt(null);
    showNotice(`${t.maycadTappingApplied} · ${updatedCount}`);
  };

  const keepImportedProfileTapping = () => {
    showNotice(importTappingPrompt?.source === 'json' ? t.jsonTappingSkipped : t.maycadTappingSkipped);
    setImportTappingPrompt(null);
  };

  const toCartItems = (acknowledgement?: ManufacturingAcknowledgement): CartItem[] => {
    const profileProduct = INITIAL_PRODUCTS.find((product) => product.type === ProductType.PROFILE)!;
    const plateProduct = INITIAL_PRODUCTS.find((product) => product.type === ProductType.ALUMINUM_PLATE)!;
    const pegboardProduct = INITIAL_PRODUCTS.find((product) => product.type === ProductType.PEGBOARD)!;
    const marineProduct = INITIAL_PRODUCTS.find((product) => product.type === ProductType.MARINE_BOARD)!;
    const cabinetDoorProduct = INITIAL_PRODUCTS.find((product) => product.type === ProductType.CABINET_DOOR)!;
    const accessoryProduct: Product = {
      id: 'accessory',
      type: ProductType.ACCESSORY,
      name: { en: 'Aluminum Profile Accessories', cn: '铝型材配件', jp: 'アルミプロファイルアクセサリー' },
      description: { en: 'Hardware selected in the 3D DIY designer.', cn: '3D DIY设计器中选择的连接配件。', jp: '3D DIYデザイナーで選択した金具。' },
      basePrice: 0,
      imageUrl: '/images/accessory/accessory_codes.jpg',
    };
    const doorPositionById = describeSceneCabinetDoors(items);
    const rawCartItems = items
      .filter((item) => !item.catalogPreviewOnly || Boolean(originalCartRowForSceneItem(item)))
      .map((item) => {
      const originalRow = originalCartRowForSceneItem(item);
      if (originalRow) return originalRow;
      const totalPrice = calculatePrice(item, user);
      if (item.kind === 'profile') {
        const tapPortCount = getProfileTapPortCount(item.variantId);
        const config = {
          ...(item.originalCartItem?.config || {}),
          length: item.length || 1000,
          variantId: item.variantId || '2020',
          finish: item.surfaceProcess ? (item.finish || profileFinishForColor(item.colorId)) : profileFinishForColor(item.colorId),
          surfaceProcess: item.surfaceProcess,
          surfaceProcessName: item.surfaceProcessName, surfaceCutEnd: item.surfaceCutEnd, anodizedFinish: item.anodizedFinish,
    colorNames: item.colorNames, colorHex: item.colorHex, colorImageUrl: item.colorImageUrl,
          colorId: item.colorId,
          holes: item.holes || [],
          aPillarMilling: item.aPillarMilling,
          tapping: {
            left: sceneTappingPorts(item, 'left'),
            right: sceneTappingPorts(item, 'right'),
          },
          unitPrice: Number((totalPrice / Math.max(1, item.quantity)).toFixed(1)),
          // Scene transforms stay in editable designer/production data. The
          // printable remark is reserved for the customer's intentional note.
          remark: item.remark?.trim() || undefined,
        };
        return { id: makeId(), product: profileProduct, quantity: item.quantity, config, totalPrice };
      }
      if (item.kind === 'cabinet_door') {
        const pricing = getCabinetDoorPricing(item, user);
        const hingePositions = getDoorHingePositions(item.height || 0);
        const baseProduct = item.doorMaterial === 'marine'
          ? marineProduct
          : item.doorMaterial === 'pegboard' ? pegboardProduct : cabinetDoorProduct;
        const product: Product = {
          ...baseProduct,
          name: item.doorMaterial === 'marine'
            ? { cn: '海洋板门', en: 'Marine-board Door', jp: 'マリンボード扉' }
            : item.doorMaterial === 'pegboard'
              ? { cn: '铝洞洞板门', en: 'Aluminum Pegboard Door', jp: 'アルミペグボード扉' }
              : { cn: '铝柜门', en: 'Aluminum Cabinet Door', jp: 'アルミ扉' },
        };
        const config = {
          ...(item.originalCartItem?.config || {}),
          width: item.width,
          height: item.height,
          thickness: pricing.thickness,
          colorId: item.colorId,
          ...surfaceSnapshotFields(item),
          colorName: getSceneItemColorName(item, language),
          cabinetDoor: true,
          doorMaterial: item.doorMaterial || 'aluminum',
          doorOverlay: item.doorOverlay || 'full',
          ...(item.doorOuterOverlay ? { doorOuterOverlay: item.doorOuterOverlay } : {}),
          doorLeafMode: item.doorLeafMode || 'single',
          doorPairSide: item.doorPairSide,
          openingSide: item.openingSide || 'left',
          ...(doorPositionById.get(item.id) ? {
            doorLocation: doorPositionById.get(item.id),
            doorSequenceIndex: doorPositionById.get(item.id)!.sequenceIndex,
            doorTotalCount: doorPositionById.get(item.id)!.totalDoors,
            doorLocationLabel: doorPositionById.get(item.id)!.locationLabel,
          } : {}),
          marginMm: CABINET_DOOR_PERIMETER_GAP_MM,
          hingeSide: item.openingSide || 'left',
          hingePositions,
          hingePositionsMm: hingePositions,
          topHingeOffset: hingePositions.length ? Math.max(0, (item.height || 0) - hingePositions[hingePositions.length - 1]) : 0,
          bottomHingeOffset: hingePositions[0] || 0,
          hingeGaps: hingePositions.slice(1).map((position, index) => position - hingePositions[index]),
          hingeCount: pricing.hingeCount,
          hingeUnitPrice: DOOR_HINGE_UNIT_PRICE,
          hingeFeePerPiece: pricing.hingeFee,
          unitPrice: pricing.unitPrice,
          areaSqm: pricing.areaSqm,
          chargedArea: pricing.chargedArea,
          unitRate: pricing.unitRate,
          minAreaApplied: pricing.areaSqm > 0 && pricing.areaSqm < MIN_BOARD_AREA,
          pegHolePattern: item.doorMaterial === 'pegboard' ? 'ikea' : undefined,
          marineSpecId: item.doorMaterial === 'marine' ? marineSpecForItem(item) : undefined,
          materialThicknessMm: pricing.materialThickness,
          frameThicknessMm: item.doorMaterial === 'aluminum' || item.doorMaterial === 'pegboard'
            ? CABINET_DOOR_DEPTH_MM
            : undefined,
          autoFitFrame: true,
          attachedProfileIds: item.attachedProfileIds,
          attachmentKey: item.attachmentKey,
          diyPosition: item.position,
          diyRotation: item.rotation,
          remark: item.remark?.trim() || undefined,
        };
        return { id: makeId(), product, quantity: item.quantity, config, totalPrice };
      }
      if (item.kind === 'plate' || item.kind === 'pegboard' || item.kind === 'marine_board') {
        const product = item.kind === 'plate' ? plateProduct : isDesignerPegboard(item) ? pegboardProduct : marineProduct;
        const areaSqm = ((item.width || 0) * (item.height || 0)) / 1_000_000;
        const chargedArea = areaSqm > 0 && areaSqm < MIN_BOARD_AREA ? MIN_BOARD_AREA : areaSqm;
        const thickness = item.thickness || (item.kind === 'marine_board' ? 18 : 2);
        const unitRate = designerBoardRate(item, thickness);
        const config = {
          ...(item.originalCartItem?.config || {}),
          width: item.width,
          height: item.height,
          thickness,
          colorId: item.colorId,
          ...surfaceSnapshotFields(item),
          colorName: getSceneItemColorName(item, language),
          ...pegFields(item, language),
          boardCutouts: item.boardCutouts,
          boardMaterial: isDesignerPegboard(item) ? (item.kind === 'marine_board' ? 'marine' : 'aluminum') : undefined,
          boardPurchaseMode: item.kind === 'marine_board' ? 'custom' : undefined,
          pegDrillingRate: item.kind === 'marine_board' && item.pegHolePattern ? MARINE_PEGBOARD_SURCHARGE_PER_SQM : undefined,
          marineSpecId: item.kind === 'marine_board' ? marineSpecForItem(item) : undefined,
          unitPrice: Number((totalPrice / Math.max(1, item.quantity)).toFixed(1)),
          areaSqm,
          chargedArea,
          unitRate,
          minAreaApplied: areaSqm > 0 && areaSqm < MIN_BOARD_AREA,
          diyPosition: item.position,
          diyRotation: item.rotation,
          remark: item.remark?.trim() || undefined,
        };
        return { id: makeId(), product, quantity: item.quantity, config, totalPrice };
      }
      if (item.kind === 'imported_component') {
        return buildImportedComponentCartItem(item, totalPrice, accessoryProduct, language, user?.membershipLevel);
      }
      const board12ShelfSupport = isBoardShelfSupport(item);
      const fixedRackHardware = isFixedRackHardware(item);
      const fixedRackAccessory = item.shelfSupportType === 'linear_shaft'
        ? { id: 'diy-linear-shaft-d8', code: 0, label: 'Ø8直线光轴', imageKey: '' }
        : isFlatPushSlide(item)
          ? { id: FLAT_PUSH_SLIDE_SAMPLE_ID, code: 0, label: '平装反弹轨试样（一对，适配及价格待核）', imageKey: '' }
        : item.shelfSupportType === 'drawer_slide_pair'
          ? { id: 'diy-drawer-slide-pair', code: 0, label: '三节滚珠抽屉滑轨（一套左右）', imageKey: '' }
        : item.shelfSupportType === 'shaft_support_sk8'
          ? { id: 'diy-shaft-support-sk8', code: 0, label: 'SK8单轴支座', imageKey: '' }
          : { id: 'diy-shaft-support-shf8', code: 0, label: 'SHF8法兰式支座', imageKey: '' };
      const accessoryDefinition = {
        // Image keys stay in `utils/designerAccessoryImages.ts` so the library
        // thumbnails and the cart lines always show the same catalogue photo.
        connector: { id: '1', code: 1, label: t.connector, imageKey: CONNECTION_ACCESSORY_IMAGE_KEY.connector },
        extruded_connector: { id: '2', code: 2, label: t.extrudedConnector, imageKey: CONNECTION_ACCESSORY_IMAGE_KEY.extruded_connector },
        l_connector: { id: '7L', code: 7, label: t.lConnector, imageKey: CONNECTION_ACCESSORY_IMAGE_KEY.l_connector },
        t_connector: { id: '7T', code: 7, label: t.tConnector, imageKey: CONNECTION_ACCESSORY_IMAGE_KEY.t_connector },
        hidden_connector: { id: '5', code: 5, label: t.hiddenConnector, imageKey: CONNECTION_ACCESSORY_IMAGE_KEY.hidden_connector },
        tee_connector: { id: '9', code: 9, label: t.teeConnector, imageKey: CONNECTION_ACCESSORY_IMAGE_KEY.tee_connector },
        screw: item.screwHead === 'button_socket'
          ? { id: 'diy-button-socket-screw', code: 10, label: t.buttonSocketScrew, imageKey: '10' }
          : item.screwHead === 'flat_socket'
            ? { id: 'diy-flat-socket-screw', code: 10, label: t.flatSocketScrew, imageKey: '10' }
          : item.screwHead === 'socket_cylinder'
            ? { id: 'diy-socket-cylinder-screw', code: 10, label: t.socketCylinderScrew, imageKey: '10' }
            : { id: 'diy-socket-head-screw', code: 10, label: t.screw, imageKey: '10' },        foot: { id: 'diy-leveling-foot', code: 8, label: t.foot, imageKey: '8' },
        caster: { id: 'diy-threaded-caster', code: 0, label: t.caster, imageKey: '' },
        end_cap: { id: 'diy-profile-end-cap', code: 0, label: t.endCap, imageKey: '' },
        shelf_support: board12ShelfSupport
          ? { id: item.shelfSupportType === 'board_18mm' ? 'diy-18mm-board-shelf-support' : 'diy-12mm-board-shelf-support', code: 0, label: item.shelfSupportType === 'board_18mm' ? t.board18ShelfSupport : t.board12ShelfSupport, imageKey: '' }
          : fixedRackHardware
            ? fixedRackAccessory
            : { id: 'diy-shelf-support', code: 0, label: t.shelfSupport, imageKey: '' },
      }[item.kind as 'connector' | 'extruded_connector' | 'l_connector' | 't_connector' | 'hidden_connector' | 'tee_connector' | 'screw' | 'foot' | 'caster' | 'end_cap' | 'shelf_support'];
      const kitLines = getDesignerKitLines(item, language, user?.membershipLevel);
      const accessorySubtotal = roundKitMoney(totalPrice - kitLinesTotal(kitLines));
      const unitPrice = Number((accessorySubtotal / Math.max(1, item.quantity)).toFixed(2));
      const linkedProfile = item.linkedProfileId
        ? items.find((candidate) => candidate.kind === 'profile' && candidate.id === item.linkedProfileId)
        : undefined;
      const compatibleProfileSize = (item.kind === 'end_cap' ? item.variantId : item.accessoryProfileSize)
        || (linkedProfile ? profileAccessorySeriesFromVariant(linkedProfile.variantId) : undefined)
        || (item.kind === 'caster' || item.kind === 'foot' ? 'universal' : '2020');
      const renderedScrewLengthMm = item.kind === 'screw' ? Math.max(1, Math.round(item.height || 35)) : undefined;
      const manualScrew = item.kind === 'screw' ? findManualScrew(item.variantId) : undefined;
      const manualNut = item.kind === 'screw' ? findManualNut(item.variantId) : undefined;
      const screwOrderSpec = item.kind === 'screw' && !manualNut
        ? designerScrewOrderSpec(item, compatibleProfileSize)
        : undefined;
      const screwLengthMm = manualNut ? undefined : screwOrderSpec?.lengthMm;
      const screwThreadSize = manualNut ? manualNut.threadSize : screwOrderSpec?.threadSize;
      // A screw line references the accessory-catalog row it was priced from, so
      // the order, the factory sheet and the accessory list all name one SKU.
      const screwPricing = item.kind === 'screw'
        ? resolveScrewItemUnitPrice(item, compatibleProfileSize, user?.membershipLevel)
        : undefined;
      const accessoryId = screwPricing?.accessoryRowKey || accessoryDefinition.id;
      const accessoryLengthMm = item.kind === 'shelf_support' && !board12ShelfSupport
        ? Math.max(1, Math.round(item.shelfSupportType === 'linear_shaft'
          ? item.length || item.thickness || 0
          : item.thickness || 0))
        : undefined;
      const accessoryLineName = (manualScrew || manualNut) ? getItemLabel(item, language) : item.kind === 'screw'
        ? `${accessoryDefinition.label} · ${screwThreadSize}×${screwLengthMm}${screwOrderSpec?.includesElasticFastener ? ` + ${t.elasticFastener}` : ''}`
        : item.kind === 'shelf_support' && fixedRackHardware
          ? item.shelfSupportType === 'drawer_slide_pair'
            ? `${accessoryDefinition.label} · ${accessoryLengthMm}mm · ${isFlatPushSlide(item) ? '轨宽45mm，平装高13mm，试装前核样' : '单侧间隙13mm'}`
            : item.shelfSupportType === 'linear_shaft'
            ? `${accessoryDefinition.label} · Ø${item.shaftDiameterMm || 8}×${accessoryLengthMm}mm`
            : `${accessoryDefinition.label} · 固定库1:1`
        : item.kind === 'shelf_support' && !board12ShelfSupport
          ? `${accessoryDefinition.label} · ${getShelfSupportFinishLabel(item, t)} · ${accessoryLengthMm}mm`
          : item.kind === 'caster'
            ? `${accessoryDefinition.label} · ${item.accessoryThreadSize || 'M8'} · ${item.hasBrake ? t.casterWithBrake : t.casterWithoutBrake}${normalizeWheelGrade(item.wheelGrade) === 'upgraded' ? ` · ${t.wheelUpgraded}` : ''}`
            : item.kind === 'foot'
              ? `${accessoryDefinition.label} · ${Math.round(item.height || 60)}mm · M8`
            : item.kind === 'end_cap'
              ? `${accessoryDefinition.label} · ${item.variantId || item.accessoryProfileSize || '2020'} · ${item.attachedEnd === 'right' ? t.rightEnd : t.leftEnd}`
          : accessoryDefinition.label;
      return {
        id: makeId(),
        product: accessoryProduct,
        quantity: Math.max(1, Math.round(item.quantity || 1)),
        config: {
          type: 'profile_accessory',
          profileSize: compatibleProfileSize,
          colorMode: item.colorId === 'natural' ? 'natural' : 'colored',
          anodizedFinish: item.anodizedFinish,
          colorId: item.colorId,
          ...surfaceSnapshotFields(item),
          colorName: getSceneItemColorName(item, language),
          finish: item.kind === 'shelf_support' && !board12ShelfSupport && !fixedRackHardware ? (item.finish || 'oxidized') : undefined,
          shelfSupportType: item.kind === 'shelf_support' ? (item.shelfSupportType || 'linear') : undefined,
          installationKit: item.installationKit !== false,
          ...(item.kitCustomization ? { kitCustomization: { [`${accessoryId}::${compatibleProfileSize}`]: item.kitCustomization } } : {}),
          quantities: Object.fromEntries([[accessoryId, item.quantity], ...kitLines.map(line => [line.id, line.quantity])]),
          totalQuantity: item.quantity + kitLines.reduce((n, line) => n + line.quantity, 0),
          unitTotal: totalPrice,
          lines: [{
            id: accessoryId,
            code: accessoryDefinition.code,
            name: accessoryLineName,
            imageKey: manualScrew?.imageKey || manualNut?.imageKey || accessoryDefinition.imageKey,
            catalogKey: screwPricing?.accessoryRowKey || ACCESSORY_ROWS.find(row => row.defId === accessoryDefinition.imageKey && row.series === compatibleProfileSize)?.key,
            series: compatibleProfileSize,
            colorId: item.colorId,
            ...surfaceSnapshotFields(item),
            anodizedFinish: item.anodizedFinish,
            colorName: getSceneItemColorName(item, language),
            quantity: item.quantity,
            unitPrice,
            subtotal: accessorySubtotal,
            isBulk: !board12ShelfSupport && isAccessoryBulkEligible(item.quantity, user?.membershipLevel),
          }, ...kitLines],
          diyPosition: item.position,
          diyRotation: item.rotation,
          screwHead: manualNut ? undefined : item.screwHead,
          manualScrewId: manualScrew?.id,
          screwLengthMm,
          screwThreadSize,
          includesElasticFastener: screwOrderSpec?.includesElasticFastener,
          renderedScrewLengthMm: manualNut ? undefined : renderedScrewLengthMm,
          accessoryLengthMm,
          accessoryWidthMm: item.kind === 'shelf_support' ? item.width : undefined,
          accessoryHeightMm: item.kind === 'shelf_support' ? item.height : undefined,
          fixedReferenceId: item.fixedReferenceId,
          shaftDiameterMm: item.shaftDiameterMm,
          accessoryThreadSize: item.accessoryThreadSize,
          hasBrake: item.hasBrake,
          attachedEnd: item.attachedEnd,
          autoAddedTapping: item.autoAddedTapping,
          linkedProfileId: item.linkedProfileId,
          linkedProfileVariantId: linkedProfile?.variantId,
          linkedHoleId: item.linkedHoleId,
          autoGenerated: item.autoGenerated,
          lockedPosition: item.lockedPosition,
          attachedProfileIds: item.attachedProfileIds,
          attachmentKey: item.attachmentKey,
          remark: item.remark?.trim() || undefined,
        },
        totalPrice,
      };
    });
    const sourceTaggedItems = rawCartItems.map((item) => ({
      ...item,
      config: {
        ...(item.config || {}),
        designSource,
      },
    }));
    const groupedItems = groupDiyAccessoryCartItems(sourceTaggedItems);
    // The 凳子's 32 owner-confirmed fastener sets are not scene items, so they
    // are appended as the priced accessory lines they are. A finished-furniture
    // quote is a single fixed price and never contains a stool, so that branch
    // is left alone.
    if (!finishedFurnitureQuote) {
      return [...groupedItems, ...stoolSupportFastenerCartItems(
        stoolSupportFasteners, accessoryProduct, language, designSource, acknowledgement,
      )];
    }

    const targetTotal = Number(total.toFixed(2));
    const furnitureMetadata = {
      finishedFurnitureCategory: finishedFurnitureQuote.category,
      finishedFurnitureSource: finishedFurnitureQuote.source,
      finishedFurnitureProductId: finishedFurnitureQuote.productId,
      finishedFurnitureTotalCny: targetTotal,
      finishedFurnitureQuote, hideComponentPrice: true,
    };
    const isFixedDisplayRack = finishedFurnitureQuote.pricingModel === 'display_rack_3_0';
    // Fixed-price display_rack_3_0 (e.g. ¥4500) covers the order without adding
    // extra screw charges; component_total quotes keep manually added screws at
    // their exact purchased price, including fractional yuan.
    const rawExtras = groupedItems.filter(item => findManualScrew(item.config?.manualScrewId));
    const rawFurnitureParts = groupedItems.filter(item => !findManualScrew(item.config?.manualScrewId));
    const extras = rawFurnitureParts.length > 0 ? rawExtras : [];
    const furnitureParts = rawFurnitureParts.length > 0 ? rawFurnitureParts : groupedItems;
    const extrasTotal = isFixedDisplayRack ? 0 : extras.reduce((sum, row) => sum + row.totalPrice, 0);
    const furnitureTotal = roundKitMoney(targetTotal - extrasTotal);
    const sourceTotal = furnitureParts.reduce((sum, item) => sum + Math.max(0, Number(item.totalPrice || 0)), 0);
    let allocatedTotal = 0;
    const productionItems: CartItem[] = furnitureParts.map((item, itemIndex) => {
      const isLastItem = itemIndex === furnitureParts.length - 1;
      const weight = sourceTotal > 0
        ? Math.max(0, Number(item.totalPrice || 0)) / sourceTotal
        : 1 / Math.max(1, furnitureParts.length);
      const allocatedItemPrice = isLastItem
        ? roundKitMoney(furnitureTotal - allocatedTotal)
        : Number((furnitureTotal * weight).toFixed(1));
      allocatedTotal = Number((allocatedTotal + allocatedItemPrice).toFixed(1));
      const config = { ...(item.config || {}) } as any;
      const lines = Array.isArray(config.lines) ? config.lines : [];
      if (lines.length) {
        const lineSourceTotal = lines.reduce((sum: number, line: any) => sum + Math.max(0, Number(line?.subtotal || 0)), 0);
        let allocatedLines = 0;
        config.lines = lines.map((line: any, lineIndex: number) => {
          const isLastLine = lineIndex === lines.length - 1;
          const lineWeight = lineSourceTotal > 0
            ? Math.max(0, Number(line?.subtotal || 0)) / lineSourceTotal
            : 1 / lines.length;
          const subtotal = isLastLine
            ? Number((allocatedItemPrice - allocatedLines).toFixed(1))
            : Number((allocatedItemPrice * lineWeight).toFixed(1));
          allocatedLines = Number((allocatedLines + subtotal).toFixed(1));
          return {
            ...line,
            unitPrice: Number((subtotal / Math.max(1, Number(line?.quantity || 1))).toFixed(2)),
            subtotal,
          };
        });
        config.unitTotal = allocatedItemPrice;
      } else if ('unitPrice' in config) {
        config.unitPrice = Number((allocatedItemPrice / Math.max(1, item.quantity)).toFixed(2));
      }
      return {
        ...item,
        totalPrice: allocatedItemPrice,
        config: { ...config, ...furnitureMetadata },
      };
    });
    productionItems.push(...extras.map(row => {
      if (!isFixedDisplayRack) {
        return { ...row, config: { ...row.config, ...furnitureMetadata } };
      }
      const zeroedLines = Array.isArray(row.config?.lines)
        ? row.config.lines.map((line: any) => ({ ...line, unitPrice: 0, subtotal: 0 }))
        : row.config?.lines;
      return {
        ...row,
        totalPrice: 0,
        config: {
          ...row.config,
          unitTotal: 0,
          ...(zeroedLines ? { lines: zeroedLines } : {}),
          ...furnitureMetadata,
        },
      };
    }));
    const finishedProduct = INITIAL_PRODUCTS.find((product) => product.id === finishedFurnitureQuote.productId);
    if (!finishedProduct) return productionItems;
    return [{
      id: makeId(),
      product: finishedProduct,
      quantity: 1,
      totalPrice: targetTotal,
      config: {
        type: 'finished_furniture',
        unitPrice: targetTotal,
        ...furnitureMetadata,
        parametricSummary: finishedFurnitureQuote.parameters || {},
        productionItems,
        designSource,
      },
    }];
  };

  const addDesignToCart = async () => {
    if (!items.length) return;
    if (cartDisabledReason) {
      showNotice(cartDisabledReason);
      return;
    }
    const release = await confirmManufacturingRelease();
    if (!release.proceed) return;
    // 购物车支持部分加入，加入设计始终在原有商品基础上追加，不再弹覆盖询问。
    const choice = inCart ? 'replace-project' : 'append';
    const document = buildDesignDocument(items, language, designSource, finishedFurnitureQuote, {
      shareSourceGeometries: true,
      ...(release.acknowledgement ? { manufacturingAcknowledgement: release.acknowledgement } : {}),
    });
    const designerSnapshot = encodeDesignerSnapshot(document);
    const checkoutSource = designerCartSource(designSource, designerMode);
    onAddBatchToCart(toCartItems(release.acknowledgement).map(row => ({
      ...row, config: {
        ...row.config, designerProjectId: projectGroupId, designerSnapshot, designSource: checkoutSource,
        designerProjectName: projectLink.name || projects.title,
        designerCloudProjectId: projectLink.id, designerProjectRevision: projectLink.revision,
        designerProjectOwnerId: user?.id, designerUnsavedChanges: dirty || undefined,
      },
    })), choice);
    persistDraft();
    showNotice(inCart && language === 'cn' ? '已更新购物车中的该项目' : t.cartAdded);
    window.setTimeout(() => navigate('/cart'), 450);
  };

  const placeHoleFrom3D = (
    itemId: string,
    side: ProfileSide,
    positionMm: number,
    displayGrooveIndex: number,
    physicalGrooveIndex: number,
  ) => {
    const item = items.find((entry) => entry.id === itemId);
    if (!item || item.kind !== 'profile') return;
    const hole: DrillHole = {
      id: makeId(),
      side,
      positionMm,
      type: holeType,
      threadSize: holeType === 'threaded' ? threadSize : undefined,
      grooveIndex: displayGrooveIndex,
      physicalGrooveIndex,
    };
    commit(items.map((entry) => entry.id === itemId ? { ...entry, holes: [...(entry.holes || []), hole] } : entry), itemId);
  };


  // Two-level library: level 1 lists each accessory kind once; the compatible
  // profile series (2020 / 3030 …) is chosen in the expanded level-2 list.
  const accessoryLibraryKinds = ([
    ['connector', t.connector, Wrench],
    ['extruded_connector', t.extrudedConnector, Wrench],
    ['hidden_connector', t.hiddenConnector, Box],
    ['l_connector', t.lConnector, PanelTop],
    ['t_connector', t.tConnector, PanelTop],
    ['tee_connector', t.teeConnector, PanelTop],
  ] as const).map(([kind, label, icon]) => ({ kind, label, icon }));

  const paletteGroups = [
    {
      id: 'materials',
      label: '',
      items: [
        { kind: 'cabinet_door' as const, label: t.cabinetDoor, icon: PanelTop },
        { kind: 'plate' as const, label: t.plate, icon: PanelTop },
        { kind: 'pegboard' as const, label: t.pegboard, icon: Grid3X3 },
        { kind: 'marine_board' as const, label: t.marine, icon: PanelTop },
      ],
    },
    {
      id: 'fasteners',
      label: t.fasteningParts,
      // One level-1 entry per accessory kind; clicking expands the level-2
      // list of compatible profile series so the customer picks 2020 / 3030
      // inside the accessory instead of scanning a flat per-series list.
      items: accessoryLibraryKinds.map((entry) => ({
        kind: entry.kind,
        label: entry.label,
        icon: entry.icon,
      })),
    },
    {
      id: 'other',
      label: t.otherParts,
      items: [
        { kind: 'end_cap' as const, label: t.endCap, icon: Box },
        { kind: 'caster' as const, label: t.caster, icon: CircleDot },
        { kind: 'foot' as const, label: t.foot, icon: CircleDot },
      ],
    },
  ];

  return (
    <div data-numeric-scope data-mode={designerMode} data-tools={moreTools} data-tab={mobileTab} data-collapsed={projectPanelCollapsed} className="designer-shell min-h-[calc(100vh-88px)] bg-[#F2F3EF] xl:flex xl:h-screen xl:min-h-0 xl:flex-col xl:overflow-hidden">
      <div className="shrink-0 border-b border-[#DCE1D9] bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1800px] flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-base font-black text-white shadow-sm">M</span>
              <div>
                <h1 className="text-base font-black tracking-tight text-[#14211D] sm:text-xl">{t.title}</h1>
                <NumericActionButton data-testid="diy-projects" onClick={() => { setJsonMenuOpen(false); projects.list(); }}
                  disabled={projects.busy || maycadImporting} className="designer-project-link flex min-w-0 max-w-full items-center gap-2 rounded-lg py-0.5 text-xs font-semibold text-brand-600 hover:bg-brand-50">
                  {projects.icon}
                  <span className="shrink-0">{language === 'cn' ? '我的项目' : language === 'jp' ? 'マイプロジェクト' : 'My projects'}</span>
                  <span className="max-w-[min(40vw,190px)] truncate text-[#14211D]" title={projects.title}>{projects.title}</span>
                  <span role="status" className="shrink-0 text-[11px] font-normal text-slate-500">{projects.state}</span>
                </NumericActionButton>
              </div>
            </div>

            {/* Prominent Segmented Mode Switch: [ 轻定制 | 专业编辑 ] */}
            <div
              className="designer-mode-switch inline-flex items-center gap-1.5 rounded-2xl border-2 border-brand-600/35 bg-brand-50/90 p-1.5 shadow-sm ring-4 ring-brand-600/5"
              role="tablist"
              aria-label="Designer editing mode"
            >
              <button
                type="button"
                role="tab"
                data-testid="diy-mode-light"
                aria-selected={designerMode === 'light'}
                onClick={() => {
                  restorePointerMode();
                  setSelectedId(null);
                  setDrillMode(false);
                  setJsonMenuOpen(false);
                  setMoreTools(false);
                  setDesignerMode('light');
                  setShowHumanScale(true);
                  setMobileTab('project');
                  setProjectPanelCollapsed(false);
                  if (!items.length) {
                    applyLightCustomConfig(lightCustomConfig);
                  }
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black tracking-wide transition-all sm:px-5 sm:py-2.5 sm:text-sm ${
                  designerMode === 'light'
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-900/20 ring-1 ring-brand-700'
                    : 'bg-white/85 text-[#2E3D37] hover:bg-white hover:text-brand-700'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                <span>{language === 'cn' ? '轻定制' : language === 'jp' ? 'ライト調整' : 'Light Custom'}</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="diy-mode-pro"
                aria-selected={designerMode === 'pro'}
                onClick={() => {
                  setDesignerMode('pro');
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black tracking-wide transition-all sm:px-5 sm:py-2.5 sm:text-sm ${
                  designerMode === 'pro'
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-900/20 ring-1 ring-brand-700'
                    : 'bg-white/85 text-[#2E3D37] hover:bg-white hover:text-brand-700'
                }`}
              >
                <Wrench className="h-4 w-4 shrink-0" />
                <span>{language === 'cn' ? '专业编辑' : language === 'jp' ? 'プロ編集' : 'Pro 3D Edit'}</span>
              </button>
            </div>
            {items.some(item => item.catalogPreviewOnly && item.originalCartItem) && <p className="mt-1 text-xs text-amber-700">{language === 'cn' ? '部分目录商品以平铺示意块显示，保留原商品详情与价格。请从购物车商品详情修改这些商品的规格。' : 'Some catalog products are shown as schematic blocks; their original specifications and prices are preserved.'}</p>}
            {items.some(item => item.catalogPreviewOnly && item.printerPreview) && <p className="mt-1 text-xs text-slate-600">{language === 'cn' ? '打印机和多色盒仅供尺寸参考，不计价、不随架配送。' : language === 'jp' ? 'プリンターとマルチカラー装置はサイズ確認用です。価格に含まれず、ラックには付属しません。' : 'The printer and multicolor unit are shown for scale and excluded from the rack price and delivery.'}</p>}
            {draftError && <p role="alert" className="mt-1 max-w-xl text-xs font-bold text-red-700">{draftError}</p>}
            {unsupported2047Door && <p role="alert" className="mt-1 max-w-xl text-xs font-bold text-red-700">{t.door2047InsetUnsupported}</p>}
          </div>
          <div className="designer-toolbar flex flex-wrap items-center gap-2">
            <NumericActionButton type="button" disabled={projects.busy || maycadImporting} onClick={() => {persistDraft(); projects.save();}} className="diy-toolbar-button gap-2" data-testid="diy-save"
              aria-label={t.saveDesign} title={t.saveDesign}>
              <Save className="h-4 w-4" /><span className="sm:hidden">{t.saveShort}</span><span className="hidden sm:inline">{t.saveDesign}</span>
            </NumericActionButton>
            {projects.dialog}
            <span className="sr-only" role="status">{draftSavedAt && !draftError ? `${language === 'cn' ? '已自动保存到此浏览器' : language === 'jp' ? 'ブラウザに保存済み' : 'Saved in this browser'} ${draftSavedAt}` : ''}</span>
            <button type="button" data-testid="diy-return-home" onClick={returnHome} aria-label={t.backHome} title={t.backHome} className="diy-toolbar-button gap-2"><Home className="h-4 w-4" /><span className="hidden sm:inline">{t.backHome}</span></button>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-black text-slate-500">
              <span className="hidden sm:inline">{t.language}</span>
              <select
                value={language}
                onChange={(event) => onLanguageChange(event.target.value as Language)}
                aria-label={t.language}
                data-testid="diy-language-switcher"
                className="bg-transparent text-xs font-black text-slate-800 outline-none"
              >
                <option value="cn">中文</option>
                <option value="en">English</option>
                <option value="jp">日本語</option>
              </select>
            </label>
            <button onClick={undo} disabled={!history.length} className="diy-toolbar-button designer-history" aria-label={t.undo}
              aria-keyshortcuts="Control+Z Meta+Z" title={`${t.undo} (Ctrl+Z / Cmd+Z)`}><Undo2 className="h-4 w-4" /></button>
            <button onClick={redo} disabled={!future.length} className="diy-toolbar-button designer-history" aria-label={t.redo}
              aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y" title={`${t.redo} (Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y)`}><Redo2 className="h-4 w-4" /></button>
            <button type="button" data-testid="diy-clear-design" onClick={clearDesign} disabled={!items.length || maycadImporting}
              aria-label={t.clearDesign} title={t.clearDesign} className="diy-toolbar-button designer-clear gap-2">
              <Trash2 className="h-4 w-4" /><span className="sm:hidden">{t.clearShort}</span><span className="hidden sm:inline">{t.clearDesign}</span>
            </button>
            {designerMode !== 'light' && (
              <>
                <button type="button" className="diy-toolbar-button designer-more" aria-expanded={moreTools} onClick={()=>setMoreTools(!moreTools)}>
                  {language === 'cn' ? (moreTools ? '收起' : '更多') : language === 'jp' ? (moreTools ? '閉じる' : '詳細') : (moreTools ? 'Close' : 'More')}<ChevronDown size={14}/>
                </button>
                <div className="relative designer-json">
                  <button
                    type="button"
                    data-testid="diy-json-menu"
                    aria-expanded={jsonMenuOpen}
                    onClick={() => setJsonMenuOpen(current => !current)}
                    className={`diy-toolbar-button gap-2 ${jsonMenuOpen ? 'diy-toolbar-active' : ''}`}
                  >
                    <FileJson className="h-4 w-4" />{t.jsonFiles}<ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  {jsonMenuOpen && (
                    <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
                      <NumericActionButton type="button" onClick={() => { save(); setJsonMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-black text-slate-700 hover:bg-blue-50 hover:text-blue-700"><Save className="h-4 w-4" />{t.save}</NumericActionButton>
                      <button type="button" onClick={() => { load(); setJsonMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-black text-slate-700 hover:bg-blue-50 hover:text-blue-700"><Upload className="h-4 w-4" />{t.load}</button>
                      <NumericActionButton type="button" onClick={() => { exportJson(); setJsonMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-black text-slate-700 hover:bg-blue-50 hover:text-blue-700"><Download className="h-4 w-4" />{t.export}</NumericActionButton>
                    </div>
                  )}
                </div>
                <DesignerStepExchange
                  language={language} items={items} id={makeId}
                  onOpen={() => setJsonMenuOpen(false)}
                  solids={() => assemblySolids(items, stepProfileSection, COLOR_HEX)}
                  prepare={item => {
                    const surface = fitDesignerColor(item, { colorId: item.colorId, surfaceProcess: item.surfaceProcess }, processCatalog);
                    const prepared = { ...item, ...surface };
                    const kind = designerProductSurfaceKind(prepared);
                    const unpainted = kind && isUnpaintedProductColor(kind, prepared.colorId);
                    if ((processCatalog.enabled && !prepared.surfaceProcess && !unpainted)
                      || inspectDesignerSurfaceSelections([prepared], processCatalog).length
                      || (prepared.kind === 'profile' && prepared.length! > getSurfaceMaxLength(prepared, processCatalog))) {
                      throw new Error(language === 'cn' ? '尺寸或颜色工艺不可用，请更改后重试。' : language === 'jp' ? '寸法または表面仕上げを確認してください。' : 'Check dimensions and color availability.');
                    }
                    return prepared;
                  }}
                  price={item => calculatePrice(item, user)}
                  failed={showNotice}
                  apply={async (incoming, modelName, warningsCount) => {
                    const imported = await applyImportedDesign(incoming, createDesignSourceInfo('step_assembly', {
                      modelName, importedAt: new Date().toISOString(), warningsCount,
                    }));
                    if (!imported) return;
                    restorePointerMode();
                    setMoreTools(false);
                    setMobileTab('project');
                    setProjectPanelCollapsed(false);
                    setImportCheck(imported.map(part => part.id));
                    showNotice(`STEP · ${imported.length} ${t.partsCount}`);
                  }}
                />
                <button
                  type="button"
                  data-testid="diy-load-maycad"
                  disabled={maycadImporting}
                  onClick={() => maycadImportRef.current?.click()}
                  className="diy-toolbar-button gap-2 disabled:cursor-wait disabled:opacity-60"
                  title={t.maycadSceneOnly}
                >
                  <Upload className="h-4 w-4" />{maycadImporting ? t.maycadImporting : t.maycadImport}
                </button>
              </>
            )}
            <input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={(event) => {
              importJson(event.target.files?.[0]);
              event.target.value = '';
            }} />
            <input ref={maycadImportRef} type="file" accept=".scene" className="hidden" onChange={(event) => {
              importMaycad(event.target.files?.[0]);
              event.target.value = '';
            }} />
          </div>
        </div>
      </div>

      <div className={`designer-workspace mx-auto grid w-full max-w-[1800px] grid-cols-1 gap-3 p-3 transition-[grid-template-columns] duration-200 xl:min-h-0 xl:flex-1 xl:items-stretch xl:overflow-hidden ${designerMode === 'light' ? 'xl:grid-cols-[minmax(0,1fr)_390px]' : projectPanelCollapsed ? 'xl:grid-cols-[260px_minmax(0,1fr)]' : 'xl:grid-cols-[260px_minmax(0,1fr)_330px]'}`}>
        <aside className="order-1 rounded-3xl border border-[#DCE1D9] bg-white p-4 shadow-sm xl:min-h-0 xl:overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-widest text-slate-500">{t.library}</h2>
            <Hammer className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-2 text-xs font-medium leading-relaxed text-slate-400">{t.dragHint}</p>
          <div className="mt-4 space-y-4">
            {paletteGroups.map((paletteGroup) => (
              <section key={paletteGroup.id}>
                {paletteGroup.label && (
                  <div className="mb-2 flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">
                    <span className="h-px flex-1 bg-slate-100" />
                    {paletteGroup.label}
                    <span className="h-px flex-1 bg-slate-100" />
                  </div>
                )}
                {paletteGroup.id === 'materials' && (
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-3">
                    <div className="mb-2 flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm">
                        <Box className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-black text-slate-700">{t.profile}</span>
                    </div>
                    <label className="block">
                      <span className="mb-1.5 block text-[9px] font-black uppercase tracking-widest text-blue-700">{t.selectProfileModel}</span>
                      <select
                        data-testid="diy-library-profile-model"
                        value={libraryProfileVariantId}
                        onChange={(event) => {
                          const variantId = event.target.value;
                          setLibraryProfileVariantId(variantId);
                          if (profileDrawTemplate) startProfileDrawFromVariant(variantId);
                        }}
                        className="diy-select bg-white"
                      >
                        {PROFILE_VARIANTS.map((variant) => (
                          <option key={variant.id} value={variant.id}>{variant.name}</option>
                        ))}
                      </select>
                    </label>
                    <NumericActionButton
                      type="button"
                      data-testid="diy-library-start-profile-draw"
                      onClick={() => startProfileDrawFromVariant(libraryProfileVariantId)}
                      className={`mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black transition ${
                        profileDrawTemplate
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20 hover:bg-blue-500'
                          : 'border border-blue-200 bg-white text-blue-700 hover:border-blue-400 hover:bg-blue-50'
                      }`}
                    >
                      <Move3D className="h-4 w-4" />
                      {t.freeDrawProfile}
                    </NumericActionButton>
                    <button
                      type="button"
                      data-testid="diy-toolbar-drill"
                      onClick={() => {
                        if (selected?.kind === 'profile') {
                          setMobileTab('project');
                          setMoreTools(false);
                          setDrillMode(false);
                          document.querySelector('[data-testid="diy-machining-editor"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        } else if (drillMode) {
                          setDrillMode(false);
                        } else {
                          openDrillSetup();
                        }
                      }}
                      className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-black transition ${
                        drillMode
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20 hover:bg-blue-500'
                          : 'border border-blue-200 bg-white text-blue-700 hover:border-blue-400 hover:bg-blue-50'
                      }`}
                    >
                      <CircleDot className="h-4 w-4" />
                      {t.drilling}
                    </button>
                    <p className="mt-2 text-[9px] font-bold leading-relaxed text-blue-600/80">{t.freeDrawHint}</p>
                  </div>
                )}
                {paletteGroup.id === 'fasteners' && (
                  <div className="mb-2 rounded-2xl border border-blue-100 bg-blue-50/70 p-2.5" data-testid="diy-accessory-series-note">
                    <p className="text-[9px] font-bold leading-relaxed text-blue-700">{t.availableForSeries}</p>
                  </div>
                )}
                {paletteGroup.id === 'materials' && <DesignerScrewTool
                  language={language} currency={currency} membershipLevel={user?.membershipLevel}
                  fixedPriceIncluded={finishedFurnitureQuote?.pricingModel === 'display_rack_3_0'}
                  preferredSeries={profileAccessorySeriesFromVariant(libraryProfileVariantId)}
                  onAdd={(model, quantity, nut) => {
                    restorePointerMode();
                    setProjectPanelCollapsed(false);
                    const screw = {
                      ...createItem('screw'), ...manualScrewFields(model), quantity, autoGenerated: false,
                      ...selectProductSurface('accessory', 'natural', undefined, undefined, processCatalog),
                      position: looseScrewPosition(items),
                    };
                    // 加螺丝螺母：螺母与螺丝同数量，放在螺丝旁边的空位上。
                    const nutItem = nut ? {
                      ...createItem('screw'), ...manualNutFields(nut), quantity, autoGenerated: false,
                      ...selectProductSurface('accessory', 'natural', undefined, undefined, processCatalog),
                      position: looseScrewPosition([...items, screw]),
                    } : null;
                    commit(nutItem ? [...items, screw, nutItem] : [...items, screw], screw.id);
                  }}
                />}
                {paletteGroup.id === 'materials' && <DesignerShelfTool
                  items={items}
                  selectedIds={selectedIds}
                  language={language}
                  onLocate={(ids) => { setSelectedId(ids[0] || null); setSelectedIds(ids); }}
                  onAdd={(added, replaceIds) => {
                    if (!added.length) return;
                    // Capture the natural finish in this same edit. Otherwise the
                    // selection's color picker adds an extra undo step on mount.
                    const finished = added.map(item => item.kind === 'marine_board'
                      ? { ...item, ...selectProductSurface('marine_board', item.colorId, undefined, undefined, processCatalog) }
                      : item);
                    const removed = new Set(replaceIds);
                    commit([...items.filter(item => !removed.has(item.id)), ...finished] as DIYSceneItem[], added[0].id);
                  }}
                />}
                {paletteGroup.id === 'materials' && cabinetDoorOpenings.length > 0 && (
                  <div className="mb-2 rounded-2xl border border-blue-100 bg-blue-50/70 p-2.5" data-testid="diy-new-door-options">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="mb-1 block text-[8px] font-black uppercase tracking-widest text-blue-700">{t.doorLeafMode}</span>
                        <select
                          data-testid="diy-new-door-leaf-mode"
                          value={newDoorLeafMode}
                          onChange={(event) => setNewDoorLeafMode(event.target.value as DIYDoorLeafMode)}
                          className="diy-select !py-2 !text-[10px]"
                        >
                          <option value="single">{t.doorSingleLeaf}</option>
                          <option value="double">{t.doorDoubleLeaf}</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[8px] font-black uppercase tracking-widest text-blue-700">{t.doorOverlay}</span>
                        <select
                          data-testid="diy-new-door-overlay"
                          value={effectiveNewDoorOverlay}
                          onChange={(event) => setNewDoorOverlay(event.target.value as DIYDoorOverlay)}
                          className="diy-select !py-2 !text-[10px]"
                        >
                          <option value="full">{t.doorFullOverlay}</option>
                          <option value="half">{t.doorHalfOverlay}</option>
                          {!newDoor2047Frame && <option value="inset" disabled={newDoor3030Frame} title={newDoor3030Frame ? t.doorInsetUnsupported : undefined}>{t.doorInsetOverlay}</option>}
                        </select>
                      </label>
                    </div>
                    <p className="mt-2 text-[9px] font-bold leading-relaxed text-blue-600">{t.doorMarginHint}</p>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 xl:grid-cols-1">
                  {paletteGroup.items.map((entry) => {
                    const Icon = entry.icon;
                    const entryDisabled = entry.kind === 'cabinet_door' && !cabinetDoorOpenings.length;
                    const expandable = paletteGroup.id === 'fasteners' && isConnectionAccessoryKind(entry.kind);
                    const expanded = expandable && expandedAccessoryKind === entry.kind;
                    const seriesOptions = expandable ? getAvailableAccessorySizes(entry.kind) : [];
                    if (!expandable) {
                      return (
                        <NumericActionButton
                          key={entry.kind}
                          data-testid={`diy-add-${entry.kind}`}
                          draggable={!entryDisabled}
                          disabled={entryDisabled}
                          title={entry.kind === 'cabinet_door' ? (cabinetDoorOpenings.length ? t.doorFrameReady : t.doorNeedFrame) : undefined}
                          onDragStart={(event) => event.dataTransfer.setData('application/x-mengkaile-part', JSON.stringify({
                            kind: entry.kind,
                            variantId: undefined,
                          }))}
                          onClick={() => addItem(entry.kind)}
                          className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-slate-200 disabled:hover:bg-slate-50"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm group-hover:text-blue-600"><Icon className="h-5 w-5" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-black text-slate-700">{entry.label}</span>
                            {entry.kind === 'cabinet_door' && (
                              <span className={`mt-0.5 block text-[9px] font-bold ${cabinetDoorOpenings.length ? 'text-emerald-600' : 'text-slate-400'}`}>
                                {cabinetDoorOpenings.length
                                  ? `${t.doorFrameReady} · ${plannedDoorCount}${t.doorLeafUnit}`
                                  : t.doorNeedFrame}
                              </span>
                            )}
                          </span>
                        </NumericActionButton>
                      );
                    }
                    const prices = ACCESSORY_PRICES[entry.kind];
                    // The library shows the same catalogue photograph the
                    // accessory section uses, so "1号角码 / 2号角码 …" is
                    // recognisable as a real part instead of a generic icon.
                    const accessoryImage = getConnectionAccessoryImageSrc(entry.kind);
                    return (
                      <div key={entry.kind} className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          data-testid={`diy-library-accessory-${entry.kind}`}
                          aria-expanded={expanded}
                          onClick={() => setExpandedAccessoryKind(expanded ? null : entry.kind)}
                          className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-400 hover:bg-blue-50"
                        >
                          {accessoryImage ? (
                            <img
                              src={accessoryImage}
                              alt={entry.label}
                              loading="lazy"
                              data-testid={`diy-library-accessory-image-${entry.kind}`}
                              className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
                            />
                          ) : (
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm group-hover:text-blue-600"><Icon className="h-5 w-5" /></span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-black text-slate-700">{entry.label}</span>
                            <span className="mt-0.5 block text-[9px] font-bold text-slate-400">
                              {seriesOptions.join(' / ')}
                            </span>
                          </span>
                          {expanded
                            ? <ChevronDown className="h-4 w-4 shrink-0 text-blue-600" />
                            : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                        </button>
                        {expanded && (
                          <div className="ml-3 flex flex-col gap-1 border-l-2 border-blue-100 pl-2.5">
                            {seriesOptions.map((series) => (
                              <NumericActionButton
                                key={`${entry.kind}-${series}`}
                                type="button"
                                data-testid={`diy-add-${entry.kind}-${series}`}
                                draggable
                                onDragStart={(event) => event.dataTransfer.setData('application/x-mengkaile-part', JSON.stringify({
                                  kind: entry.kind,
                                  variantId: series,
                                }))}
                                onClick={() => addItem(entry.kind, series)}
                                className="group flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50"
                              >
                                {accessoryImage ? (
                                  <img
                                    src={accessoryImage}
                                    alt={`${entry.label} ${series}`}
                                    loading="lazy"
                                    className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                                  />
                                ) : (
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-400 group-hover:text-blue-600">
                                    <Icon className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <span className="min-w-0 flex-1">
                                  <span className="block text-[11px] font-black text-slate-700">{t.accessoryProfileSize} {series}</span>
                                  {prices[series] && (
                                    <span className="block text-[9px] font-bold text-blue-500">
                                      {t.accessoryColorNatural} {currency}{(prices[series]!.natural + kitLinesTotal(buildAccessoryKitLines(KIT_DEFINITION_BY_KIND[entry.kind], series, 1, 'natural', language))).toFixed(2)}
                                      {' · '}
                                      {t.accessoryColorColored} {currency}{(prices[series]!.colored + kitLinesTotal(buildAccessoryKitLines(KIT_DEFINITION_BY_KIND[entry.kind], series, 1, 'colored', language))).toFixed(2)}
                                      {getAccessoryKit(KIT_DEFINITION_BY_KIND[entry.kind], series) && <span className="block text-emerald-700">{language === 'cn' ? (entry.kind === 'connector' ? '现价已含配套安装件' : '默认配齐螺丝螺母 · 螺丝螺母5折') : 'Installation kit included · screws and nuts 50% off'}</span>}
                                    </span>
                                  )}
                                </span>
                              </NumericActionButton>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          <section className="mt-4 space-y-2" data-testid="diy-shaft-library">
            <h3 className="text-xs font-black text-slate-500">{language === 'cn' ? '8mm 光轴 / 光轴座' : language === 'jp' ? '8mm シャフト・サポート' : '8mm shafts & supports'}</h3>
            {(['SHAFT_8', 'SK8', 'SHF8'] as const).map(key => {
              const entry = DISPLAY_RACK_COMPONENT_CATALOG[key];
              return <button key={key} type="button" data-testid={`diy-add-${key}`} className="w-full rounded-xl border border-slate-200 p-3 text-left text-xs font-bold hover:border-blue-400" onClick={() => {
                const dimensions = 'dimensionsMm' in entry ? entry.dimensionsMm : [8, 8, 500];
                const part: DIYSceneItem = {
                  id: makeId(), kind: 'shelf_support', name: entry.name, position: [0, 100, 0], rotation: [0, 0, 0], colorId: 'natural', quantity: 1,
                  shelfSupportType: key === 'SHAFT_8' ? 'linear_shaft' : key === 'SK8' ? 'shaft_support_sk8' : 'shaft_support_shf8',
                  fixedReferenceId: key === 'SHAFT_8' ? undefined : entry.id as 'MODEL_REF_SK8_SUPPORT' | 'MODEL_REF_SHF8_SUPPORT',
                  shaftDiameterMm: 8, ...(key === 'SHAFT_8' ? { length: 500 } : {}), width: dimensions[0], height: dimensions[1], thickness: dimensions[2],
                  accessoryPrice: key === 'SHAFT_8' ? 5 : entry.unitPriceCny,
                };
                commit([...items, part], part.id);
              }}>{entry.name}<span className="ml-2 text-blue-600">¥{entry.unitPriceCny}/{key === 'SHAFT_8' ? 'm' : 'pcs'}</span></button>;
            })}
          </section>
          <StoolGenerator language={language} onImport={async source => {
            const completed = completeStoolConnectionSystem(normalizeDesignItems(source));
            if (!completed.check.valid) throw new Error(completed.check.issues.join(' '));
            return applyImportedDesign(completed.items, createDesignSourceInfo('parametric_template', { modelName: '复古边几凳' }));
          }} />
          <StoolAssemblyReviewPanel items={items} language={language} onFocusItem={setSelectedId} />
          <button onClick={() => commit(buildDemoWorkbench(), null)} className="mt-3 w-full rounded-2xl bg-brand-600 px-4 py-3 text-xs font-black text-white transition hover:bg-brand-700">
            {t.addDemo}
          </button>

        </aside>

        <main
          className="order-2 relative overflow-hidden rounded-3xl border border-[#DCE1D9] bg-[#DFDCD9] shadow-sm xl:h-full xl:min-h-0"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            try {
              const part = JSON.parse(event.dataTransfer.getData('application/x-mengkaile-part'));
              addItem(part.kind, part.variantId);
            } catch {
              // Ignore unrelated drops.
            }
          }}
        >
          {designerMode !== 'light' && (
            <button
              type="button"
              data-testid="diy-toggle-project-panel"
              aria-expanded={!projectPanelCollapsed}
              aria-controls="diy-project-panel"
              aria-label={projectPanelCollapsed ? t.expandProjectPanel : t.collapseProjectPanel}
              title={projectPanelCollapsed ? t.expandProjectPanel : t.collapseProjectPanel}
              onClick={() => setProjectPanelCollapsed((current) => !current)}
              className="absolute right-2 top-1/2 z-40 hidden h-16 w-8 -translate-y-1/2 items-center justify-center rounded-2xl border border-slate-200 bg-white/95 text-slate-400 shadow-lg backdrop-blur transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 xl:flex"
            >
              {projectPanelCollapsed ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
            </button>
          )}
          <ThreeAssembly
            columnPicker={columnPicker}
            lightPresetId={designerMode === 'light' ? lightCustomConfig.presetId : undefined}
            doorsHidden={designerMode === 'light' && hideLightDoors}
            onToggleDoorsHidden={designerMode === 'light' ? () => setHideLightDoors(value => !value) : undefined}
            toggleColumnDoorRef={toggleColumnDoorRef}
            onOpenColumnsChange={setOpenDoorColumns}
            items={items}
            cornerSide={finishedFurnitureQuote?.parameters?.layout === 'corner'
              ? (finishedFurnitureQuote.parameters.returnSide === 'right' ? 'right' : 'left') : undefined}
            selectedId={selectedId}
            selectedIds={selectedIds}
            rotationLabels={[t.rotateX, t.rotateY, t.rotateZ]}
            rotationMenuTitle={t.rotation}
            interactionLabels={{
              sceneRotation: t.sceneRotation,
              orbit: t.sceneOrbitControl,
              pan: t.scenePanControl,
              zoom: t.sceneZoomControl,
              part: t.scenePartControl,
              interferenceWarning: t.interferenceWarning,
            }}
            onRepairInterference={() => {
              restorePointerMode();
              setMobileTab('ai');
              setProjectPanelCollapsed(false);
              setAssistantExternalCommand({ id: Date.now(), query: '修复干涉' });
            }}
            repairInterferenceLabel={language === 'cn' ? '一键修复干涉' : language === 'jp' ? '干渉を自動修復' : 'Fix interference'}
            snapLabels={{
              end: t.snapEnd,
              side: t.snapSide,
              offset: t.snapOffset,
              clearance: t.snapClearance,
              leftSpace: t.snapLeftSpace,
              rightSpace: t.snapRightSpace,
            }}
            alignmentLabels={{
              title: t.snapMode,
              auto: t.snapAuto,
              start: t.alignStart,
              center: t.alignCenter,
              end: t.alignEnd,
              connectedTo: t.connectedTo,
            }}
            accessorySnapLabel={t.accessorySnap}
            renderErrorLabel={t.renderUnavailable}
            deleteLabel={t.delete}
            frameAllLabel={t.frameAll}
            resetViewLabel={t.resetView}
            fillScrewsLabel={t.fillScrews}
            fillScrewsHint={t.fillScrewsHint}
            connectionGenerationLabels={{
              title: t.generateConnections,
              hint: t.generateConnectionsHint,
              cornerBracket: t.cornerBracketConnection,
              slotConnector: t.slotConnectorConnection,
              drillTap: t.drillTapConnection,
              chooseType: t.chooseConnectionType,
              applyAll: t.applyAllConnections,
              deleteAll: t.deleteAllConnections,
              exit: t.exitConnectionEdit,
              addable: t.connectionAddable,
              replaceable: t.connectionReplaceable,
              installed: t.connectionInstalled,
            }}
            displayLabels={{
              openDoors: language === 'cn' ? '全部开门' : language === 'jp' ? '全扉を開く' : 'Open all doors',
              closeDoors: language === 'cn' ? '全部关门' : language === 'jp' ? '全扉を閉じる' : 'Close all doors',
              hideDoors: language === 'cn' ? '隐藏柜门' : language === 'jp' ? '扉を隠す' : 'Hide doors',
              showDoors: language === 'cn' ? '显示柜门' : language === 'jp' ? '扉を表示' : 'Show doors',
              toggleDoor: language === 'cn' ? '点拉手/已选列门 · 开关' : language === 'jp' ? '取手・選択列の扉で開閉' : 'Click handle or selected door to toggle',
              transparentProfiles: t.transparentProfiles,
              machiningMarks: t.machiningMarks,
              machiningLegend: t.machiningLegend,
              through: t.through,
              countersunk: t.countersunk,
              threaded: t.threaded,
              tapping: t.tapping,
            }}
            drillMode={drillMode}
            drillEditorLabels={{
              position: t.holePosition,
              left: t.left,
              right: t.right,
              confirm: t.confirmHole,
              cancel: t.cancel,
            }}
            operationLabels={{
              length: t.currentLength,
              dimensionLength: t.sceneLength,
              move: t.moveDistance,
              connectionReady: t.connectionReady,
              apply: t.apply,
              invalidLength: t.profileLengthInvalid,
            }}
            profileDrawTemplate={profileDrawTemplate}
            profileDrawLabels={{ hint: t.freeDrawHint, invalid: t.freeDrawOverlap, restore: t.restoreCursor }}
            accessoryPlacementTemplate={accessoryPlacementTemplate}
            accessoryPlacementLabels={{
              hint: t.accessoryPlacementHint,
              invalid: t.accessoryPlacementInvalid,
              success: t.accessoryPlacementSuccess,
              restore: t.restoreCursor,
              chooseFace: t.accessoryChooseFace,
              face: t.accessoryFace,
              faceHint: t.accessoryFaceHint,
              installFace: t.accessoryInstallFace,
              closeFaces: t.accessoryCloseFaces,
            }}
            onSelect={selectItem}
            onSelectionChange={setSelection}
            onTransform={(id, position, rotation, placement, duplicate) => {
              const transformed = items.find((item) => item.id === id);
              if (!transformed) return;
              if (duplicate && transformed.kind === 'profile') {
                const duplicated = {
                  ...duplicateSceneItem(transformed),
                  position,
                  rotation,
                };
                commit(bindProfileToSeatedTeeConnectors([...items, duplicated], duplicated.id), duplicated.id);
                return;
              }
              const movingAccessory = isMovableAccessoryKind(transformed.kind);
              const candidate: DIYSceneItem = {
                ...transformed,
                position: placement ? scenePositionToMm(placement.position) : position,
                rotation,
                ...(isConnectionAccessoryKind(transformed.kind)
                  ? placement
                    ? {
                      lockedPosition: true,
                      attachedProfileIds: placement.targetProfileIds,
                      attachmentKey: placement.key,
                    }
                    : {
                      lockedPosition: false,
                      attachedProfileIds: undefined,
                      attachmentKey: undefined,
                      ...(transformed.kind === 'tee_connector' ? { autoTappedEnds: undefined } : {}),
                    }
                  : {}),
                ...(movingAccessory && !placement
                  ? {
                    lockedPosition: false,
                    attachedProfileIds: undefined,
                    attachmentKey: undefined,
                    ...(transformed.kind === 'end_cap'
                      ? { attachedEnd: undefined, autoAddedTapping: false }
                      : {}),
                  }
                  : {}),
                ...(transformed.kind === 'screw' && transformed.autoGenerated
                  ? { autoGenerated: false, linkedProfileId: undefined, linkedHoleId: undefined }
                  : {}),
              };
              const detachingOwnedTapping = !placement && (
                (transformed.kind === 'end_cap' && transformed.autoAddedTapping)
                || (transformed.kind === 'tee_connector' && Boolean(transformed.autoTappedEnds?.some(Boolean)))
              );
              const baseItems = detachingOwnedTapping
                ? removeItemsWithOwnedEndTapping(items, new Set([id]))
                : items.filter((item) => item.id !== id);
              if (placement && isConnectionAccessoryKind(transformed.kind)) {
                const { items: adjustedItems, accessory: installed } = applyPlacementAdjustmentsAndTeeTapping(
                  baseItems,
                  candidate,
                  placement,
                );
                commit([...adjustedItems, installed], id);
                return;
              }
              const next = [...baseItems, candidate];
              commit(transformed.kind === 'profile' ? bindProfileToSeatedTeeConnectors(next, id) : next, id);
            }}
            onTransformMany={transformManyItems}
            onResizeProfile={(id, length, position) => {
              const resized = items.find((item) => item.id === id);
              if (!resized || resized.kind !== 'profile') return;
              if (length > getSurfaceMaxLength(resized, processCatalog)) {
                showNotice(`此颜色与工艺最长 ${getSurfaceMaxLength(resized, processCatalog)} mm，请重新设置长度。`);
                return;
              }
              const candidate = {
                ...resized,
                length: Math.min(MAX_PROFILE_LENGTH_MM, Math.max(MIN_PROFILE_LENGTH_MM, length)),
                position,
                holes: (resized.holes || []).filter((hole) => hole.positionMm <= length - 5),
              };
              commit(bindProfileToSeatedTeeConnectors(items.map((item) => item.id === id ? candidate : item), id), id);
            }}
            onRotateQuarterTurn={rotateItemQuarterTurn}
            onDelete={deleteItem}
            onFillScrews={fillScrews}
            onGenerateConnections={generateConnections}
            onDeleteConnections={deleteConnections}
            onApplyConnectionAtJoint={applyConnectionAtJoint}
            onPlaceHole={placeHoleFrom3D}
            onCancelDrillMode={() => {
              setDrillMode(false);
              setSelectedId(null);
            }}
            onCommitProfileDraw={commitProfileDraw}
            onExitProfileDraw={() => setProfileDrawTemplate(null)}
            onCommitAccessoryPlacement={commitAccessoryPlacement}
            onExitAccessoryPlacement={() => setAccessoryPlacementTemplate(null)}
            showHumanScale={showHumanScale}
          />
          {(profileDrawTemplate || accessoryPlacementTemplate || drillMode) && (
            <button
              type="button"
              data-testid="diy-canvas-restore-cursor"
              onClick={restorePointerMode}
              className="absolute left-4 top-4 z-50 flex items-center gap-2 rounded-2xl border border-purple-400 bg-purple-600 px-4 py-3 text-xs font-black text-white shadow-lg shadow-purple-700/20 transition hover:bg-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-300"
            >
              <MousePointer2 className="h-4 w-4" />
              {t.restoreCursor}
            </button>
          )}
          {designerMode !== 'light' && (
            <div className={`designer-total pointer-events-none absolute left-4 rounded-2xl border border-white/80 bg-white/85 px-4 py-3 shadow-lg backdrop-blur transition-[top] ${profileDrawTemplate || accessoryPlacementTemplate || drillMode ? 'top-20' : 'top-4'}`}>
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t.total}</div>
              <div className="text-2xl font-black text-slate-900">{currency}{total.toFixed(2)}</div>
              <div className="text-[11px] font-bold text-slate-400">{items.length} {t.partsCount}</div>
            </div>
          )}
          {maycadReview && (
            <div className="absolute left-4 top-24 z-30 max-w-md rounded-2xl border border-amber-300 bg-amber-50/95 p-3 text-[10px] font-bold text-amber-950 shadow-xl backdrop-blur">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-black">MayCAD · {maycadReview.source}</div>
                  <div className="mt-1 text-amber-700">
                    {language === 'cn' ? '已转换为可编辑模型，请在下单前核对型号、朝向和加工。' : language === 'jp' ? '編集可能なモデルに変換しました。発注前に型式・向き・加工を確認してください。' : 'Converted to an editable model. Review model, orientation, and machining before ordering.'}
                    {maycadReview.confidence ? ` · ${Math.round(maycadReview.confidence * 100)}%` : ''}
                  </div>
                  <div className="mt-1.5 font-black text-blue-700">{t.maycadImportScope}</div>
                </div>
                <button type="button" onClick={() => setMaycadReview(null)} className="rounded-lg px-2 py-1 text-amber-700 hover:bg-amber-100">×</button>
              </div>
              {maycadReview.warnings.slice(0, 3).map((warning, index) => <div key={`${warning}-${index}`} className="mt-1.5">⚠ {warning}</div>)}
              {maycadReview.warnings.length > 3 && <div className="mt-1 text-amber-600">+{maycadReview.warnings.length - 3}</div>}
            </div>
          )}
          {notice && <div className="pointer-events-none absolute bottom-20 left-1/2 z-40 max-w-[calc(100%-24px)] -translate-x-1/2 rounded-2xl bg-slate-950 px-5 py-3 text-center text-sm font-black text-white shadow-2xl" data-testid="diy-canvas-notice">{notice}</div>}
        </main>

        <aside
          id="diy-project-panel"
          ref={projectPanelRef}
          className={`order-3 rounded-3xl border border-[#DCE1D9] bg-white shadow-sm xl:min-h-0 ${
            designerMode === 'light'
              ? 'flex flex-col overflow-hidden p-0'
              : `p-4 xl:overflow-y-auto ${projectPanelCollapsed ? 'xl:hidden' : ''}`
          }`}
        >
          {designerMode === 'light' ? (
            <DesignerLightCustomPanel
              language={language}
              currency={currency}
              membershipLevel={user?.membershipLevel}
              config={lightCustomConfig}
              columnPicker={lightCustomConfig.presetId === 'inset-drawer-sample' ? undefined : columnPicker}
              columnPickSignal={columnPickSignal}
              openDoorColumns={openDoorColumns}
              onToggleColumnDoor={(colKey) => toggleColumnDoorRef.current?.(colKey)}
              doorsHidden={hideLightDoors}
              onToggleDoorsHidden={() => setHideLightDoors(value => !value)}
              onChangeConfig={applyLightCustomConfig}
              processCatalog={processCatalog}
              productTotal={total}
              estimateProvince={estimateProvince}
              onChangeProvince={setEstimateProvince}
              shippingEstimate={shippingEstimate}
              showHumanScale={showHumanScale}
              onToggleHumanScale={setShowHumanScale}
              bomRows={lightBomRows}
              screwEstimateCount={screwEstimateCount}
              inCart={inCart}
              hasItems={items.length > 0}
              cartDisabledReason={cartDisabledReason}
              onAddToCart={addDesignToCart}
              onUnlockProMode={() => setDesignerMode('pro')}
            />
          ) : (
            <>
          {selectedIds.length > 1 ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <button onClick={() => setSelectedId(null)} className="text-xs font-black text-blue-600 transition hover:text-blue-500">← {t.backToProject}</button>
                {selectAllProfilesButton}
              </div>
              {accessoryTools}
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-500">{t.multiSelected} · {selectedIds.length}</h2>
              {processCatalog.enabled && selectedAccessories.length > 0 && (() => {
                const { value, summary } = batchSurface(selectedAccessories);
                const anodizable = selectedAccessories.filter(item => designerProductSurfaceKind(item) === 'anodizable_accessory');
                const onlyScrews = selectedAccessories.every(item => item.kind === 'screw');
                const quantity = selectedAccessories.reduce((sum, item) => sum + item.quantity, 0);
                const subtotal = selectedAccessories.reduce((sum, item) => sum + calculatePrice(item, user), 0);
                return <div className="mt-3 space-y-2" data-testid="diy-batch-accessory-color">
                  <p className="flex justify-between text-xs font-bold text-slate-700" data-testid="diy-accessory-subtotal">
                    <span>{onlyScrews ? t.structuralScrews : t.selectedAccessories} × {quantity}</span>
                    {!finishedFurnitureQuote && <span>{currency}{subtotal.toFixed(2)}</span>}
                  </p>
                  <ProductSurfaceSelector preferWaterBased initializeLegacy={false} language={language}
                    kind={anodizable.length === selectedAccessories.length ? 'anodizable_accessory' : 'accessory'}
                    value={value} onChange={choice => updateSelectedItems(choice, 'accessories')} />
                  {anodizable.length > 0 && anodizable.length < selectedAccessories.length &&
                    <p className="text-xs text-slate-500">{t.commonProcesses}</p>}
                  {summary}
                </div>;
              })()}
              <p className="mt-2 rounded-xl bg-blue-50 p-3 text-[10px] font-bold leading-relaxed text-blue-700">{t.shiftHint}</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onClick={duplicateSelected} className="diy-toolbar-button gap-2"><Copy className="h-4 w-4" />{t.duplicate}</button>
                <button onClick={deleteSelected} className="diy-toolbar-button gap-2 text-red-600 hover:border-red-300 hover:bg-red-50"><Trash2 className="h-4 w-4" />{t.delete}</button>
              </div>
              <div className="mt-5">
                <div className="diy-field-label">{t.rotation}</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { label: t.rotateX, color: '#ef4444' },
                    { label: t.rotateY, color: '#22c55e' },
                    { label: t.rotateZ, color: '#3b82f6' },
                  ]).map((axis, axisIndex) => (
                    <button
                      key={axis.label}
                      onClick={() => rotateSelectedItemsQuarterTurn(axisIndex as RotationAxisIndex)}
                      className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[9px] font-black text-slate-700 hover:bg-blue-50"
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: axis.color }} />
                      <Rotate3D className="h-4 w-4" />
                      {axis.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[10px] font-bold leading-relaxed text-slate-400">{t.rotateStandard}</p>
              </div>
              {processCatalog.enabled && items.some(item => selectedIds.includes(item.id) && item.kind === 'profile') && (() => {
                const profiles = items.filter(item => selectedIds.includes(item.id) && item.kind === 'profile');
                const { value, summary } = batchSurface(profiles);
                return <div className="mt-5">
                  <p className="mb-2 text-xs text-slate-600">{language === 'cn' ? `以下选项仅修改已选的 ${profiles.length} 根型材` : language === 'jp' ? `選択した形材 ${profiles.length} 本に適用` : `Apply to ${profiles.length} selected profiles`}</p>
                  <ProfileSurfaceSelector preferWaterBased language={language} initializeLegacy={false}
                    value={{ ...value, finish: profiles[0].finish || profileFinishForColor(value.colorId) }}
                    milled={profiles.some(item => !!item.aPillarMilling)} onChange={choice => updateSelectedItems(choice, 'profiles')} />
                  {summary}
                </div>;
              })()}
              {processCatalog.enabled && Array.from(new Set<ProductSurfaceKind>(items.filter(item => selectedIds.includes(item.id)).map(designerProductSurfaceKind).filter((kind): kind is ProductSurfaceKind => kind !== null && !isAccessorySurface(kind)))).map(kind => {
                const matches = items.filter(item => selectedIds.includes(item.id) && designerProductSurfaceKind(item) === kind);
                const { value, summary } = batchSurface(matches);
                return <div key={kind} className="mt-5">
                  <p className="text-xs text-slate-600">{matches.length} 件 · {matches[0].name}</p>
                  <ProductSurfaceSelector preferWaterBased kind={kind} language={language} initializeLegacy={false}
                    value={value} onChange={choice => updateSelectedItems(choice, kind)} />
                  {summary}
                </div>;
              })}
              {(!processCatalog.enabled) && <div className="mt-5">
                <div className="diy-field-label">{t.color}</div>
                <div className="grid grid-cols-4 gap-2">
                  {PROFILE_COLORS.map((color) => (
                    <button
                      key={color.id}
                      title={getDesignerColorName(color.id, language, selected.kind)}
                      onClick={() => updateSelectedItems({ colorId: color.id }, processCatalog.enabled ? 'non_profiles' : 'all')}
                      className="h-9 rounded-xl border border-slate-200 shadow-inner transition hover:scale-105 hover:border-blue-500"
                      style={{ backgroundColor: COLOR_HEX[color.id] || '#ccc' }}
                    />
                  ))}
                </div>
              </div>}
              <div className="mt-5 max-h-[280px] space-y-1 overflow-auto">
                {items.filter((item) => selectedIds.includes(item.id)).map((item, index) => (
                  <button
                    key={item.id}
                    onClick={() => selectItem(item.id, true)}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold ${
                      collidingProfileIds.has(item.id)
                        ? 'border border-red-300 bg-red-50 text-red-800'
                        : 'bg-blue-50 text-blue-800'
                    }`}
                  >
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1 truncate">{getItemLabel(item, language)}</span>
                    {collidingProfileIds.has(item.id) && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[8px] font-black text-white">{t.interference}</span>}
                    <span>×</span>
                  </button>
                ))}
              </div>
            </>
          ) : !selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black uppercase tracking-widest text-slate-500">{t.projectSummary}</h2>
                {selectAllProfilesButton}
              </div>
              {accessoryTools}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-slate-100 p-3">
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t.project}</div>
                  <div className="mt-1 text-xl font-black text-slate-900">{items.length}</div>
                </div>
                <div className="rounded-2xl bg-slate-950 p-3 text-white">
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t.total}</div>
                  <div className="mt-1 text-xl font-black">{currency}{total.toFixed(2)}</div>
                </div>
              </div>
              <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3" data-testid="diy-shipping-estimate">
                <label className="block">
                  <span className="mb-1.5 block text-[9px] font-black uppercase tracking-widest text-slate-500">{t.estimateProvince}</span>
                  <select
                    data-testid="diy-estimate-province"
                    value={estimateProvince}
                    onChange={(event) => setEstimateProvince(event.target.value)}
                    className="diy-select bg-white"
                  >
                    <option value="">{t.estimateNoProvince}</option>
                    {DESIGNER_SHIPPING_PROVINCES.map((province) => (
                      <option key={province} value={province}>{province}</option>
                    ))}
                  </select>
                </label>
                {shippingEstimate ? (
                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                      <span>{t.estimateWeight}</span>
                      <span className="text-slate-700">
                        {shippingEstimate.billedWeightKg} kg
                        {shippingEstimate.hasOverlength ? ` · ${language === 'cn' ? '超长' : language === 'jp' ? '長尺' : 'overlength'}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                      <span>{t.estimateFee} · {SHIPPING_METHOD_NAMES[shippingEstimate.cheapest][language]}</span>
                      <span className="text-slate-700">{currency}{shippingEstimate.fee.toFixed(1)}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-blue-600 px-2.5 py-2 text-white" data-testid="diy-estimate-landed">
                      <span className="text-[10px] font-black uppercase tracking-widest">{t.estimateLanded}</span>
                      <span className="text-base font-black">{currency}{shippingEstimate.landed.toFixed(1)}</span>
                    </div>
                  </div>
                ) : null}
                <p className="mt-2 text-[9px] font-bold leading-relaxed text-slate-400">{t.estimateHint}</p>
              </div>
              <div className="mt-3 rounded-2xl border border-brand-100 bg-brand-50/70 px-3 py-2.5">
                <div className="text-[9px] font-black uppercase tracking-widest text-brand-700">
                  {language === 'cn' ? '模型来源' : language === 'jp' ? 'モデル出所' : 'Design source'}
                </div>
                <div className="mt-1 text-xs font-black text-slate-800">{getDesignSourceLabel(designSource, language)}</div>
                {(designSource.modelName || designSource.producerVersion) && (
                  <div className="mt-0.5 truncate text-[10px] font-bold text-slate-500">
                    {[designSource.modelName, designSource.producerVersion ? `v${designSource.producerVersion}` : ''].filter(Boolean).join(' · ')}
                  </div>
                )}
                <div className="mt-1 text-[9px] font-bold text-slate-400">
                  {designSource.verification === 'server_verified'
                    ? (language === 'cn' ? '官网已验证' : language === 'jp' ? 'サーバー検証済み' : 'Server verified')
                    : (language === 'cn' ? '本地来源记录' : language === 'jp' ? 'ローカル出所記録' : 'Local provenance record')}
                </div>
              </div>
              <div className="mt-4 max-h-[560px] space-y-1 overflow-auto pr-1">
                {projectDisplayGroups.map((group, index) => {
                  const item = group.representative;
                  const groupHasInterference = group.items.some((entry) => collidingProfileIds.has(entry.id));
                  return (
                  <button
                    key={group.key}
                    onClick={(event) => selectItem(item.id, event.shiftKey)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                      groupHasInterference
                        ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                        : 'border-transparent text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    <span className="text-[10px] font-black opacity-60">{String(index + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold">{getItemLabel(item, language)}</span>
                      {isAccessorySurface(designerProductSurfaceKind(item)) &&
                        <span className="block truncate text-[10px] text-slate-500">{getSceneItemColorName(item, language)}</span>}
                      {!!getProfileMachiningSummary(item, language) && (
                        <span className="mt-0.5 block truncate text-[10px] font-bold text-rose-500">
                          {getProfileMachiningSummary(item, language)}
                        </span>
                      )}
                      {group.items.length === 1 && !!item.remark?.trim() && (
                        <span className="mt-0.5 block truncate text-[10px] font-bold text-slate-400">
                          {t.remark}：{item.remark.trim()}
                        </span>
                      )}
                    </span>
                    {groupHasInterference && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[8px] font-black text-white">{t.interference}</span>}
                    <span className="text-[10px] font-black text-slate-400">×{group.quantity}</span>
                  </button>
                  );
                })}
                {!items.length && <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm font-bold text-slate-400">{t.noParts}</div>}
              </div>
            </>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <button onClick={() => setSelectedId(null)} className="text-xs font-black text-blue-600 transition hover:text-blue-500">← {t.backToProject}</button>
                {selectAllProfilesButton}
              </div>
              {accessoryTools}
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-500">{t.properties}</h2>
              {selected.originalCartItem && <details className="mt-3 rounded-xl bg-slate-50 p-3 text-xs"><summary>{language === 'cn' ? '原购物商品详情' : 'Original product details'} · {selected.originalCartItem.product.name[language]}</summary><div className="mt-2 space-y-1"><p>{[selected.originalCartItem.config?.variantId, selected.originalCartItem.config?.colorName, selected.originalCartItem.config?.remark].filter(Boolean).join(' · ')}</p><p>{[selected.originalCartItem.config?.length, selected.originalCartItem.config?.width, selected.originalCartItem.config?.height, selected.originalCartItem.config?.thickness].filter(Boolean).join(' × ')} mm · ×{selected.originalCartItem.quantity}</p>{(selected.originalCartItem.config?.lines || []).map((line: any, index: number) => <p key={index}>{line.name} ×{line.quantity}</p>)}</div></details>}
              {collidingProfileIds.has(selected.id) && (
                <div className="mt-3 rounded-2xl border border-red-300 bg-red-50 px-3 py-2.5 text-[10px] font-black leading-relaxed text-red-700">
                  {t.interferenceWarning}
                </div>
              )}
              <div key={selected.id} className="mt-4 space-y-5">
              {isAccessorySurface(selectedSurface) && selectedProductColor}
              <div className="flex items-center gap-2">
                {selected.kind !== 'end_cap' && selected.kind !== 'cabinet_door' && <button onClick={() => {
                  const duplicated = {
                    ...duplicateSceneItem(selected),
                    position: [selected.position[0] + 80, selected.position[1] + 80, selected.position[2]] as Vec3,
                  };
                  commit([...items, duplicated], duplicated.id);
                }} className="diy-toolbar-button flex-1 gap-2"><Copy className="h-4 w-4" />{t.duplicate}</button>}
                <button onClick={() => deleteItem(selected.id)} className="diy-toolbar-button flex-1 gap-2 text-red-600 hover:border-red-300 hover:bg-red-50"><Trash2 className="h-4 w-4" />{t.delete}</button>
              </div>

              {selected.kind === 'profile' && (
                <>
                  <label className="block">
                    <span className="diy-field-label">{t.model}</span>
                    <select value={selected.variantId} onChange={(event) => updateSelected({ variantId: event.target.value, name: event.target.value })} className="diy-select">
                      {PROFILE_VARIANTS.map((variant) => <option key={variant.id} value={variant.id}>{variant.name}</option>)}
                    </select>
                  </label>
                  <NumberField
                    label={t.length}
                    value={selected.length || 1000}
                    min={MIN_PROFILE_LENGTH_MM}
                    max={getSurfaceMaxLength(selected, processCatalog)}
                    deferCommit
                    invalidMessage={selected.surfaceProcess ? `21–${getSurfaceMaxLength(selected, processCatalog)} mm` : t.profileLengthInvalid}
                    onInvalid={() => showNotice(selected.surfaceProcess ? `21–${getSurfaceMaxLength(selected, processCatalog)} mm` : t.profileLengthInvalid)}
                    onChange={(length) => updateSelected({
                      length,
                      holes: (selected.holes || []).filter((hole) => hole.positionMm <= length - 5),
                    })}
                  />
                </>
              )}

              {(selected.kind === 'plate' || selected.kind === 'pegboard' || selected.kind === 'marine_board') && (
                <div className="grid grid-cols-2 gap-3">
                  <NumberField label={t.width} value={selected.width || 0} min={1} max={selected.kind === 'marine_board' ? undefined : 3000}
                    deferCommit={selected.kind === 'marine_board'} onChange={(width) => updateSelected({ width })} />
                  <NumberField label={t.height} value={selected.height || 0} min={1} max={selected.kind === 'marine_board' ? undefined : 3000}
                    deferCommit={selected.kind === 'marine_board'} onChange={(height) => updateSelected({ height })} />
                  {splitRequest && splitRequest.id === selected.id && <PanelSplitDialog language={language}
                    width={splitRequest.width} height={splitRequest.height} boardThickness={selected.thickness!}
                    split={splitRequest.split} quantity={selected.quantity} onCancel={() => setSplitRequest(undefined)}
                    onConfirm={() => {
                      const pieces = splitLoosePanel(selected, splitRequest.split, makeId);
                      setSplitRequest(undefined);
                      commit(items.flatMap(item => item.id === selected.id ? pieces : [item]), selected.id);
                    }} />}
                  <label className="col-span-2 block">
                    <span className="diy-field-label">{t.thickness}</span>
                    <select value={selected.thickness} disabled={fixedSupportThickness} onChange={(event) => updateSelected(boardThicknessPatch(selected, Number(event.target.value)))} className="diy-select">
                      {(selected.kind === 'marine_board' ? MARINE_BOARD_THICKNESSES : selected.kind === 'pegboard' ? [2, 5] : [1, 2, 3, 4, 5]).map((value) => <option key={value} value={value}>{value}mm</option>)}
                    </select>
                  </label>
                </div>
              )}

              {selected.panelFitError && <p role="alert" className="text-xs text-red-700">{designerBoardError(selected)}</p>}
              {!selected.catalogPreviewOnly && (selected.kind === 'plate' || selected.kind === 'pegboard' || selected.kind === 'marine_board') && (
                <DesignerBoardType item={selected} language={language} update={updateSelected} />
              )}

              {selected.kind === 'cabinet_door' && (
                <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <PanelTop className="h-4 w-4 text-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-blue-900">{t.cabinetDoor}</h3>
                  </div>
                  <label className="block">
                    <span className="diy-field-label">{t.doorMaterial}</span>
                    <select
                      data-testid="diy-door-material"
                      value={selected.doorMaterial || 'aluminum'}
                      onChange={(event) => {
                        const doorMaterial = event.target.value as DIYDoorMaterial;
                        updateSelectedDoor({
                          doorMaterial,
                          thickness: CABINET_DOOR_DEPTH_MM,
                          colorId: doorMaterial === 'marine' ? 'wood_natural' : 'natural',
                        });
                      }}
                      className="diy-select"
                    >
                      <option value="aluminum">{t.doorAluminum}</option>
                      <option value="marine">{t.doorMarine}</option>
                      <option value="pegboard">{t.doorPegboard}</option>
                    </select>
                  </label>
                  {selected.doorMaterial === 'marine' && (
                    <label className="mt-3 block">
                      <span className="diy-field-label">{t.thickness}</span>
                      <select value={selected.thickness || 18} onChange={(event) => updateSelectedDoor({ thickness: Number(event.target.value) })} className="diy-select">
                        {[12, 18].map((value) => <option key={value} value={value}>{value}mm</option>)}
                      </select>
                    </label>
                  )}
                  <label className="mt-3 block">
                    <span className="diy-field-label">{t.doorOverlay}</span>
                    <select
                      data-testid="diy-door-overlay"
                      value={selected.doorOverlay || 'full'}
                      onChange={(event) => updateSelectedDoor({ doorOverlay: event.target.value as DIYDoorOverlay })}
                      className="diy-select"
                    >
                      <option
                        value="full"
                        disabled={selectedDoorFullDisabled}
                        title={selectedDoorFullDisabled ? (language === 'cn' ? '中间共用立柱仅一半型材面可供覆盖，自动使用半盖' : 'Shared middle post uses half overlay') : undefined}
                      >
                        {t.doorFullOverlay}
                      </option>
                      <option value="half">{t.doorHalfOverlay}</option>
                      {(!selectedDoor2047Frame || legacy2047Inset) && <option value="inset" disabled={selectedDoor3030Frame || selectedDoor2047Frame}
                        title={selectedDoor2047Frame ? t.door2047InsetUnsupported : selectedDoor3030Frame ? t.doorInsetUnsupported : undefined}>{t.doorInsetOverlay}</option>}
                    </select>
                  </label>
                  <div className="mt-3 rounded-xl border border-white bg-white px-3 py-2.5">
                    <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">{t.doorLeafMode}</div>
                    <div className="mt-1 text-xs font-black text-slate-800">
                      {selected.doorLeafMode === 'double'
                        ? selected.doorPairSide === 'right' ? t.doorPairRightLeaf : t.doorPairLeftLeaf
                        : t.doorSingleLeaf}
                    </div>
                  </div>
                  <label className="mt-3 block">
                    <span className="diy-field-label">{t.doorOpeningSide}</span>
                    <select
                      data-testid="diy-door-opening"
                      value={selected.openingSide || 'left'}
                      disabled={selected.doorLeafMode === 'double'}
                      onChange={(event) => updateSelectedDoor({ openingSide: event.target.value as 'left' | 'right' })}
                      className="diy-select disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      <option value="left">{t.doorLeftOpen}</option>
                      <option value="right">{t.doorRightOpen}</option>
                    </select>
                  </label>
                  <div className="mt-3 rounded-xl border border-white bg-white px-3 py-2.5">
                    <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">{t.doorAutoSize}</div>
                    <div className="mt-1 text-lg font-black text-slate-900">{selected.width || 0} × {selected.height || 0}mm</div>
                    <div className="mt-1 text-[10px] font-bold text-blue-600">{getDoorHingePositions(selected.height || 0).length} × {t.doorHinge} · {currency}{DOOR_HINGE_UNIT_PRICE}</div>
                  </div>
                  <p className="mt-2 text-[10px] font-bold leading-relaxed text-blue-700">{t.doorMarginHint}</p>
                </div>
              )}

              {selected.kind === 'shelf_support' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  {isBoardShelfSupport(selected) ? (
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{selected.shelfSupportType === 'board_18mm' ? t.board18ShelfSupport : t.board12ShelfSupport}</div>
                      <div className="mt-1 text-lg font-black text-slate-900">¥{boardShelfSupportPrice(selected).toFixed(1)} / {t.kitUnit}</div>
                      <div className="mt-1 text-[10px] font-bold leading-relaxed text-blue-700">{selected.shelfSupportType === 'board_18mm' ? '18mm' : '12mm UV'} · {language === 'cn' ? '每套含1只托及配套螺丝 · 每板8套' : language === 'jp' ? '棚受け1個と取付ねじ · 8セット/枚' : '1 support and screws · 8 kits/board'}</div>
                    </div>
                  ) : isFixedRackHardware(selected) ? (
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">固定数据库构件</div>
                      <div className="mt-1 text-lg font-black text-slate-900">{getItemLabel(selected, language)}</div>
                      <div className="mt-1 text-sm font-black text-emerald-700">{t.confirmedPrice}：{currency}{Number(selected.accessoryPrice || 0).toFixed(2)}</div>
                      {selected.shelfSupportType === 'linear_shaft' && !selected.lockedPosition && <NumberField label={t.length} value={selected.thickness || 500} min={1} max={3000} deferCommit onChange={value => {
                        const length = Math.round(value);
                        updateSelected({ length, thickness: length, accessoryPrice: Number((length / 1000 * DISPLAY_RACK_COMPONENT_CATALOG.SHAFT_8.unitPriceCny).toFixed(2)) });
                      }} />}
                      <div className="mt-2 text-[10px] font-bold leading-relaxed text-blue-700">
                        {selected.shelfSupportType === 'linear_shaft'
                          ? '直径固定为8mm；长度按整毫米填写，价格按米计算。'
                          : `数据库编号：${selected.fixedReferenceId || '已登记'}；1:1定尺，禁止拉伸。`}
                      </div>
                    </div>
                  ) : (
                    <>
                      <NumberField
                        label={t.length}
                        value={selected.thickness || 400}
                        min={1}
                        max={3000}
                        onChange={(lengthMm) => updateSelected({
                          thickness: lengthMm,
                          accessoryPrice: getShelfSupportUnitPrice(lengthMm, selected.finish || 'oxidized'),
                        })}
                      />
                      <label className="mt-3 block">
                        <span className="diy-field-label">{t.shelfSupportFinish}</span>
                        <select
                          value={selected.finish || 'oxidized'}
                          onChange={(event) => {
                            const finish = event.target.value as ProfileFinish;
                            updateSelected({
                              finish,
                              colorId: finish === 'oxidized' ? 'natural' : (selected.colorId === 'natural' ? 'silver' : selected.colorId),
                              accessoryPrice: getShelfSupportUnitPrice(selected.thickness || 0, finish),
                            });
                          }}
                          className="diy-select"
                        >
                          <option value="oxidized">{t.shelfSupportOxidized}</option>
                          <option value="electrophoretic">{t.shelfSupportElectrophoretic}</option>
                          <option value="powder">{t.shelfSupportPowder}</option>
                        </select>
                      </label>
                    </>
                  )}
                </div>
              )}

              {selected.kind === 'caster' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <CircleDot className="h-4 w-4 text-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">{t.accessorySpec}</h3>
                  </div>
                  <label className="block">
                    <span className="diy-field-label">{t.casterThread}</span>
                    <select
                      value={selected.accessoryThreadSize || 'M8'}
                      onChange={(event) => {
                        const accessoryThreadSize = event.target.value as DIYAccessoryThreadSize;
                        updateSelected({
                          accessoryThreadSize,
                          accessoryPrice: getCasterUnitPrice({ accessoryThreadSize, hasBrake: selected.hasBrake }),
                        });
                      }}
                      className="diy-select"
                    >
                      {(['M6', 'M8', 'M10', 'M12'] as DIYAccessoryThreadSize[]).map((size) => <option key={size} value={size}>{size}</option>)}
                    </select>
                  </label>
                  <label className="mt-3 block">
                    <span className="diy-field-label">{t.casterBrake}</span>
                    <select
                      value={selected.hasBrake ? 'brake' : 'plain'}
                      onChange={(event) => {
                        const hasBrake = event.target.value === 'brake';
                        updateSelected({
                          hasBrake,
                          accessoryPrice: getCasterUnitPrice({ accessoryThreadSize: selected.accessoryThreadSize, hasBrake }),
                        });
                      }}
                      className="diy-select"
                    >
                      <option value="plain">{t.casterWithoutBrake}</option>
                      <option value="brake">{t.casterWithBrake}</option>
                    </select>
                  </label>
                  <label className="mt-3 block">
                    <span className="diy-field-label">{t.wheelModel}</span>
                    <select
                      data-testid="diy-caster-wheel-model"
                      value={normalizeWheelGrade(selected.wheelGrade)}
                      onChange={(event) => {
                        const wheelGrade = normalizeWheelGrade(event.target.value);
                        updateSelected({
                          wheelGrade,
                          accessoryPrice: getCasterUnitPrice({ ...selected, wheelGrade }),
                        });
                      }}
                      className="diy-select"
                    >
                      <option value="standard">{t.wheelStandard}</option>
                      <option value="upgraded">{t.wheelUpgraded}</option>
                    </select>
                  </label>
                  <p className="mt-3 rounded-xl bg-white px-3 py-2 text-[10px] font-black text-slate-600">{t.fixedBlack}</p>
                  <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-black text-emerald-700">
                    {t.confirmedPrice}：{currency}{getCasterUnitPrice(selected)}
                    {normalizeWheelGrade(selected.wheelGrade) === 'upgraded' && (
                      <span className="ml-2 font-bold text-emerald-600">{t.wheelUpgradedNote}</span>
                    )}
                  </p>
                </div>
              )}

              {selected.kind === 'imported_component' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4" data-testid="diy-imported-component-panel">
                  <div className="mb-3 flex items-center gap-2">
                    <Box className="h-4 w-4 text-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">{isNo3ShelfBracket(selected) ? (language === 'cn' ? '层板安装配件' : language === 'jp' ? '棚板取付金具' : 'Shelf fitting') : t.importedSourcePart}</h3>
                  </div>
                  <div className="rounded-xl bg-white px-3 py-2 text-[10px] font-black leading-relaxed text-slate-600">
                    {getItemLabel(selected, language)}
                    <br />
                    {isNo3ShelfBracket(selected)
                      ? (language === 'cn' ? '3号角码按目录规格供货；三维外形仅为安装示意，不是加工尺寸。' : language === 'jp' ? '3番ブラケットはカタログ仕様です。3D形状は取付概略図です。' : 'Catalog No.3 bracket. The 3D shape is an installation schematic, not manufacturing dimensions.')
                      : selected.sourceMesh?.source.semanticType || t.importedSourceUnknown}
                  </div>
                  {selectedImportedPrice?.linkedAccessory && (
                    <AccessoryKitOption
                      defId={selectedImportedPrice.linkedAccessory.defId}
                      series={selectedImportedPrice.linkedAccessory.series}
                      language={language}
                      quantity={selected.quantity}
                      parentColorMode={selected.colorId === 'natural' ? 'natural' : 'colored'}
                      parentColorId={selected.colorId}
                      parentColorLabel={getSceneItemColorName(selected, language)}
                      enabled={selected.installationKit !== false}
                      onChange={installationKit => updateSelected({ installationKit })}
                      customization={selected.kitCustomization}
                      onChangeCustomization={kitCustomization => updateSelected({ kitCustomization })}
                      forcedBoardCover={isNo3ShelfBracket(selected) ? true : undefined}
                    />
                  )}
                  {selectedImportedPrice?.linkedAccessory && (
                    <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3" data-testid="diy-imported-linked-accessory">
                      <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-blue-700">{t.importedLinkedAccessory}</div>
                      <div className="flex items-center gap-3">
                        <img
                          src={ACCESSORY_CODE_IMAGE_MAP[selectedImportedPrice.linkedAccessory.imageKey || selectedImportedPrice.linkedAccessory.defId]
                            || ACCESSORY_CODE_IMAGE_MAP[String(selectedImportedPrice.linkedAccessory.code)]
                            || ''}
                          alt={selectedImportedPrice.linkedAccessory.name[language]}
                          className="h-20 w-20 shrink-0 rounded-lg border border-blue-200 bg-white object-cover"
                          data-testid="diy-imported-linked-accessory-artwork"
                        />
                        <div className="min-w-0 text-[10px] font-black leading-relaxed text-slate-700">
                          <div className="text-xs">{selectedImportedPrice.linkedAccessory.name[language]}</div>
                          <div className="mt-1 font-bold text-slate-500">
                            {`${t.linkedAccessoryCodeLabel} ${selectedImportedPrice.linkedAccessory.code} · ${getAccessoryRowSeriesLabel(selectedImportedPrice.linkedAccessory, language)}`}
                          </div>
                          <div className="mt-1 font-bold text-slate-500">
                            {`${t.confirmedPrice}：${currency}${selectedImportedPrice.unitPrice.toFixed(2)} ${t.priceUnitPiece}`}
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-[10px] font-bold leading-relaxed text-blue-700">{t.importedLinkedAccessoryNote}</p>
                    </div>
                  )}
                  {selectedImportedIsWheel && (
                    <label className="mt-3 block">
                      <span className="diy-field-label">{t.wheelModel}</span>
                      <select
                        data-testid="diy-imported-wheel-model"
                        value={normalizeWheelGrade(selected.wheelGrade)}
                        onChange={(event) => updateSelected({ wheelGrade: normalizeWheelGrade(event.target.value) })}
                        className="diy-select"
                      >
                        <option value="standard">{t.wheelStandard}</option>
                        <option value="upgraded">{t.wheelUpgraded}</option>
                      </select>
                    </label>
                  )}
                  {selectedImportedPrice?.status === 'confirmed' ? (
                    <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-black text-emerald-700">
                      {t.confirmedPrice}：{currency}{selectedImportedPrice.unitPrice.toFixed(2)}
                      {selectedImportedPrice.basis === 'length' && selectedImportedPrice.lengthMm
                        ? ` · ${selectedImportedPrice.lengthMm}mm × ${currency}${SHAFT_UNIT_PRICE_PER_M}/m`
                        : ''}
                    </p>
                  ) : (
                    <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-black text-amber-700">{t.priceNotYetAvailable}</p>
                  )}
                  {!isNo3ShelfBracket(selected) && <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[10px] font-bold leading-relaxed text-slate-500">
                    {t.importedSourcePriceNote}
                    <br />
                    {`光轴 ¥${IMPORTED_COMPONENT_PRICING_SCHEME.shaftUnitPriceCny}/m · 支座 ¥${IMPORTED_COMPONENT_PRICING_SCHEME.supportUnitPriceCny}/件 · 普通轮 ¥${IMPORTED_COMPONENT_PRICING_SCHEME.standardWheelBasePriceCny} 起 · 升级诺贝轮 ¥${IMPORTED_COMPONENT_PRICING_SCHEME.upgradedWheelUnitPriceCny}/个`}
                  </p>}
                </div>
              )}

              {selected.kind === 'foot' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <CircleDot className="h-4 w-4 text-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">{t.accessorySpec}</h3>
                  </div>
                  <NumberField
                    label={t.adjustableHeight}
                    value={selected.height || 45}
                    min={35}
                    max={60}
                    onChange={(height) => updateSelected({ height: THREE.MathUtils.clamp(height, 35, 60) })}
                  />
                  <p className="mt-3 rounded-xl bg-white px-3 py-2 text-[10px] font-black leading-relaxed text-slate-600">{t.footReferenceSpec}</p>
                  <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[10px] font-black text-slate-600">{t.fixedGold}</p>
                  <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-black text-emerald-700">{t.confirmedPrice}：{currency}{FOOT_UNIT_PRICE}</p>
                </div>
              )}

              {selected.kind === 'end_cap' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Box className="h-4 w-4 text-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">{t.accessorySpec}</h3>
                  </div>
                  <div className="rounded-xl bg-white px-3 py-2 text-[10px] font-black leading-relaxed text-slate-600">
                    {t.model} · {selected.variantId || selected.accessoryProfileSize || '2020'}<br />
                    {t.endCapTarget} · {selected.attachedEnd === 'right' ? t.rightEnd : t.leftEnd}
                  </div>
                  {getEndCapConfirmedProfileSize(selected) ? (
                    <p className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-[10px] font-black text-blue-700">{t.confirmedPrice}：{currency}{getEndCapUnitPrice(selected)}</p>
                  ) : (
                    <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-black text-amber-700">{t.estimatedPrice}：{currency}{getEndCapUnitPrice(selected)} · {t.pricePending}</p>
                  )}
                </div>
              )}

              {(isConnectionAccessoryKind(selected.kind) || selected.kind === 'screw') && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">{t.accessorySpec}</h3>
                  </div>
                  {isConnectionAccessoryKind(selected.kind) && (
                    <>
                      <label className="block">
                        <span className="diy-field-label">{t.accessoryProfileSize}</span>
                        <select
                          value={selected.accessoryProfileSize || '2020'}
                          onChange={(event) => {
                            const profileSeries = event.target.value as DIYAccessoryProfileSize;
                            const dimensions = getAccessoryDimensions(selected.kind as DIYConnectionKind, profileSeries);
                            updateSelected({
                              accessoryProfileSize: profileSeries,
                              ...dimensions,
                              accessoryPrice: ACCESSORY_PRICES[selected.kind as DIYConnectionKind][profileSeries]?.natural,
                              lockedPosition: false,
                              attachedProfileIds: undefined,
                              attachmentKey: undefined,
                            });
                          }}
                          className="diy-select"
                        >
                          {getAvailableAccessorySizes(selected.kind as DIYConnectionKind).map((size) => (
                            <option key={size} value={size}>{size}</option>
                          ))}
                        </select>
                      </label>
                      <AccessoryKitOption
                        defId={KIT_DEFINITION_BY_KIND[selected.kind] || ''}
                        series={selected.accessoryProfileSize || '2020'}
                        language={language}
                        quantity={selected.quantity}
                        parentColorMode={selected.colorId === 'natural' ? 'natural' : 'colored'}
                        parentColorId={selected.colorId}
                        parentColorLabel={getSceneItemColorName(selected, language)}
                        enabled={selected.installationKit !== false}
                        onChange={installationKit => updateSelected({ installationKit })}
                        customization={selected.kitCustomization}
                        onChangeCustomization={kitCustomization => updateSelected({ kitCustomization })}
                      />
                      <label className="mt-3 block">
                        <span className="diy-field-label">{t.replaceAccessory}</span>
                        <select
                          value={selected.kind}
                          onChange={(event) => replaceSelectedAccessory(event.target.value as DIYConnectionKind)}
                          className="diy-select"
                        >
                          {([
                            ['connector', t.connector],
                            ['extruded_connector', t.extrudedConnector],
                            ['hidden_connector', t.hiddenConnector],
                            ['l_connector', t.lConnector],
                            ['t_connector', t.tConnector],
                            ['tee_connector', t.teeConnector],
                          ] as Array<[DIYConnectionKind, string]>)
                            .filter(([kind]) => Boolean(ACCESSORY_PRICES[kind][selected.accessoryProfileSize || '2020']))
                            .map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
                        </select>
                      </label>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={installSelectedAccessory}
                          className="rounded-xl bg-sky-500 px-3 py-2.5 text-[10px] font-black text-white shadow-sm transition hover:bg-sky-400"
                        >
                          {t.oneClickInstall}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSelected(selected.lockedPosition
                            ? { lockedPosition: false, attachedProfileIds: undefined, attachmentKey: undefined }
                            : { lockedPosition: true })}
                          className={`rounded-xl border px-3 py-2.5 text-[10px] font-black transition ${selected.lockedPosition ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'}`}
                        >
                          {selected.lockedPosition ? t.unlockLocation : t.lockLocation}
                        </button>
                      </div>
                      {selected.lockedPosition && (
                        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-black text-amber-700">
                          {t.lockedLocation}
                          {!!selected.attachedProfileIds?.length && ` · ${selected.attachmentKey?.startsWith('PANEL:') ? t.attachedParts : t.attachedTo}: ${selected.attachedProfileIds.length}`}
                        </div>
                      )}
                      <div className="mt-2 rounded-xl bg-white px-3 py-2 text-[10px] font-black text-slate-500">
                        {t.width} {Number(selected.width || 0).toFixed(0)}mm · {t.height} {Number(selected.height || 0).toFixed(0)}mm · {t.thickness} {Number(selected.thickness || 0).toFixed(1)}mm
                      </div>
                      {selected.kind === 'hidden_connector' && (
                        <p className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-[10px] font-bold leading-relaxed text-blue-700">{t.oneHoleFaceHint}</p>
                      )}
                    </>
                  )}
                  {selected.kind === 'screw' && (
                    (() => {
                      const manual = findManualScrew(selected.variantId);
                      const nut = findManualNut(selected.variantId);
                      const orderSpec = designerScrewOrderSpec(selected);
                      const screwPricing = resolveScrewItemUnitPrice(selected, undefined, user?.membershipLevel);
                      const pricedFromCatalog = screwPricing.source !== 'default';
                      return <>
                      {manual && <div className="mb-3" data-testid="diy-edit-screw">
                        <ScrewModelSelect language={language} model={manual}
                          onChange={model => updateSelected(manualScrewFields(model))} />
                      </div>}
                      <div className="rounded-xl border border-blue-100 bg-white px-3 py-3">
                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t.screwOrderSpec}</div>
                        <div className="mt-1 text-xl font-black text-slate-900">
                          {nut ? manualNutLabel(nut, language) : `${orderSpec.threadSize}×${orderSpec.lengthMm}`}
                          {!nut && orderSpec.includesElasticFastener ? ` + ${t.elasticFastener}` : ''}
                        </div>
                        <div className="mt-1 text-[10px] font-bold text-slate-500">{t.accessoryProfileSize} · {selected.accessoryProfileSize || '2020'}</div>
                      </div>
                      {!manual && selected.screwHead && (
                        <div className="mt-2 rounded-xl bg-slate-100 px-3 py-2 text-[10px] font-black text-slate-600">
                          {selected.screwHead === 'socket_cylinder'
                            ? t.socketCylinderScrew
                            : selected.screwHead === 'flat_socket'
                              ? t.flatSocketScrew
                              : t.buttonSocketScrew}
                          {selected.linkedHoleId ? ` · ${t.linkedHole}` : ''}
                        </div>
                      )}
                      {!finishedFurnitureQuote && <p
                        className={`mt-2 rounded-xl px-3 py-2 text-[10px] font-black ${pricedFromCatalog ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}
                        data-testid="diy-screw-price"
                        data-price-source={screwPricing.source}
                      >
                        {t.confirmedPrice}：{currency}{screwPricing.unitPrice.toFixed(2)}
                        {' · '}
                        {screwPricing.source === 'catalog_exact'
                          ? t.screwPriceFromCatalog
                          : screwPricing.source === 'catalog_series'
                            ? t.screwPriceFromSeriesCatalog
                            : t.screwPriceDefault}
                      </p>}
                      {screwPricing.accessoryDefinitionId && (
                        <p className="mt-1 text-[10px] font-bold leading-relaxed text-slate-400">
                          {t.screwCatalogReference}：{screwPricing.accessoryDefinitionId}
                        </p>
                      )}
                      {!nut && <p className="mt-2 text-[10px] font-bold leading-relaxed text-slate-400">{manual
                        ? { cn: '单独加购，按填写的数量配发。场景中显示一颗，可自由移动，不会自动打孔。', jp: '追加分は指定の本数を同梱します。画面には移動できる見本を1本表示し、穴は追加しません。', en: 'One movable screw represents the quantity ordered. Adding it leaves all holes unchanged.' }[language]
                        : t.screwRenderLengthHint}</p>}
                    </>;
                    })()
                  )}
                  {selected.kind !== 'screw' && <p className="mt-2 text-[10px] font-bold leading-relaxed text-slate-400">{t.connectionPlacementHint}</p>}
                </div>
              )}

              {selected.kind === 'profile' && (
                <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                  <div className="mb-4">
                    <APillarMillingControl model={selected.variantId || '2020'} length={selected.length || 1000}
                      value={selected.aPillarMilling} language={language} onChange={aPillarMilling => updateSelected({ aPillarMilling })} />
                  </div>
                  <DesignerProfileMachining
                    key={`${selected.id}:${selected.variantId}:${selected.length}`}
                    variantId={selected.variantId || '2020'} length={selected.length || 1000}
                    colorId={selected.colorId} holes={selected.holes || []} language={language}
                    aPillarMilling={selected.aPillarMilling}
                    tapping={{ left: Array(selectedTapPortCount).fill(!!selected.tappingLeft), right: Array(selectedTapPortCount).fill(!!selected.tappingRight) }}
                    onChange={holes => updateSelected({ holes })} onDrill3D={openDrillSetup}
                    onToggleTapping={end => updateSelected(end === 'left'
                      ? { tappingLeft: !selected.tappingLeft }
                      : { tappingRight: !selected.tappingRight })}
                  />
                  <div className="mt-4 border-t border-blue-100 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="diy-field-label">{t.tapping}</div>
                      <div className="mb-1.5 rounded-full bg-amber-100 px-2 py-1 text-[9px] font-black text-amber-800">
                        {t.tapPortsPerEnd} · {selectedTapPortCount}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { mode: 'none', label: t.noTapping, left: false, right: false },
                        { mode: 'left', label: t.leftEndTapping, left: true, right: false },
                        { mode: 'right', label: t.rightEndTapping, left: false, right: true },
                        { mode: 'both', label: t.bothEndTapping, left: true, right: true },
                      ] as const).map((option) => (
                        <button
                          key={option.mode}
                          type="button"
                          data-testid={`diy-tapping-${option.mode}`}
                          onClick={() => updateSelected({
                            tappingLeft: option.left,
                            tappingRight: option.right,
                          })}
                          className={`rounded-xl border px-2 py-2.5 text-[10px] font-black transition ${
                            selectedTappingMode === option.mode
                              ? 'border-amber-500 bg-amber-500 text-white shadow-md shadow-amber-500/20'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50'
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {selected.kind === 'profile' && (processCatalog.enabled || processPreview || selected.surfaceProcess) && <ProfileSurfaceSelector preferWaterBased initializeLegacy={false} language={language} value={{ surfaceProcess: selected.surfaceProcess, surfaceProcessName: selected.surfaceProcessName, surfaceCutEnd: selected.surfaceCutEnd, anodizedFinish: selected.anodizedFinish, colorNames: selected.colorNames, colorHex: selected.colorHex, colorImageUrl: selected.colorImageUrl, colorId: selected.colorId, finish: selected.finish || profileFinishForColor(selected.colorId) }} milled={!!selected.aPillarMilling} onChange={value => updateSelected(value)} />}
              {!isAccessorySurface(selectedSurface) && selectedProductColor}
              {selected.kind === 'screw' && (findManualNut(selected.variantId) || selected.variantId === '10_2020_m5x12_st') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] font-bold text-slate-600">
                  {language === 'cn'
                    ? '槽内 / 板底隐藏紧固件：锁定 304 不锈钢本色，无需额外上色（免喷漆费）。'
                    : language === 'jp'
                      ? '溝内・板裏隠蔽部品：304素地固定（追加塗装不要）。'
                      : 'Hidden fastener: locked to 304 natural finish (no paint needed).'}
                </div>
              )}
              {!(processCatalog.enabled && (selected.kind === 'profile' || designerProductSurfaceKind(selected))) && !selected.surfaceProcess && selected.kind !== 'caster' && selected.kind !== 'foot' && !(selected.kind === 'screw' && (findManualNut(selected.variantId) || selected.variantId === '10_2020_m5x12_st')) && !isFixedRackHardware(selected) && <div>
                <div className="mb-2 flex items-center gap-2"><Paintbrush className="h-4 w-4 text-blue-600" /><span className="diy-field-label !mb-0">{t.color}</span></div>
                {usesAccessoryColorMode(selected.kind) ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="diy-accessory-color-natural"
                        onClick={() => updateSelected(buildSelectedColorPatch(selected, 'natural'))}
                        className={`rounded-xl border px-3 py-2.5 text-[10px] font-black transition ${selected.colorId === 'natural' ? 'border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-100' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300'}`}
                      >
                        {t.accessoryColorNatural}
                      </button>
                      <button
                        type="button"
                        data-testid="diy-accessory-color-colored"
                        onClick={() => {
                          if (selected.colorId === 'natural') {
                            updateSelected(buildSelectedColorPatch(selected, DEFAULT_COLORED_ACCESSORY_COLOR_ID));
                          }
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-[10px] font-black transition ${selected.colorId !== 'natural' ? 'border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-100' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300'}`}
                      >
                        {t.accessoryColorColored}
                      </button>
                    </div>
                    {selected.colorId === 'natural' ? (
                      <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[10px] font-bold text-slate-500">{t.accessoryColorNaturalHint}</p>
                    ) : (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {PROFILE_COLORS.filter((color) => color.id !== 'natural').map((color) => (
                          <button
                            key={color.id}
                            title={color.name[language]}
                            onClick={() => updateSelected(buildSelectedColorPatch(selected, color.id))}
                            className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left transition ${selected.colorId === color.id ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 bg-slate-50 hover:border-blue-300'}`}
                          >
                            <span className="h-7 w-7 shrink-0 rounded-lg border border-black/10 shadow-inner" style={{ backgroundColor: COLOR_HEX[color.id] || '#ccc' }} />
                            <span className="min-w-0 truncate text-[10px] font-black text-slate-700">{getDesignerColorName(color.id, language, selected.kind)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {(selected.kind === 'marine_board' || (selected.kind === 'cabinet_door' && selected.doorMaterial === 'marine') ? MARINE_BOARD_COLORS : PROFILE_COLORS).map((color) => (
                      <button
                        key={color.id}
                        title={color.name[language]}
                        onClick={() => updateSelected(buildSelectedColorPatch(selected, color.id))}
                        className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left transition ${selected.colorId === color.id ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 bg-slate-50 hover:border-blue-300'}`}
                      >
                        <span className="h-7 w-7 shrink-0 rounded-lg border border-black/10 shadow-inner" style={{ backgroundColor: COLOR_HEX[color.id] || '#ccc' }} />
                        <span className="min-w-0 truncate text-[10px] font-black text-slate-700">{selected.kind === 'cabinet_door' && selected.doorMaterial === 'marine' ? getMarineBoardOrderColorName(color.id, language) : getDesignerColorName(color.id, language, selected.kind)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>}

              {selected.kind !== 'end_cap' && selected.kind !== 'cabinet_door' && <NumberField label={t.quantity} value={selected.quantity} min={1} max={999} onChange={(quantity) => updateSelected({ quantity: Math.max(1, quantity) })} />}

              {!selected.lockedPosition ? <div>
                <div className="diy-field-label">{t.position}</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['X', 'Y', 'Z'] as const).map((axis, index) => <NumberField key={axis} label={axis} step={0.5} deferCommit value={selected.position[index]} onChange={(value) => {
                    const position = [...selected.position] as Vec3;
                    position[index] = Number(value.toFixed(1));
                    updateSelected({ position });
                  }} />)}
                </div>
              </div> : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-black text-amber-700">{t.lockedLocation}</div>
              )}
              {!selected.lockedPosition && <div>
                <div className="diy-field-label">{t.rotation}</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { label: t.rotateX, index: 0 as const, color: '#ef4444' },
                    { label: t.rotateY, index: 1 as const, color: '#22c55e' },
                    { label: t.rotateZ, index: 2 as const, color: '#3b82f6' },
                  ]).map((axis) => (
                    <div key={axis.index} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <button onClick={() => rotateSelectedQuarterTurn(axis.index)} className="flex min-h-20 w-full flex-col items-center justify-center gap-1 px-2 py-2 text-[9px] font-black text-slate-700 transition hover:bg-blue-50 hover:text-blue-700">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: axis.color }} />
                        <Rotate3D className="h-4 w-4" />
                        <span>{axis.label}</span>
                      </button>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[9px] font-black text-slate-500">
                  <span className="mr-1 text-slate-400">{t.rotationStatus}</span>
                  <span className="rounded-md bg-red-50 px-1.5 py-1 text-red-600">{selected.rotation[0]}°</span>
                  <span className="rounded-md bg-green-50 px-1.5 py-1 text-green-600">{selected.rotation[1]}°</span>
                  <span className="rounded-md bg-sky-50 px-1.5 py-1 text-sky-600">{selected.rotation[2]}°</span>
                </div>
                <p className="mt-2 text-[10px] font-bold leading-relaxed text-slate-400">{t.rotateStandard}</p>
              </div>}

              <label className="block">
                <span className="diy-field-label">{t.remark}</span>
                <textarea
                  value={selected.remark || ''}
                  onChange={(event) => updateSelected({ remark: event.target.value })}
                  placeholder={t.remarkPlaceholder}
                  rows={3}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 outline-none placeholder:text-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>



              <div className="rounded-2xl bg-slate-950 p-4 text-white">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {finishedFurnitureQuote
                    ? (language === 'cn' ? '一口价' : language === 'jp' ? '一律価格' : 'Fixed price')
                    : t.total}
                </div>
                <div className="mt-1 text-2xl font-black">
                  {currency}{(finishedFurnitureQuote ? total : calculatePrice(selected, user)).toFixed(2)}
                </div>
              </div>
              </div>
            </>
          )}
          {manualScrewCount > 0 && <div data-testid="diy-screw-extra" className="mt-3 rounded-xl bg-blue-50 p-3 text-xs font-bold text-blue-800">
            {language === 'cn' ? `单独加购螺丝：${manualScrewCount} 颗` : language === 'jp' ? `追加ねじ：${manualScrewCount} 本` : `Extra screws: ${manualScrewCount}`}
          </div>}
          {screwEstimateCount > 0 && <div data-testid="diy-screw-estimate" className="mt-3 rounded-xl bg-cyan-50 p-3 text-xs font-bold text-cyan-800">
            {language === 'cn' ? `螺丝配发预估：${screwEstimateCount}颗（实际配孔数＋每规格2颗备用）` : language === 'jp' ? `ねじ配布見積：${screwEstimateCount}本（穴数＋規格ごとの予備2本）` : `Screw packing estimate: ${screwEstimateCount} (actual holes + 2 spares per spec)`}
          </div>}
          <NumericActionButton onClick={addDesignToCart} disabled={!items.length || !!cartDisabledReason} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 py-4 text-sm font-black text-white shadow-xl shadow-brand-600/20 transition enabled:hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none">
            <ShoppingCart className="h-5 w-5" />{cartDisabledReason || <>{inCart ? (language === 'cn' ? '更新购物车中的项目' : language === 'jp' ? 'カート内の更新' : 'Update project in cart') : t.addCart} · {currency}{total.toFixed(2)}</>}
          </NumericActionButton>
          {manufacturingRelease.applies && (
            <NumericActionButton
              type="button"
              data-testid="diy-manufacturing-release-banner"
              data-status={manufacturingRelease.blocking.length
                ? 'blocked'
                : manufacturingRelease.valid && manufacturingRelease.advisories.length ? 'acknowledgement-required' : 'clear'}
              onClick={openManufacturingRelease}
              className={`mt-2 flex w-full items-start gap-2 rounded-2xl border px-3 py-2.5 text-left text-[11px] font-bold leading-4 transition ${
                manufacturingRelease.blocking.length
                  ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {manufacturingRelease.blocking.length
                  ? t.releaseBlockedTitle
                  : manufacturingAcknowledgement ? t.releaseAcknowledged : t.releaseReviewAction}
                {' · '}
                {manufacturingRelease.issues.length}
              </span>
            </NumericActionButton>
          )}
          {stoolSupportFasteners.lines.length > 0 && (
            <div
              data-testid="diy-stool-support-fasteners"
              className="mt-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] leading-4 text-slate-600"
            >
              <p className="font-black text-slate-800">{t.releaseFastenersTitle}</p>
              {stoolSupportFasteners.lines.map((line) => (
                <p key={line.catalogItemId} className="mt-1 flex items-center justify-between gap-2">
                  <span>{line.label} × {line.quantity}</span>
                  <span className="shrink-0 font-bold text-slate-800">
                    {currency}{line.unitPrice.toFixed(2)}
                    {line.bulkApplied ? ` · ${language === 'cn' ? '批量价' : language === 'jp' ? 'ロット価格' : 'bulk'}` : ''}
                  </span>
                </p>
              ))}
              <p className="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 pt-1 font-black text-slate-900">
                <span>{t.fastenerPrice}</span><span>{currency}{stoolSupportFasteners.total.toFixed(2)}</span>
              </p>
              <p className="mt-1 text-[10px] text-slate-500">{t.releaseFastenersNote}</p>
            </div>
          )}
            </>
          )}
        </aside>
        <React.Fragment key={sceneKey}><DesignerAssistant
          language={language} tab={mobileTab}
          externalCommand={assistantExternalCommand}
          show={tab=>{ setMobileTab(tab); setMoreTools(false); if (tab === 'ai') setProjectPanelCollapsed(false); }}
          imported={importTappingPrompt ? null : importCheck} checked={()=>setImportCheck(null)}
          undo={undo} redo={redo} canUndo={!!history.length} canRedo={!!future.length}
          select={ids=>{ restorePointerMode(); setSelection(ids); }}
          apply={(next,ids)=>{
            restorePointerMode();
            const selected = ids.filter(id=>next.some(i=>i.id===id));
            commit(next,selected[selected.length-1] || null);
            setSelectedIds(selected);
          }}
          ctx={{
            items, selectedIds, id:makeId, synchronize:prepareCommit, screw:createLinkedScrew,
            board:item=>({...item,...selectProductSurface('marine_board',item.colorId,undefined,undefined,processCatalog)}),
            validSurface:item=>!inspectDesignerSurfaceSelections([item],processCatalog).length,
            profile:(variant,length)=>{
              const item = {...createItem('profile',0,variant),length};
              const surface = fitDesignerColor(item,{colorId:item.colorId},processCatalog);
              if (processCatalog.enabled && !surface.surfaceProcess) throw new Error('当前尺寸没有可用的默认型材颜色。');
              return {...item,...surface};
            },
            estimate:finishedFurnitureQuote ? undefined : scene=>scene.reduce((sum,i)=>sum+calculatePrice(i,user),0),
            remove:(ids,holes)=>removeItemsWithOwnedEndTapping(items,expandAutoShelfRemovalIds(items,new Set(ids)),holes),
            color:(item,colorId,process,cutEnd)=>{
              if (item.catalogPreviewOnly || hasImportedSourceMesh(item) || item.importedBomOnly) return null;
              if (process || cutEnd) {
                const choice = selectProfileSurface(colorId,process || item.surfaceProcess,{...item,finish:item.finish || profileFinishForColor(item.colorId)},!!item.aPillarMilling,processCatalog);
                if (!choice || (process && choice.surfaceProcess!==process)) return null;
                const candidate = {...item,...choice,...(cutEnd ? {surfaceCutEnd:cutEnd,finish:finishForCutEnd(colorId,cutEnd)} : {})};
                return validateSurfaceSelection(candidate,!!item.aPillarMilling,processCatalog) ? candidate : null;
              }
              const patch = fitDesignerColor(item,{colorId,finish:profileFinishForColor(colorId)},processCatalog);
              if (!patch.surfaceProcess && (processCatalog.enabled || item.surfaceProcess)) return null;
              return {...item,...patch};
            },
          }}
        /></React.Fragment>
      </div>
      {clearDialog}
      {manufacturingReleaseTarget && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="diy-manufacturing-release-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-3xl border border-white/70 bg-white p-6 shadow-2xl">
            <div className={`flex items-center gap-2 ${manufacturingReleaseTarget.blocking.length ? 'text-rose-600' : 'text-amber-600'}`}>
              <AlertTriangle className="h-5 w-5" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                {manufacturingReleaseTarget.blocking.length ? t.releaseBlockedTitle : t.releaseTitle}
              </span>
            </div>
            <h2 id="diy-manufacturing-release-title" className="mt-3 text-xl font-black text-slate-950">
              {manufacturingReleaseTarget.blocking.length ? t.releaseBlockedTitle : t.releaseTitle}
            </h2>
            <p className="mt-2 text-sm font-bold leading-relaxed text-slate-600">
              {manufacturingReleaseTarget.blocking.length ? t.releaseBlockedIntro : t.releaseIntro}
            </p>
            <div className="mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1" data-testid="diy-manufacturing-release-issues">
              {manufacturingReleaseTarget.issues.map((issue, index) => (
                <p
                  key={index}
                  className={`rounded-2xl border px-4 py-3 text-xs font-bold leading-relaxed ${
                    manufacturingReleaseTarget.blocking.includes(issue)
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : 'border-amber-200 bg-amber-50/70 text-amber-800'
                  }`}
                >
                  {issue}
                </p>
              ))}
            </div>
            {manufacturingReleaseTarget.blocking.length !== 0 ? (
              <button
                type="button"
                data-testid="diy-manufacturing-release-close"
                onClick={() => resolveManufacturingRelease(false)}
                className="mt-5 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-black text-white transition hover:bg-slate-700"
              >
                {t.releaseCancel}
              </button>
            ) : (
              <div className="mt-5 flex flex-col gap-2">
                <label className="flex cursor-pointer items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold leading-relaxed text-slate-700">
                  <input
                    type="checkbox"
                    data-testid="diy-manufacturing-release-ack"
                    checked={manufacturingReleaseAcknowledged}
                    onChange={(event) => setManufacturingReleaseAcknowledged(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>{t.releaseAckLabel}</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="diy-manufacturing-release-cancel"
                    onClick={() => resolveManufacturingRelease(false)}
                    className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-black text-slate-600 transition hover:bg-slate-50"
                  >
                    {t.releaseCancel}
                  </button>
                  <button
                    type="button"
                    data-testid="diy-manufacturing-release-confirm"
                    disabled={!manufacturingReleaseAcknowledged}
                    onClick={() => resolveManufacturingRelease(true)}
                    className="rounded-2xl bg-blue-600 px-4 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                  >
                    {t.releaseConfirm}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {importConflictTarget && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="diy-import-conflict-title"
        >
          <div className="w-full max-w-lg rounded-3xl border border-white/70 bg-white p-6 shadow-2xl">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Upload className="h-6 w-6" />
            </div>
            <h2 id="diy-import-conflict-title" className="mt-4 text-xl font-black text-slate-950">
              {t.designImportConflictTitle}
            </h2>
            <p className="mt-2 text-sm font-bold leading-relaxed text-slate-600">
              {t.designImportConflictPrompt}
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                data-testid="diy-import-append"
                onClick={() => resolveImportConflict('append')}
                className="rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500"
              >
                {t.importAppend}
              </button>
              <button
                type="button"
                data-testid="diy-import-replace"
                onClick={() => resolveImportConflict('replace')}
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-black text-red-600 transition hover:bg-red-100"
              >
                {t.importReplace}
              </button>
              <button
                type="button"
                data-testid="diy-import-cancel"
                onClick={() => resolveImportConflict('cancel')}
                className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-black text-slate-600 transition hover:bg-slate-50 sm:col-span-2"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
      {maycadProfileReviewPrompt && (
        <div role="dialog" aria-modal="true" aria-label={t.maycadProfileReviewTitle} className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-3xl border border-white/70 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-blue-600">
              <ScanLine className="h-5 w-5" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em]">MayCAD</span>
            </div>
            <h2 className="mt-3 text-xl font-black text-slate-950">{t.maycadProfileReviewTitle}</h2>
            <p className="mt-2 text-sm font-bold leading-relaxed text-slate-600">{t.maycadProfileReviewPrompt}</p>
            <div className="mt-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs font-black leading-relaxed text-blue-800">
              {t.maycadImportScope}
            </div>
            <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              {maycadProfileReviewPrompt.entries.map((entry, index) => (
                <div key={`${entry.sourceCode}-${index}`} className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[9px] font-black uppercase tracking-widest text-amber-600">{t.maycadProfileSource}</div>
                      <div className="mt-1 break-all text-sm font-black text-slate-900">{entry.sourceCode}</div>
                    </div>
                    <div className="text-right text-[10px] font-black text-slate-500">
                      {entry.crossSectionMm && <div>{t.maycadCrossSection} · {entry.crossSectionMm[0]}×{entry.crossSectionMm[1]}mm</div>}
                      <div>{t.maycadProfileQuantity} · {entry.itemIds.length}</div>
                    </div>
                  </div>
                  <label className="mt-3 block">
                    <span className="diy-field-label">{t.maycadSuggestedModel}</span>
                    <select
                      value={entry.variantId}
                      onChange={(event) => setMaycadProfileReviewPrompt((current) => current ? {
                        ...current,
                        entries: current.entries.map((candidate, candidateIndex) => (
                          candidateIndex === index ? { ...candidate, variantId: event.target.value } : candidate
                        )),
                      } : current)}
                      className="diy-select"
                    >
                      <option value="__ignore__">{language === 'cn' ? '以上都不是，忽略此项（不导入）' : language === 'jp' ? '該当なし・この項目を無視（インポートしない）' : 'None of the above — skip this item'}</option>
                      {PROFILE_VARIANTS.map((variant) => <option key={variant.id} value={variant.id}>{variant.name}</option>)}
                    </select>
                  </label>
                </div>
              ))}
            </div>
            <button
              type="button"
              data-testid="maycad-confirm-profile-mappings"
              onClick={confirmMaycadProfileMappings}
              className="mt-5 rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500"
            >
              {t.maycadConfirmProfiles}
            </button>
          </div>
        </div>
      )}
      {deleteHolePrompt && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="delete-linked-hole-title" data-testid="diy-delete-linked-hole-dialog" className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <h2 id="delete-linked-hole-title" className="text-xl font-black text-slate-950">{language === 'cn' ? '是否一并删除打孔？' : language === 'jp' ? '穴加工も削除しますか？' : 'Delete the machining holes too?'}</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">{language === 'cn' ? '所选螺丝关联了型材孔位。保留孔位会继续显示孔圈，并计入加工；一并删除则恢复为无孔状态。' : language === 'jp' ? '選択したねじには穴加工が関連しています。穴を残すとマーカーと加工情報が残り、一緒に削除すると穴のない状態に戻ります。' : 'These screws are linked to profile holes. Keeping the holes retains their markers and machining instructions. Deleting both restores an undrilled surface.'}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button type="button" onClick={() => finishDeleteItems(true)} className="rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white">{language === 'cn' ? '螺丝与孔位一起删除' : language === 'jp' ? 'ねじと穴を両方削除' : 'Delete screws and holes'}</button>
              <button type="button" onClick={() => finishDeleteItems(false)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700">{language === 'cn' ? '仅删除螺丝，保留孔位' : language === 'jp' ? 'ねじのみ削除し、穴を残す' : 'Delete screws, keep holes'}</button>
              <button type="button" autoFocus onClick={() => setDeleteHolePrompt(null)} className="rounded-xl px-4 py-3 text-sm font-bold text-slate-500">{t.cancel}</button>
            </div>
          </div>
        </div>
      )}
      {importTappingPrompt && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="import-tapping-title" data-testid="diy-import-tapping-dialog" className="w-full max-w-lg rounded-3xl border border-white/70 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-600">
              <Wrench className="h-5 w-5" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em]">{importTappingPrompt.source === 'json' ? 'JSON' : 'MayCAD'}</span>
            </div>
            <h2 id="import-tapping-title" className="mt-3 text-xl font-black text-slate-950">{importTappingPrompt.source === 'json' ? t.jsonTappingTitle : t.maycadTappingTitle}</h2>
            <p className="mt-3 text-sm font-bold leading-relaxed text-slate-600">{importTappingPrompt.source === 'json' ? t.jsonTappingPrompt : t.maycadTappingPrompt}</p>
            <div className="mt-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs font-black leading-relaxed text-blue-800">
              {importTappingPrompt.source === 'json' ? t.jsonTappingScope : t.maycadImportScope}
            </div>
            <div className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-xs font-black text-amber-800">
              {importTappingPrompt.profileIds.length} {t.profileParts}
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                data-testid={importTappingPrompt.source === 'json' ? 'json-keep-tapping' : 'maycad-keep-untapped'}
                onClick={keepImportedProfileTapping}
                className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-black text-slate-600 transition hover:bg-slate-50"
              >
                {importTappingPrompt.source === 'json' ? t.jsonKeepTapping : t.maycadKeepNoTapping}
              </button>
              <button
                type="button"
                data-testid={`${importTappingPrompt.source}-tap-all-both-ends`}
                onClick={applyTappingToAllImportedProfiles}
                className="rounded-2xl bg-amber-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
              >
                {t.maycadTapAllBothEnds}
              </button>
            </div>
          </div>
        </div>
      )}
      {drillSetupOpen && (
        <div role="dialog" aria-modal="true" aria-label={t.drillSetup} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/70 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-blue-600"><CircleDot className="h-5 w-5" /><span className="text-[10px] font-black uppercase tracking-[0.2em]">{t.drilling}</span></div>
            <h2 className="mt-2 text-xl font-black text-slate-950">{t.drillSetup}</h2>
            <label className="mt-5 block">
              <span className="diy-field-label">{t.holeType}</span>
              <select value={holeType} onChange={(event) => setHoleType(event.target.value as ManualHoleType)} className="diy-select">
                {MANUAL_HOLE_TYPES.map(type => <option key={type} value={type}>{t[type]}</option>)}
              </select>
            </label>
            {holeType === 'threaded' && (
              <label className="mt-4 block">
                <span className="diy-field-label">{t.threadLabel}</span>
                <select value={threadSize} onChange={(event) => setThreadSize(event.target.value as ThreadSize)} className="diy-select">
                  {(['M3', 'M4', 'M5', 'M6', 'M8'] as ThreadSize[]).map((size) => <option key={size}>{size}</option>)}
                </select>
              </label>
            )}
            <p className="mt-4 rounded-2xl bg-blue-50 p-3 text-xs font-bold leading-relaxed text-blue-700">{t.drillModeHint}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button onClick={() => setDrillSetupOpen(false)} className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-black text-slate-600 hover:bg-slate-50">{t.cancel}</button>
              <button onClick={() => {
                setDrillMode(true);
                setDrillSetupOpen(false);
              }} className="rounded-2xl bg-blue-600 px-4 py-3 text-sm font-black text-white hover:bg-blue-500">{t.startDrilling}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export { createItem as createDesignerSceneItem, removeItemsWithOwnedEndTapping as removeSceneItemsWithOwnedEndTapping };
export default DIYDesigner;

// Read-only chat preview uses the exact designer profile/machining renderer.
export const createChatProfilePreview = (config: import('../types').ProfileConfig, transparentProfile = false) => createProfileObject({
  id: 'ai-profile-preview', kind: 'profile', name: config.variantId || '2020', position: [0, 0, 0], rotation: [0, 0, 0],
  colorId: config.colorId || 'natural', quantity: 1, variantId: config.variantId, length: config.length,
  holes: config.holes, tappingLeft: config.tapping.left.some(Boolean), tappingRight: config.tapping.right.some(Boolean), finish: config.finish,
  surfaceProcess: config.surfaceProcess, surfaceProcessName: config.surfaceProcessName, surfaceCutEnd: config.surfaceCutEnd, anodizedFinish: config.anodizedFinish,
  colorNames: config.colorNames, colorHex: config.colorHex, colorImageUrl: config.colorImageUrl,
  aPillarMilling: config.aPillarMilling,
}, false, transparentProfile, true, 1, false, new Set());

// Read-only assembly of a full light-custom scene into a single THREE.Group,
// reusing the exact designer profile/board/door/accessory builders so a small
// homepage preview canvas matches the real 3D designer output. No selection
// outlines, machining marks, collision tint, or gizmos — just the finished piece.
export const buildLightCustomPreviewGroup = (items: DIYSceneItem[]): THREE.Group => {
  const root = new THREE.Group();
  items.forEach((item) => {
    let object: THREE.Group;
    if (item.kind === 'profile') {
      object = createProfileObject(item, false, false, false, 0.72, false, new Set());
    } else if (item.kind === 'plate' || item.kind === 'pegboard' || item.kind === 'marine_board') {
      object = createBoardObject(item, false);
    } else if (item.kind === 'cabinet_door') {
      object = createCabinetDoorObject(item, false, false);
    } else {
      object = createAccessoryObject(item, false, false, undefined, undefined);
    }
    object.position.set(item.position[0] / SCENE_SCALE, item.position[1] / SCENE_SCALE, item.position[2] / SCENE_SCALE);
    object.rotation.set(
      THREE.MathUtils.degToRad(item.rotation[0]),
      THREE.MathUtils.degToRad(item.rotation[1]),
      THREE.MathUtils.degToRad(item.rotation[2]),
    );
    root.add(object);
  });
  return root;
};
