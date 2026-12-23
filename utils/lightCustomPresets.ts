import {
  MARINE_BOARD_SPEC_PRICE_PER_SQM,
  MIN_BOARD_CHARGE_AREA_SQM,
  roundMarineUnitPrice,
} from '../data/boardPricing';
import {
  getColorProcessCatalog,
  selectProfileSurfaceForLength,
  type ColorProcessCatalog,
  type SurfaceSelection,
} from '../data/profileColorProcesses';
import { PROFILE_MACHINING_RATES } from '../data/profilePricing';
import type { Language, ProfileFinish } from '../types';
import { normalizeMembershipLevel } from './membership';
import {
  buildDisplayRack3Template,
  calculateDisplayRack3Price,
  DISPLAY_RACK_3_BASELINE,
  DISPLAY_RACK_3_LIMITS,
} from './parametricDisplayRack';
import {
  buildCalligraphyCabinetTemplate,
  buildWardrobeTemplate,
  DIY_TEMPLATE_STORAGE_PREFIX,
  getCalligraphyCabinetDimensions,
  getCalligraphyColumnLimit,
  getWardrobeColumnLimit,
  getWardrobeStorageLayerLimit,
  type CalligraphyOpeningSide,
  type ParametricTemplatePayload,
  type WardrobeFrameOption,
} from './parametricFurniture';
import { getProfilePricePerMeter } from './profileMaterialPricing';
import { surfaceSnapshotFields } from './profileSurfaceSnapshot';

export const PROFILE_COLOR_HEX: Record<string, string> = {
  natural: '#edf2f5',
  silver: '#aeb9c4',
  wood_natural: '#c99a63',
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
  | 'rack-3col'
  | 'rack-2col-low'
  | 'rack-3col-open'
  | 'display-rack-3'
  | 'wardrobe-closet'
  | 'trofast-cabinet';

export type LightCustomCategoryFilter =
  | 'storage-rack'
  | 'display-rack'
  | 'wardrobe'
  | 'trofast';

export interface LightCustomConfig {
  presetId: LightCustomPresetId;
  kind: 'wardrobe' | 'display_rack_3_0' | 'calligraphy_cabinet';
  widthMm: number;
  heightMm: number;
  depthMm: number;
  columns: number;
  layers: number;
  upperLevels?: number;
  baseCabinetHeightMm?: number;
  frameOption?: WardrobeFrameOption;
  openingSide?: CalligraphyOpeningSide;
  profileColorId: string;
  marineBoardColorId?: string;
}

export interface LightCustomPresetMeta {
  id: LightCustomPresetId;
  category: LightCustomCategoryFilter;
  badge?: Record<Language, string>;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
  materialTag: Record<Language, string>;
  imageUrl: string;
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

export const LIGHT_CUSTOM_PRESETS: LightCustomPresetMeta[] = [
  {
    id: 'rack-3col',
    category: 'storage-rack',
    badge: { cn: '首页同款', en: 'Hero Pick', jp: '人気モデル' },
    title: { cn: '三列收纳架', en: '3-Bay Storage Rack', jp: '3列収納ラック' },
    subtitle: {
      cn: '松绿框架与桦木海洋板 · 客厅书架与收纳主力款',
      en: 'Pine-green aluminum frame with birch marine-board shelves',
      jp: '松緑アルミフレーム＋バーチマリンボード棚板',
    },
    materialTag: {
      cn: '3030 铝型材 / 18mm 桦木海洋板',
      en: '3030 Aluminum / 18mm Birch Marine Board',
      jp: '3030 アルミ形材 / 18mm バーチマリンボード',
    },
    imageUrl: '/images/homepage/preset-rack-3col.jpg',
    defaults: {
      presetId: 'rack-3col',
      kind: 'wardrobe',
      widthMm: 1800,
      heightMm: 2000,
      depthMm: 400,
      columns: 3,
      layers: 3,
      frameOption: '3030',
      profileColorId: 'green',
      marineBoardColorId: 'wood_natural',
    },
    limits: { widthMin: 600, widthMax: 3150, heightMin: 800, heightMax: 2800, depthMin: 280, depthMax: 700 },
  },
  {
    id: 'rack-2col-low',
    category: 'storage-rack',
    title: { cn: '双列矮架', en: '2-Bay Low Sideboard', jp: '2列ローシェルフ' },
    subtitle: {
      cn: '银白阳极氧化框架 · 窗下矮柜、音响架与餐边收纳',
      en: 'Silver-white anodized frame for low walls, audio gear & dining rooms',
      jp: 'シルバーアルマイト枠・窓下やオーディオ収納に最適',
    },
    materialTag: {
      cn: '3030 铝型材 / 18mm 桦木海洋板',
      en: '3030 Aluminum / 18mm Birch Marine Board',
      jp: '3030 アルミ形材 / 18mm バーチマリンボード',
    },
    imageUrl: '/images/homepage/preset-rack-2col-low.jpg',
    defaults: {
      presetId: 'rack-2col-low',
      kind: 'wardrobe',
      widthMm: 1200,
      heightMm: 1224,
      depthMm: 400,
      columns: 2,
      layers: 2,
      frameOption: '3030',
      profileColorId: 'natural',
      marineBoardColorId: 'wood_natural',
    },
    limits: { widthMin: 500, widthMax: 2600, heightMin: 600, heightMax: 2200, depthMin: 280, depthMax: 650 },
  },
  {
    id: 'rack-3col-open',
    category: 'storage-rack',
    title: { cn: '三列开放架', en: '3-Bay Slim Open Shelf', jp: '3列オープンシェルフ' },
    subtitle: {
      cn: '暗夜黑纤细立柱与桦木层板 · 书房整墙书架轻盈之选',
      en: 'Midnight-black slim frame with birch UV shelves for full-wall libraries',
      jp: 'ミッドナイトブラック細枠＋バーチ棚板の壁面書棚',
    },
    materialTag: {
      cn: '2040+2020 铝型材 / 12mm UV 桦木板',
      en: '2040+2020 Aluminum / 12mm UV Birch Board',
      jp: '2040+2020 アルミ形材 / 12mm UVバーチ板',
    },
    imageUrl: '/images/homepage/preset-rack-3col-open.jpg',
    defaults: {
      presetId: 'rack-3col-open',
      kind: 'wardrobe',
      widthMm: 1800,
      heightMm: 2000,
      depthMm: 400,
      columns: 3,
      layers: 3,
      frameOption: '2040_2020',
      profileColorId: 'black',
      marineBoardColorId: 'wood_natural',
    },
    limits: { widthMin: 600, widthMax: 3150, heightMin: 800, heightMax: 2800, depthMin: 260, depthMax: 650 },
  },
  {
    id: 'display-rack-3',
    category: 'display-rack',
    badge: { cn: '带抽屉地柜', en: 'With Drawers', jp: '引出し付き' },
    title: { cn: '3.0 参数化展示架', en: '3.0 Display & Drawer Rack', jp: '3.0 展示＆引出しラック' },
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
    imageUrl: '/images/homepage/scene-rack.jpg',
    defaults: {
      presetId: 'display-rack-3',
      kind: 'display_rack_3_0',
      widthMm: DISPLAY_RACK_3_BASELINE.widthMm,
      heightMm: DISPLAY_RACK_3_BASELINE.heightMm,
      depthMm: DISPLAY_RACK_3_BASELINE.depthMm,
      columns: 1,
      layers: DISPLAY_RACK_3_BASELINE.lowerLevels,
      upperLevels: DISPLAY_RACK_3_BASELINE.upperLevels,
      baseCabinetHeightMm: DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
      profileColorId: 'green',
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
    id: 'wardrobe-closet',
    category: 'wardrobe',
    title: { cn: '八百库全铝衣柜', en: '800-Ku Modular Wardrobe', jp: '八百庫モジュールワードローブ' },
    subtitle: {
      cn: '零甲醛全铝衣帽间框架，进设计器可一键加配柜门或切 L 型转角',
      en: 'Zero-formaldehyde wardrobe frame; add cabinet doors in 3D designer',
      jp: 'ホルムアルデヒドゼロのアルミ衣類収納・3Dで扉追加可能',
    },
    materialTag: {
      cn: '2047+2020 封边铝材 / 12mm UV 桦木板',
      en: '2047+2020 Sealed Aluminum / 12mm UV Birch',
      jp: '2047+2020 封止形材 / 12mm UVバーチ板',
    },
    imageUrl: '/images/homepage/scene-wardrobe.jpg',
    defaults: {
      presetId: 'wardrobe-closet',
      kind: 'wardrobe',
      widthMm: 1600,
      heightMm: 2200,
      depthMm: 550,
      columns: 2,
      layers: 4,
      frameOption: '2047_2020',
      profileColorId: 'cola_red',
      marineBoardColorId: 'wood_natural',
    },
    limits: { widthMin: 600, widthMax: 3150, heightMin: 1200, heightMax: 2900, depthMin: 400, depthMax: 750 },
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
    imageUrl: '/images/homepage/scene-trofast.jpg',
    defaults: {
      presetId: 'trofast-cabinet',
      kind: 'calligraphy_cabinet',
      widthMm: 980,
      heightMm: 755,
      depthMm: 460,
      columns: 3,
      layers: 5,
      openingSide: 'short',
      profileColorId: 'apple_gold',
      marineBoardColorId: 'wood_natural',
    },
    limits: { widthMin: 340, widthMax: 3150, heightMin: 365, heightMax: 1600, depthMin: 340, depthMax: 460 },
  },
];

export const getLightCustomPreset = (id?: string | null): LightCustomPresetMeta => (
  LIGHT_CUSTOM_PRESETS.find((preset) => preset.id === id) || LIGHT_CUSTOM_PRESETS[0]
);

export function resolveLightCustomSurface(
  colorId: string,
  maxMemberLengthMm: number,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): SurfaceSelection | null {
  return selectProfileSurfaceForLength(colorId, maxMemberLengthMm, undefined, undefined, false, catalog);
}

export function normalizeLightCustomConfig(config: LightCustomConfig): LightCustomConfig {
  const preset = getLightCustomPreset(config.presetId);
  if (config.kind === 'calligraphy_cabinet') {
    const openingSide: CalligraphyOpeningSide = config.openingSide === 'long' ? 'long' : 'short';
    const maxCols = getCalligraphyColumnLimit(openingSide);
    const cols = Math.max(1, Math.min(maxCols, Math.round(config.columns || 3)));
    const layers = Math.max(1, Math.min(11, Math.round(config.layers || 5)));
    const dims = getCalligraphyCabinetDimensions(cols, layers, openingSide);
    return {
      ...config,
      openingSide,
      columns: dims.columns,
      layers: dims.layers,
      widthMm: dims.lengthMm,
      heightMm: dims.heightMm,
      depthMm: dims.depthMm,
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
    const upperLevels = Math.max(0, Math.min(4, Math.round(config.upperLevels ?? 3)));
    const layers = Math.max(3, Math.min(7, Math.round(config.layers || 5)));
    return {
      ...config,
      widthMm,
      heightMm,
      depthMm,
      columns: 1,
      layers,
      upperLevels,
      baseCabinetHeightMm: config.baseCabinetHeightMm || DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
    };
  }
  const frame: WardrobeFrameOption = config.frameOption || '3030';
  const widthMm = Math.max(preset.limits.widthMin, Math.min(preset.limits.widthMax, Math.round(config.widthMm || 1800)));
  const heightMm = Math.max(preset.limits.heightMin, Math.min(preset.limits.heightMax, Math.round(config.heightMm || 2000)));
  const depthMm = Math.max(preset.limits.depthMin, Math.min(preset.limits.depthMax, Math.round(config.depthMm || 400)));
  const maxCols = getWardrobeColumnLimit(widthMm, frame);
  const columns = Math.max(1, Math.min(maxCols, Math.round(config.columns || 3)));
  const maxLayers = getWardrobeStorageLayerLimit(heightMm);
  const layers = Math.max(0, Math.min(maxLayers, Math.round(config.layers ?? 3)));
  return {
    ...config,
    frameOption: frame,
    widthMm,
    heightMm,
    depthMm,
    columns,
    layers,
  };
}

export function buildLightCustomTemplatePayload(
  rawConfig: LightCustomConfig,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): ParametricTemplatePayload {
  const config = normalizeLightCustomConfig(rawConfig);
  const maxMemberLength = Math.max(config.widthMm, config.heightMm, config.depthMm);
  const surface = resolveLightCustomSurface(config.profileColorId, maxMemberLength, catalog);
  const surfacePatch = surface ? surfaceSnapshotFields(surface) : {};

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
        marineBoardColorId: config.marineBoardColorId || 'wood_natural',
        ...surfacePatch,
      },
      catalog,
    );
    payload.summary = {
      ...payload.summary,
      lightPresetId: config.presetId,
    };
    return payload;
  }

  const payload =
    config.kind === 'calligraphy_cabinet'
      ? buildCalligraphyCabinetTemplate(config.columns, config.layers, config.openingSide || 'short')
      : buildWardrobeTemplate(
          config.widthMm,
          config.depthMm,
          config.heightMm,
          config.layers,
          config.columns,
          config.frameOption || '3030',
          config.frameOption === '3030' ? 'foot' : config.frameOption === '2047_2020' ? 'caster' : 'none',
          config.frameOption === '2047_2020' ? 'sealed' : 'open',
        );

  payload.items = payload.items.map((item) => {
    if (item.kind !== 'profile') return item;
    return {
      ...item,
      colorId: config.profileColorId,
      finish: surface?.finish || (config.profileColorId === 'natural' ? 'oxidized' : 'powder'),
      ...surfacePatch,
    };
  });

  payload.summary = {
    ...payload.summary,
    lightPresetId: config.presetId,
    profileColorId: config.profileColorId,
    profileColorNameCn: surface?.colorNames?.cn,
    profileColorNameEn: surface?.colorNames?.en,
    profileColorNameJp: surface?.colorNames?.jp,
    surfaceProcess: surface?.surfaceProcess,
    surfaceProcessName: surface?.surfaceProcessName,
    surfaceCutEnd: surface?.surfaceCutEnd,
    marineBoardColorId: config.marineBoardColorId || 'wood_natural',
  };

  return payload;
}

/**
 * Fast, Three.js-free live price estimator for Homepage preset cards & sliders.
 * Uses the exact real profile tariffs, machining rates, marine-board rates, and bracket bulk tiers.
 */
export function estimateLightCustomPriceCny(
  rawConfig: LightCustomConfig,
  membershipInput?: string | null,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): number {
  const config = normalizeLightCustomConfig(rawConfig);
  const membership = normalizeMembershipLevel(membershipInput);

  if (config.kind === 'display_rack_3_0') {
    return calculateDisplayRack3Price({
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      depthMm: config.depthMm,
      baseCabinetHeightMm: config.baseCabinetHeightMm || DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
      upperLevels: config.upperLevels ?? DISPLAY_RACK_3_BASELINE.upperLevels,
      lowerLevels: config.layers || DISPLAY_RACK_3_BASELINE.lowerLevels,
      profileColorId: config.profileColorId,
      marineBoardColorId: config.marineBoardColorId || 'wood_natural',
    }).totalPriceCny;
  }

  const payload = buildLightCustomTemplatePayload(config, catalog);
  const connectorCount = payload.items.filter((i) => i.kind === 'connector').length;
  const connectorSeries = config.frameOption === '3030' ? '3030' : '2020';
  const connectorUnit =
    connectorSeries === '3030'
      ? connectorCount >= 20
        ? 1.5
        : 2
      : connectorCount >= 20
        ? 0.9
        : 1;

  let total = 0;
  for (const item of payload.items) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    if (item.kind === 'profile') {
      const variantId = item.variantId || '2020';
      const finish: ProfileFinish = item.finish || (item.colorId === 'natural' ? 'oxidized' : 'powder');
      const rate = getProfilePricePerMeter(variantId, finish, membership);
      const lenM = Math.max(0, Number(item.length) || 0) / 1000;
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
      const tapEnds = (item.tappingLeft ? tapPorts : 0) + (item.tappingRight ? tapPorts : 0);
      const tapFee = tapEnds * PROFILE_MACHINING_RATES.end_tapping;
      const piecePrice = Number((lenM * rate + holeFee + tapFee).toFixed(1));
      total += piecePrice * qty;
    } else if (item.kind === 'marine_board') {
      const thickness = Number(item.thickness) === 18 ? 18 : 12;
      const areaSqm = Math.max(
        MIN_BOARD_CHARGE_AREA_SQM,
        ((Number(item.width) || 0) * (Number(item.height) || 0)) / 1_000_000,
      );
      const sqmRate = MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[thickness] || 155;
      total += roundMarineUnitPrice(areaSqm * sqmRate) * qty;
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

  return Math.round(total);
}

/**
 * Stores a generated Light-Customization template in localStorage and opens
 * `#/diy-designer?template=<token>&mode=light` (either in a new tab or in-app).
 */
export function openLightCustomInDesigner(
  config: LightCustomConfig,
  options?: { newTab?: boolean; catalog?: ColorProcessCatalog },
) {
  const payload = buildLightCustomTemplatePayload(config, options?.catalog);
  const token = `${payload.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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
