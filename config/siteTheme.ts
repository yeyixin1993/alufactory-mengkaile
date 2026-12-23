/**
 * ============================================================================
 * 全站主打色全局配置 (Global Website Brand Theme Configuration)
 * ============================================================================
 *
 * 萌开了做 17 色定制铝型材，只需修改下方 `ACTIVE_SITE_THEME` 一个变量，全站所有彩色 UI
 * （导航栏、首页、商品选配器、快速报价、购物车、AI 顾问、3D 设计器及子工具栏）将一键同步换色！
 *
 * 可选预设（均对应萌开了真实彩色型材色系）：
 *   - 'pine_green'     松绿（当前默认主打色 #065D47）
 *   - 'cool_green'     冷青绿（#145B4D）
 *   - 'ink_green'      墨青绿（#2B5C3F）
 *   - 'indigo_blue'    黛蓝（#243F5E）
 *   - 'sapphire_blue'  宝石蓝（#0E6BA8）
 *   - 'china_red'      中国红（#A61E2B）
 *   - 'cola_red'       可乐红（#B53828）
 *   - 'qingli_coffee'  青骊咖（#5E4F3A）
 *   - 'mocha'          摩卡咖（#7A523B）
 *   - 'apple_gold'     苹果金 / 琥珀金（#96681D）
 *   - 'purple'         紫色（#782C80）
 *   - 'lilac_pink'     丁香粉（#A84E63）
 *   - 'midnight_black' 暗夜黑（#1F2623）
 *
 * 进阶用法：
 *   1. 若想直接指定任意 16 进制色号，把 `CUSTOM_SITE_THEME_HEX` 改成 `'#RRGGBB'`（不用时保持 `null`）。
 *   2. 销售演示 (Demo) 免改代码快捷预览：在浏览器地址后加 `?theme=china_red`、`?theme=indigo_blue`
 *      或 `?theme=apple_gold`（如 `#/?theme=china_red`），当前标签页即可实时整站换色演示；
 *      访问 `?theme=default` 即可恢复默认主打色。
 */
export const ACTIVE_SITE_THEME: SiteThemePresetId = 'pine_green';

export const CUSTOM_SITE_THEME_HEX: string | null = null;

export type SiteThemePresetId =
  | 'pine_green'
  | 'cool_green'
  | 'ink_green'
  | 'indigo_blue'
  | 'sapphire_blue'
  | 'china_red'
  | 'cola_red'
  | 'qingli_coffee'
  | 'mocha'
  | 'apple_gold'
  | 'purple'
  | 'lilac_pink'
  | 'midnight_black';

export type BrandShadeStop = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
export type BrandHexPalette = Record<BrandShadeStop, string>;

export interface SiteThemePreset {
  id: SiteThemePresetId;
  nameCn: string;
  nameEn: string;
  primaryHex: string;
  deepFooterHex?: string;
}

export const SITE_THEME_PRESETS: Record<SiteThemePresetId, SiteThemePreset> = {
  pine_green: {
    id: 'pine_green',
    nameCn: '松绿',
    nameEn: 'Pine Green',
    primaryHex: '#065D47',
    deepFooterHex: '#0F2922',
  },
  cool_green: {
    id: 'cool_green',
    nameCn: '冷青绿',
    nameEn: 'Cool Cyan Green',
    primaryHex: '#145B4D',
    deepFooterHex: '#0D2924',
  },
  ink_green: {
    id: 'ink_green',
    nameCn: '墨青绿',
    nameEn: 'Ink Green',
    primaryHex: '#2B5C3F',
    deepFooterHex: '#14291D',
  },
  indigo_blue: {
    id: 'indigo_blue',
    nameCn: '黛蓝',
    nameEn: 'Indigo Blue',
    primaryHex: '#243F5E',
    deepFooterHex: '#111E2E',
  },
  sapphire_blue: {
    id: 'sapphire_blue',
    nameCn: '宝石蓝',
    nameEn: 'Gem Blue',
    primaryHex: '#0E6BA8',
    deepFooterHex: '#0B253C',
  },
  china_red: {
    id: 'china_red',
    nameCn: '中国红',
    nameEn: 'China Red',
    primaryHex: '#A61E2B',
    deepFooterHex: '#2E0D12',
  },
  cola_red: {
    id: 'cola_red',
    nameCn: '可乐红',
    nameEn: 'Cola Red',
    primaryHex: '#B53828',
    deepFooterHex: '#30130F',
  },
  qingli_coffee: {
    id: 'qingli_coffee',
    nameCn: '青骊咖',
    nameEn: 'Qingli Coffee',
    primaryHex: '#5E4F3A',
    deepFooterHex: '#241E16',
  },
  mocha: {
    id: 'mocha',
    nameCn: '摩卡咖',
    nameEn: 'Mocha',
    primaryHex: '#7A523B',
    deepFooterHex: '#2A1B13',
  },
  apple_gold: {
    id: 'apple_gold',
    nameCn: '苹果金',
    nameEn: 'Apple Gold',
    primaryHex: '#96681D',
    deepFooterHex: '#2B1E09',
  },
  purple: {
    id: 'purple',
    nameCn: '紫色',
    nameEn: 'Purple',
    primaryHex: '#782C80',
    deepFooterHex: '#27102B',
  },
  lilac_pink: {
    id: 'lilac_pink',
    nameCn: '丁香粉',
    nameEn: 'Lilac Pink',
    primaryHex: '#A84E63',
    deepFooterHex: '#2E151B',
  },
  midnight_black: {
    id: 'midnight_black',
    nameCn: '暗夜黑',
    nameEn: 'Midnight Black',
    primaryHex: '#1F2623',
    deepFooterHex: '#101412',
  },
};

const SHADE_STOPS: BrandShadeStop[] = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const SESSION_DEMO_KEY = 'mengkaile_demo_site_theme';

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [6, 93, 71];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(
  base: [number, number, number],
  target: [number, number, number],
  targetWeight: number,
): [number, number, number] {
  const w = Math.max(0, Math.min(1, targetWeight));
  return [
    Math.round(base[0] * (1 - w) + target[0] * w),
    Math.round(base[1] * (1 - w) + target[1] * w),
    Math.round(base[2] * (1 - w) + target[2] * w),
  ];
}

export function buildBrandPaletteFromHex(primaryHex: string, deepFooterHex?: string): BrandHexPalette {
  const base = parseHexToRgb(primaryHex);
  const white: [number, number, number] = [255, 255, 255];
  const deep: [number, number, number] = deepFooterHex ? parseHexToRgb(deepFooterHex) : mixRgb(base, [8, 12, 11], 0.72);

  return {
    50: rgbToHex(...mixRgb(base, white, 0.93)),
    100: rgbToHex(...mixRgb(base, white, 0.85)),
    200: rgbToHex(...mixRgb(base, white, 0.71)),
    300: rgbToHex(...mixRgb(base, white, 0.53)),
    400: rgbToHex(...mixRgb(base, white, 0.32)),
    500: rgbToHex(...mixRgb(base, white, 0.14)),
    600: rgbToHex(...base),
    700: rgbToHex(...mixRgb(base, deep, 0.24)),
    800: rgbToHex(...mixRgb(base, deep, 0.48)),
    900: rgbToHex(...mixRgb(base, deep, 0.72)),
    950: rgbToHex(...deep),
  };
}

function readThemeQueryParam(): string | null {
  if (typeof window === 'undefined') return null;
  const searchTheme = new URLSearchParams(window.location.search).get('theme');
  if (searchTheme) return searchTheme.trim();
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex >= 0) {
    const hashTheme = new URLSearchParams(hash.slice(qIndex + 1)).get('theme');
    if (hashTheme) return hashTheme.trim();
  }
  return null;
}

export function resolveActiveBrandPalette(): BrandHexPalette {
  let override: string | null = null;
  const urlTheme = readThemeQueryParam();

  if (urlTheme) {
    if (urlTheme === 'default' || urlTheme === 'reset') {
      try {
        window.sessionStorage.removeItem(SESSION_DEMO_KEY);
      } catch {
        /* ignore */
      }
    } else {
      override = urlTheme;
      try {
        window.sessionStorage.setItem(SESSION_DEMO_KEY, urlTheme);
      } catch {
        /* ignore */
      }
    }
  } else if (typeof window !== 'undefined') {
    try {
      override = window.sessionStorage.getItem(SESSION_DEMO_KEY);
    } catch {
      override = null;
    }
  }

  if (override) {
    const presetKey = override.toLowerCase() as SiteThemePresetId;
    if (presetKey in SITE_THEME_PRESETS) {
      const p = SITE_THEME_PRESETS[presetKey];
      return buildBrandPaletteFromHex(p.primaryHex, p.deepFooterHex);
    }
    const hexCandidate = override.startsWith('#') ? override : `#${override}`;
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hexCandidate)) {
      return buildBrandPaletteFromHex(hexCandidate);
    }
  }

  if (CUSTOM_SITE_THEME_HEX && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(CUSTOM_SITE_THEME_HEX.trim())) {
    return buildBrandPaletteFromHex(CUSTOM_SITE_THEME_HEX.trim());
  }

  const preset = SITE_THEME_PRESETS[ACTIVE_SITE_THEME] || SITE_THEME_PRESETS.pine_green;
  return buildBrandPaletteFromHex(preset.primaryHex, preset.deepFooterHex);
}

export function applySiteTheme(): BrandHexPalette {
  const palette = resolveActiveBrandPalette();
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    for (const stop of SHADE_STOPS) {
      const hex = palette[stop];
      const [r, g, b] = parseHexToRgb(hex);
      root.style.setProperty(`--brand-${stop}`, `${r} ${g} ${b}`);
      root.style.setProperty(`--brand-hex-${stop}`, hex);
    }
  }
  return palette;
}
