import { END_CAP_THICKNESS_MM, endCapSeries, planEndCaps, rackEndCapMode } from './designerEndCaps';
import { getConfirmedEndCapUnitPrice } from './accessoryPricing';
import {
  ALUMINUM_PLATE_PRICE_PER_SQM,
  DOOR_HINGE_UNIT_PRICE,
  MARINE_BOARD_COLORED_SURCHARGE_PER_SQM,
  MARINE_BOARD_SPEC_PRICE_PER_SQM,
  MARINE_PEGBOARD_SURCHARGE_PER_SQM,
  MIN_BOARD_CHARGE_AREA_SQM,
  PEGBOARD_PRICE_PER_SQM,
  roundMarineUnitPrice,
  VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM,
  VIP_PLUS_PEGBOARD_PRICE_PER_SQM,
} from '../data/boardPricing';
import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';
import {
  availableProductSurfaceColors,
  selectProductSurface,
  type ProductSurfaceKind,
} from '../data/productSurfaceProcesses';
import {
  allowedProcessCutEnds,
  finishForCutEnd,
  getColorProcessCatalog,
  selectProfileSurfaceForLength,
  type ColorProcessCatalog,
  type SurfaceSelection,
} from '../data/profileColorProcesses';
import { PROFILE_MACHINING_RATES } from '../data/profilePricing';
import type { DrillHole, Language, ProfileFinish, ProfileSide } from '../types';
import { build3030CabinetFrame } from './parametricCabinetFrame';
import { evenlySpacedShelfTops, planCornerWardrobe } from './parametricCornerWardrobe';
import { normalizeMembershipLevel } from './membership';
import { planMarineSplit } from './marinePanelSplit';
import { no3ShelfBracketPrice } from './designerShelfBracketModel';
import { calculateMirrorFrame, MIRROR_BRACKET_SCREW_OFFSETS_MM, MIRROR_FASTENER_RULES, MIRROR_MAX_THICKNESS_MM, MIRROR_PROFILE_SPECS, mirrorColorSupportsPaintedScrews } from './mirrorFrame';
import {
  buildDisplayRack3Template,
  calculateDisplayRack3Price,
  DISPLAY_RACK_3_BASELINE,
  DISPLAY_RACK_3_LIMITS,
} from './parametricDisplayRack';
import {
  appendDrawerBoxes,
  buildInsetDrawerSampleTemplate,
  FLAT_PUSH_SLIDE_SAMPLE_ID,
  buildCalligraphyCabinetTemplate,
  buildTvStandTemplate,
  buildWardrobeTemplate,
  CABINET_DOOR_DEPTH_MM,
  CABINET_DOOR_FACE_GAP_MM,
  CALLIGRAPHY_TOP_BOARD_THICKNESS_MM,
  DIY_TEMPLATE_STORAGE_PREFIX,
  getCalligraphyCabinetDimensions,
  getShelfSupportUnitPrice,
  getWardrobeColumnLimit,
  getWardrobeMinimumColumns,
  getWardrobeDrawerLimit,
  getDrawerTopRailMin,
  splitDeepShelfBoards,
  getWardrobeStorageLayerLimit,
  planDrawerCompartment,
  selectDrawerSlideOption,
  getTvStandLayout,
  getTvStandMinWidth,
  getTvStandColumnCount,
  WARDROBE_12MM_BOARD_SUPPORT_PRICE,
  WARDROBE_18MM_BOARD_SUPPORT_PRICE,
  type CalligraphyOpeningSide,
  type ParametricSceneItem,
  type ParametricTemplatePayload,
  type TvStandPlacement,
  type TvStandSize,
  type WardrobeBaseOption,
  type WardrobeEdgeOption,
  type WardrobeFrameOption,
} from './parametricFurniture';
import { getProfilePricePerMeter } from './profileMaterialPricing';
import {
  DEFAULT_PRINTER_MODEL_ID,
  getPrinterBrandMeta,
  getPrinterChamberOpeningMm,
  getPrinterMinFrameDimensionsMm,
  getPrinterModelGroup,
  getPrinterModelSpec,
  getPrinterRackNaturalHeightMm,
  PRINTER_MIN_UPPER_SHELF_PITCH_MM,
  printerDrawerDeckY,
  planPrinterRackColumns,
  planPrinterRackVertical,
} from '../data/printerModels';
import { surfaceSnapshotFields } from './profileSurfaceSnapshot';
import { defaultLightColumnDrawers, lightColumnsFromFrame, lightColumnDoor, lightColumnLayers, lightHasDoors, readLightColumns, type LightColumnMap } from './lightCustomColumns';
import { applyLightCustomFittings } from './lightCustomFittings';

export const PROFILE_COLOR_HEX: Record<string, string> = {
  natural: '#edf2f5',
  silver: '#aeb9c4',
  wood_natural: '#d9b382',
  red: '#c51f2f',
  cola_red: '#df4a36',
  sapphire_blue: '#1bb3cc',
  purple: '#a346a7',
  sky_blue: '#83c9c5',
  green: '#5a7d4c',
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

export type LightCustomPresetId =
  | 'open-rack'
  | 'inset-drawer-sample'
  | 'l-display-rack'
  | 'rolling-cart'
  | 'wardrobe-closet'
  | 'printer-rack'
  | 'display-rack-3'
  | 'trofast-cabinet'
  | 'tv-stand'
  | 'mirror';

export type LegacyLightCustomPresetId =
  | LightCustomPresetId
  | 'rack-3col'
  | 'rack-2col-low'
  | 'rack-3col-open';

export type LightCustomCategoryFilter =
  | 'storage-rack'
  | 'l-corner'
  | 'cart'
  | 'wardrobe'
  | 'printer'
  | 'display-rack'
  | 'trofast'
  | 'tv-stand'
  | 'mirror';

export interface LightCustomSidePanels {
  left?: boolean;
  right?: boolean;
  back?: boolean;
  /** Short exposed end of the forward-projecting arm, on either handed L. */
  returnEnd?: boolean;
}

export interface LightCustomConfig {
  presetId: LightCustomPresetId;
  kind: 'wardrobe' | 'l_corner_rack' | 'printer_rack' | 'display_rack_3_0' | 'calligraphy_cabinet' | 'tv_stand' | 'mirror';
  widthMm: number;
  heightMm: number;
  depthMm: number;
  /** L-corner return leg total depth along Z (mm). */
  returnSpanMm?: number;
  columns: number;
  /** Number of bays on the return leg for `l_corner_rack`. */
  returnColumns?: number;
  /** Turn side for `l_corner_rack`. */
  cornerSide?: 'left' | 'right';
  layers: number;
  upperLevels?: number;
  /** Legacy no-chamber flag. New designs store the requested placement separately. */
  printerDrawerOnly?: boolean;
  printerPlacement?: 'wrapped' | 'on_top';
  baseCabinetHeightMm?: number;
  frameOption?: WardrobeFrameOption;
  /** Optional slot-free 20 mm faces on 2040 uprights and matching rails. */
  edgeOption?: WardrobeEdgeOption;
  baseOption?: WardrobeBaseOption;
  openingSide?: CalligraphyOpeningSide;
  /** Aluminum frame color ID (17 colors). */
  profileColorId: string;
  /** Hardware/bracket color mode: `'natural'` | `'follow_profile'` | specific colorId. */
  accessoryColorId?: string;
  /** Marine board / shelf / drawer color ID (`'wood_natural'` or painted colorId). */
  marineBoardColorId?: string;
  /** Horizontal shelf mounting style in Light Custom (`'inset'` default or `'full'` span overlay). */
  shelfOverlayMode?: 'inset' | 'full';
  /** Optional enclosure panels available directly in Light Custom. */
  sidePanels?: LightCustomSidePanels;
  /** 'pegboard' is a legacy shorthand for perforated aluminum. */
  sidePanelType?: 'marine' | 'aluminum' | 'pegboard';
  sidePanelPegboard?: boolean;
  /** Back panel mounting: `'inset'` inside the frame or `'full'` spanning the frame (default). */
  backPanelOverlay?: 'inset' | 'full';
  /** Whether front cabinet doors are installed (pre-enabled on `wardrobe-closet`). */
  withDoors?: boolean;
  doorLeafMode?: 'single' | 'double';
  doorOverlay?: 'full' | 'half' | 'inset';
  doorMaterial?: 'aluminum' | 'marine' | 'pegboard';
  /** Single-door hinge side (left/right opening). Ignored for double doors. */
  doorOpeningSide?: 'left' | 'right';
  /** Per-bay opening mode, aligned with the front bays left-to-right:
   * `'double'` (pair of leaves), `'left'` (single leaf, left hinge) or
   * `'right'` (single leaf, right hinge). Empty entries fall back to
   * `doorLeafMode` + `doorOpeningSide`. */
  doorOpeningSides?: Array<'left' | 'right' | 'double'>;
  /** Door color ID (any anodized/powder profile color). Defaults to the frame color for aluminum doors. */
  doorColorId?: string;
  /** TV stand door mode: `'all'` covers every bay, `'expose_tv'` leaves the TV bay open. */
  tvDoorMode?: 'all' | 'expose_tv';
  /** Number of pull-out drawer tiers in the bottom row (open rack; 0 = no drawers). */
  bottomDrawerLevels?: number;
  /** Straight cabinets keep per-column overrides separate from whole-frame defaults. */
  columnOptions?: LightColumnMap;
  /** TV stand: selected screen size (`'55'` / `'65'` / `'75'`). */
  tvSize?: TvStandSize;
  /** TV stand: `'wrapped'` puts the TV inside the frame, `'on_top'` on the top shelf. */
  tvPlacement?: TvStandPlacement;
  /** 3D printer rack: selected 3D printer model ID (e.g. `'bambu_p1s'`, `'bambu_h2d'`). */
  printerModelId?: string;
  /** 3D printer rack: whether a top-mounted multicolor box (AMS / CFS, +225mm) is stacked on the printer. */
  printerTopAms?: boolean;
  /** Mirror preset: frame profile (`'2020'` default; `'3030'` selectable, `'1515'` hidden). */
  mirrorProfileId?: '1515' | '2020' | '3030';
  /** Mirror preset: mirror thickness mm (defaults to the frame's max = groove depth). */
  mirrorThicknessMm?: number;
  /** Mirror preset: colored finish (frame, L brackets & screws color-matched). */
  mirrorColored?: boolean;
}

export interface LightCustomPresetMeta {
  id: LightCustomPresetId;
  category: LightCustomCategoryFilter;
  badge?: Record<Language, string>;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
  materialTag: Record<Language, string>;
  /** Only catalogued products with a real photo appear in the homepage gallery. */
  imageUrl?: string;
  defaults: LightCustomConfig;
  limits: {
    widthMin: number;
    widthMax: number;
    heightMin: number;
    heightMax: number;
    depthMin: number;
    depthMax: number;
  };
}

const STANDARD_RACK_LIMITS = {
  widthMin: 300, widthMax: 3000, heightMin: 300, heightMax: 3000, depthMin: 300, depthMax: 3000,
};
// Only an explicit selection in the current design adds an enclosure panel.
const NO_SIDE_PANELS = Object.freeze({ left: false, right: false, back: false });

const defaultPrinterFrame = getPrinterMinFrameDimensionsMm(DEFAULT_PRINTER_MODEL_ID, false, '3030', 'foot');

export const LIGHT_CUSTOM_PRESETS: LightCustomPresetMeta[] = [
  {
    id: 'open-rack',
    category: 'storage-rack',
    badge: { cn: '百搭主力款', en: 'Core Modular', jp: '定番モデル' },
    title: { cn: '开放架', en: 'Open Modular Rack', jp: 'オープン収納ラック' },
    subtitle: {
      cn: '长宽高、横向列数与层板数自由定制，亦可一键加装侧板、背板或柜门',
      en: 'Freely customize W×H×D, columns & shelf tiers; add side panels or doors anytime',
      jp: '幅・高さ・奥行・列数・棚段数を自由設定、側板や扉もワンタッチ追加',
    },
    materialTag: {
      cn: '3030 / 2040 铝型材 · 18mm / 12mm 桦木海洋板',
      en: '3030 / 2040 Aluminum · 18mm / 12mm Birch Marine Board',
      jp: '3030 / 2040 アルミ形材 · 18mm / 12mm バーチマリンボード',
    },
    imageUrl: '/images/homepage/scene-rack.jpg',
    defaults: {
      presetId: 'open-rack',
      kind: 'wardrobe',
      widthMm: 1800,
      heightMm: 2000,
      depthMm: 400,
      columns: 3,
      layers: 3,
      frameOption: '3030',
      baseOption: 'foot',
      profileColorId: 'green',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      shelfOverlayMode: 'inset',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      withDoors: false,
      doorLeafMode: 'double',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
      bottomDrawerLevels: 0,
    },
    limits: STANDARD_RACK_LIMITS,
  },
  {
    id: 'l-display-rack',
    category: 'l-corner',
    badge: { cn: '转角空间利用', en: 'L-Corner', jp: 'L字コーナー' },
    title: { cn: 'L型开放架', en: 'L-Corner Open Rack', jp: 'L字コーナーオープンラック' },
    subtitle: {
      cn: '共用转角立柱与横梁的 L 型一体结构 · 书房墙角、储物间与展陈空间满配利用',
      en: 'Integrated L-corner frame with shared corner post for room corners & studios',
      jp: 'コーナー支柱を共有する一体型L字フレーム・部屋の角を無駄なく活用',
    },
    materialTag: {
      cn: '3030 / 2040 转角铝骨架 · 桦木海洋板层架',
      en: '3030 / 2040 L-Corner Frame · Birch Marine Shelves',
      jp: '3030 / 2040 L字アルミ骨格 · バーチ棚板',
    },
    imageUrl: '/images/homepage/preset-l-corner-rack.jpg',
    defaults: {
      presetId: 'l-display-rack',
      kind: 'l_corner_rack',
      widthMm: 1600,
      returnSpanMm: 1400,
      heightMm: 2000,
      depthMm: 400,
      columns: 1,
      returnColumns: 1,
      cornerSide: 'right',
      layers: 3,
      frameOption: '3030',
      baseOption: 'none',
      profileColorId: 'green',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      shelfOverlayMode: 'inset',
      sidePanels: { ...NO_SIDE_PANELS, returnEnd: false },
      sidePanelType: 'marine',
      withDoors: false,
      doorLeafMode: 'double',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
    },
    limits: { widthMin: 800, widthMax: 3000, heightMin: 300, heightMax: 3000, depthMin: 280, depthMax: 600 },
  },
  {
    id: 'rolling-cart',
    category: 'cart',
    badge: { cn: '万向轮推车', en: 'Rolling Cart', jp: 'キャスターワゴン' },
    title: { cn: '移动推车', en: 'Rolling Utility Cart', jp: 'アルミ移動ワゴン' },
    subtitle: {
      cn: '四角 M8 万向轮灵活推行 · 咖啡角餐边车、工作室工具车与器材收纳推车',
      en: 'Smooth M8 swivel casters for coffee bars, workshop tools & studio gear',
      jp: 'M8キャスター付き・カフェワゴン、工具カート、スタジオ機材収納に',
    },
    materialTag: {
      cn: '3030 铝型材 / 18mm 桦木海洋板 / 四角 M8 万向轮',
      en: '3030 Aluminum / 18mm Birch Board / 4× M8 Swivel Casters',
      jp: '3030 アルミ形材 / 18mm バーチ板 / M8キャスター×4',
    },
    imageUrl: '/images/homepage/preset-rolling-cart.jpg',
    defaults: {
      presetId: 'rolling-cart',
      kind: 'wardrobe',
      widthMm: 800,
      heightMm: 920,
      depthMm: 450,
      columns: 1,
      layers: 2,
      frameOption: '3030',
      baseOption: 'caster',
      profileColorId: 'natural',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      shelfOverlayMode: 'inset',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      withDoors: false,
      doorLeafMode: 'double',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
    },
    limits: STANDARD_RACK_LIMITS,
  },
  {
    id: 'wardrobe-closet',
    category: 'wardrobe',
    badge: { cn: '预装柜门', en: 'Doors Included', jp: '扉標準装備' },
    title: { cn: '全铝衣柜', en: 'All-Aluminum Wardrobe', jp: 'オールアルミワードローブ' },
    subtitle: {
      cn: '默认自带对开柜门与避让内退层架 · 零甲醛全铝衣帽柜，可选配侧板与背板全封闭',
      en: 'Comes pre-fitted with double cabinet doors & recessed shelves; zero-formaldehyde',
      jp: '両開き扉を標準装備・ホルムアルデヒドゼロ、側板・背板の追加で全面密閉も可能',
    },
    materialTag: {
      cn: '2047+2020 封边铝材 / 预装对开柜门 / 12mm UV 桦木板',
      en: '2047+2020 Sealed Frame / Pre-fitted Doors / 12mm UV Birch',
      jp: '2047+2020 封止形材 / 両開き扉付き / 12mm UVバーチ板',
    },
    imageUrl: '/images/homepage/preset-wardrobe-closet.jpg',
    defaults: {
      presetId: 'wardrobe-closet',
      kind: 'wardrobe',
      widthMm: 1600,
      heightMm: 2200,
      depthMm: 550,
      columns: 2,
      layers: 4,
      frameOption: '2047_2020',
      baseOption: 'none',
      profileColorId: 'cola_red',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      shelfOverlayMode: 'inset',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      withDoors: true,
      doorLeafMode: 'double',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
    },
    limits: STANDARD_RACK_LIMITS,
  },
  {
    id: 'printer-rack',
    category: 'printer',
    badge: { cn: '底部带抽屉', en: 'Bottom Drawers', jp: '下部引出し付' },
    title: { cn: '3D打印机架', en: '3D Printer & Drawer Stand', jp: '3Dプリンター＆引出し架台' },
    subtitle: {
      cn: '3030 高刚性抗振骨架 + 18mm 桦木打印主台面 + 底部三节滑轨抽屉收纳耗材与工具',
      en: '3030 anti-vibration frame + 18mm birch printer deck + bottom ball-bearing drawers for spools & tools',
      jp: '3030高剛性防振骨格＋18mmバーチ天板＋フィラメント・工具用スライド引出し',
    },
    materialTag: {
      cn: '3030 重载铝材 / 18mm 桦木台面与抽屉 / 三节滚珠滑轨',
      en: '3030 Heavy Aluminum / 18mm Birch Deck & Drawers / Ball-Bearing Slides',
      jp: '3030 高剛性形材 / 18mm バーチ天板＆引出し / スライドレール',
    },
    imageUrl: '/images/homepage/preset-printer-rack.jpg',
    defaults: {
      presetId: 'printer-rack',
      kind: 'printer_rack',
      widthMm: defaultPrinterFrame.minFrameWidthMm,
      heightMm: getPrinterRackNaturalHeightMm(DEFAULT_PRINTER_MODEL_ID, false, '3030', 'foot', 1, 0),
      depthMm: defaultPrinterFrame.minFrameDepthMm,
      columns: 1,
      layers: 1,
      upperLevels: 0,
      printerModelId: DEFAULT_PRINTER_MODEL_ID,
      printerTopAms: false,
      frameOption: '3030',
      baseOption: 'foot',
      profileColorId: 'black',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      withDoors: false,
      doorLeafMode: 'single',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
    },
    limits: STANDARD_RACK_LIMITS,
  },
  {
    id: 'display-rack-3',
    category: 'display-rack',
    badge: { cn: '斜装展层+抽屉', en: 'Display + Drawers', jp: '傾斜展示＋引出し' },
    title: { cn: '斜板展示架', en: 'Tilted Shelf Display Rack', jp: '斜板展示ラック' },
    subtitle: {
      cn: '上部 20° 斜装展示层板 + 下部五层桦木抽屉地柜',
      en: '20° tilted upper display tiers + 5-drawer birch base cabinet',
      jp: '上部20°傾斜展示棚＋下部5段バーチ引出しキャビネット',
    },
    materialTag: {
      cn: '3030 铝型材 / 18mm 海洋板 / Ø8 光轴',
      en: '3030 Aluminum / 18mm Marine Board / Ø8 Shaft',
      jp: '3030 アルミ形材 / 18mm マリンボード / Ø8 シャフト',
    },
    imageUrl: '/images/homepage/preset-display-rack.jpg',
    defaults: {
      presetId: 'display-rack-3',
      kind: 'display_rack_3_0',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      widthMm: DISPLAY_RACK_3_BASELINE.widthMm,
      heightMm: DISPLAY_RACK_3_BASELINE.heightMm,
      depthMm: DISPLAY_RACK_3_BASELINE.depthMm,
      columns: 1,
      layers: DISPLAY_RACK_3_BASELINE.lowerLevels,
      upperLevels: DISPLAY_RACK_3_BASELINE.upperLevels,
      baseCabinetHeightMm: DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
      profileColorId: 'green',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
    },
    limits: {
      widthMin: DISPLAY_RACK_3_LIMITS.widthMm.min,
      widthMax: DISPLAY_RACK_3_LIMITS.widthMm.max,
      heightMin: DISPLAY_RACK_3_LIMITS.heightMm.min,
      heightMax: DISPLAY_RACK_3_LIMITS.heightMm.max,
      depthMin: DISPLAY_RACK_3_LIMITS.depthMm.min,
      depthMax: DISPLAY_RACK_3_LIMITS.depthMm.max,
    },
  },
  {
    id: 'trofast-cabinet',
    category: 'trofast',
    title: { cn: '宜家舒法特收纳柜', en: 'TROFAST Basket Cabinet', jp: 'TROFAST バスケット収納棚' },
    subtitle: {
      cn: '适配 300×420×100mm 收纳篓，儿童玩具、手工零件与书法收纳',
      en: 'Fits standard 300×420×100mm TROFAST bins with birch marine top',
      jp: '300×420×100mm トロファスト収納ボックス対応・バーチ天板付き',
    },
    materialTag: {
      cn: '2020 铝型材 / 12mm 桦木整片顶板',
      en: '2020 Aluminum / 12mm Birch Marine Top',
      jp: '2020 アルミ形材 / 12mm バーチマリンボード天板',
    },
    imageUrl: '/images/homepage/preset-trofast-cabinet.jpg',
    defaults: {
      presetId: 'trofast-cabinet',
      kind: 'calligraphy_cabinet',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      widthMm: 980,
      heightMm: 767,
      depthMm: 460,
      columns: 3,
      layers: 5,
      openingSide: 'short',
      profileColorId: 'apple_gold',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      withDoors: false,
      doorLeafMode: 'double',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
    },
    limits: { widthMin: 340, widthMax: 3150, heightMin: 247, heightMax: 1600, depthMin: 340, depthMax: 492 },
  },
  {
    id: 'tv-stand',
    category: 'tv-stand',
    badge: { cn: '电视居中', en: 'TV Centred', jp: 'TVセンター配置' },
    title: { cn: '电视柜', en: 'TV Stand', jp: 'テレビスタンド' },
    subtitle: {
      cn: '适配 55/65/75 英寸电视，可放在架顶或包裹在架内，中间层数可设为 0',
      en: '55/65/75" TVs on top or inside the frame, with optional middle shelves',
      jp: '55/65/75インチTVを天板上または棚の中に設置、中間棚は省略可能',
    },
    materialTag: {
      cn: '3030 铝型材 / 18mm 桦木海洋板',
      en: '3030 Aluminum / 18mm Birch Marine Board',
      jp: '3030 アルミ形材 / 18mm バーチマリンボード',
    },
    imageUrl: '/images/homepage/preset-tv-stand.jpg',
    defaults: {
      presetId: 'tv-stand',
      kind: 'tv_stand',
      widthMm: 1800,
      heightMm: 900,
      depthMm: 400,
      columns: 3,
      layers: 1,
      tvSize: '55',
      tvPlacement: 'on_top',
      tvDoorMode: 'all',
      frameOption: '3030',
      baseOption: 'foot',
      bottomDrawerLevels: 0,
      profileColorId: 'green',
      accessoryColorId: 'follow_profile',
      marineBoardColorId: 'wood_natural',
      shelfOverlayMode: 'inset',
      sidePanels: NO_SIDE_PANELS,
      sidePanelType: 'marine',
      withDoors: false,
      doorLeafMode: 'double',
      doorOverlay: 'full',
      doorMaterial: 'aluminum',
    },
    limits: { widthMin: 1200, widthMax: 3150, heightMin: 300, heightMax: 3000, depthMin: 300, depthMax: 600 },
  },
  {
    id: 'mirror',
    category: 'mirror',
    badge: { cn: '镜子卡槽安装', en: 'Groove-mount mirror', jp: '溝にはめ込む鏡' },
    title: { cn: '铝型材镜框', en: 'Aluminum Mirror Frame', jp: 'アルミミラーフレーム' },
    subtitle: {
      cn: '输入镜子尺寸自动匹配型材下料，镜子直接卡进凹槽不用打胶，四角 L 型角码可同色',
      en: 'Enter your mirror size — we match every profile cut; the mirror clicks into the grooves, no glue; color-matched L brackets',
      jp: '鏡のサイズから切断寸法を自動計算。溝にはめ込むだけ、L字ブラケット同色対応',
    },
    materialTag: {
      cn: '2020 / 3030 铝型材 · 5mm / 6mm 镜子卡槽',
      en: '2020 / 3030 Aluminum · 5mm / 6mm mirror slot',
      jp: '2020 / 3030 アルミ形材 · 5mm / 6mm 鏡スロット',
    },
    imageUrl: '/images/homepage/preset-mirror-frame.jpg',
    defaults: {
      presetId: 'mirror',
      kind: 'mirror',
      sidePanels: NO_SIDE_PANELS,
      widthMm: 600,
      heightMm: 1650,
      depthMm: 0,
      columns: 1,
      layers: 1,
      profileColorId: 'natural',
      // 连接件跟随框色，否则 materialize 阶段会把角码刷回银白。
      accessoryColorId: 'follow_profile',
      mirrorProfileId: '2020',
      mirrorThicknessMm: 6,
      mirrorColored: false,
      marineBoardColorId: 'sky_blue',
    },
    limits: { widthMin: 100, widthMax: 3000, heightMin: 100, heightMax: 3000, depthMin: 0, depthMax: 0 },
  },
  {
    id: 'inset-drawer-sample',
    category: 'storage-rack',
    title: { cn: '2020 内藏底抽试样', en: '2020 drawer trial', jp: '2020 内引出し試作' },
    subtitle: {
      cn: '通高单开门，抽底双纵梁，反弹轨平装试配',
      en: 'Full-height single door and flat push-to-open runners on two rails',
      jp: '片開き扉と底部の縦材2本に平付けしたプッシュレール',
    },
    materialTag: {
      cn: '全2020 · 单开内嵌门 · 单层底抽',
      en: 'All 2020 · single inset door · one drawer',
      jp: '全2020・片開きインセット扉・引出し1段',
    },
    defaults: {
      presetId: 'inset-drawer-sample', kind: 'wardrobe',
      frameOption: '2020', baseOption: 'none',
      widthMm: 540, heightMm: 400, depthMm: 400, columns: 1, layers: 0, bottomDrawerLevels: 1,
      withDoors: true, doorLeafMode: 'single', doorOpeningSide: 'left', doorOverlay: 'inset', doorMaterial: 'aluminum',
      profileColorId: 'green', accessoryColorId: 'follow_profile', marineBoardColorId: 'wood_natural',
      shelfOverlayMode: 'inset', sidePanels: NO_SIDE_PANELS, sidePanelType: 'marine',
    },
    // Keep room for two 12 mm sides and a full back even at minimum size.
    limits: { widthMin: 530, widthMax: 610, heightMin: 300, heightMax: 1200, depthMin: 370, depthMax: 800 },
  },
];

const LEGACY_PRESET_MAP: Record<string, LightCustomPresetId> = {
  'rack-3col': 'open-rack',
  'rack-2col-low': 'open-rack',
  'rack-3col-open': 'open-rack',
};

export const normalizeLightCustomPresetId = (id?: string | null): LightCustomPresetId => {
  if (!id) return 'open-rack';
  const mapped = LEGACY_PRESET_MAP[id] || id;
  return LIGHT_CUSTOM_PRESETS.some((preset) => preset.id === mapped)
    ? (mapped as LightCustomPresetId)
    : 'open-rack';
};

export const getLightCustomPreset = (id?: string | null): LightCustomPresetMeta => {
  const resolvedId = normalizeLightCustomPresetId(id);
  return LIGHT_CUSTOM_PRESETS.find((preset) => preset.id === resolvedId) || LIGHT_CUSTOM_PRESETS[0];
};

/** Target shelf-bay width used to re-derive columns while the customer drags the width slider. */
export const LIGHT_CUSTOM_COLUMN_TARGET_PITCH_MM = 600;
/** Target shelf spacing used to re-derive intermediate shelf tiers while dragging the height slider. */
export const LIGHT_CUSTOM_LAYER_TARGET_PITCH_MM = 500;
/**
 * Cabinet-leaf width limits. A single leaf may span any opening up to (and
 * including) `SINGLE_MAX`; wider openings force 对开. Conversely, openings under
 * `DOUBLE_MIN` are too narrow for 对开 and stay 单开.
 */
export const CABINET_DOOR_SINGLE_MAX_WIDTH_MM = 610;
export const CABINET_DOOR_DOUBLE_MIN_WIDTH_MM = 300;
// The 2047 hinge does not support inset doors. On 3030 the No.1 bracket
// occupies the recess. Neither restriction applies to inset shelves or backs.
export const frameDisallowsInsetDoor = (frame?: string) =>
  frame === '2047_2020' || frame === '2047' || !!frame?.startsWith('3030');

/** Plain 2020 posts have no second groove to recess a covered intermediate
 * front rail. The first rail above a drawer is the sill, outside the leaf. */
export function insetDoorCrosses2020Rail(config: LightCustomConfig): boolean {
  if (config.frameOption !== '2020' || (config.presetId !== 'open-rack' && config.presetId !== 'wardrobe-closet')) return false;
  for (let i = 0; i < config.columns; i++) {
    if (!lightColumnDoor(config, i)) continue;
    const bay = config.columnOptions?.[i];
    const drawers = bay?.drawers ?? defaultLightColumnDrawers(config);
    if ((bay?.layers ?? config.layers) > (drawers > 0 ? 1 : 0)) return true;
  }
  return false;
}

export const clampDoorOverlayForFrame = (
  requested: 'full' | 'half' | 'inset',
  frame?: string,
  doorMaterial?: string,
): 'full' | 'half' | 'inset' => {
  const overlay = requested === 'inset' && frameDisallowsInsetDoor(frame) ? 'full' : requested;
  return overlay === 'full' && frame?.startsWith('3030') && doorMaterial !== 'marine' ? 'half' : overlay;
};

export function naturalWardrobeColumns(widthMm: number, frame: WardrobeFrameOption = '3030'): number {
  const max = getWardrobeColumnLimit(widthMm, frame);
  return Math.max(1, Math.min(max, Math.round(widthMm / LIGHT_CUSTOM_COLUMN_TARGET_PITCH_MM)));
}

export function naturalWardrobeLayers(heightMm: number): number {
  const max = getWardrobeStorageLayerLimit(heightMm);
  const natural = Math.round((heightMm - 40) / LIGHT_CUSTOM_LAYER_TARGET_PITCH_MM) - 1;
  return Math.max(0, Math.min(max, natural));
}

export function resolveLightCustomSurface(
  colorId: string,
  maxMemberLengthMm: number,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): SurfaceSelection | null {
  return selectProfileSurfaceForLength(colorId, maxMemberLengthMm, undefined, undefined, false, catalog);
}

/**
 * Resolves the concrete accessory colorId from `'natural' | 'follow_profile' | <colorId>`,
 * falling back to `'natural'` if the chosen color is not available for painted accessories.
 */
export function resolveLightCustomAccessoryColorId(
  config: Pick<LightCustomConfig, 'profileColorId' | 'accessoryColorId'>,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
  kind: ProductSurfaceKind = 'accessory',
): string {
  const raw = config.accessoryColorId || 'natural';
  const target = raw === 'follow_profile' ? config.profileColorId : raw;
  if (!target || target === 'natural') return 'natural';
  const valid = availableProductSurfaceColors(kind, catalog).some((entry) => entry.id === target);
  return valid ? target : 'natural';
}

export function resolveLightCustomBoardColorId(
  boardColorId?: string,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): string {
  const target = boardColorId || 'wood_natural';
  if (target === 'wood_natural' || target === 'natural') return 'wood_natural';
  const valid = availableProductSurfaceColors('marine_board', catalog).some((entry) => entry.id === target);
  return valid ? target : 'wood_natural';
}

export function lightCustomMarineThickness(config: LightCustomConfig): 12 | 18 {
  if (config.kind === 'calligraphy_cabinet') return 12;
  return config.kind === 'display_rack_3_0' || config.frameOption === '3030' ? 18 : 12;
}

export function resolveLightCustomPanelThickness(config: LightCustomConfig): 2 | 12 | 18 {
  return config.sidePanelType === 'aluminum' || config.sidePanelType === 'pegboard' ? 2 : lightCustomMarineThickness(config);
}

function lightCustomPanelAllowances(config: LightCustomConfig) {
  const thickness = resolveLightCustomPanelThickness(config);
  const left = config.sidePanels?.left ? thickness : 0;
  const right = config.sidePanels?.right ? thickness : 0;
  const back = config.sidePanels?.back && config.backPanelOverlay !== 'inset' && config.kind !== 'display_rack_3_0'
    ? thickness : 0;
  const returnEnd = config.kind === 'l_corner_rack' && config.sidePanels?.returnEnd ? thickness : 0;
  const front = lightHasDoors(config) && config.doorOverlay !== 'inset' && config.kind !== 'l_corner_rack' && config.kind !== 'display_rack_3_0'
    ? CABINET_DOOR_DEPTH_MM + CABINET_DOOR_FACE_GAP_MM : 0;
  const top = config.kind === 'calligraphy_cabinet' ? CALLIGRAPHY_TOP_BOARD_THICKNESS_MM
    : config.kind === 'wardrobe' && config.shelfOverlayMode === 'full' ? lightCustomMarineThickness(config) : 0;
  return { left, right, back, front, returnEnd, top };
}

/** Derive the frame once from finished dimensions. Never feed these cuts back into the controls or handoff. */
export function lightCustomFrameDimensions(config: LightCustomConfig) {
  const { left, right, back, front, returnEnd, top } = lightCustomPanelAllowances(config);
  return {
    widthMm: config.widthMm - left - right,
    heightMm: config.heightMm - top,
    depthMm: config.depthMm - back - front,
    // On an L, both arm depths and the overall return span are finished measurements.
    returnSpanMm: (config.returnSpanMm ?? 1400) - back - returnEnd,
    returnDepthMm: config.depthMm - (config.cornerSide === 'left' ? left : right),
  };
}

/** The short end is perpendicular to the long outside panel on the return. */
export function lightCustomReturnEndCuts(config: LightCustomConfig) {
  if (config.kind !== 'l_corner_rack' || !config.sidePanels?.returnEnd) return [];
  const { returnDepthMm: width, heightMm: height } = lightCustomFrameDimensions(config);
  const split = resolveLightCustomPanelThickness(config) === 2 ? undefined : planMarineSplit(width, height);
  return split?.cuts ?? [{ width, height }];
}

function requestedPrinterPlacement(config: LightCustomConfig) {
  return config.printerPlacement ?? (config.printerDrawerOnly ? 'on_top' : 'wrapped');
}

/** Compute a fresh finished footprint from the model, never from the previous rack size. */
export function printerRackFitDimensions(config: LightCustomConfig) {
  const placement = requestedPrinterPlacement(config);
  const panels = lightCustomPanelAllowances({ ...config, withDoors: placement === 'wrapped' && config.withDoors });
  const { printerModelId, printerTopAms, frameOption, baseOption, layers, upperLevels } = config;
  const min = getPrinterMinFrameDimensionsMm(printerModelId, printerTopAms, frameOption, baseOption, layers);
  return {
    widthMm: min.minFrameWidthMm + panels.left + panels.right,
    depthMm: min.minFrameDepthMm + panels.front + panels.back,
    heightMm: getPrinterRackNaturalHeightMm(printerModelId, printerTopAms, frameOption, baseOption,
      layers, upperLevels, placement) + panels.top,
  };
}

/** Only deliberate model selection resets a manually enlarged rack. Loading a
 * design or touching unrelated controls must not undo the customer's edits. */
export function fitPrinterRackToModel(config: LightCustomConfig, changes: Partial<LightCustomConfig> = {}) {
  const next = { ...config, ...changes };
  const before = printerRackFitDimensions(config);
  const fit = printerRackFitDimensions(next);
  const refit = changes.printerModelId !== undefined || !Object.keys(changes).length;
  const topBoxOnly = requestedPrinterPlacement(next) === 'on_top' && changes.printerTopAms !== undefined
    && Object.keys(changes).length === 1;
  return normalizeLightCustomConfig({
    ...next,
    widthMm: refit || config.widthMm === before.widthMm ? fit.widthMm : config.widthMm,
    depthMm: refit || config.depthMm === before.depthMm ? fit.depthMm : config.depthMm,
    heightMm: topBoxOnly ? config.heightMm : fit.heightMm,
  });
}

export function normalizeLightCustomConfig(rawInput: LightCustomConfig): LightCustomConfig {
  const presetId = normalizeLightCustomPresetId(rawInput.presetId);
  const preset = getLightCustomPreset(presetId);
  const supports2040Trim = (rawInput.frameOption ?? preset.defaults.frameOption) === '2040_2020'
    && presetId !== 'rolling-cart'
    && ['wardrobe', 'l_corner_rack', 'tv_stand'].includes(preset.defaults.kind);
  const config: LightCustomConfig = {
    ...preset.defaults,
    ...rawInput,
    presetId,
    kind: preset.defaults.kind,
    edgeOption: supports2040Trim ? (rawInput.edgeOption === 'sealed' ? 'sealed' : 'open') : undefined,
    sidePanels: {
      left: !!rawInput.sidePanels?.left, right: !!rawInput.sidePanels?.right, back: !!rawInput.sidePanels?.back,
      ...(preset.defaults.kind === 'l_corner_rack' && { returnEnd: !!rawInput.sidePanels?.returnEnd }),
    },
    columnOptions: preset.defaults.kind === 'wardrobe'
      ? readLightColumns(rawInput.columnOptions, rawInput.columns, undefined, presetId !== 'open-rack')
      : undefined,
    sidePanelType: rawInput.sidePanelType === 'aluminum' || rawInput.sidePanelType === 'pegboard' ? 'aluminum' : 'marine',
    sidePanelPegboard: rawInput.sidePanelType === 'pegboard' || !!rawInput.sidePanelPegboard,
  };

  if (presetId === 'inset-drawer-sample') {
    // The experiment keeps its one-bay frame and a single inset door even
    // when restored from a handoff containing general wardrobe settings.
    const { widthMin, widthMax, heightMin, heightMax, depthMin, depthMax } = preset.limits;
    const clamp = (mm: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(mm)));
    return {
      ...preset.defaults,
      widthMm: clamp(config.widthMm || preset.defaults.widthMm, widthMin, widthMax),
      depthMm: clamp(config.depthMm || preset.defaults.depthMm, depthMin, depthMax),
      heightMm: clamp(config.heightMm || preset.defaults.heightMm, heightMin, heightMax),
      doorOpeningSide: config.doorOpeningSide === 'right' ? 'right' : 'left',
      profileColorId: config.profileColorId, accessoryColorId: config.accessoryColorId,
      marineBoardColorId: config.marineBoardColorId, sidePanels: config.sidePanels,
      sidePanelType: config.sidePanelType, sidePanelPegboard: config.sidePanelPegboard,
      backPanelOverlay: config.backPanelOverlay === 'inset' ? 'inset' : 'full',
    };
  }

  if (config.kind === 'mirror') {
    const mirrorProfileId: '1515' | '2020' | '3030' =
      config.mirrorProfileId === '3030' || config.mirrorProfileId === '1515' ? config.mirrorProfileId : '2020';
    const mirrorThicknessMm = Math.max(2, Math.min(MIRROR_MAX_THICKNESS_MM[mirrorProfileId], Math.round(config.mirrorThicknessMm || MIRROR_MAX_THICKNESS_MM[mirrorProfileId])));
    const profileColorId =
      !rawInput.profileColorId && rawInput.mirrorColored
        ? 'black'
        : (config.profileColorId || 'natural');
    return {
      ...config,
      profileColorId,
      accessoryColorId: config.accessoryColorId || 'follow_profile',
      widthMm: Math.max(100, Math.min(3000, Math.round(config.widthMm || 600))),
      heightMm: Math.max(100, Math.min(3000, Math.round(config.heightMm || 1650))),
      mirrorProfileId,
      mirrorThicknessMm,
      mirrorColored: profileColorId !== 'natural',
    };
  }

  if (config.kind === 'calligraphy_cabinet') {
    // The tray dictates the frame, including when reopening a template with old, free-form dimensions.
    const grid = getCalligraphyCabinetDimensions(config.columns, config.layers, config.openingSide);
    const { left, right, back, front, top } = lightCustomPanelAllowances(config);
    return {
      ...config,
      openingSide: grid.openingSide,
      columns: grid.columns,
      layers: grid.layers,
      widthMm: grid.lengthMm + left + right,
      heightMm: grid.heightMm + top,
      depthMm: grid.depthMm + back + front,
      doorOverlay: config.doorOverlay || 'full',
    };
  }

  if (config.kind === 'display_rack_3_0') {
    const widthMm = Math.max(
      DISPLAY_RACK_3_LIMITS.widthMm.min,
      Math.min(DISPLAY_RACK_3_LIMITS.widthMm.max, Math.round(config.widthMm || DISPLAY_RACK_3_BASELINE.widthMm)),
    );
    const heightMm = Math.max(
      DISPLAY_RACK_3_LIMITS.heightMm.min,
      Math.min(DISPLAY_RACK_3_LIMITS.heightMm.max, Math.round(config.heightMm || DISPLAY_RACK_3_BASELINE.heightMm)),
    );
    const depthMm = Math.max(
      DISPLAY_RACK_3_LIMITS.depthMm.min,
      Math.min(DISPLAY_RACK_3_LIMITS.depthMm.max, Math.round(config.depthMm || DISPLAY_RACK_3_BASELINE.depthMm)),
    );
    const baseCabinetHeightMm = Math.max(
      DISPLAY_RACK_3_LIMITS.baseCabinetHeightMm.min,
      Math.min(
        DISPLAY_RACK_3_LIMITS.baseCabinetHeightMm.max,
        Math.min(
          Math.round(config.baseCabinetHeightMm || DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm),
          heightMm - 360,
        ),
      ),
    );
    const maxUpper = Math.max(
      1,
      Math.min(4, 1 + Math.floor(Math.max(0, heightMm - baseCabinetHeightMm - 29.05 - 320) / 324.9)),
    );
    const upperLevels = Math.max(1, Math.min(maxUpper, Math.round(config.upperLevels ?? 3)));
    const maxLower = Math.max(3, Math.min(7, Math.floor((baseCabinetHeightMm - 48) / 75 - 50 / 36 + 1)));
    const layers = Math.max(3, Math.min(maxLower, Math.round(config.layers || 5)));
    return {
      ...config,
      sidePanels: { ...config.sidePanels, back: false },
      withDoors: false,
      widthMm,
      heightMm,
      depthMm,
      columns: 1,
      layers,
      upperLevels,
      baseCabinetHeightMm,
    };
  }

  if (config.kind === 'printer_rack') {
    const frameOption: WardrobeFrameOption = config.frameOption === '2047_2020' ? '2047_2020' : '3030';
    const printerSpec = getPrinterModelSpec(config.printerModelId);
    const printerModelId = printerSpec.id;
    const printerTopAms = Boolean(config.printerTopAms);
    const printerPlacement = requestedPrinterPlacement(config);
    const doorOverlay = clampDoorOverlayForFrame(
      config.doorOverlay || (frameOption === '3030' ? 'half' : 'full'), frameOption, config.doorMaterial);
    const fit = printerRackFitDimensions({ ...config, frameOption, doorOverlay });
    const widthMm = Math.max(preset.limits.widthMin, Math.min(preset.limits.widthMax, Math.round(rawInput.widthMm || fit.widthMm)));
    const heightMm = Math.max(preset.limits.heightMin, Math.min(preset.limits.heightMax, Math.round(rawInput.heightMm || fit.heightMm)));
    const depthMm = Math.max(preset.limits.depthMin, Math.min(preset.limits.depthMax, Math.round(rawInput.depthMm || fit.depthMm)));
    const frameSize = lightCustomFrameDimensions({ ...config, widthMm, heightMm, depthMm, frameOption, doorOverlay });
    const baseOption: WardrobeBaseOption =
      config.baseOption === 'caster' || config.baseOption === 'none' ? config.baseOption : 'foot';
    const legacyDrawers = !config.printerPlacement && config.printerDrawerOnly;
    const input = { ...config, ...frameSize, frameOption, baseOption, printerPlacement,
      upperLevels: legacyDrawers ? 0 : config.upperLevels };
    const layout = getPrinterRackLayout(input);
    // Without a chamber there is no front door. Its clearance no longer reduces the deck depth.
    const { columns, layers, upperLevels, printerDrawerOnly } = layout.printerDrawerOnly && config.withDoors
      ? getPrinterRackLayout({ ...input, depthMm: lightCustomFrameDimensions({ ...config, depthMm, withDoors: false }).depthMm })
      : layout;
    return {
      ...config,
      frameOption,
      baseOption,
      printerModelId,
      printerTopAms,
      widthMm,
      heightMm,
      depthMm,
      columns,
      layers,
      upperLevels,
      printerDrawerOnly,
      printerPlacement,
      withDoors: !printerDrawerOnly && !!config.withDoors,
      doorOverlay,
    };
  }

  if (config.kind === 'l_corner_rack') {
    const frame: WardrobeFrameOption = config.frameOption || '3030';
    const depthMm = Math.max(preset.limits.depthMin, Math.min(preset.limits.depthMax, Math.round(config.depthMm || 400)));
    const widthMm = Math.max(preset.limits.widthMin, Math.min(preset.limits.widthMax, Math.round(config.widthMm || 1600)));
    const returnSpanMm = Math.max(preset.limits.widthMin, Math.min(preset.limits.widthMax, Math.round(config.returnSpanMm || 1400)));
    const heightMm = Math.max(preset.limits.heightMin, Math.min(preset.limits.heightMax, Math.round(config.heightMm || 2000)));
    const frameSize = lightCustomFrameDimensions({ ...config, widthMm, returnSpanMm, heightMm, depthMm, frameOption: frame });
    // A single oversized inset shelf would make the corner planner reject the entire L.
    // Each bay spans a post, the board and two 1 mm fitting gaps.
    const postWidth = frame === '3030' ? 30 : 20;
    const maxPitch = BOARD_PRODUCT_RULES.marineBoard.maxWidthMm + postWidth + 2;
    const maxMainCols = Math.max(1, Math.min(5, getWardrobeColumnLimit(frameSize.widthMm, frame)));
    const columns = Math.max(Math.ceil((frameSize.widthMm - postWidth) / maxPitch), Math.min(maxMainCols, Math.round(config.columns || 2)));
    const returnLength = Math.max(180, frameSize.returnSpanMm - frameSize.depthMm);
    const maxRetCols = Math.max(1, Math.min(4, getWardrobeColumnLimit(returnLength, frame)));
    const returnColumns = Math.max(Math.ceil(returnLength / maxPitch), Math.min(maxRetCols, Math.round(config.returnColumns || 1)));
    const maxLayers = Math.min(8, getWardrobeStorageLayerLimit(frameSize.heightMm, frame));
    const layers = Math.max(0, Math.min(maxLayers, Math.round(config.layers ?? 3)));
    const cornerSide: 'left' | 'right' = config.cornerSide === 'left' ? 'left' : 'right';
    return {
      ...config,
      frameOption: frame,
      widthMm,
      returnSpanMm,
      heightMm,
      depthMm,
      columns,
      returnColumns,
      cornerSide,
      layers,
      withDoors: false,
    };
  }

  if (config.kind === 'tv_stand') {
    const requestedTvSize: TvStandSize = config.tvSize === '65' || config.tvSize === '75' ? config.tvSize : '55';
    const tvPlacement: TvStandPlacement = config.tvPlacement === 'on_top' ? 'on_top' : 'wrapped';
    const frame: WardrobeFrameOption =
      config.frameOption === '2040_2020' || config.frameOption === '2047_2020' || config.frameOption === '3030'
        ? config.frameOption
        : '3030';
    // Outer W×D×H is strictly invariant: clamp only to preset bounds, never override from tvSize or tvPlacement.
    const widthMm = Math.max(preset.limits.widthMin, Math.min(preset.limits.widthMax, Math.round(config.widthMm || 1800)));
    const heightMm = Math.max(preset.limits.heightMin, Math.min(preset.limits.heightMax, Math.round(config.heightMm || 900)));
    const depthMm = Math.max(preset.limits.depthMin, Math.min(preset.limits.depthMax, Math.round(config.depthMm || 400)));
    const doorOverlay = clampDoorOverlayForFrame(config.doorOverlay || 'full', frame, config.doorMaterial);
    const frameSize = lightCustomFrameDimensions({ ...config, widthMm, heightMm, depthMm, frameOption: frame, doorOverlay });
    const fittingSizes = (['75', '65', '55'] as const).filter(
      (candidate) => getTvStandMinWidth(candidate, frame) <= frameSize.widthMm,
    );
    const tvSize: TvStandSize = fittingSizes.includes(requestedTvSize)
      ? requestedTvSize
      : (fittingSizes[0] || '55');
    const baseOption: WardrobeBaseOption =
      frame === '2040_2020' ? 'none' : config.baseOption === 'caster' || config.baseOption === 'none' ? config.baseOption : 'foot';
    const { layers } = getTvStandLayout(
      frameSize.heightMm, tvSize, tvPlacement, frame, baseOption, config.layers, 0, frameSize.widthMm,
    );
    return {
      ...config,
      tvSize,
      tvPlacement,
      widthMm,
      heightMm,
      depthMm,
      layers,
      columns: getTvStandColumnCount(tvSize, frame, frameSize.widthMm),
      frameOption: frame,
      baseOption,
      bottomDrawerLevels: 0,
      shelfOverlayMode: 'inset',
      tvDoorMode: config.tvDoorMode === 'expose_tv' ? 'expose_tv' : 'all',
      doorOverlay,
    };
  }

  const requestedFrame: WardrobeFrameOption = config.frameOption || '3030';
  // Rolling carts are offered only on 3030 or 2047+2020, both on four M8 casters.
  const frame: WardrobeFrameOption =
    presetId === 'rolling-cart' && requestedFrame !== '3030' && requestedFrame !== '2047_2020' ? '3030' : requestedFrame;
  const widthMm = Math.max(preset.limits.widthMin, Math.min(preset.limits.widthMax, Math.round(config.widthMm || 1800)));
  const heightMm = Math.max(preset.limits.heightMin, Math.min(preset.limits.heightMax, Math.round(config.heightMm || 2000)));
  const depthMm = Math.max(preset.limits.depthMin, Math.min(preset.limits.depthMax, Math.round(config.depthMm || 400)));
  let doorOverlay = clampDoorOverlayForFrame(config.doorOverlay || 'full', frame, config.doorMaterial);
  let shelfOverlayMode = config.shelfOverlayMode;
  if (shelfOverlayMode === 'full' && doorOverlay === 'inset') {
    if (frame === '2040_2020' && lightHasDoors(config)) shelfOverlayMode = 'inset';
    else doorOverlay = 'full';
  }
  const frameSize = lightCustomFrameDimensions({ ...config, widthMm, heightMm, depthMm, frameOption: frame, doorOverlay, shelfOverlayMode });
  // The bottom drawer front is at least 160 mm wide, with a 3 mm gap at each post.
  const postWidth = frame === '3030' ? 30 : 20;
  const defaultBase: WardrobeBaseOption =
    presetId === 'rolling-cart'
      ? 'caster'
      : frame === '3030'
        ? 'foot'
        : frame === '2047_2020'
          ? 'caster'
          : 'none';
  const requestedBase = config.baseOption || defaultBase;
  const baseOption: WardrobeBaseOption =
    presetId === 'rolling-cart' ? 'caster' : frame === '2040_2020' || frame === '2020' ? 'none' : requestedBase;
  const lift = baseOption === 'foot' ? 50 : baseOption === 'caster' ? 80 : 0;
  const bottomDrawerLevels = 0;
  const maxCols = Math.max(
    1,
    Math.min(
      getWardrobeColumnLimit(frameSize.widthMm, frame),
      bottomDrawerLevels > 0
        ? Math.floor((frameSize.widthMm - postWidth) / (160 + 6 + postWidth))
        : Infinity,
    ),
  );
  const columns = Math.max(
    getWardrobeMinimumColumns(frameSize.widthMm, frameSize.depthMm, frame),
    Math.min(maxCols, Math.round(config.columns || 1)),
  );
  const maxLayers = getWardrobeStorageLayerLimit(frameSize.heightMm - lift, frame, bottomDrawerLevels);
  const layers = Math.max(0, Math.min(maxLayers, Math.round(config.layers ?? 2)));

  const normalized = {
    ...config,
    frameOption: frame,
    baseOption,
    widthMm,
    heightMm,
    depthMm,
    columns,
    layers,
    bottomDrawerLevels,
    shelfOverlayMode,
    columnOptions: readLightColumns(
      config.columnOptions,
      columns,
      getWardrobeStorageLayerLimit(frameSize.heightMm - lift, frame),
      presetId !== 'open-rack',
    ),
    doorOverlay,
  };
  // Recheck the minimum column count with the overlay depth allowance.
  if (doorOverlay === 'inset' && insetDoorCrosses2020Rail(normalized)) {
    return normalizeLightCustomConfig({ ...config, doorOverlay: 'full' });
  }
  return normalized;
}

/** Frame dimensions already exclude side panels and doors. The base lift is included. */
export function getPrinterRackLayout(config: LightCustomConfig) {
  const frame = config.frameOption === '2047_2020' ? '2047_2020' : '3030';
  const railHalf = frame === '2047_2020' ? 10 : 15;
  const lift = config.baseOption === 'none' ? 0 : config.baseOption === 'caster' ? 80 : 50;
  const cabinetHeight = config.heightMm - lift;
  const yTop = cabinetHeight - railHalf;
  const postWidth = railHalf * 2;
  const drawerClearBottom = 64;
  const deckClearance = 49;
  const chamberPitch = getPrinterChamberOpeningMm(config.printerModelId, config.printerTopAms).openHeightMm + postWidth;
  const drawerOnlyRequired = yTop < getDrawerTopRailMin(frame, 1) + chamberPitch;
  const printerDrawerOnly = requestedPrinterPlacement(config) === 'on_top' || drawerOnlyRequired;
  const placement = printerDrawerOnly ? 'on_top' : 'wrapped';

  // Keep the selected printer opening intact. On very deep frames the outer storage
  // bays may each need another post to keep every shelf within a single sheet width.
  const plan = planPrinterRackColumns(config.widthMm, frame, config.printerModelId);
  const boundaryXs: number[] = [];
  let printerBayIndex = -1;
  if (printerDrawerOnly) {
    const minColumns = getWardrobeMinimumColumns(config.widthMm, config.depthMm, frame);
    const maxColumns = Math.max(1, Math.min(3, Math.floor(config.widthMm / 500)));
    const columns = Math.max(minColumns, Math.min(maxColumns, Math.round(config.columns || 1)));
    for (let i = 0; i <= columns; i++) {
      boundaryXs.push(-config.widthMm / 2 + railHalf + Math.round(i * (config.widthMm - postWidth) / columns));
    }
  } else {
    plan.boundaryXs.forEach((x, index) => {
      if (index === plan.printerBayIndex) printerBayIndex = boundaryXs.length;
      boundaryXs.push(x);
      if (index === plan.columns || index === plan.printerBayIndex) return;
      const span = plan.boundaryXs[index + 1] - x;
      const parts = getWardrobeMinimumColumns(span + postWidth, config.depthMm, frame);
      for (let i = 1; i < parts; i++) boundaryXs.push(x + Math.round(i * span / parts));
    });
  }
  const columns = boundaryXs.length - 1;
  const bayOuterWidths = boundaryXs.slice(0, -1).map((x, i) => boundaryXs[i + 1] - x + postWidth);

  const vertical = planPrinterRackVertical(cabinetHeight, config.layers, config.upperLevels,
    frame, config.printerModelId, config.printerTopAms);
  const maxLayers = Math.max(1, printerDrawerOnly ? Math.min(4, getWardrobeDrawerLimit(cabinetHeight, frame))
    : Math.min(vertical.maxDrawerLevels, getWardrobeDrawerLimit(cabinetHeight - chamberPitch, frame)));
  const requestedDrawers = Math.max(1, Math.min(maxLayers, Math.round(config.layers || 1)));
  const maxUpperLevels = printerDrawerOnly
    ? Math.max(0, Math.min(4, Math.floor((yTop - getDrawerTopRailMin(frame, requestedDrawers)) / PRINTER_MIN_UPPER_SHELF_PITCH_MM)))
    : vertical.maxUpperLevels;
  const storageCount = Math.max(0, Math.min(maxUpperLevels, Math.round(config.upperLevels || 0)));
  // In the open-top arrangement the former upper bays sit between the drawers
  // and the printer. Their first floor is also the cap of the drawer stack.
  const storageBase = Math.min(printerDrawerDeckY(requestedDrawers), yTop - storageCount * PRINTER_MIN_UPPER_SHELF_PITCH_MM);
  const upperShelfYs = printerDrawerOnly
    ? Array.from({ length: storageCount }, (_, i) => Math.round(storageBase + (yTop - storageBase) * i / storageCount))
    : vertical.upperShelfYs;
  const yDeck = printerDrawerOnly ? yTop : Math.min(vertical.yDeck, yTop - chamberPitch);
  const drawerClearTop = (printerDrawerOnly ? upperShelfYs[0] ?? yDeck : yDeck) - deckClearance;
  const minLayers = Math.max(1, Math.ceil((drawerClearTop - drawerClearBottom) / BOARD_PRODUCT_RULES.marineBoard.maxHeightMm));
  const layers = Math.max(minLayers, Math.min(maxLayers, Math.round(config.layers || 1)));
  const printerChamberClearHeightMm = printerDrawerOnly ? 0 : (upperShelfYs[0] ?? yTop) - yDeck - postWidth;
  return {
    columns, boundaryXs, bayOuterWidths, printerBayIndex,
    printerBayCenterX: printerDrawerOnly ? 0 : plan.printerBayCenterX,
    printerBayClearWidthMm: printerDrawerOnly ? 0 : plan.printerBayClearWidthMm,
    minLayers, maxLayers, layers, maxUpperLevels, upperLevels: upperShelfYs.length, upperShelfYs,
    drawerOnlyRequired, printerDrawerOnly, placement, lift, cabinetHeight, railHalf, yTop, yDeck, printerChamberClearHeightMm,
    drawerClearBottom, drawerClearTop,
  };
}

/** On top the printer deck doubles as the cabinet cap. */
function buildPrinterRackTemplate(config: LightCustomConfig): ParametricTemplatePayload {
  const widthMm = config.widthMm;
  const depthMm = config.depthMm;
  const heightMm = config.heightMm;
  const {
    boundaryXs, columns, printerBayIndex, printerBayCenterX, printerBayClearWidthMm,
    layers: drawerLevels, upperLevels, printerDrawerOnly, lift, cabinetHeight, railHalf,
    yTop, yDeck, upperShelfYs, printerChamberClearHeightMm, drawerClearBottom, drawerClearTop,
  } = getPrinterRackLayout(config);
  const yBottom = railHalf;
  const printerSpec = getPrinterModelSpec(config.printerModelId);
  const printerName = getPrinterModelGroup(printerSpec.id).name;
  const printerBrand = getPrinterBrandMeta(printerSpec.brandId);
  const printerTopAms = Boolean(config.printerTopAms);
  const printerOpening = getPrinterChamberOpeningMm(printerSpec.id, printerTopAms);
  const baseOption: WardrobeBaseOption = config.baseOption || 'foot';
  const is2047 = config.frameOption === '2047_2020';
  const postHalf = is2047 ? 23.5 : 15;
  const boardThickness = is2047 ? 12 : 18;
  const postVerticalLength = cabinetHeight - (is2047 ? 20 : 0);

  let serial = 0;
  const id = (part: string) => `wardrobe-3030-printer-${part}-${++serial}`;
  const frontPostZ = depthMm / 2 - postHalf;
  const backPostZ = -frontPostZ;
  const frontZ = depthMm / 2 - railHalf;
  const backZ = -frontZ;

  const { drawerCenterYs, drawerRailYs, drawerFaceHeight } = planDrawerCompartment(
    drawerClearBottom,
    drawerClearTop,
    drawerLevels,
  );

  const aboveBottom = printerDrawerOnly ? [...upperShelfYs, yDeck] : [yDeck, ...upperShelfYs, yTop];
  const fullFrameLevels = [yBottom, ...aboveBottom];
  const depthLevels = [yBottom, ...drawerRailYs, ...aboveBottom];
  const widthLevels = fullFrameLevels.flatMap((y, idx) => [
    { z: frontZ, y, label: `打印机架第${idx + 1}层前横梁` },
    { z: backZ, y, label: `打印机架第${idx + 1}层后横梁` },
  ]);

  const items: ParametricSceneItem[] = [];
  const makeHole = (side: ProfileSide, positionMm: number, type: DrillHole['type'] = 'countersunk'): DrillHole => ({
    id: id('hole'),
    side,
    positionMm: Math.round(positionMm),
    type,
    grooveIndex: 0,
    physicalGrooveIndex: 0,
  });
  const boundaryHolePositions = boundaryXs.map((x) => Number((x + widthMm / 2).toFixed(3)));
  const makeProfile = (
    start: [number, number, number],
    end: [number, number, number],
    label: string,
    overrides?: { holes?: DrillHole[]; tappingLeft?: boolean; tappingRight?: boolean },
  ): ParametricSceneItem => {
    const axis = start.findIndex((value, index) => Math.abs(value - end[index]) > 0.001);
    const vertical = axis === 1;
    const widthRail = axis === 0;
    const front = start[2] > 0;
    const variantId = is2047 ? (vertical ? '2047' : widthRail ? '2020-N1' : '2020') : '3030';
    const rotation: [number, number, number] = is2047
      ? (vertical ? [0, front ? 90 : -90, 90] : widthRail ? [front ? 90 : -90, 0, 0] : [0, 90, 0])
      : (vertical ? [0, 0, 90] : axis === 2 ? [0, 90, 0] : [0, 0, 0]);
    const profile: ParametricSceneItem = {
      id: id('profile'),
      kind: 'profile',
      name: variantId,
      variantId,
      length: Math.round(Math.abs(end[axis] - start[axis])),
      position: start.map((value, index) => Number(((value + end[index]) / 2).toFixed(3))) as [number, number, number],
      rotation,
      colorId: 'natural',
      quantity: 1,
      holes: overrides?.holes ?? [],
      tappingLeft: overrides?.tappingLeft ?? false,
      tappingRight: overrides?.tappingRight ?? false,
      remark: `3D打印机架${label}；${is2047 ? '2047封边抗振骨架' : '3030重载抗振型材'}`,
    };
    items.push(profile);
    return profile;
  };
  const addCornerBracket = (rail: ParametricSceneItem, post: ParametricSceneItem, location: string) => {
    const attachedProfileIds = [rail.id, post.id];
    items.push({
      id: id('connector'),
      kind: 'connector',
      name: 'No.1 corner bracket',
      position: [0, rail.position[1], 0],
      rotation: [0, 0, 0],
      colorId: 'natural',
      quantity: 1,
      width: 20,
      height: 20,
      thickness: 3.2,
      accessoryPrice: 1,
      accessoryProfileSize: '2020',
      autoGenerated: true,
      lockedPosition: true,
      attachedProfileIds,
      attachmentKey: attachedProfileIds.slice().sort().join(':JOINT:'),
      remark: `3D打印机架${location}横杆—立柱1号角码；两条90°贴边分别紧贴横杆和立柱`,
    });
  };
  // Posts. For 2047 the top end is tapped to receive the top press-post screws.
  const postsByBoundary = new Map<string, ParametricSceneItem>();
  [backPostZ, frontPostZ].forEach((z, side) => boundaryXs.forEach((x, boundary) => {
    const post = makeProfile([x, 0, z], [x, postVerticalLength, z], `${side === 0 ? '后' : '前'}立柱${boundary + 1}`, {
      tappingRight: is2047 ? true : false,
    });
    postsByBoundary.set(`${boundary}:${side}`, post);
  }));
  // Depth rails. The top level matches the 2047 wardrobe: full-depth rails press
  // onto the posts via countersunk top-face screws instead of 1号角码.
  const topDepthRailLength = depthMm - 40;
  depthLevels.forEach((y, level) => boundaryXs.forEach((x, boundary) => {
    const isTop = is2047 && y === yTop;
    const rail = makeProfile(
      [x, y, isTop ? backZ + railHalf : backPostZ + postHalf],
      [x, y, isTop ? frontZ - railHalf : frontPostZ - postHalf],
      `第${level + 1}道深向梁-${boundary + 1}`,
      isTop
        ? { holes: [makeHole('A', 17), makeHole('A', topDepthRailLength - 17)], tappingLeft: true, tappingRight: true }
        : {},
    );
    if (is2047 && !isTop) {
      [0, 1].forEach((zIndex) => {
        const post = postsByBoundary.get(`${boundary}:${zIndex}`);
        if (post) addCornerBracket(rail, post, `第${boundary + 1}道边界${zIndex === 0 ? '后' : '前'}侧`);
      });
    }
  }));
  // Width rails. The top level is a full-length rail with countersunk holes at
  // each boundary (front face D / back face B) pressing onto the posts.
  widthLevels.forEach(({ z, y, label }) => {
    if (is2047 && y === yTop) {
      makeProfile(
        [-widthMm / 2, y, z],
        [widthMm / 2, y, z],
        label,
        {
          holes: boundaryHolePositions.map((positionMm) => makeHole(z > 0 ? 'D' : 'B', positionMm)),
          tappingLeft: true,
          tappingRight: true,
        },
      );
      return;
    }
    boundaryXs.slice(0, -1).forEach((x, column) => {
      const rail = makeProfile([x + railHalf, y, z], [boundaryXs[column + 1] - railHalf, y, z], `${label}${columns > 1 ? `第${column + 1}列` : ''}`);
      if (is2047) {
        const zIndex = z > 0 ? 1 : 0;
        [column, column + 1].forEach((boundaryIndex) => {
          const post = postsByBoundary.get(`${boundaryIndex}:${zIndex}`);
          if (post) addCornerBracket(rail, post, `第${column + 1}列${zIndex === 0 ? '后' : '前'}侧${boundaryIndex === column ? '左' : '右'}端`);
        });
      }
    });
  });

  // Add 18mm/12mm inset birch marine boards + 8x board supports at bottom, printer deck, upper shelves, and top cap
  const boardInset = 2 * railHalf + 2;
  const boardDepthInset = 4 * railHalf + 2;
  const supportType = is2047 ? 'board_12mm' as const : 'board_18mm' as const;
  const supportPrice = is2047 ? WARDROBE_12MM_BOARD_SUPPORT_PRICE : WARDROBE_18MM_BOARD_SUPPORT_PRICE;
  const supportProfileSize = is2047 ? '2020' as const : '3030' as const;
  const supportName = is2047 ? '12mm板专用层板托套装' : '18mm层板托套装';
  const supportRemark = is2047 ? '12mm板专用层板托套装；每板8套；2元/套' : '18mm层板托套装；每板8套；2.5元/套';
  fullFrameLevels.forEach((y, levelIdx) => {
    const isIntermediateUpperShelf = y > yDeck && y < yTop;
    const isPrinterCeilingShelf = !printerDrawerOnly && y === upperShelfYs[0];
    const levelLabel =
      y === yBottom
        ? '底部防尘底板'
        : y === yDeck
          ? `打印机${boardThickness}mm主承载台面`
          : y === yTop
            ? '顶层封顶台面'
            : isPrinterCeilingShelf
              ? `打印仓封顶耗材层板（适配${printerBrand.name.cn} ${printerName}${printerTopAms ? '+顶置多色盒' : ''}，仓净高${printerChamberClearHeightMm}mm）`
              : printerDrawerOnly ? `台面下第${levelIdx}层耗材层板` : `上部第${levelIdx - 1}层耗材层板`;
    boundaryXs.slice(0, -1).forEach((startX, colIdx) => {
      const endX = boundaryXs[colIdx + 1];
      const boardWidth = Math.round(endX - startX - boardInset);
      const board: ParametricSceneItem = {
        id: id('board'),
        kind: 'marine_board',
        name: levelLabel,
        position: [Number(((startX + endX) / 2).toFixed(3)), y + railHalf - boardThickness / 2, 0],
        rotation: [90, 0, 0],
        colorId: 'wood_natural',
        quantity: 1,
        width: boardWidth,
        height: depthMm - boardDepthInset,
        thickness: boardThickness,
        autoGenerated: true,
        lockedPosition: true,
        remark: `3D打印机架第${colIdx + 1}列${levelLabel}`,
        ...(isIntermediateUpperShelf
          ? {
              wardrobeDoorClearance: {
                deltaZMm: -15,
                deltaHeightMm: -30,
                applied: false,
                clearanceMm: 30,
                anchorDx: 0,
                anchorDy: 0,
                frontOffsetZ: depthMm / 2,
                openingWidthMm: boardWidth,
                frontRail: false,
              },
            }
          : {}),
      };
      items.push(board);

      const railsAtY = items.filter(
        (item) => item.kind === 'profile' && Math.abs(item.position[1] - y) < 0.01 && item.rotation[2] !== 90,
      );
      if (isIntermediateUpperShelf) {
        const frontRail = railsAtY.find(
          (item) => item.rotation[1] === 0 && Math.abs(item.position[0] - board.position[0]) < 0.01 && item.position[2] > 0,
        );
        if (frontRail) {
          frontRail.wardrobeDoorClearance = {
            deltaZMm: -30,
            deltaHeightMm: 0,
            applied: false,
            clearanceMm: 30,
            anchorDx: 0,
            anchorDy: railHalf - boardThickness / 2,
            frontOffsetZ: depthMm / 2 - frontRail.position[2],
            openingWidthMm: boardWidth,
            frontRail: true,
          };
        }
      }
      const addSupport = (x: number, z: number, side: string, rotated: boolean, sign: number) => {
        const rail = railsAtY.find((item) =>
          rotated
            ? item.rotation[1] === 90 && Math.abs(item.position[0] - (side === 'left' ? startX : endX)) < 0.01
            : item.rotation[1] === 0 &&
              Math.abs(item.position[0] - x) <= (item.length || 0) / 2 &&
              Math.sign(item.position[2]) === Math.sign(z),
        );
        if (!rail) return;
        const supportDeltaZ = isIntermediateUpperShelf
          ? side === 'front'
            ? -30
            : side === 'left' || side === 'right'
              ? -15 - sign * 9
              : 0
          : 0;
        items.push({
          id: id('shelf-support'),
          kind: 'shelf_support',
          name: supportName,
          position: [Number(x.toFixed(2)), y + railHalf - boardThickness - 3, Number(z.toFixed(2))],
          rotation: [0, rotated ? 90 : 0, 0],
          colorId: 'natural',
          quantity: 1,
          width: 18,
          height: 6,
          thickness: 12,
          finish: 'oxidized',
          shelfSupportType: supportType,
          accessoryPrice: supportPrice,
          accessoryProfileSize: supportProfileSize,
          autoGenerated: true,
          lockedPosition: true,
          attachedProfileIds: [board.id, rail.id],
          attachmentKey: `${board.id}:SUPPORT:${side}:${x}:${z}`,
          remark: supportRemark,
          ...(supportDeltaZ
            ? {
                wardrobeDoorClearance: {
                  deltaZMm: supportDeltaZ,
                  deltaHeightMm: 0,
                  applied: false,
                  clearanceMm: 30,
                  anchorDx: board.position[0] - Number(x.toFixed(2)),
                  anchorDy: boardThickness / 2 + 3,
                  frontOffsetZ: depthMm / 2 - Number(z.toFixed(2)),
                  openingWidthMm: boardWidth,
                  frontRail: false,
                },
              }
            : {}),
        });
      };
      [-1, 1].forEach((sign) => {
        const sx = board.position[0] + sign * board.width! * 0.3;
        const sz = sign * board.height! * 0.3;
        addSupport(sx, frontZ - railHalf - 1, 'front', false, sign);
        addSupport(sx, backZ + railHalf + 1, 'back', false, sign);
        addSupport(startX + railHalf + 1, sz, 'left', true, sign);
        addSupport(endX - railHalf - 1, sz, 'right', true, sign);
      });
    });
  });

  // Add bottom pull-out 18mm birch drawers + paired ball-bearing drawer slides in each column
  const { slideCatalog, slideOption, slideLength } = selectDrawerSlideOption(depthMm);
  appendDrawerBoxes({
    items,
    id,
    boundaryXs,
    depthMm,
    drawerCenterYs,
    drawerFaceHeight,
    drawerRailYs,
    slideLength,
    slideUnitPriceCny: slideOption.unitPriceCny,
    railHeightMm: slideCatalog.railHeightMm,
    accessoryProfileSize: supportProfileSize,
    namePrefix: '3D打印机架底部',
  });

  // Apply base lift and attach M8 leveling cup feet or swivel casters flush to the post bottoms
  const posts = items.filter((item) => item.kind === 'profile' && item.rotation[2] === 90);
  items.forEach((item) => {
    item.position[1] = Number((item.position[1] + lift).toFixed(3));
  });
  if (baseOption !== 'none') {
    // Every post gets a foot; switching to casters keeps the same count so the
    // wheel count always equals the support-foot count (no longer fixed at 4).
    const targets = posts;
    targets.forEach((post) => {
      post.tappingLeft = true;
      post.remark = (post.remark || '') + '；底端中心孔攻M8安装底部配件';
      items.push({
        id: `${post.id}-${baseOption}`,
        kind: baseOption,
        name: baseOption === 'caster' ? 'M8 threaded-stem caster' : 'M8 adjustable foot',
        position: [post.position[0], 0, post.position[2]],
        rotation: [0, 0, 0],
        colorId: baseOption === 'caster' ? 'black' : 'natural',
        quantity: 1,
        width: baseOption === 'caster' ? 50 : 40,
        height: lift,
        thickness: baseOption === 'caster' ? 45 : 40,
        accessoryThreadSize: 'M8',
        ...(baseOption === 'caster' ? { hasBrake: true, wheelGrade: 'standard' as const } : {}),
        autoGenerated: true,
        lockedPosition: true,
        attachedProfileIds: [post.id],
        attachmentKey: `${post.id}:M8-${baseOption.toUpperCase()}`,
        remark: baseOption === 'caster' ? '底部带刹M8万向轮（80mm）' : '底部减振调平M8杯脚（立柱抬高50mm，杯脚总高82mm）',
      });
    });
  }

  const summary: Record<string, number | string> = {
    frameOption: is2047 ? '2047_2020' : '3030',
    baseOption,
    lengthMm: widthMm,
    widthMm: depthMm,
    depthMm,
    heightMm,
    columns,
    storageLayers: drawerLevels,
    upperLevels,
    printerDeckHeightMm: yDeck + lift + railHalf,
    printerModelId: printerSpec.id,
    printerModelName: `${printerBrand.name.cn} ${printerName}`,
    printerPlacement: printerDrawerOnly ? 'on_top' : 'wrapped',
    printerRequestedPlacement: requestedPrinterPlacement(config),
    printerTopAms: printerTopAms ? 1 : 0,
    printerBayIndex,
    printerBayCenterXMm: printerBayCenterX,
    printerBayClearWidthMm,
    printerBayClearDepthMm: Math.max(0, depthMm - (is2047 ? 40 : 60)),
    printerChamberClearHeightMm,
    printerTargetOpenWidthMm: printerOpening.openWidthMm,
    printerTargetOpenDepthMm: printerOpening.openDepthMm,
    printerTargetOpenHeightMm: printerOpening.openHeightMm,
  };

  return {
    schemaVersion: 1,
    source: 'wardrobe',
    createdAt: new Date().toISOString(),
    finishedFurniture: {
      category: 'finished_furniture',
      source: 'wardrobe',
      productId: 'p8',
      pricingModel: 'component_total',
      parameters: summary,
    },
    summary,
    items,
  };
}

function buildLCornerRackTemplate(config: LightCustomConfig, dimensions: ReturnType<typeof lightCustomFrameDimensions>): ParametricTemplatePayload {
  const frame: WardrobeFrameOption = config.frameOption || '3030';
  const { widthMm: length, returnSpanMm: depth, heightMm: height, depthMm: armDepth, returnDepthMm } = dimensions;
  const shelfTops = evenlySpacedShelfTops(height, config.layers, frame);

  // Try exact requested columns first, falling back gracefully if an inner-corner divider collides on 2040
  const attempts: Array<{ mainColumns: number; returnColumns: number }> = [
    { mainColumns: config.columns, returnColumns: config.returnColumns || 1 },
    { mainColumns: Math.max(1, config.columns - 1), returnColumns: config.returnColumns || 1 },
    { mainColumns: 1, returnColumns: 1 },
  ];
  for (const attempt of attempts) {
    const planned = planCornerWardrobe({
      length,
      depth,
      height,
      mainDepth: armDepth,
      returnDepth: returnDepthMm,
      mainColumns: attempt.mainColumns,
      returnColumns: attempt.returnColumns,
      side: config.cornerSide === 'left' ? 'left' : 'right',
      frame,
      edgeOption: config.edgeOption,
      shelfTops,
    });
    if (planned.payload) return planned.payload;
  }
  // Safe fallback to straight frame if extreme aspect ratio requested
  return buildWardrobeTemplate(length, armDepth, height, config.layers, config.columns, frame, 'none', config.edgeOption);
}

export function buildLightCustomTemplatePayload(
  rawConfig: LightCustomConfig,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): ParametricTemplatePayload {
  const config = normalizeLightCustomConfig(rawConfig);
  const frame = lightCustomFrameDimensions(config);
  const maxMemberLength = Math.max(
    frame.widthMm,
    frame.heightMm,
    frame.depthMm,
    config.kind === 'l_corner_rack' ? frame.returnSpanMm : 0,
  );
  const surface = resolveLightCustomSurface(config.profileColorId, maxMemberLength, catalog);
  const surfacePatch = surface ? surfaceSnapshotFields(surface) : {};

  // 镜框：4 根真实下料长度的型材 + 1 块演示用「镜面」板（sky_blue 板件渲染成镜子）。
  if (config.kind === 'mirror') {
    const profileId = config.mirrorProfileId || '2020';
    const spec = MIRROR_PROFILE_SPECS[profileId];
    const resolvedMirrorAccessoryColorId = resolveLightCustomAccessoryColorId(
      config,
      catalog,
      'anodizable_accessory',
    );
    const result = calculateMirrorFrame({
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      thicknessMm: config.mirrorThicknessMm ?? MIRROR_MAX_THICKNESS_MM[config.mirrorProfileId ?? '2020'],
      profileId,
      colored: config.profileColorId !== 'natural',
      colorId: config.profileColorId,
      accessoryColorId: resolvedMirrorAccessoryColorId,
      catalog,
    });
    const mirrorProfileSurface = resolveLightCustomSurface(
      config.profileColorId,
      Math.max(result.shortBarLengthMm, result.longBarLengthMm),
      catalog,
    );
    const mirrorProfilePatch = mirrorProfileSurface ? surfaceSnapshotFields(mirrorProfileSurface) : surfacePatch;
    const s = spec.sectionMm;
    const outerW = result.outerWidthMm;
    const outerH = result.outerHeightMm;
    // 闭合相框：横向两根通长（含端盖缺口），纵向两根顶在横梁内侧；框底贴地（y=0）。
    const items: ParametricSceneItem[] = [
      {
        id: 'mirror-glass',
        kind: 'marine_board',
        name: 'Mirror glass (preview)',
        position: [0, outerH / 2, 0],
        rotation: [0, 0, 0],
        colorId: resolveLightCustomBoardColorId(config.marineBoardColorId, catalog),
        quantity: 1,
        width: config.widthMm,
        height: config.heightMm,
        thickness: config.mirrorThicknessMm ?? MIRROR_MAX_THICKNESS_MM[profileId],
        catalogPreviewOnly: true,
        remark: '演示用镜面板（客户自备镜片，非制造件，不计价）',
      },
      {
        id: 'mirror-long-left',
        kind: 'profile',
        name: `${profileId} 长边（左）`,
        variantId: profileId,
        position: [-(outerW / 2 - s / 2), outerH / 2, 0],
        rotation: [0, 0, 90],
        colorId: config.profileColorId,
        ...mirrorProfilePatch,
        quantity: 1,
        length: result.longBarLengthMm,
        holes: [],
        tappingLeft: true,
        tappingRight: true,
        remark: '两端攻丝，不打孔',
      },
      {
        id: 'mirror-long-right',
        kind: 'profile',
        name: `${profileId} 长边（右）`,
        variantId: profileId,
        position: [outerW / 2 - s / 2, outerH / 2, 0],
        rotation: [0, 0, 90],
        colorId: config.profileColorId,
        ...mirrorProfilePatch,
        quantity: 1,
        length: result.longBarLengthMm,
        holes: [],
        tappingLeft: true,
        tappingRight: true,
        remark: '两端攻丝，不打孔',
      },
      {
        id: 'mirror-short-top',
        kind: 'profile',
        name: `${profileId} 短边（上）`,
        variantId: profileId,
        position: [0, outerH - s / 2, 0],
        rotation: [0, 0, 0],
        colorId: config.profileColorId,
        ...mirrorProfilePatch,
        quantity: 1,
        length: result.shortBarLengthMm,
        holes: [
          {
            id: 'mirror-short-top-hole-left',
            side: 'A' as const,
            positionMm: spec.countersunkOffsetMm,
            type: 'countersunk' as const,
            grooveIndex: 0,
            physicalGrooveIndex: 0,
          },
          {
            id: 'mirror-short-top-hole-right',
            side: 'A' as const,
            positionMm: result.shortBarLengthMm - spec.countersunkOffsetMm,
            type: 'countersunk' as const,
            grooveIndex: 0,
            physicalGrooveIndex: 0,
          },
        ],
        tappingLeft: true,
        tappingRight: true,
        remark: `两端攻丝；端面 ${spec.countersunkOffsetMm}mm 处各 1 沉头孔（A面），端盖 ×2`,
      },
      {
        id: 'mirror-short-bottom',
        kind: 'profile',
        name: `${profileId} 短边（下）`,
        variantId: profileId,
        position: [0, s / 2, 0],
        rotation: [0, 0, 0],
        colorId: config.profileColorId,
        ...mirrorProfilePatch,
        quantity: 1,
        length: result.shortBarLengthMm,
        holes: [
          {
            id: 'mirror-short-bottom-hole-left',
            side: 'C' as const,
            positionMm: spec.countersunkOffsetMm,
            type: 'countersunk' as const,
            grooveIndex: 0,
            physicalGrooveIndex: 0,
          },
          {
            id: 'mirror-short-bottom-hole-right',
            side: 'C' as const,
            positionMm: result.shortBarLengthMm - spec.countersunkOffsetMm,
            type: 'countersunk' as const,
            grooveIndex: 0,
            physicalGrooveIndex: 0,
          },
        ],
        tappingLeft: true,
        tappingRight: true,
        remark: `两端攻丝；端面 ${spec.countersunkOffsetMm}mm 处各 1 沉头孔（C面），端盖 ×2`,
      },
    ];

    // 端盖 ×4、L 型角码 ×4（外移 10/15mm 贴外角）支持独立选色（例如银白型材搭配彩色角码，或彩色型材配银白角码）。
    const accessoryColorId = resolvedMirrorAccessoryColorId;
    const accessorySurface = selectProductSurface(
      'anodizable_accessory',
      accessoryColorId,
      accessoryColorId === config.profileColorId ? mirrorProfileSurface?.surfaceProcess : undefined,
      undefined,
      catalog,
    );
  const accessorySurfacePatch = accessorySurface ? surfaceSnapshotFields(accessorySurface) : {};
    // 仅氧化色（如橙色）不喷漆：螺丝与螺母保持银白，只有型材或 L 型配件上色。
    const screwColorId = accessoryColorId !== 'natural' && mirrorColorSupportsPaintedScrews(accessoryColorId, catalog)
      ? accessoryColorId
      : 'natural';
    const screwSurface = selectProductSurface('accessory', screwColorId, 'water_based', undefined, catalog);
    const screwSurfacePatch = screwSurface ? surfaceSnapshotFields(screwSurface) : {};
    const rule = MIRROR_FASTENER_RULES[profileId];
    const endCapPrice = result.bom.find((line) => line.id === 'endcap')?.unitPrice ?? 0;
    const bracketPrice = result.bom.find((line) => line.id === 'bracket')?.unitPrice ?? 0;
    const plateScrewPrice = result.bom.find((line) => line.id === 'plateScrew')?.unitPrice ?? 0.5;
    const nutPrice = result.bom.find((line) => line.id === 'nut')?.unitPrice ?? 0.5;
    const frontZ = s / 2 + 0.1;
    // 2020 外移 10mm 刚好盖住型材；3030 截面更宽，需要 15mm 才既不露型材也不出框。
    const bracketOutsetMm = spec.bracketOutsetMm;

    (['mirror-short-bottom', 'mirror-short-top'] as const).forEach((barId, barIndex) => {
      const barY = barIndex === 0 ? s / 2 : outerH - s / 2;
      (['left', 'right'] as const).forEach((side, sideIndex) => {
        const sign = sideIndex === 0 ? -1 : 1;
        items.push({
          id: `mirror-cap-${barIndex}-${side}`,
          kind: 'end_cap',
          name: `${profileId} 端盖`,
          variantId: profileId,
          position: [sign * (outerW / 2 - spec.endCapThicknessMm / 2), barY, 0],
          rotation: [0, 0, 0],
          colorId: accessoryColorId,
          ...accessorySurfacePatch,
          quantity: 1,
          width: spec.endCapThicknessMm,
          height: s,
          thickness: spec.endCapThicknessMm,
          accessoryProfileSize: profileId === '3030' ? '3030' : '2020',
          accessoryPrice: endCapPrice,
          attachedProfileIds: [barId],
          attachedEnd: side,
          remark: '短边端面端盖',
        });
      });
    });

    const brackets: Array<{ id: string; x: number; y: number; z: number; angleDeg: number }> = [];
    [-1, 1].forEach((xSign) => {
      [-1, 1].forEach((ySign) => {
        const shortBarId = ySign < 0 ? 'mirror-short-bottom' : 'mirror-short-top';
        const longBarId = xSign < 0 ? 'mirror-long-left' : 'mirror-long-right';
        const id = `mirror-bracket-${xSign}-${ySign}`;
        // 贴合角起点，再沿两个朝外方向各外移 10mm。
        const x = (xSign < 0 ? -outerW / 2 + s : outerW / 2 - s) + xSign * bracketOutsetMm;
        const y = (ySign < 0 ? s : outerH - s) + ySign * bracketOutsetMm;
        const angleDeg = xSign < 0 ? (ySign < 0 ? 0 : -90) : ySign < 0 ? 90 : 180;
        brackets.push({ id, x, y, z: frontZ, angleDeg });
        items.push({
          id,
          kind: 'l_connector',
          name: 'No.7 L connecting plate',
          position: [x, y, frontZ],
          rotation: [0, 0, angleDeg],
          colorId: accessoryColorId,
          ...accessorySurfacePatch,
          quantity: 1,
          installationKit: false,
          accessoryProfileSize: profileId === '3030' ? '3030' : '2020',
          accessoryPrice: bracketPrice,
          attachedProfileIds: [shortBarId, longBarId],
          remark: `镜框四角 7号 L 型连接片，两臂贴型材边、向外各移 ${bracketOutsetMm}mm；配 ${rule.plateScrewsPerBracket}×${rule.plateScrewLabel} + ${rule.nutsPerBracket}×${rule.nutLabel}`,
        });
      });
    });

    // L 片螺丝 + 螺母：两条臂各 2 颗（距贴合角 10 / 30mm），螺母在型材槽内对应位置（独立明细计价，故角码设 installationKit: false 避免双重计费）。
    const rad = (deg: number) => (deg * Math.PI) / 180;
    brackets.forEach((bracket) => {
      const theta = rad(bracket.angleDeg);
      const armX: [number, number] = [Math.cos(theta), Math.sin(theta)];
      const armY: [number, number] = [-Math.sin(theta), Math.cos(theta)];
      [armX, armY].forEach((arm, armIndex) => {
        MIRROR_BRACKET_SCREW_OFFSETS_MM.forEach((along, offsetIndex) => {
          const px = Number((bracket.x + arm[0] * along).toFixed(2));
          const py = Number((bracket.y + arm[1] * along).toFixed(2));
          const head = Number((rule.plateScrewThread.slice(1) === '5' ? 9.25 : 11.1).toFixed(2));
          items.push({
            id: `mirror-plate-screw-${bracket.id}-${armIndex}-${offsetIndex}`,
            kind: 'screw',
            name: rule.plateScrewLabel,
            variantId: rule.plateScrewId,
            position: [px, py, Number((bracket.z + 1.1).toFixed(2))],
            rotation: [0, 0, 0],
            colorId: screwColorId,
            ...screwSurfacePatch,
            quantity: 1,
            width: head,
            height: rule.plateScrewLengthMm,
            thickness: head,
            screwHead: 'socket_cylinder',
            accessoryProfileSize: profileId === '3030' ? '3030' : '2020',
            accessoryThreadSize: rule.plateScrewThread as any,
            accessoryPrice: plateScrewPrice,
            attachedProfileIds: [bracket.id],
            hiddenInScene: true,
            remark: 'L 型配件固定螺丝（头贴在连接片上）',
          });
          items.push({
            id: `mirror-nut-${bracket.id}-${armIndex}-${offsetIndex}`,
            kind: 'screw',
            name: rule.nutLabel,
            variantId: rule.nutId,
            position: [px, py, 0],
            rotation: [0, 0, 0],
            colorId: screwColorId,
            ...screwSurfacePatch,
            quantity: 1,
            width: rule.nutAcrossFlatsMm,
            height: rule.nutThicknessMm,
            thickness: rule.nutAcrossFlatsMm,
            accessoryProfileSize: profileId === '3030' ? '3030' : '2020',
            accessoryThreadSize: rule.nutThread as any,
            accessoryPrice: nutPrice,
            attachedProfileIds: [bracket.id],
            hiddenInScene: true,
            remark: '梯形螺母（与 L 片螺丝配对，置于型材槽内）',
          });
        });
      });
    });

    // 沉头孔螺丝由设计器自动补齐（auto-filled，位置就在沉头孔上），此处不再重复放件。

    return {
      schemaVersion: 1,
      source: 'wardrobe',
      createdAt: new Date().toISOString(),
      summary: {
        preset: 'mirror',
        mirrorWidthMm: config.widthMm,
        mirrorHeightMm: config.heightMm,
        mirrorProfileId: profileId,
      },
      items,
    };
  }

  const panelSummary = {
    sidePanelLeft: config.sidePanels?.left ? 1 : 0,
    sidePanelRight: config.sidePanels?.right ? 1 : 0,
    sidePanelBack: config.sidePanels?.back && config.kind !== 'display_rack_3_0' ? 1 : 0,
    ...(config.kind === 'l_corner_rack' && { sidePanelReturnEnd: config.sidePanels?.returnEnd ? 1 : 0 }),
    sidePanelType: config.sidePanelType || 'marine',
    sidePanelPegboard: config.sidePanelPegboard ? 1 : 0,
    backPanelOverlay: config.backPanelOverlay || 'full',
  };
  const boardColorId = resolveLightCustomBoardColorId(config.marineBoardColorId, catalog);
  const boardSurface = selectProductSurface('marine_board', boardColorId, undefined, undefined, catalog);
  const boardSurfacePatch = boardSurface ? surfaceSnapshotFields(boardSurface) : {};
  const isTrofast = config.kind === 'calligraphy_cabinet';
  const accessoryColorId = resolveLightCustomAccessoryColorId(config, catalog, isTrofast ? 'anodizable_accessory' : 'accessory');
  // TROFAST's linear basket ledges are aluminum. Match the frame process when
  // following it, while keeping the cut-end price tier separate from coating metadata.
  const supportSurface = isTrofast
    ? selectProductSurface('anodizable_accessory', accessoryColorId,
        config.accessoryColorId === 'follow_profile' ? surface?.surfaceProcess : undefined, undefined, catalog)
    : null;
  const supportCutEnd = supportSurface?.surfaceProcess
    ? allowedProcessCutEnds(supportSurface.surfaceProcess, accessoryColorId, false, catalog)[0] : 'natural';
  const supportFinish = finishForCutEnd(accessoryColorId, supportCutEnd);
  // No.1 rear brackets accept paint only. No.2 brackets on inset backs can also be anodized.
  const paintOnly = isTrofast && !(config.sidePanels?.back && config.backPanelOverlay === 'inset');
  const requestedSurface = selectProductSurface('accessory', accessoryColorId, paintOnly ? 'water_based' : undefined, undefined, catalog);
  const accessorySurface = paintOnly && requestedSurface?.surfaceProcess === 'anodized'
    ? selectProductSurface('accessory', 'natural', undefined, undefined, catalog) : requestedSurface;
  const accessorySurfacePatch = accessorySurface ? surfaceSnapshotFields(accessorySurface) : {};
  // 3号 角铝 (cover-board brackets) is an anodizable aluminium angle like the
  // frame, not a paint-only No.1 rear tie. Resolve it against the anodizable
  // accessory surface so the 同色 (follow_profile) choice actually repaints it,
  // even for TROFAST where paint-only would otherwise force the bracket silver.
  const no3Surface = selectProductSurface('anodizable_accessory', accessoryColorId,
    config.accessoryColorId === 'follow_profile' ? surface?.surfaceProcess : undefined, undefined, catalog);
  const no3SurfacePatch = no3Surface ? surfaceSnapshotFields(no3Surface) : {};

  if (config.kind === 'display_rack_3_0') {
    const payload = buildDisplayRack3Template(
      {
        widthMm: config.widthMm,
        heightMm: config.heightMm,
        depthMm: config.depthMm,
        baseCabinetHeightMm: config.baseCabinetHeightMm || DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
        upperLevels: config.upperLevels ?? DISPLAY_RACK_3_BASELINE.upperLevels,
        lowerLevels: config.layers || DISPLAY_RACK_3_BASELINE.lowerLevels,
        profileColorId: config.profileColorId,
        marineBoardColorId: boardColorId,
        ...(boardSurface ? { marineSurface: boardSurface } : {}),
        ...surfacePatch,
      },
      catalog,
      frame.widthMm,
    );
    payload.summary = {
      ...payload.summary,
      ...panelSummary,
      lightPresetId: config.presetId,
      accessoryColorId: config.accessoryColorId || 'natural',
      marineBoardColorId: boardColorId,
    };
    if (payload.finishedFurniture) payload.finishedFurniture.parameters = payload.summary;
    return payload;
  }

  const columnLayers = lightColumnLayers(config);
  const payload =
    config.kind === 'calligraphy_cabinet'
      ? buildCalligraphyCabinetTemplate(config.columns, config.layers, config.openingSide || 'short')
      : config.kind === 'printer_rack'
        ? buildPrinterRackTemplate({ ...config, ...frame })
        : config.kind === 'tv_stand'
          ? buildTvStandTemplate(
              frame.widthMm,
              frame.depthMm,
              frame.heightMm,
              config.tvSize || '55',
              config.tvPlacement || 'wrapped',
              config.frameOption || '3030',
              config.baseOption || 'foot',
              config.layers,
              0,
              // Only hollow the middle posts when the TV stays visible; fully
              // covering the cabinet keeps full-height posts so doors can hang.
              !(config.withDoors && (config.tvDoorMode || 'all') === 'all'),
              config.edgeOption,
              config.withDoors && config.doorOverlay === 'inset',
            )
          : config.kind === 'l_corner_rack'
            ? buildLCornerRackTemplate(config, frame)
            : config.presetId === 'inset-drawer-sample'
              ? buildInsetDrawerSampleTemplate(frame.widthMm, frame.depthMm, frame.heightMm)
              : buildWardrobeTemplate(
                frame.widthMm,
                frame.depthMm,
                frame.heightMm,
                config.layers,
                config.columns,
                config.frameOption || '3030',
                config.baseOption || (config.frameOption === '3030' ? 'foot' : config.frameOption === '2047_2020' ? 'caster' : 'none'),
                config.edgeOption,
                0,
                columnLayers,
                config.doorOverlay === 'inset' && !config.layers
                  ? Array.from({ length: config.columns }, (_, i) => lightColumnDoor(config, i)) : undefined,
              );

  if (config.kind === 'wardrobe' && config.columnOptions) {
    const bays = lightColumnsFromFrame(config, payload.items);
    if (!bays.length) throw new Error('无法匹配立柱与层板，请检查层板和列数。');
    applyLightCustomFittings(payload, config, bays);
    // Keep the uniform defaults for reset/reopen, independently of each actual column.
    payload.summary.bottomDrawerLevels = config.bottomDrawerLevels ?? 0;
    payload.summary.storageLayers = config.layers;
  }

  if (config.kind === 'wardrobe' || config.kind === 'printer_rack') splitDeepShelfBoards(payload);
  payload.items = payload.items.map((item) => {
    if (item.kind === 'profile') {
      return {
        ...item,
        colorId: config.profileColorId,
        finish: surface?.finish || (config.profileColorId === 'natural' ? 'oxidized' : 'powder'),
        ...surfacePatch,
      };
    }
    if (item.kind === 'marine_board') {
      return {
        ...item,
        colorId: boardColorId,
        ...boardSurfacePatch,
      };
    }
    if (isTrofast && item.kind === 'shelf_support' && item.shelfSupportType === 'linear') {
      return {
        ...item,
        ...supportSurface,
        colorId: accessoryColorId,
        finish: supportFinish,
        accessoryPrice: getShelfSupportUnitPrice(item.thickness || 0, supportFinish),
      };
    }
    if (item.kind === 'connector' || (item.kind === 'shelf_support' && ['board_12mm', 'board_18mm'].includes(item.shelfSupportType || ''))) {
      return {
        ...item,
        colorId: accessorySurface?.colorId ?? accessoryColorId,
        ...accessorySurfacePatch,
      };
    }
    if (item.kind === 'imported_component' && item.variantId === 'catalog-no3') {
      return {
        ...item,
        colorId: no3Surface?.colorId ?? accessoryColorId,
        ...no3SurfacePatch,
      };
    }
    return item;
  });

  payload.summary = {
    ...payload.summary,
    lightPresetId: config.presetId,
    lightKind: config.kind,
    ...(config.kind === 'printer_rack' && { printerDrawerOnly: Number(config.printerDrawerOnly) }),
    profileColorId: config.profileColorId,
    accessoryColorId: config.accessoryColorId || 'natural',
    marineBoardColorId: boardColorId,
    baseOption: config.baseOption || String(payload.summary.baseOption || 'none'),
    returnSpanMm: config.returnSpanMm || 0,
    returnColumns: config.returnColumns || 1,
    cornerSide: config.cornerSide || 'right',
    shelfOverlayMode: config.shelfOverlayMode || 'inset',
    ...panelSummary,
    // Existing P8 summaries use lengthMm × widthMm for width × depth.
    lengthMm: config.widthMm,
    heightMm: config.heightMm,
    ...(config.kind === 'l_corner_rack'
      ? { widthMm: config.returnSpanMm!, mainDepthMm: config.depthMm, returnDepthMm: config.depthMm,
          returnLengthMm: config.returnSpanMm! - config.depthMm }
      : { depthMm: config.depthMm, ...(payload.source === 'wardrobe' && { widthMm: config.depthMm }) }),
    withDoors: config.withDoors ? 1 : 0,
    ...(config.columnOptions ? { lightColumns: JSON.stringify(config.columnOptions) } : {}),
    doorLeafMode: config.doorLeafMode || 'double',
    doorOverlay: config.doorOverlay || 'full',
    doorMaterial: config.doorMaterial || 'aluminum',
    // Keep automatic outer hinges through a column edit or draft reload.
    doorOpeningSide: config.doorOpeningSide || (config.kind === 'wardrobe' ? '' : 'left'),
    doorOpeningSides: (config.doorOpeningSides || []).join(','),
    doorColorId: config.doorColorId || '',
    tvDoorMode: config.tvDoorMode || 'all',
    profileColorNameCn: surface?.colorNames?.cn || '',
    profileColorNameEn: surface?.colorNames?.en || '',
    profileColorNameJp: surface?.colorNames?.jp || '',
    surfaceProcess: surface?.surfaceProcess || '',
    surfaceProcessName: surface?.surfaceProcessName || '',
    surfaceCutEnd: surface?.surfaceCutEnd || '',
  };

  if (payload.finishedFurniture) payload.finishedFurniture.parameters = payload.summary;
  return payload;
}

const estimateDoorHingeCount = (heightMm: number) => {
  if (heightMm <= 1500) return 2;
  if (heightMm <= 2000) return 3;
  if (heightMm <= 2500) return 4;
  return 5;
};

/**
 * Estimated cost of the optional enclosure panels. Marine boards
 * mount with No.3 brackets; 2 mm aluminum panels (plain or pegboard) mount with
 * four corner screws (M6 on 2020 series, M8 on 3030) instead.
 */
const estimateSidePanelCostCny = (
  config: LightCustomConfig,
  coloredBoard: boolean,
  coloredAccessory: boolean,
  allowBack = true,
  isVipPlus = false,
): number => {
  const sidePanels = config.sidePanels;
  if (!sidePanels || !(sidePanels.left || sidePanels.right || (allowBack && sidePanels.back) || sidePanels.returnEnd)) return 0;
  const frame = lightCustomFrameDimensions(config);
  const thickness = resolveLightCustomPanelThickness(config);
  const isMetal = thickness === 2;
  const sideRate = isMetal
    ? config.sidePanelPegboard
      ? (isVipPlus ? VIP_PLUS_PEGBOARD_PRICE_PER_SQM[2] : PEGBOARD_PRICE_PER_SQM[2])
      : (isVipPlus ? VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM[2] : ALUMINUM_PLATE_PRICE_PER_SQM[2])
    : MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[thickness]
      + (coloredBoard ? MARINE_BOARD_COLORED_SURCHARGE_PER_SQM : 0)
      + (config.sidePanelPegboard ? MARINE_PEGBOARD_SURCHARGE_PER_SQM : 0);
  const no3PaintSurcharge = coloredAccessory ? 0.5 : 0;
  const no3Unit = (coloredAccessory ? 3.5 : 2.5) + no3PaintSurcharge;
  // Metal panels mount with four corner screws (M6 on 2020 series, M8 on 3030).
  const screwSeries = config.kind === 'display_rack_3_0' || config.frameOption === '3030' ? '3030' : '2020';
  const screwUnit = screwSeries === '3030' ? 0.75 : 0.5;
  const lift = config.baseOption === 'foot' ? 50 : config.baseOption === 'caster' ? 80 : 0;
  const frameHeightMm = config.kind === 'display_rack_3_0'
    ? (config.baseCabinetHeightMm ?? DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm) - 18 : frame.heightMm - lift;
  let total = 0;
  const addPanelEstimate = (wMm: number, hMm: number) => {
    const area = Math.max(MIN_BOARD_CHARGE_AREA_SQM, (wMm * hMm) / 1_000_000);
    const boardCost = roundMarineUnitPrice(area * sideRate);
    if (isMetal) {
      total += boardCost + 4 * screwUnit;
    } else {
      const longEdge = Math.max(wMm, hMm);
      const no3Count = longEdge <= 800 ? 4 : longEdge <= 1600 ? 6 : 8;
      total += boardCost + no3Count * no3Unit;
    }
  };
  for (const side of ['left', 'right'] as const) {
    if (!sidePanels[side]) continue;
    const onReturn = config.kind === 'l_corner_rack' && config.cornerSide === side;
    addPanelEstimate(onReturn ? frame.returnSpanMm : frame.depthMm, frameHeightMm);
  }
  if (allowBack && sidePanels.back) addPanelEstimate(frame.widthMm, frameHeightMm);
  for (const { width, height } of lightCustomReturnEndCuts(config)) addPanelEstimate(width, height);
  return total;
};

// The homepage estimates from the unassembled frame. Represent the selected
// exterior covers here so the same end planner can price the exposed ends.
function estimateRackCaps(config: LightCustomConfig, payload: ParametricTemplatePayload) {
  const frame = lightCustomFrameDimensions(config);
  const { left, right, back, returnEnd, top } = lightCustomPanelAllowances(config);
  const width = frame.widthMm;
  const depth = config.kind === 'l_corner_rack' ? frame.returnSpanMm : frame.depthMm;
  const height = frame.heightMm;
  const covers: ParametricSceneItem[] = [];
  const cover = (position: ParametricSceneItem['position'], w: number, h: number, t: number) => {
    covers.push({ kind: 'marine_board', id: 'quote-cover-' + covers.length, name: '', colorId: 'natural', quantity: 1,
      position, rotation: [0, 0, 0], width: w, height: h, thickness: t });
  };
  if (left) cover([-(width + left) / 2, height / 2, 0], left, height, depth);
  if (right) cover([(width + right) / 2, height / 2, 0], right, height, depth);
  if (back) cover([0, height / 2, -(depth + back) / 2], width, height, back);
  if (returnEnd) {
    const x = (config.cornerSide === 'left' ? -1 : 1) * (width - frame.returnDepthMm) / 2;
    cover([x, height / 2, (depth + returnEnd) / 2], frame.returnDepthMm, height, returnEnd);
  }
  if (top) cover([0, height + top / 2, 0], width, top, depth);
  const mode = rackEndCapMode(payload.source, payload.summary);
  return { mode, plan: planEndCaps([...payload.items, ...covers], mode) };
}

/**
 * Fast, Three.js-free live price estimator for Homepage preset cards & sliders.
 * Uses the exact real profile tariffs, machining rates, marine-board rates, accessory colors,
 * side/back enclosure panels, and pre-installed / toggled cabinet doors.
 */
export function estimateLightCustomPriceCny(
  rawConfig: LightCustomConfig,
  membershipInput?: string | null,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): number {
  const config = normalizeLightCustomConfig(rawConfig);
  const membership = normalizeMembershipLevel(membershipInput);
  const isVipPlus = membership === 'vip_plus';

  if (config.kind === 'mirror') {
    return calculateMirrorFrame({
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      thicknessMm: config.mirrorThicknessMm ?? MIRROR_MAX_THICKNESS_MM[config.mirrorProfileId ?? '2020'],
      profileId: config.mirrorProfileId ?? '2020',
      colored: config.profileColorId !== 'natural',
      colorId: config.profileColorId,
      accessoryColorId: resolveLightCustomAccessoryColorId(config, catalog, 'anodizable_accessory'),
      membershipLevel: membership,
      catalog,
    }).totalPriceCny;
  }

  if (config.kind === 'display_rack_3_0') {
    const basePrice = calculateDisplayRack3Price({
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      depthMm: config.depthMm,
      baseCabinetHeightMm: config.baseCabinetHeightMm || DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
      upperLevels: config.upperLevels ?? DISPLAY_RACK_3_BASELINE.upperLevels,
      lowerLevels: config.layers || DISPLAY_RACK_3_BASELINE.lowerLevels,
      profileColorId: config.profileColorId,
      marineBoardColorId: resolveLightCustomBoardColorId(config.marineBoardColorId, catalog),
    }).totalPriceCny;
    const boardColorId = resolveLightCustomBoardColorId(config.marineBoardColorId, catalog);
    const coloredBoard = boardColorId !== 'wood_natural' && boardColorId !== 'natural';
    const accessoryColorId = resolveLightCustomAccessoryColorId(config, catalog, 'accessory');
    const coloredAccessory = accessoryColorId !== 'natural';
    return basePrice + estimateSidePanelCostCny(config, coloredBoard, coloredAccessory, false, isVipPlus);
  }

  const payload = buildLightCustomTemplatePayload(config, catalog);
  const caps = estimateRackCaps(config, payload);
  const accessoryColorId = resolveLightCustomAccessoryColorId(config, catalog, 'accessory');
  const coloredAccessory = accessoryColorId !== 'natural';
  const boardColorId = resolveLightCustomBoardColorId(config.marineBoardColorId, catalog);
  const coloredBoard = boardColorId !== 'wood_natural' && boardColorId !== 'natural';

  const connectorSeries = config.frameOption === '3030' ? '3030' : '2020';
  // For 3030 frames, connectors are materialized during completeParametricFurnitureTemplate
  const connectors = payload.items.filter((i) => i.kind === 'connector');
  const rawConnectorCount = connectors.length;
  const estimatedConnectorCount =
    rawConnectorCount > 0
      ? rawConnectorCount
      : connectorSeries === '3030'
        ? config.kind === 'printer_rack'
          ? payload.items.filter(i => i.kind === 'profile' && i.rotation[2] !== 90).length * 2
          : (config.columns + 1) * (config.layers + 2) * 2
        : 0;
  const bulkConnector = isVipPlus || estimatedConnectorCount >= 20;
  // TROFAST inset back swaps the No.1 rear-tie brackets for flush No.2 extruded
  // brackets (2020 natural ¥4 / colored ¥5; bulk ¥3.2 / ¥4).
  const useNo2Connector =
    config.kind === 'calligraphy_cabinet' && config.sidePanels?.back && config.backPanelOverlay === 'inset';
  const coloredConnector = connectors.length ? connectors[0].colorId !== 'natural' : coloredAccessory;
  const connectorUnit = useNo2Connector
    ? coloredConnector
      ? bulkConnector ? 4 : 5
      : bulkConnector ? 3.2 : 4
    : connectorSeries === '3030'
      ? coloredConnector
        ? bulkConnector ? 3.1 : 4
        : bulkConnector ? 1.5 : 2
      : coloredConnector
        ? bulkConnector ? 2.5 : 3
        : bulkConnector ? 0.9 : 1;

  let total = rawConnectorCount === 0 && estimatedConnectorCount > 0 ? estimatedConnectorCount * connectorUnit : 0;

  for (const item of payload.items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    if (item.kind === 'profile') {
      const variantId = item.variantId || '2020';
      const finish: ProfileFinish = item.finish || (item.colorId === 'natural' ? 'oxidized' : 'powder');
      const rate = getProfilePricePerMeter(variantId, finish, membership);
      const ends = caps.plan.get(item.id) ?? [];
      const allowance = caps.mode === 'inside' ? ends.length * END_CAP_THICKNESS_MM : 0;
      const lenM = Math.max(0, (Number(item.length) || 0) - allowance) / 1000;
      if (ends.length) total += (getConfirmedEndCapUnitPrice(endCapSeries(variantId) ?? undefined, qty, membership) || 0) * ends.length * qty;
      const holes = item.holes || [];
      const holeFee = holes.reduce(
        (acc, h) =>
          acc +
          (h.type === 'threaded'
            ? PROFILE_MACHINING_RATES.threaded_hole_count
            : h.type === 'countersunk'
              ? PROFILE_MACHINING_RATES.countersunk_count
              : PROFILE_MACHINING_RATES.through_hole_count),
        0,
      );
      const tapPorts = variantId === '2047' ? 3 : variantId.startsWith('2040') ? 2 : 1;
      const tapEnds = (item.tappingLeft || ends.includes('left') ? tapPorts : 0)
        + (item.tappingRight || ends.includes('right') ? tapPorts : 0);
      const tapFee = tapEnds * PROFILE_MACHINING_RATES.end_tapping;
      const piecePrice = Number((lenM * rate + holeFee + tapFee).toFixed(1));
      total += piecePrice * qty;
    } else if (item.kind === 'marine_board') {
      const thickness = Number(item.thickness) === 18 ? 18 : 12;
      const areaSqm = Math.max(
        MIN_BOARD_CHARGE_AREA_SQM,
        ((Number(item.width) || 0) * (Number(item.height) || 0)) / 1_000_000,
      );
      const sqmRate =
        (MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[thickness] || 155) +
        (coloredBoard ? MARINE_BOARD_COLORED_SURCHARGE_PER_SQM : 0);
      total += roundMarineUnitPrice(areaSqm * sqmRate) * qty;
    } else if (item.kind === 'imported_component' && item.variantId === 'catalog-no3') {
      const no3ScrewPainted = Boolean(item.colorId && item.colorId !== 'natural' && mirrorColorSupportsPaintedScrews(item.colorId, catalog));
      total += (no3ShelfBracketPrice(item, membership).unitPrice + (no3ScrewPainted ? 0.5 : 0)) * qty;
    } else if (item.kind === 'connector') {
      total += connectorUnit * qty;
    } else if (item.kind === 'shelf_support') {
      if (typeof item.accessoryPrice === 'number') {
        total += item.accessoryPrice * qty;
      } else {
        const lenM = Math.max(0, Number(item.length || item.width) || 0) / 1000;
        total += Number((lenM * 8).toFixed(2)) * qty;
      }
    } else if (item.kind === 'foot') {
      total += 10 * qty;
    } else if (item.kind === 'caster') {
      total += 18 * qty;
    }
  }

  const lift =
    config.baseOption === 'foot' ? 50 : config.baseOption === 'caster' ? 80 : 0;
  const frame = lightCustomFrameDimensions(config);
  const frameHeightMm = frame.heightMm - lift;

  // Side and back panels use the compensated frame dimensions.
  total += estimateSidePanelCostCny(config, coloredBoard, coloredAccessory, true, isVipPlus);

  // Cabinet door pricing when enabled (e.g. default on `wardrobe-closet`)
  if (lightHasDoors(config)) {
    const printerLayout = config.kind === 'printer_rack' ? getPrinterRackLayout({ ...config, ...frame }) : null;
    const doorHeightMm = printerLayout
      ? Math.max(300, Math.round(frameHeightMm - printerLayout.yDeck + printerLayout.railHalf))
      : frameHeightMm;
    const leafCountPerBay = (bayIndex: number) => {
      const explicit = config.doorOpeningSides?.[bayIndex];
      if (explicit === 'double') return 2;
      if (explicit === 'left' || explicit === 'right') return 1;
      return config.doorLeafMode === 'single' ? 1 : 2;
    };
    const bayCount = Math.max(1, config.columns);
    const activeBays = Array.from({ length: bayCount }, (_, index) => index).filter(i => lightColumnDoor(config, i));
    const totalLeaves = activeBays.reduce((sum, i) => sum + leafCountPerBay(i), 0);
    const leafWidthMm = Math.max(120, Math.floor(frame.widthMm / bayCount * activeBays.length / totalLeaves) - 4);
    const doorMat = config.doorMaterial || 'aluminum';
    const doorRate =
      doorMat === 'aluminum'
        ? isVipPlus ? VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM[2] : ALUMINUM_PLATE_PRICE_PER_SQM[2]
        : doorMat === 'pegboard'
          ? isVipPlus ? VIP_PLUS_PEGBOARD_PRICE_PER_SQM[2] : PEGBOARD_PRICE_PER_SQM[2]
          : (MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[18] || 200) +
            (coloredBoard ? MARINE_BOARD_COLORED_SURCHARGE_PER_SQM : 0);
    const leafArea = Math.max(MIN_BOARD_CHARGE_AREA_SQM, (leafWidthMm * doorHeightMm) / 1_000_000);
    const hingesPerLeaf = estimateDoorHingeCount(doorHeightMm);
    const leafPrice = Number((leafArea * doorRate + hingesPerLeaf * DOOR_HINGE_UNIT_PRICE).toFixed(1));
    total += leafPrice * totalLeaves;
  }

  return Math.round(total);
}

/**
 * Stores a generated Light-Customization template in localStorage and opens
 * `#/diy-designer?template=<token>&mode=light` (either in a new tab or in-app).
 */
export function openLightCustomInDesigner(
  rawConfig: LightCustomConfig,
  options?: { newTab?: boolean; catalog?: ColorProcessCatalog },
) {
  const config = normalizeLightCustomConfig(rawConfig);
  const payload = buildLightCustomTemplatePayload(config, options?.catalog);
  const token = `${payload.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  // Recycle stale light-custom templates so repeated previews don't fill localStorage.
  for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith(DIY_TEMPLATE_STORAGE_PREFIX)) window.localStorage.removeItem(key);
  }
  window.localStorage.setItem(`${DIY_TEMPLATE_STORAGE_PREFIX}${token}`, JSON.stringify(payload));
  const query = `template=${encodeURIComponent(token)}&mode=light&preset=${encodeURIComponent(config.presetId)}`;
  if (options?.newTab === false) {
    window.location.hash = `/diy-designer?${query}`;
    return;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  const opened = window.open(`${base}#/diy-designer?${query}`, '_blank', 'noopener,noreferrer');
  if (!opened) {
    window.location.hash = `/diy-designer?${query}`;
  }
}


/** One reconstruction path for product handoffs, restored designs and history. */
export function lightCustomConfigFromSummary(
  summaryAny: Record<string, any>,
  source: ParametricTemplatePayload['source'],
  rawUrlPreset?: LegacyLightCustomPresetId | null,
): LightCustomConfig {
  const resolvedPresetId = normalizeLightCustomPresetId(
    summaryAny.drawerSlideModel === FLAT_PUSH_SLIDE_SAMPLE_ID ? 'inset-drawer-sample' : rawUrlPreset ||
      summaryAny.lightPresetId ||
      (source === 'display_rack_3_0'
        ? 'display-rack-3'
        : source === 'calligraphy_cabinet'
          ? 'trofast-cabinet'
          : summaryAny.layout === 'corner'
            ? 'l-display-rack'
            : 'open-rack'),
  );
  const baseDefaults = getLightCustomPreset(resolvedPresetId).defaults;
  return normalizeLightCustomConfig({
    ...baseDefaults,
    presetId: resolvedPresetId,
    kind:
      summaryAny.lightKind ||
      (source === 'display_rack_3_0'
        ? 'display_rack_3_0'
        : source === 'calligraphy_cabinet'
          ? 'calligraphy_cabinet'
          : summaryAny.layout === 'corner'
            ? 'l_corner_rack'
            : baseDefaults.kind),
    widthMm: Number(summaryAny.lengthMm ?? summaryAny.widthMm ?? baseDefaults.widthMm),
    returnSpanMm:
      Number(summaryAny.returnSpanMm || 0) > 0
        ? Number(summaryAny.returnSpanMm)
        : Number(summaryAny.depthMm ?? baseDefaults.returnSpanMm ?? 1400),
    heightMm: Number(summaryAny.heightMm ?? baseDefaults.heightMm),
    depthMm:
      summaryAny.layout === 'corner'
        ? Number(summaryAny.mainDepthMm ?? baseDefaults.depthMm)
        : Number(summaryAny.depthMm ?? summaryAny.widthMm ?? baseDefaults.depthMm),
    columns: Number(summaryAny.mainColumns ?? summaryAny.columns ?? baseDefaults.columns),
    returnColumns: Number(summaryAny.returnColumns ?? baseDefaults.returnColumns ?? 1),
    cornerSide: summaryAny.side === 'left' || summaryAny.cornerSide === 'left' ? 'left' : 'right',
    layers: Number(summaryAny.storageLayers ?? summaryAny.lowerLevels ?? summaryAny.layers ?? baseDefaults.layers),
    printerDrawerOnly: Boolean(Number(summaryAny.printerDrawerOnly)),
    printerPlacement: summaryAny.printerRequestedPlacement === 'wrapped' || summaryAny.printerRequestedPlacement === 'on_top'
      ? summaryAny.printerRequestedPlacement
      : summaryAny.printerPlacement === 'wrapped' || summaryAny.printerPlacement === 'on_top'
        ? summaryAny.printerPlacement : undefined,
    upperLevels: summaryAny.upperLevels !== undefined ? Number(summaryAny.upperLevels) : baseDefaults.upperLevels,
    baseCabinetHeightMm:
      summaryAny.baseCabinetHeightMm !== undefined
        ? Number(summaryAny.baseCabinetHeightMm)
        : baseDefaults.baseCabinetHeightMm,
    frameOption: summaryAny.frameOption || baseDefaults.frameOption,
    edgeOption: summaryAny.edgeOption === 'sealed' ? 'sealed' : 'open',
    baseOption: summaryAny.baseOption || baseDefaults.baseOption,
    openingSide: summaryAny.openingSide || baseDefaults.openingSide,
    profileColorId: String(summaryAny.profileColorId || baseDefaults.profileColorId),
    accessoryColorId: String(summaryAny.accessoryColorId || baseDefaults.accessoryColorId || 'natural'),
    marineBoardColorId: String(summaryAny.marineBoardColorId || baseDefaults.marineBoardColorId || 'wood_natural'),
    shelfOverlayMode: summaryAny.shelfOverlayMode === 'full' ? 'full' : (baseDefaults.shelfOverlayMode || 'inset'),
    sidePanels: {
      left: summaryAny.sidePanelLeft !== undefined ? Boolean(Number(summaryAny.sidePanelLeft)) : Boolean(baseDefaults.sidePanels?.left),
      right: summaryAny.sidePanelRight !== undefined ? Boolean(Number(summaryAny.sidePanelRight)) : Boolean(baseDefaults.sidePanels?.right),
      back: summaryAny.sidePanelBack !== undefined ? Boolean(Number(summaryAny.sidePanelBack)) : Boolean(baseDefaults.sidePanels?.back),
      returnEnd: Boolean(Number(summaryAny.sidePanelReturnEnd)),
    },
    sidePanelType:
      summaryAny.sidePanelType === 'marine' || summaryAny.sidePanelType === 'aluminum' || summaryAny.sidePanelType === 'pegboard'
        ? summaryAny.sidePanelType
        : 'marine',
    sidePanelPegboard: Boolean(Number(summaryAny.sidePanelPegboard)),
    backPanelOverlay:
      summaryAny.backPanelOverlay === 'inset' || summaryAny.backPanelOverlay === 'full'
        ? summaryAny.backPanelOverlay
        : (baseDefaults.backPanelOverlay || 'full'),
    columnOptions: readLightColumns(summaryAny.lightColumns, Number(summaryAny.columns ?? baseDefaults.columns)),
    withDoors: summaryAny.withDoors !== undefined ? Boolean(Number(summaryAny.withDoors)) : Boolean(baseDefaults.withDoors),
    doorLeafMode: summaryAny.doorLeafMode === 'single' || summaryAny.doorLeafMode === 'double'
      ? summaryAny.doorLeafMode : baseDefaults.doorLeafMode,
    doorOverlay:
      summaryAny.doorOverlay === 'full' || summaryAny.doorOverlay === 'half' || summaryAny.doorOverlay === 'inset'
        ? summaryAny.doorOverlay
        : (baseDefaults.doorOverlay || 'full'),
    doorMaterial:
      summaryAny.doorMaterial === 'marine' || summaryAny.doorMaterial === 'pegboard' || summaryAny.doorMaterial === 'aluminum'
        ? summaryAny.doorMaterial
        : (baseDefaults.doorMaterial || 'aluminum'),
    doorOpeningSide: summaryAny.doorOpeningSide === 'right' || summaryAny.doorOpeningSide === 'left'
      ? summaryAny.doorOpeningSide : baseDefaults.doorOpeningSide,
    doorOpeningSides:
      typeof summaryAny.doorOpeningSides === 'string' && summaryAny.doorOpeningSides
        ? summaryAny.doorOpeningSides.split(',').map((side: string) => (side === 'double' || side === 'right' || side === 'left' ? side : undefined) as 'left' | 'right' | 'double')
        : baseDefaults.doorOpeningSides,
    doorColorId: summaryAny.doorColorId ? String(summaryAny.doorColorId) : baseDefaults.doorColorId,
    tvDoorMode: summaryAny.tvDoorMode === 'expose_tv' ? 'expose_tv' : (baseDefaults.tvDoorMode || 'all'),
    bottomDrawerLevels:
      summaryAny.bottomDrawerLevels !== undefined
        ? Number(summaryAny.bottomDrawerLevels)
        : baseDefaults.bottomDrawerLevels,
    tvSize:
      summaryAny.tvSize === '65' || summaryAny.tvSize === '75'
        ? summaryAny.tvSize
        : (baseDefaults.tvSize || '55'),
    tvPlacement:
      summaryAny.tvPlacement === 'wrapped' || summaryAny.tvPlacement === 'on_top'
        ? summaryAny.tvPlacement : baseDefaults.tvPlacement,
    printerModelId:
      typeof summaryAny.printerModelId === 'string' && summaryAny.printerModelId
        ? getPrinterModelSpec(summaryAny.printerModelId).id
        : baseDefaults.printerModelId,
    printerTopAms:
      summaryAny.printerTopAms !== undefined
        ? Boolean(Number(summaryAny.printerTopAms))
        : Boolean(baseDefaults.printerTopAms),
  });
}
