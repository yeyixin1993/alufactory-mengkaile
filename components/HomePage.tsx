import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Grid3X3,
  Info,
  Layers,
  MessageCircle,
  Package,
  QrCode,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { getColorSwatchPhotoSrc, PROFILE_COLORS, SHIPPING_METHOD_NAMES } from '../constants';
import { getAPillarMillingSpecs } from '../data/aPillarMilling';
import {
  MARINE_BOARD_FULL_SHEET_PRICE,
  MARINE_BOARD_SPEC_PRICE_PER_SQM,
  PEGBOARD_PRICE_PER_SQM,
} from '../data/boardPricing';
import {
  allowedProcessCutEnds,
  anodizedFinishesFor,
  availableProcessColors,
  availableSurfaceColors,
  getColorMaxProfileLengthMm,
  getSurfaceMaxLength,
  selectProfileSurfaceForLength,
  SURFACE_PROCESSES,
  type AnodizedFinish,
  type SurfaceProcess,
} from '../data/profileColorProcesses';
import {
  DANGER_FEE_PER_PIECE,
  DANGER_FEE_THRESHOLD_MM,
  PROFILE_MACHINING_RATES,
} from '../data/profilePricing';
import { TAOBAO_STORE_URL } from '../data/storefrontSections';
import {
  getPrinterChamberOpeningMm,
  getPrinterModelGroup,
  PRINTER_BRANDS,
  PRINTER_MODEL_GROUPS,
  PRINTER_TOP_AMS_HEIGHT_MM,
} from '../data/printerModels';
import type { Language, ProfileFinish, User } from '../types';
import { saveChatDraft } from '../utils/aiChatHandoff';
import { getCurrency } from '../utils/currency';
import {
  buildLightCustomTemplatePayload,
  estimateLightCustomPriceCny,
  fitPrinterRackToModel,
  getLightCustomPreset,
  LIGHT_CUSTOM_PRESETS,
  lightCustomReturnEndCuts,
  lightCustomMarineThickness,
  naturalWardrobeLayers,
  normalizeLightCustomConfig,
  openLightCustomInDesigner,
  PROFILE_COLOR_HEX,
  resolveLightCustomPanelThickness,
  type LightCustomCategoryFilter,
  type LightCustomConfig,
  type LightCustomPresetId,
} from '../utils/lightCustomPresets';
import {
  DESIGNER_SHIPPING_PROVINCES,
  estimateDesignerShipping,
  type DesignerShippingPart,
} from '../utils/designerLandedEstimate';
import { normalizeMembershipLevel } from '../utils/membership';
import { getProfilePricePerMeter, roundProfilePrice } from '../utils/profileMaterialPricing';
import { DraftNumberInput } from './DraftNumberInput';
import HomeRackPreview3D from './HomeRackPreview3D';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { useProfileMaterialPricing } from './useProfileMaterialPricing';

export interface HomeSectionLink {
  id: string;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
}

export const HOME_CATEGORY_SECTIONS: HomeSectionLink[] = [
  {
    id: 'home-furniture',
    title: { cn: '全铝模块化家具', en: 'Modular Furniture', jp: 'アルミモジュール家具' },
    subtitle: {
      cn: '收纳架 · 3.0展示架 · 八百库衣柜 · 舒法特柜',
      en: 'Storage racks, 3.0 display rack, wardrobes & TROFAST',
      jp: '収納ラック・3.0展示棚・八百庫・トロファスト棚',
    },
  },
  {
    id: 'home-trial',
    title: { cn: '在线调尺寸算价', en: 'Live Size & Price Trial', jp: '寸法・リアルタイム見積' },
    subtitle: {
      cn: '175cm 人形比例对照 · 调架子或切单根型材',
      en: '175cm scale preview · price a shelf or single profile',
      jp: '175cmスケール比較・棚や形材1本を即座に試算',
    },
  },
  {
    id: 'home-profiles',
    title: { cn: '定制铝型材专区', en: 'Custom Aluminum Profiles', jp: 'カスタムアルミ形材' },
    subtitle: {
      cn: '1515–4080 毫米级精切 · 可视化打孔攻丝 · A柱铣型',
      en: '1515–4080 precision cut, ABCD drilling, tapping & A-pillar',
      jp: '1515–4080 ミリ単位カット・穴あけタップ・A柱加工',
    },
  },
  {
    id: 'home-boards',
    title: { cn: '洞洞板与定制板材', en: 'Pegboards & Custom Panels', jp: 'ペグボード＆特注ボード' },
    subtitle: {
      cn: '铝/镀锌/海洋板洞洞板 · 在线CAD图纸 · 桦木海洋板',
      en: 'Metal & birch pegboards, online CAD & Russian marine board',
      jp: '金属・バーチ有孔ボード、オンラインCAD、マリンボード',
    },
  },
  {
    id: 'home-colors',
    title: { cn: '17色表面工艺与色样', en: '17 Colors & Physical Swatches', jp: '17色表面処理＆実物サンプル' },
    subtitle: {
      cn: '喷砂阳极氧化 · 高定水性漆 · 喷涂砂纹 · 实物色板寄样',
      en: 'Sandblasted anodizing, water-based paint & sample kits',
      jp: 'アルマイト・水性塗装・砂目塗装・実物色見本',
    },
  },
  {
    id: 'home-hardware',
    title: { cn: '五金配件与定制相框', en: 'Hardware & Custom Frames', jp: '専用金具＆カスタム額縁' },
    subtitle: {
      cn: '彩色连接角码 · 紧固件批量价 · 洞洞板挂件 · 装裱相框',
      en: 'Color brackets, bulk fasteners, pegboard hooks & art frames',
      jp: 'カラーブラケット・ねじ割引・フック・アートフレーム',
    },
  },
];

export function scrollToHomeSection(
  sectionId: string,
  currentPathname: string,
  navigate: ReturnType<typeof useNavigate>,
) {
  if (currentPathname === '/') {
    if (sectionId === 'home-top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
  }
  navigate(sectionId === 'home-top' ? '/' : `/?section=${encodeURIComponent(sectionId)}`);
}

const tapThreadForModel = (variantId: string) => {
  if (variantId.startsWith('1515')) return 'M4';
  if (variantId.startsWith('30') || variantId.startsWith('40')) return 'M8';
  return 'M6';
};

const QUICK_CUT_MODELS = ['1515', '2020', '2040', '3030', '4040'] as const;
const FEATURED_COLOR_IDS = ['green', 'red', 'sky_blue', 'pink', 'apple_gold', 'indigo_blue', 'natural', 'black'] as const;

// 已交付案例区块开关：拿到真实实拍图后，把这里改成 true 即可在首页显示。
const SHOW_DELIVERED_CASES = false;

const HomePage: React.FC<{ language: Language; user?: User | null }> = ({ language, user }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  useProfileMaterialPricing();
  const { catalog: processCatalog } = useColorProcessCatalog();
  const membership = normalizeMembershipLevel(user?.membershipLevel);
  const currency = getCurrency(language);
  const L = (cn: string, en: string, jp: string) => (language === 'cn' ? cn : language === 'jp' ? jp : en);

  // Smooth scroll when arriving at `/?section=<id>` from any page or navbar item
  useEffect(() => {
    const targetSection = searchParams.get('section');
    if (!targetSection) return;
    const timer = window.setTimeout(() => {
      if (targetSection === 'home-top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        document.getElementById(targetSection)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      navigate('/', { replace: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [searchParams, navigate]);

  const jumpTo = (sectionId: string) => scrollToHomeSection(sectionId, location.pathname, navigate);

  // --- Section 2A: Preset Furniture Gallery State (`先选款，再调尺寸。`) ---
  const [presetCategory, setPresetCategory] = useState<'all' | LightCustomCategoryFilter>('all');
  const filteredPresets = useMemo(
    () => LIGHT_CUSTOM_PRESETS.filter(p => p.imageUrl && (presetCategory === 'all' || p.category === presetCategory)),
    [presetCategory],
  );

  // --- Section 2B: Live Dimension & Price Trial Calculator State ---
  const [trialTab, setTrialTab] = useState<'rack' | 'profile'>('rack');
  const [mobileTrialExpanded, setMobileTrialExpanded] = useState(true);
  const [trialProvince, setTrialProvince] = useState<string>('上海');

  // Rack calculator state (synced to `LightCustomConfig`)
  const [trialRackConfig, setTrialRackConfig] = useState<LightCustomConfig>(
    () => getLightCustomPreset('open-rack').defaults,
  );
  const activeRackPreset = getLightCustomPreset(trialRackConfig.presetId);
  const normalizedRack = useMemo(() => normalizeLightCustomConfig(trialRackConfig), [trialRackConfig]);
  const startRackTrial = (defaults: LightCustomConfig) =>
    setTrialRackConfig(defaults.kind === 'printer_rack' ? fitPrinterRackToModel(defaults) : defaults);
  const rackPriceCny = useMemo(
    () => estimateLightCustomPriceCny(normalizedRack, membership, processCatalog),
    [normalizedRack, membership, processCatalog],
  );
  const rackShipping = useMemo(() => {
    if (!trialProvince) return null;
    try {
      const payload = buildLightCustomTemplatePayload(normalizedRack, processCatalog);
      const weightItems: DesignerShippingPart[] = [...(payload.items as DesignerShippingPart[])];
      if (normalizedRack.kind !== 'mirror') {
        const panelThickness = resolveLightCustomPanelThickness(normalizedRack);
        const panelKind = panelThickness === 2 ? 'plate' : 'marine_board';
        if (normalizedRack.sidePanels?.left) {
          weightItems.push({ kind: panelKind, width: normalizedRack.depthMm, height: normalizedRack.heightMm, thickness: panelThickness, quantity: 1 });
        }
        if (normalizedRack.sidePanels?.right) {
          weightItems.push({ kind: panelKind, width: normalizedRack.depthMm, height: normalizedRack.heightMm, thickness: panelThickness, quantity: 1 });
        }
        if (normalizedRack.sidePanels?.back && normalizedRack.kind !== 'display_rack_3_0') {
          weightItems.push({ kind: panelKind, width: normalizedRack.widthMm, height: normalizedRack.heightMm, thickness: panelThickness, quantity: 1 });
        }
        for (const { width, height } of lightCustomReturnEndCuts(normalizedRack)) {
          weightItems.push({ kind: panelKind, width, height, thickness: panelThickness, quantity: 1 });
        }
        if (normalizedRack.withDoors && normalizedRack.doorMaterial === 'marine' && (normalizedRack.kind === 'wardrobe' || normalizedRack.kind === 'printer_rack' || normalizedRack.kind === 'calligraphy_cabinet' || normalizedRack.kind === 'tv_stand')) {
          weightItems.push({
            kind: 'marine_board',
            width: normalizedRack.widthMm,
            height: normalizedRack.heightMm,
            thickness: lightCustomMarineThickness(normalizedRack),
            quantity: 1,
          });
        }
      }
      return estimateDesignerShipping(weightItems, rackPriceCny, trialProvince, user);
    } catch {
      return null;
    }
  }, [normalizedRack, processCatalog, rackPriceCny, trialProvince, user]);
  const rackLandedTotalCny = useMemo(
    () => Number((rackPriceCny + (rackShipping?.fee ?? 0)).toFixed(1)),
    [rackPriceCny, rackShipping?.fee],
  );
  const rackColorName =
    PROFILE_COLORS.find((c) => c.id === normalizedRack.profileColorId)?.name[language] ||
    processCatalog.colors.find((c) => c.id === normalizedRack.profileColorId)?.name[language] ||
    normalizedRack.profileColorId;
  const rackFrameHex = PROFILE_COLOR_HEX[normalizedRack.profileColorId] || '#5a7d4c';
  const rackMaxBarLengthMm = Math.max(normalizedRack.widthMm, normalizedRack.heightMm, normalizedRack.depthMm);
  const rackSelectedColorMaxMm = getColorMaxProfileLengthMm(normalizedRack.profileColorId, false, processCatalog);
  const rackColorExceedsLimit = rackMaxBarLengthMm > rackSelectedColorMaxMm;

  // Profile cutter state (shared between Section 2B `切一根型材` and Section 3 `32-BC` floating strip)
  const allConfirmedColors = useMemo(() => availableSurfaceColors(processCatalog), [processCatalog]);
  const [cutModel, setCutModel] = useState<string>('2020');
  const [cutColorId, setCutColorId] = useState<string>('green');
  const [cutLengthMm, setCutLengthMm] = useState<number>(800);
  const [cutTapBoth, setCutTapBoth] = useState<boolean>(true);
  const [cutQty, setCutQty] = useState<number>(1);

  const cutSurface = useMemo(
    () => selectProfileSurfaceForLength(cutColorId, cutLengthMm, undefined, undefined, false, processCatalog),
    [cutColorId, cutLengthMm, processCatalog],
  );
  const cutMaxLength = useMemo(
    () => getColorMaxProfileLengthMm(cutColorId, false, processCatalog),
    [cutColorId, processCatalog],
  );
  const effectiveCutLength = Math.max(50, Math.min(cutMaxLength, Math.round(cutLengthMm || 800)));
  const cutFinish: ProfileFinish = cutSurface?.finish || (cutColorId === 'natural' ? 'oxidized' : 'powder');
  const cutColorName =
    cutSurface?.colorNames?.[language] ||
    PROFILE_COLORS.find((c) => c.id === cutColorId)?.name[language] ||
    cutColorId;
  const cutSwatchSrc = getColorSwatchPhotoSrc(cutColorId, cutSurface?.anodizedFinish);

  const cutBarPrice = useMemo(() => {
    const rate = getProfilePricePerMeter(cutModel, cutFinish, membership);
    const material = (effectiveCutLength / 1000) * rate;
    const portsPerEnd = cutModel.startsWith('2040') ? 2 : 1;
    const tapFee = cutTapBoth ? portsPerEnd * 2 * PROFILE_MACHINING_RATES.end_tapping : 0;
    const dangerFee =
      membership !== 'vip_plus' && effectiveCutLength > 20 && effectiveCutLength <= DANGER_FEE_THRESHOLD_MM
        ? DANGER_FEE_PER_PIECE
        : 0;
    return roundProfilePrice(material + tapFee + dangerFee);
  }, [cutModel, cutFinish, membership, effectiveCutLength, cutTapBoth]);

  const effectiveCutQty = Math.max(1, Math.min(999, Math.round(cutQty || 1)));
  const cutGoodsTotalCny = useMemo(
    () => Number((cutBarPrice * effectiveCutQty).toFixed(1)),
    [cutBarPrice, effectiveCutQty],
  );
  const cutShipping = useMemo(() => {
    if (!trialProvince) return null;
    return estimateDesignerShipping(
      [{ kind: 'profile', variantId: cutModel, length: effectiveCutLength, quantity: effectiveCutQty }],
      cutGoodsTotalCny,
      trialProvince,
      user,
    );
  }, [cutModel, effectiveCutLength, effectiveCutQty, cutGoodsTotalCny, trialProvince, user]);
  const cutLandedTotalCny = useMemo(
    () => Number((cutGoodsTotalCny + (cutShipping?.fee ?? 0)).toFixed(1)),
    [cutGoodsTotalCny, cutShipping?.fee],
  );

  const goConfigureProfile = () => {
    const params = new URLSearchParams({
      model: cutModel,
      color: cutColorId,
      length: String(effectiveCutLength),
      tap: cutTapBoth ? 'both' : 'none',
      qty: String(effectiveCutQty),
    });
    navigate(`/product/p2?${params.toString()}`);
  };

  // --- AI Quick Handoff Input ---
  const [aiDraftInput, setAiDraftInput] = useState('');
  const [aiSending, setAiSending] = useState(false);
  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aiDraftInput.trim();
    if (!trimmed) {
      navigate('/ai-chat');
      return;
    }
    setAiSending(true);
    try {
      const id = crypto.randomUUID();
      await saveChatDraft(id, {
        text: trimmed,
        attachments: [],
        newConversation: true,
        owner: user?.id || 'guest',
        created: Date.now(),
      });
      setAiDraftInput('');
      navigate(`/ai-chat?draft=${encodeURIComponent(id)}`);
    } catch {
      navigate('/ai-chat');
    } finally {
      setAiSending(false);
    }
  };

  // --- Live Category Starting Rates ---
  const rate1515 = getProfilePricePerMeter('1515', 'oxidized', membership);
  const rate2020 = getProfilePricePerMeter('2020', 'oxidized', membership);
  const rate2040 = getProfilePricePerMeter('2040', 'oxidized', membership);
  const aPillarMinFee = useMemo(
    () => Math.min(...getAPillarMillingSpecs('2040').map((s) => s.feePerMeter)),
    [],
  );

  // --- Section 5: 17-Color Surface Craftsmanship & Swatch State ---
  const [sampleProcess, setSampleProcess] = useState<SurfaceProcess>('anodized');
  const processColors = useMemo(
    () => availableProcessColors(sampleProcess, processCatalog),
    [sampleProcess, processCatalog],
  );
  const [sampleColorId, setSampleColorId] = useState<string>('green');
  const [sampleAnodizedFinish, setSampleAnodizedFinish] = useState<AnodizedFinish>('matte');

  useEffect(() => {
    if (!processColors.some((c) => c.id === sampleColorId) && processColors.length > 0) {
      const next = processColors.find((c) => c.id === 'green') || processColors[0];
      setSampleColorId(next.id);
    }
  }, [processColors, sampleColorId]);

  const sampleFinishes = useMemo(
    () => (sampleProcess === 'anodized' ? anodizedFinishesFor(sampleColorId, processCatalog) : []),
    [sampleProcess, sampleColorId, processCatalog],
  );
  useEffect(() => {
    if (sampleFinishes.length && !sampleFinishes.includes(sampleAnodizedFinish)) {
      setSampleAnodizedFinish(sampleFinishes[0]);
    }
  }, [sampleFinishes, sampleAnodizedFinish]);

  const activeSampleColor =
    processColors.find((c) => c.id === sampleColorId) || processColors[0] || allConfirmedColors[0];
  const samplePhotoSrc =
    getColorSwatchPhotoSrc(
      activeSampleColor?.id || 'green',
      sampleProcess === 'anodized' ? sampleAnodizedFinish : undefined,
    ) || '/images/profile-color-overview.jpg';
  const sampleCutEnds = activeSampleColor
    ? allowedProcessCutEnds(sampleProcess, activeSampleColor.id, false, processCatalog)
    : ['natural'];
  const sampleMaxLength = activeSampleColor
    ? getSurfaceMaxLength({ colorId: activeSampleColor.id, surfaceProcess: sampleProcess }, processCatalog)
    : 3150;

  // --- Footer WeChat QR Modal ---
  const [showWeChatModal, setShowWeChatModal] = useState(false);

  return (
    <div id="product-catalog" className="bg-[#F5F4EF] text-[#14211D]">
      {/* =====================================================================
          SCREEN 1: TOP HERO — 模块化全铝家具大概念 (32-A)
      ===================================================================== */}
      <section id="home-top" className="relative overflow-hidden bg-[#EAE4D8] border-b border-[#DED9CD]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 py-10 sm:py-14 lg:grid-cols-12 lg:gap-10 lg:py-16">
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2.5 text-xs font-black tracking-wider text-brand-600">
                <span className="h-0.5 w-6 bg-brand-600" />
                <span>
                  {L(
                    '萌开了家居  /  全铝模块化家具',
                    'MENGKAILE  /  ALL-ALUMINUM MODULAR FURNITURE',
                    '萌开了家居  /  オールアルミ・モジュール家具',
                  )}
                </span>
              </div>

              <h1 className="text-4xl font-black leading-[1.14] tracking-tight text-[#14211D] sm:text-5xl xl:text-[3.4rem]">
                <span className="block">{L('任意空间，', 'Any space,', 'あらゆる空間に、')}</span>
                <span className="mt-1 block text-brand-600">
                  {L('毫米级定制收纳。', 'storage to the millimeter.', 'ミリ単位の収納を。')}
                </span>
              </h1>

              <p className="max-w-md text-base font-medium leading-relaxed text-[#4E5B55] sm:text-lg">
                {L(
                  '从一面墙开始，按你的空间定制到 1 毫米。零甲醛全铝骨架搭配俄罗斯桦木海洋板，实时算价、直发车间。',
                  'Start from a single wall and customize every shelf to 1 mm. Zero-formaldehyde aluminum frames with Russian birch marine boards, priced live from our factory.',
                  '壁一面の収納から1mm単位でオーダーメイド。ホルムアルデヒドゼロのアルミ骨格とロシアンバーチ板を工場直販価格で。',
                )}
              </p>

              {/* 4 Pill CTAs (32-A) */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => jumpTo('home-furniture')}
                  className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-brand-600/20 transition hover:-translate-y-0.5 hover:bg-brand-700"
                >
                  <span>{L('按空间选款', 'Pick a Style', 'スタイルを選ぶ')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  to="/diy-designer"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D3C8] bg-white/95 px-5 py-3.5 text-sm font-black text-[#14211D] shadow-sm transition hover:-translate-y-0.5 hover:border-brand-600 hover:text-brand-600"
                >
                  <span>{L('3D 自由搭建', '3D Designer', '3D自由設計')}</span>
                </Link>
                <Link
                  to="/catalog"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D3C8] bg-white/95 px-5 py-3.5 text-sm font-black text-[#14211D] shadow-sm transition hover:-translate-y-0.5 hover:border-brand-600 hover:text-brand-600"
                >
                  <span>{L('价格图册', '2026 Catalog', '価格カタログ')}</span>
                </Link>
                <Link
                  to="/ai-chat"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D3C8] bg-white/95 px-5 py-3.5 text-sm font-black text-[#14211D] shadow-sm transition hover:-translate-y-0.5 hover:border-brand-600 hover:text-brand-600"
                >
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  <span>{L('问 AI', 'Ask AI', 'AIに相談')}</span>
                </Link>
              </div>

              {/* Direct Category Jump Bar */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs font-bold text-[#4E5B55]">
                <span className="inline-flex items-center gap-1 text-brand-600">
                  <Zap className="h-3.5 w-3.5" />
                  {L('只需要型材或板材？', 'Need raw profiles or panels?', '形材や板材のみお探しですか？')}
                </span>
                <button
                  type="button"
                  onClick={() => jumpTo('home-profiles')}
                  className="underline decoration-brand-600/40 underline-offset-4 transition hover:text-brand-600"
                >
                  {L('铝型材专区 ↓', 'Aluminum Profiles ↓', 'アルミ形材 ↓')}
                </button>
                <span className="text-[#B8B4A8]">·</span>
                <button
                  type="button"
                  onClick={() => jumpTo('home-boards')}
                  className="underline decoration-brand-600/40 underline-offset-4 transition hover:text-brand-600"
                >
                  {L('洞洞板与海洋板 ↓', 'Pegboards & Panels ↓', '有孔ボード・板材 ↓')}
                </button>
                <span className="text-[#B8B4A8]">·</span>
                <Link to="/quick-quote" className="inline-flex items-center gap-0.5 font-black text-[#14211D] hover:text-brand-600">
                  {L('快速报价', 'Quick Quote', 'クイック見積')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Room Scene Visual */}
            <div className="lg:col-span-7">
              <div className="group relative overflow-hidden rounded-[2rem] border border-white/60 bg-[#DFD8CA] shadow-2xl shadow-[#2C2820]/10">
                <img
                  src="/images/homepage/hero-room-rack.jpg"
                  alt={L('三列收纳架 · 松绿与桦木海洋板', '3-Bay Storage Rack in Pine Green & Birch', '3列収納ラック・松緑とバーチ')}
                  className="h-[300px] w-full object-cover object-center transition duration-700 group-hover:scale-[1.02] sm:h-[420px] lg:h-[470px]"
                />
                <button
                  type="button"
                  onClick={() => openLightCustomInDesigner(getLightCustomPreset('open-rack').defaults, { catalog: processCatalog })}
                  className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2.5 text-xs font-black text-[#14211D] shadow-xl backdrop-blur transition hover:bg-brand-600 hover:text-white sm:bottom-6 sm:right-6 sm:text-sm"
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-[#5a7d4c]" />
                  <span>{L('开放架 · 松绿与桦木（点此轻定制）', 'Open Rack · Pine Green & Birch (Customize)', 'オープン収納ラック・松緑＆バーチ（カスタム）')}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SCREEN 2A: 先选款，再调尺寸 + 从房间里找灵感 (33-P2 + 32-A)
      ===================================================================== */}
      <section id="home-furniture" className="scroll-mt-20 bg-white py-14 sm:py-20 border-b border-[#E6E8E2]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Room Scene Quick Strip (`从房间里找灵感`) */}
          <div className="mb-12">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#14211D] sm:text-3xl">
                  {L('从房间里找灵感', 'Inspiration by Room', '空間から選ぶ')}
                </h2>
                <p className="mt-1 text-sm font-medium text-[#5C6A64]">
                  {L(
                    '客厅整墙书架、零甲醛全铝衣柜、儿童玩具柜与书桌洞洞板墙，皆可按毫米定制。',
                    'Living-room bookshelves, wardrobes, kids’ organizers and pegboard walls built to fit.',
                    'リビング書棚、ワードローブ、キッズ収納、有孔ボード壁まで1mm単位で対応。',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => jumpTo('home-trial')}
                className="inline-flex items-center gap-1.5 text-sm font-black text-brand-600 hover:underline"
              >
                <span>{L('直接输入尺寸算价', 'Try your dimensions live', '寸法を入力して試算')}</span>
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
              {[
                {
                  title: L('客厅开放架', 'Living Room Open Rack', 'リビングオープン棚'),
                  sub: L('列数层数与配色自由调', 'Custom bays, tiers & colors', '列数・段数・色を自由調整'),
                  img: '/images/homepage/scene-rack.jpg',
                  onClick: () => openLightCustomInDesigner(getLightCustomPreset('open-rack').defaults, { catalog: processCatalog }),
                },
                {
                  title: L('八百库全铝衣柜', '800-Ku Wardrobe', '八百庫ワードローブ'),
                  sub: L('直排或 L 型转角可选', 'Straight or L-corner', '直列・L字コーナー'),
                  img: '/images/homepage/scene-wardrobe.jpg',
                  onClick: () => navigate('/product/p8'),
                },
                {
                  title: L('舒法特收纳柜', 'TROFAST Cabinet', 'トロファスト収納'),
                  sub: L('按空间排层数与列数', 'Auto-fit bins & rows', 'ボックス数自動配置'),
                  img: '/images/homepage/scene-trofast.jpg',
                  onClick: () => openLightCustomInDesigner(getLightCustomPreset('trofast-cabinet').defaults, { catalog: processCatalog }),
                },
                {
                  title: L('全铝洞洞板收纳墙', 'Pegboard Wall', 'ペグボード壁面収納'),
                  sub: L('宜家孔 / 圆孔 + 挂件', 'IKEA / round slots', 'IKEA穴・丸穴＋金具'),
                  img: '/images/homepage/scene-pegboard-wall.jpg',
                  onClick: () => jumpTo('home-boards'),
                },
                {
                  title: L('移动边几与成品', 'Side Tables & Ready Goods', 'サイドテーブル・完成品'),
                  sub: L('设备树底座 / 推车现货', 'Device tree & carts', '完成品・淘宝直販'),
                  img: '/images/homepage/scene-side-table.jpg',
                  onClick: () => navigate('/section/finished-furniture'),
                },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.onClick}
                  className="group relative overflow-hidden rounded-2xl border border-[#E6E8E2] bg-[#F5F4EF] text-left shadow-sm transition hover:-translate-y-1 hover:shadow-md last:col-span-2 sm:last:col-span-1"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <img
                      src={card.img}
                      alt={card.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-sm font-black text-[#14211D]">{card.title}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-brand-600 opacity-70 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-[#63706A]">{card.sub}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Preset Selector (`先选款，再调尺寸。` — 33-P2) */}
          <div className="rounded-[2rem] border border-[#E4E7E0] bg-[#FAFBF8] p-5 sm:p-8 lg:p-10">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <div className="text-xs font-black uppercase tracking-widest text-brand-600">
                  {L('3D 轻定制选款', 'LIGHT CUSTOMIZATION PRESETS', '3Dライトカスタム')}
                </div>
                <h3 className="mt-1 text-2xl font-black tracking-tight text-[#14211D] sm:text-3xl">
                  {L('先选款，再调尺寸。', 'Pick a base model, then dial in your size.', 'ベースモデルを選んで、寸法と色を調整。')}
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5C6A64]">
                  {L(
                    '选个接近你想法的架子，点「调尺寸与配色」直接进入 175cm 人形比例 3D 轻定制；需要单独改孔位也能一键切到专业编辑。',
                    'Open any preset in our 3D Light Customizer with a 175cm human scale guide, or unlock Pro Editing for hole-by-hole control.',
                    '175cm人物スケール付きの3Dライトカスタムで幅・高さ・色を簡単調整。プロ編集モードへの切替も可能です。',
                  )}
                </p>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: L('全部主力款', 'All Models', 'すべて') },
                    { id: 'storage-rack', label: L('开放架', 'Open Rack', 'オープンラック') },
                    { id: 'cart', label: L('移动推车', 'Rolling Cart', '移動ワゴン') },
                    { id: 'wardrobe', label: L('全铝衣柜', 'Wardrobe', 'ワードローブ') },
                    { id: 'l-corner', label: L('L型开放架', 'L-Corner Rack', 'L字ラック') },
                    { id: 'printer', label: L('3D打印机架', '3D Printer Stand', '3Dプリンター架台') },
                    { id: 'display-rack', label: L('斜板展示架', 'Tilted Display Rack', '斜板展示ラック') },
                    { id: 'tv-stand', label: L('电视柜', 'TV Stand', 'テレビスタンド') },
                    { id: 'trofast', label: L('舒法特柜', 'TROFAST', 'トロファスト') },
                    { id: 'mirror', label: L('镜子', 'Mirror', 'ミラー') },
                  ] as const
                ).map((tab) => {
                  const active = presetCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPresetCategory(tab.id)}
                      className={`rounded-full px-4 py-2 text-xs font-black transition ${
                        active
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'border border-[#DCE0D8] bg-white text-[#4A5852] hover:border-brand-600 hover:text-brand-600'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Preset Cards Grid */}
            <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredPresets.map((preset) => {
                const refPrice = estimateLightCustomPriceCny(preset.defaults, membership, processCatalog);
                const presetColorName =
                  PROFILE_COLORS.find((c) => c.id === preset.defaults.profileColorId)?.name[language] ||
                  processCatalog.colors.find((c) => c.id === preset.defaults.profileColorId)?.name[language] ||
                  preset.defaults.profileColorId;
                const dotHex = PROFILE_COLOR_HEX[preset.defaults.profileColorId] || '#5a7d4c';

                return (
                  <div
                    key={preset.id}
                    className="group flex flex-col overflow-hidden rounded-[1.75rem] border border-[#E3E6DF] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="relative aspect-[16/13] w-full overflow-hidden bg-[#EFECE4]">
                      <img
                        src={preset.imageUrl}
                        alt={preset.title[language]}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                      {preset.badge && (
                        <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-[11px] font-black text-brand-600 shadow-sm backdrop-blur-sm">
                          {preset.badge[language]}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-5 sm:p-6">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-lg font-black text-[#14211D]">{preset.title[language]}</h4>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C6A64]">
                          <span
                            className="h-3 w-3 rounded-full border border-black/10"
                            style={{ backgroundColor: dotHex }}
                          />
                          {presetColorName}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-bold text-[#6C7A74]">
                        {preset.kind === 'mirror'
                          ? <>镜子尺寸&nbsp; {preset.defaults.widthMm} × {preset.defaults.heightMm} mm</>
                          : <>{L('宽 × 高 × 深', 'W × H × D', '幅 × 高 × 奥行')} &nbsp;
                        {preset.defaults.widthMm} × {preset.defaults.heightMm} × {preset.defaults.depthMm} mm</>}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-xs font-medium text-[#5C6A64]">
                        {preset.subtitle[language]}
                      </p>

                      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                        <div>
                          <span className="text-2xl font-black text-[#14211D]">
                            {currency}
                            {refPrice.toLocaleString()}
                          </span>
                          <span className="ml-1 text-[11px] font-bold text-[#7B8781]">
                            / {L('参考价', 'est.', '参考価格')}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {preset.kind !== 'mirror' && (
                            <button
                              type="button"
                              onClick={() => {
                                startRackTrial(preset.defaults);
                                setTrialTab('rack');
                                setMobileTrialExpanded(true);
                                jumpTo('home-trial');
                              }}
                              className="rounded-full border border-[#DCE0D8] px-3 py-2 text-xs font-bold text-[#4A5852] transition hover:border-brand-600 hover:text-brand-600"
                              title={L('在下方快速试算', 'Quick trial below', '下で簡易試算')}
                            >
                              {L('试算', 'Trial', '試算')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openLightCustomInDesigner(preset.defaults, { catalog: processCatalog })}
                            className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-brand-600/15 transition hover:bg-brand-700"
                          >
                            <span>{L('调尺寸与配色', 'Customize 3D', '寸法と色を調整')}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Secondary links for L-corner wardrobe & classic 2D configurators */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E8E2] pt-5 text-xs font-bold text-[#5C6A64]">
              <span>
                {L(
                  '需要 L 型转角衣帽间或详细工程参数表？也可打开经典参数化配置器：',
                  'Need an L-shaped corner wardrobe or detailed engineering specs?',
                  'L字型コーナー収納や詳細な構造仕様表はこちら：',
                )}
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <Link to="/product/p8?layout=corner" className="font-black text-brand-600 hover:underline">
                  {L('L 型转角八百库配置器 →', 'L-Corner Wardrobe →', 'L字型ワードローブ →')}
                </Link>
                <Link to="/product/p9" className="font-black text-brand-600 hover:underline">
                  {L('斜板展示架工程配置页 →', 'Tilted Display Rack Full Specs →', '斜板展示ラック詳細設定 →')}
                </Link>
                <Link to="/product/p7" className="font-black text-brand-600 hover:underline">
                  {L('舒法特柜上限反推工具 →', 'TROFAST Space-Cap Calculator →', 'トロファスト寸法逆算 →')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SCREEN 2B: 在线尺寸实时算价 — [调一个架子 | 切一根型材] (32-C-rack & 32-C)
      ===================================================================== */}
      <section id="home-trial" className="scroll-mt-20 bg-[#EEF1EC] py-14 sm:py-20 border-b border-[#DFE4DC]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Editorial Action Column */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2.5 text-xs font-black tracking-wider text-brand-600">
                <span className="h-0.5 w-6 bg-brand-600" />
                <span>
                  {L(
                    '源头工厂直营  /  铝型材与模块化家具',
                    'FACTORY DIRECT  /  PROFILES & MODULAR FURNITURE',
                    '工場直販  /  アルミ形材＆モジュール家具',
                  )}
                </span>
              </div>

              <h2 className="text-3xl font-black leading-[1.16] tracking-tight text-[#14211D] sm:text-5xl">
                <span className="block">{L('试试你的尺寸，', 'Try your dimensions,', 'あなたのサイズで、')}</span>
                <span className="mt-1 block text-brand-600">
                  {L('现在就能算价。', 'get an instant factory price.', '今すぐ価格を試算。')}
                </span>
              </h2>

              <p className="text-base font-medium text-[#52605A]">
                {L(
                  '一整套架子、一根定制铝型材，都能在线改尺寸、换 17 种颜色，价格按工厂实时单价自动核算。',
                  'Whether a full shelf unit or a single cut-to-length bar, adjust dimensions and 17 finishes with live factory pricing.',
                  '棚一式でもアルミ形材1本でも、寸法と17色の仕上げを選んでリアルタイムに工場直販価格を確認できます。',
                )}
              </p>

              {/* 2x2 Action Grid (32-C) */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => jumpTo('home-profiles')}
                  className="flex items-center gap-2.5 rounded-2xl bg-brand-600 px-4 py-4 text-left text-sm font-black text-white shadow-lg shadow-brand-600/15 transition hover:bg-brand-700"
                >
                  <Grid3X3 className="h-4 w-4 shrink-0" />
                  <span>{L('按品类选购 ↓', 'Shop Categories ↓', 'カテゴリから選ぶ ↓')}</span>
                </button>
                <Link
                  to="/diy-designer"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-2xl border border-[#DCE1D9] bg-white px-4 py-4 text-left text-sm font-black text-[#14211D] shadow-sm transition hover:border-brand-600 hover:text-brand-600"
                >
                  <Box className="h-4 w-4 shrink-0 text-brand-600" />
                  <span>{L('从零搭建 3D', 'Build 3D from Scratch', 'ゼロから3D設計')}</span>
                </Link>
                <Link
                  to="/catalog"
                  className="flex items-center gap-2.5 rounded-2xl border border-[#DCE1D9] bg-white px-4 py-4 text-left text-sm font-black text-[#14211D] shadow-sm transition hover:border-brand-600 hover:text-brand-600"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-brand-600" />
                  <span>{L('2026 价格图册', '2026 Price Catalog', '2026 価格カタログ')}</span>
                </Link>
                <Link
                  to="/ai-chat"
                  className="flex items-center gap-2.5 rounded-2xl border border-[#DCE1D9] bg-white px-4 py-4 text-left text-sm font-black text-[#14211D] shadow-sm transition hover:border-brand-600 hover:text-brand-600"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-brand-600" />
                  <span>{L('问 AI 怎么选', 'Ask AI Advisor', 'AIに選び方を相談')}</span>
                </Link>
              </div>

              {/* Compact 1-line AI Prompt Handoff */}
              <form
                onSubmit={handleAskAi}
                className="flex items-center gap-2 rounded-2xl border border-[#D8DFD5] bg-white p-1.5 shadow-sm focus-within:border-brand-600"
              >
                <Sparkles className="ml-2.5 h-4 w-4 shrink-0 text-brand-600" />
                <input
                  type="text"
                  value={aiDraftInput}
                  onChange={(e) => setAiDraftInput(e.target.value)}
                  placeholder={L(
                    '直接问 AI：如“2米宽书架用 2020 还是 3030？”',
                    'Ask AI: e.g. "2020 or 3030 for a 2m wide bookshelf?"',
                    'AIに質問：例「幅2mの本棚は2020と3030どちらが良い？」',
                  )}
                  className="min-w-0 flex-1 bg-transparent px-1 py-2 text-xs font-medium text-[#14211D] outline-none placeholder:text-[#8A9690] sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={aiSending}
                  className="shrink-0 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-black text-white transition hover:bg-brand-700 disabled:opacity-60"
                >
                  {L('发送', 'Ask', '送信')}
                </button>
              </form>

              <Link
                to="/quick-quote"
                className="inline-flex items-center gap-1.5 text-xs font-black text-brand-600 hover:underline sm:text-sm"
              >
                <Zap className="h-4 w-4" />
                <span>{L('有尺寸清单？直接进入批量快速报价表 →', 'Have a cut list? Open batch Quick Quote →', '寸法リストをお持ちですか？一括クイック見積へ →')}</span>
              </Link>
            </div>

            {/* Right Dual-Tab Live Interactive Card (`[ 调一个架子 | 切一根型材 ]`) */}
            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-[2rem] border border-[#DCE1D9] bg-white shadow-2xl shadow-[#14211D]/8">
                {/* Mobile collapse bar */}
                <div className="flex items-center justify-between border-b border-[#ECEFEA] px-5 py-3 sm:hidden">
                  <span className="text-xs font-black text-brand-600">
                    {L('实时尺寸算价器', 'Live Price Calculator', 'リアルタイム試算')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileTrialExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#52605A]"
                  >
                    <span>{mobileTrialExpanded ? L('收起', 'Hide', '閉じる') : L('展开算价', 'Expand', '開く')}</span>
                    {mobileTrialExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>

                {/* Top Segmented Tabs */}
                <div className="grid grid-cols-2 border-b border-[#EAECE7]">
                  <button
                    type="button"
                    onClick={() => {
                      setTrialTab('rack');
                      setMobileTrialExpanded(true);
                    }}
                    className={`flex items-center justify-center gap-2 py-4 text-sm font-black transition border-b-2 ${
                      trialTab === 'rack'
                        ? 'border-brand-600 text-brand-600 bg-[#FAFBF9]'
                        : 'border-transparent text-[#6A7670] hover:text-[#14211D]'
                    }`}
                  >
                    <Box className="h-4 w-4" />
                    <span>{L('调一个架子', 'Size a Shelf Rack', '棚のサイズを試算')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrialTab('profile');
                      setMobileTrialExpanded(true);
                    }}
                    className={`flex items-center justify-center gap-2 py-4 text-sm font-black transition border-b-2 ${
                      trialTab === 'profile'
                        ? 'border-brand-600 text-brand-600 bg-[#FAFBF9]'
                        : 'border-transparent text-[#6A7670] hover:text-[#14211D]'
                    }`}
                  >
                    <Ruler className="h-4 w-4" />
                    <span>{L('切一根型材', 'Cut a Single Profile', 'アルミ形材1本を試算')}</span>
                  </button>
                </div>

                <div className={`${mobileTrialExpanded ? 'block' : 'hidden sm:block'} p-5 sm:p-8`}>
                  {trialTab === 'rack' ? (
                    /* ---------- TAB 1: 调一个架子 (32-C-rack.png) ---------- */
                    <div className="space-y-5">
                      <div className="relative rounded-2xl bg-[#F7F8F5] px-3 py-3 border border-[#ECEFEA]">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(['open-rack', 'l-display-rack', 'rolling-cart', 'printer-rack', 'display-rack-3'] as LightCustomPresetId[]).map(
                              (pid) => {
                                const p = getLightCustomPreset(pid);
                                const active = normalizedRack.presetId === pid;
                                return (
                                  <button
                                    key={pid}
                                    type="button"
                                    onClick={() => startRackTrial(p.defaults)}
                                    className={`rounded-full px-3 py-1 text-[11px] font-black transition ${
                                      active
                                        ? 'bg-brand-600 text-white'
                                        : 'bg-white text-[#56655F] border border-[#DCE1D9] hover:border-brand-600'
                                    }`}
                                  >
                                    {p.title[language]}
                                  </button>
                                );
                              },
                            )}
                          </div>
                          <div className="text-right text-xs font-bold text-[#61706A]">
                            <div>{activeRackPreset.title[language]}</div>
                            <div className="text-[11px] text-[#7D8A84]">
                              {rackColorName} · {L('桦木层板', 'Birch shelves', 'バーチ棚板')}
                            </div>
                          </div>
                        </div>

                        <div className="relative mt-3 h-64 overflow-hidden rounded-2xl border border-[#ECEFEA] bg-[#F7F8F5] sm:h-72">
                          <HomeRackPreview3D config={normalizedRack} catalog={processCatalog} />
                          {/* Live badge — updates with the width/height sliders & colour dots */}
                          <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center gap-2 rounded-full bg-white/92 px-3 py-1 text-[11px] font-black text-[#14211D] shadow-sm backdrop-blur">
                            <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: rackFrameHex }} />
                            <span>{normalizedRack.widthMm} × {normalizedRack.depthMm} × {normalizedRack.heightMm} mm</span>
                          </div>
                          <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#6B7872]">
                            {L('可拖动旋转', 'Drag to rotate', 'ドラッグで回転')}
                          </span>
                        </div>
                      </div>

                      {/* External dimensions */}
                      <div className="space-y-3.5">
                        <div className="flex items-center gap-4">
                          <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">
                            {L('宽度', 'Width', '幅')}
                          </span>
                          <input
                            type="range"
                            aria-label="Rack width slider"
                            min={activeRackPreset.limits.widthMin}
                            max={activeRackPreset.limits.widthMax}
                            step={normalizedRack.kind === 'printer_rack' ? 1 : 10}
                            value={normalizedRack.widthMm}
                            onChange={(e) => {
                              const nextW = Number(e.target.value);
                              const autoCols =
                                normalizedRack.kind === 'display_rack_3_0'
                                  ? 1
                                  : nextW >= 2200
                                    ? 4
                                    : nextW >= 1450
                                      ? 3
                                      : nextW >= 850
                                        ? 2
                                        : 1;
                              setTrialRackConfig((prev) => ({ ...prev, widthMm: nextW, columns: autoCols }));
                            }}
                            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-brand-600"
                          />
                          <div className="flex w-28 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-3 py-1.5">
                            <DraftNumberInput
                              type="number"
                              aria-label="Rack width"
                              min={activeRackPreset.limits.widthMin}
                              max={activeRackPreset.limits.widthMax}
                              value={normalizedRack.widthMm}
                              onChange={(e) =>
                                setTrialRackConfig((prev) => ({
                                  ...prev,
                                  widthMm: Number(e.target.value) || activeRackPreset.limits.widthMin,
                                }))
                              }
                              className="w-full bg-transparent text-right text-sm font-black text-[#14211D] outline-none"
                            />
                            <span className="ml-1 text-xs font-bold text-[#7D8A84]">mm</span>
                          </div>
                        </div>

                        {normalizedRack.kind === 'printer_rack' && (
                          <div className="flex items-center gap-4">
                            <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">
                              {L('进深', 'Depth', '奥行')}
                            </span>
                            <input
                              type="range"
                              aria-label="Rack depth slider"
                              min={activeRackPreset.limits.depthMin}
                              max={activeRackPreset.limits.depthMax}
                              step={1}
                              value={normalizedRack.depthMm}
                              onChange={(e) => setTrialRackConfig({ ...trialRackConfig, depthMm: Number(e.target.value) })}
                              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-brand-600"
                            />
                            <div className="flex w-28 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-3 py-1.5">
                              <DraftNumberInput
                                type="number"
                                aria-label="Rack depth"
                                min={activeRackPreset.limits.depthMin}
                                max={activeRackPreset.limits.depthMax}
                                value={normalizedRack.depthMm}
                                onChange={(e) => setTrialRackConfig({ ...trialRackConfig, depthMm: Number(e.target.value) })}
                                className="w-full bg-transparent text-right text-sm font-black text-[#14211D] outline-none"
                              />
                              <span className="ml-1 text-xs font-bold text-[#7D8A84]">mm</span>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-4">
                          <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">
                            {L('高度', 'Height', '高さ')}
                          </span>
                          <input
                            type="range"
                            aria-label="Rack height slider"
                            min={activeRackPreset.limits.heightMin}
                            max={activeRackPreset.limits.heightMax}
                            step={normalizedRack.kind === 'printer_rack' ? 1 : 10}
                            value={normalizedRack.heightMm}
                            onChange={(e) => {
                              const nextH = Number(e.target.value);
                              const autoLayers =
                                normalizedRack.kind === 'display_rack_3_0' || normalizedRack.kind === 'printer_rack'
                                  ? normalizedRack.layers
                                  : naturalWardrobeLayers(nextH);
                              setTrialRackConfig((prev) => ({ ...prev, heightMm: nextH, layers: autoLayers }));
                            }}
                            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-brand-600"
                          />
                          <div className="flex w-28 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-3 py-1.5">
                            <DraftNumberInput
                              type="number"
                              aria-label="Rack height"
                              min={activeRackPreset.limits.heightMin}
                              max={activeRackPreset.limits.heightMax}
                              value={normalizedRack.heightMm}
                              onChange={(e) =>
                                setTrialRackConfig((prev) => ({
                                  ...prev,
                                  heightMm: Number(e.target.value) || activeRackPreset.limits.heightMin,
                                }))
                              }
                              className="w-full bg-transparent text-right text-sm font-black text-[#14211D] outline-none"
                            />
                            <span className="ml-1 text-xs font-bold text-[#7D8A84]">mm</span>
                          </div>
                        </div>

                        {/* Quick Printer Model Picker when 3D Printer Rack is active */}
                        {normalizedRack.kind === 'printer_rack' && (() => {
                          const curPrinter = getPrinterModelGroup(normalizedRack.printerModelId);
                          const curOpening = getPrinterChamberOpeningMm(curPrinter.id, Boolean(normalizedRack.printerTopAms));
                          const placement = normalizedRack.printerPlacement ?? 'wrapped';
                          const applyHomePrinter = (changes: Partial<LightCustomConfig>) =>
                            setTrialRackConfig(fitPrinterRackToModel(normalizedRack, changes));
                          return (
                            <div className="space-y-2 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-black text-[#14211D]">
                                  {L('3D 打印机摆放方式', '3D printer placement', '3Dプリンターの設置位置')}
                                </span>
                                <button type="button" className="font-bold text-brand-700 hover:underline"
                                  onClick={() => applyHomePrinter({})}>
                                  {L('恢复贴合尺寸', 'Fit to printer', '機種に合わせる')}
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {([
                                  ['wrapped', L('内嵌', 'Inside the rack', 'ラック内')],
                                  ['on_top', L('放在架顶', 'On top', '天板の上')],
                                ] as const).map(([value, label]) => (
                                  <button key={value} type="button" aria-pressed={placement === value}
                                    data-testid={`home-printer-placement-${value}`}
                                    onClick={() => applyHomePrinter({ printerPlacement: value })}
                                    className="rounded-xl border border-[#DCE1D9] bg-white px-2 py-2 text-xs font-black text-[#52605A] aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-700">
                                    {label}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  aria-label="Homepage printer brand"
                                  value={curPrinter.brandId}
                                  onChange={(e) => {
                                    const firstModel = PRINTER_MODEL_GROUPS.find((m) => m.brandId === e.target.value);
                                    if (firstModel) applyHomePrinter({ printerModelId: firstModel.id });
                                  }}
                                  className="rounded-xl border border-[#D8DDD5] bg-white px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                                >
                                  {PRINTER_BRANDS.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.name[language]}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label="Homepage printer model"
                                  value={curPrinter.id}
                                  onChange={(e) => applyHomePrinter({ printerModelId: e.target.value })}
                                  className="min-w-[180px] max-w-full flex-1 rounded-xl border border-[#D8DDD5] bg-white px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                                >
                                  {PRINTER_MODEL_GROUPS.filter((m) => m.brandId === curPrinter.brandId).map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name} ({m.widthMm}×{m.depthMm}×{m.heightMm} mm)
                                    </option>
                                  ))}
                                </select>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE1D9] bg-white px-2.5 py-1.5 text-xs font-black text-[#37453F]">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(normalizedRack.printerTopAms)}
                                    onChange={(e) => applyHomePrinter({ printerTopAms: e.target.checked })}
                                    className="h-3.5 w-3.5 accent-brand-600"
                                  />
                                  <span>{L(`+顶置多色盒 (+${PRINTER_TOP_AMS_HEIGHT_MM}mm)`, `+Top AMS (+${PRINTER_TOP_AMS_HEIGHT_MM}mm)`, `+上部AMS (+${PRINTER_TOP_AMS_HEIGHT_MM}mm)`)}</span>
                                </label>
                              </div>
                              {normalizedRack.printerDrawerOnly && placement === 'wrapped' && (
                                <p role="status" className="text-xs font-bold text-amber-800">
                                  {L('当前架高不足，打印机暂放架顶。增加高度可恢复内嵌。',
                                    'The rack is too low. Increase its height to move the printer from the top back inside.',
                                    'ラックが低いため天板の上に置いています。高さを増やすと内側に戻ります。')}
                                </p>
                              )}
                              <p className="text-xs font-bold text-brand-700">
                                {normalizedRack.printerDrawerOnly
                                  ? L(`架高不含打印机及多色盒。含设备总高 ${normalizedRack.heightMm + curOpening.effectiveBodyHeightMm} mm`,
                                    `Overall height including the printer and any top unit is ${normalizedRack.heightMm + curOpening.effectiveBodyHeightMm} mm.`,
                                    `プリンターと上部ユニットを含めた全高は ${normalizedRack.heightMm + curOpening.effectiveBodyHeightMm} mm です。`)
                                  : <>{L('所需打印仓净空', 'Required clearance', '必要な内寸')} {curOpening.openWidthMm}×{curOpening.openDepthMm}×{curOpening.openHeightMm} mm</>}
                              </p>
                            </div>
                          );
                        })()}

                        {/* Quick Frame Color Dots */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">
                              {L('配色', 'Color', 'フレーム色')}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {FEATURED_COLOR_IDS.map((cid) => {
                                const selected = normalizedRack.profileColorId === cid;
                                return (
                                  <button
                                    key={cid}
                                    type="button"
                                    aria-label={cid}
                                    onClick={() => setTrialRackConfig((prev) => ({ ...prev, profileColorId: cid }))}
                                    className={`h-6 w-6 rounded-full border transition ${
                                      selected
                                        ? 'scale-110 ring-2 ring-brand-600 ring-offset-2 border-white'
                                        : 'border-black/15 hover:scale-105'
                                    }`}
                                    style={{ backgroundColor: PROFILE_COLOR_HEX[cid] || '#ccc' }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7872]">
                            <Info className="h-3.5 w-3.5 text-brand-600" />
                            {L(
                              `${normalizedRack.columns} 列结构`,
                              `${normalizedRack.columns} bays`,
                              `${normalizedRack.columns}列`,
                            )}
                          </span>
                        </div>
                        {rackColorExceedsLimit && (
                          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                            {L(
                              `提示：「${rackColorName}」仅支持阳极氧化（单根最长 ${rackSelectedColorMaxMm} mm），当前最长边 ${rackMaxBarLengthMm} mm；请调小尺寸或改选支持高定水性漆的颜色。`,
                              `Note: ${rackColorName} is anodized-only (max ${rackSelectedColorMaxMm} mm, current ${rackMaxBarLengthMm} mm). Reduce dimensions or choose a water-based paint color.`,
                              `ご注意：「${rackColorName}」はアルマイト専用（最長 ${rackSelectedColorMaxMm} mm、現在 ${rackMaxBarLengthMm} mm）です。寸法を下げるか他の色を選択してください。`,
                            )}
                          </div>
                        )}
                      </div>

                      {/* Province Selector & Landed Total Price + 3D Light Customization CTA */}
                      <div className="space-y-3 border-t border-[#ECEFEA] pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] px-3.5 py-2.5">
                          <label htmlFor="home-trial-rack-province" className="text-xs font-black text-[#37453F]">
                            {L('配送省份（直接算总价）', 'Destination Province', '配送先（総額試算）')}
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              id="home-trial-rack-province"
                              data-testid="home-trial-province-select"
                              value={trialProvince}
                              onChange={(e) => setTrialProvince(e.target.value)}
                              className="rounded-xl border border-[#D8DDD5] bg-white px-3 py-1.5 text-xs font-black text-[#14211D] outline-none focus:border-brand-600"
                            >
                              <option value="">{L('不含运费（仅商品价）', 'Excl. shipping', '送料を含めない')}</option>
                              {DESIGNER_SHIPPING_PROVINCES.map((prov) => (
                                <option key={prov} value={prov}>
                                  {prov}
                                </option>
                              ))}
                            </select>
                            {rackShipping && (
                              <span className="text-xs font-bold text-[#61706A]">
                                {L(
                                  `运费 ${currency}${rackShipping.fee.toFixed(1)}（${SHIPPING_METHOD_NAMES[rackShipping.cheapest][language]} · ${rackShipping.totalWeightKg.toFixed(1)}kg）`,
                                  `Shipping ${currency}${rackShipping.fee.toFixed(1)} (${SHIPPING_METHOD_NAMES[rackShipping.cheapest][language]})`,
                                  `送料 ${currency}${rackShipping.fee.toFixed(1)}（${SHIPPING_METHOD_NAMES[rackShipping.cheapest][language]}）`,
                                )}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <span className="text-xs font-bold text-[#74827C]">
                              {rackShipping
                                ? L(`预计到手总价（含${trialProvince}运费）`, 'Estimated Landed Total', '送料込み概算総額')
                                : L('预计商品总价（不含运费）', 'Estimated Goods Total', '商品概算価格')}
                            </span>
                            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                              <span className="text-3xl font-black text-brand-600" data-testid="home-trial-rack-total">
                                {currency}
                                {(rackShipping ? rackLandedTotalCny : rackPriceCny).toLocaleString()}
                              </span>
                              {rackShipping && (
                                <span className="text-xs font-bold text-[#74827C]">
                                  {L(
                                    `= 商品 ${currency}${rackPriceCny.toLocaleString()} + 运费 ${currency}${rackShipping.fee.toFixed(1)}`,
                                    `= Goods ${currency}${rackPriceCny.toLocaleString()} + Shipping ${currency}${rackShipping.fee.toFixed(1)}`,
                                    `= 商品 ${currency}${rackPriceCny.toLocaleString()} + 送料 ${currency}${rackShipping.fee.toFixed(1)}`,
                                  )}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openLightCustomInDesigner(normalizedRack, { catalog: processCatalog })}
                            className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700"
                          >
                            <span>{L('进入 3D 深度定制', 'Customize in 3D', '3Dで詳細カスタム')}</span>
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* ---------- TAB 2: 切一根型材 (32-C.png) ---------- */
                    <div className="space-y-5">
                      <div className="relative flex flex-col items-center justify-between gap-4 overflow-hidden rounded-2xl border border-[#ECEFEA] bg-[#F8F9F7] p-4 sm:flex-row sm:px-6">
                        <img
                          src="/images/homepage/profile-single-green.jpg"
                          alt={`${cutModel} aluminum profile`}
                          className="h-36 w-full max-w-md object-contain mix-blend-multiply sm:h-40"
                        />
                        {cutSwatchSrc && (
                          <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[#E3E7E0] bg-white p-2.5 shadow-sm">
                            <img
                              src={cutSwatchSrc}
                              alt={cutColorName}
                              loading="lazy"
                              className="h-14 w-11 rounded-lg border border-black/10 object-cover"
                            />
                            <div className="pr-1 text-xs">
                              <div className="font-black text-[#14211D]">{cutColorName}</div>
                              <div className="mt-0.5 font-bold text-brand-600">
                                {cutSurface?.surfaceProcessName || L('喷砂阳极氧化', 'Anodized', 'アルマイト')}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#78857F]">
                                {cutSurface?.surfaceCutEnd === 'colored'
                                  ? L('截面同色', 'Colored ends', '同色断面')
                                  : L('截面本色', 'Natural ends', '素地断面')}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Spec Row + Both-End Tapping */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-12 text-xs font-black text-[#37453F]">
                            {L('规格', 'Series', '型番')}
                          </span>
                          {QUICK_CUT_MODELS.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setCutModel(m)}
                              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black transition ${
                                cutModel === m
                                  ? 'border-brand-600 bg-brand-50 text-brand-600'
                                  : 'border-[#DCE1D9] bg-white text-[#4E5B55] hover:border-brand-600'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>

                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-black text-[#37453F]">
                          <input
                            type="checkbox"
                            checked={cutTapBoth}
                            onChange={(e) => setCutTapBoth(e.target.checked)}
                            className="h-4 w-4 rounded border-[#C6CEC8] accent-brand-600"
                          />
                          <span>
                            {L('两端攻丝', 'Tap both ends', '両端タップ')} {tapThreadForModel(cutModel)}
                          </span>
                        </label>
                      </div>

                      {/* All 17 Real Color Dots */}
                      <div className="flex items-start gap-2">
                        <span className="w-12 shrink-0 pt-1 text-xs font-black text-[#37453F] truncate" title={cutColorName}>
                          {cutColorName}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          {allConfirmedColors.map((c) => {
                            const selected = c.id === cutColorId;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                title={c.name[language]}
                                aria-label={c.name[language]}
                                onClick={() => setCutColorId(c.id)}
                                className={`h-6 w-6 rounded-full border transition ${
                                  selected
                                    ? 'scale-110 ring-2 ring-brand-600 ring-offset-2 border-white'
                                    : 'border-black/15 hover:scale-105'
                                }`}
                                style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#ccc' }}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Length Slider + Exact mm Input */}
                      <div className="flex items-center gap-4">
                        <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">
                          {L('长度', 'Length', '長さ')}
                        </span>
                        <input
                          type="range"
                          aria-label="Profile length slider"
                          min={50}
                          max={cutMaxLength}
                          step={10}
                          value={effectiveCutLength}
                          onChange={(e) => setCutLengthMm(Number(e.target.value))}
                          className="h-1.5 flex-1 cursor-pointer accent-brand-600"
                        />
                        <div className="flex w-28 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-3 py-1.5">
                          <DraftNumberInput
                            type="number"
                            min={21}
                            max={cutMaxLength}
                            value={effectiveCutLength}
                            onChange={(e) => setCutLengthMm(Number(e.target.value) || 100)}
                            className="w-full bg-transparent text-right text-sm font-black text-[#14211D] outline-none"
                          />
                          <span className="ml-1 text-xs font-bold text-[#7D8A84]">mm</span>
                        </div>
                      </div>
                      {cutMaxLength < 3150 && (
                        <p className="text-[11px] font-bold text-amber-700">
                          {L(
                            `提示：「${cutColorName}」仅支持阳极氧化，单根最长 ${cutMaxLength} mm（已自动限制长度上限）。`,
                            `Note: ${cutColorName} is anodized-only, max ${cutMaxLength} mm per bar.`,
                            `ご注意：「${cutColorName}」はアルマイト専用のため、1本あたり最長 ${cutMaxLength} mm となります。`,
                          )}
                        </p>
                      )}

                      {/* Quantity + Province Selector + Live Total Price & Continue to ABCD Drilling */}
                      <div className="space-y-3 border-t border-[#ECEFEA] pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] px-3.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-[#37453F]">{L('根数', 'Qty', '本数')}</span>
                            <div className="inline-flex items-center rounded-xl border border-[#D8DDD5] bg-white">
                              <button
                                type="button"
                                onClick={() => setCutQty((q) => Math.max(1, (q || 1) - 1))}
                                className="px-2.5 py-1 text-xs font-black text-[#37453F] hover:text-brand-600"
                              >
                                -
                              </button>
                              <DraftNumberInput
                                type="number"
                                min={1}
                                max={999}
                                value={effectiveCutQty}
                                onChange={(e) => setCutQty(Math.max(1, Math.min(999, Number(e.target.value) || 1)))}
                                className="w-12 bg-transparent text-center text-xs font-black text-[#14211D] outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setCutQty((q) => Math.min(999, (q || 1) + 1))}
                                className="px-2.5 py-1 text-xs font-black text-[#37453F] hover:text-brand-600"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label htmlFor="home-trial-cut-province" className="text-xs font-black text-[#37453F]">
                              {L('配送省份', 'Province', '配送先')}
                            </label>
                            <select
                              id="home-trial-cut-province"
                              data-testid="home-trial-cut-province-select"
                              value={trialProvince}
                              onChange={(e) => setTrialProvince(e.target.value)}
                              className="rounded-xl border border-[#D8DDD5] bg-white px-3 py-1.5 text-xs font-black text-[#14211D] outline-none focus:border-brand-600"
                            >
                              <option value="">{L('不含运费（仅商品价）', 'Excl. shipping', '送料を含めない')}</option>
                              {DESIGNER_SHIPPING_PROVINCES.map((prov) => (
                                <option key={prov} value={prov}>
                                  {prov}
                                </option>
                              ))}
                            </select>
                            {cutShipping && (
                              <span className="text-xs font-bold text-[#61706A]">
                                {L(
                                  `运费 ${currency}${cutShipping.fee.toFixed(1)}（${SHIPPING_METHOD_NAMES[cutShipping.cheapest][language]}）`,
                                  `+${currency}${cutShipping.fee.toFixed(1)} shipping`,
                                  `送料 ${currency}${cutShipping.fee.toFixed(1)}`,
                                )}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <span className="text-xs font-bold text-[#74827C]">
                              {cutShipping
                                ? L(`预计到手总价（含${trialProvince}运费）`, 'Est. Landed Total', '送料込み概算総額')
                                : L('预计商品小计', 'Est. Subtotal', '商品概算小計')}
                            </span>
                            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                              <span className="text-3xl font-black text-brand-600" data-testid="home-trial-cut-total">
                                {currency}
                                {(cutShipping ? cutLandedTotalCny : cutGoodsTotalCny).toFixed(1)}
                              </span>
                              <span className="text-xs font-bold text-[#74827C]">
                                {L(
                                  `（单价 ${currency}${cutBarPrice.toFixed(1)}/根 × ${effectiveCutQty}${cutShipping ? ` + 运费 ${currency}${cutShipping.fee.toFixed(1)}` : ''}）`,
                                  `(${currency}${cutBarPrice.toFixed(1)}/bar × ${effectiveCutQty}${cutShipping ? ` + ${currency}${cutShipping.fee.toFixed(1)} shipping` : ''})`,
                                  `（単価 ${currency}${cutBarPrice.toFixed(1)}/本 × ${effectiveCutQty}${cutShipping ? ` + 送料 ${currency}${cutShipping.fee.toFixed(1)}` : ''}）`,
                                )}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={goConfigureProfile}
                            className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700"
                          >
                            <span>{L('继续配孔位', 'Configure Holes', '穴位置を指定へ')}</span>
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SCREEN 3: 定制铝型材品类首页 (32-BC — Aluminum Profiles Mini-Homepage)
      ===================================================================== */}
      <section id="home-profiles" className="scroll-mt-20 bg-white py-16 sm:py-22 border-b border-[#E6E8E2]">
        <div id="profile-products" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          {/* 32-BC Category Hero Banner */}
          <div className="relative overflow-hidden rounded-[2.25rem] border border-[#DCE1D9] bg-[#EAECE7]">
            <div className="grid grid-cols-1 items-center gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:p-12">
              <div className="lg:col-span-5 space-y-5">
                <div className="inline-flex items-center gap-2.5 text-xs font-black tracking-wider text-brand-600">
                  <span className="h-0.5 w-6 bg-brand-600" />
                  <span>
                    {L('定制铝型材专区  /  源头工厂直营', 'CUSTOM PROFILES  /  FACTORY DIRECT', 'アルミ形材専門  /  工場直販')}
                  </span>
                </div>

                <h2 className="text-3xl font-black leading-[1.15] tracking-tight text-[#14211D] sm:text-5xl">
                  <span className="block">{L('铝材按毫米切，', 'Cut to the millimeter,', 'ミリ単位で精密カット、')}</span>
                  <span className="mt-1 block text-brand-600">
                    {L('孔位在线配。', 'drilled & tapped online.', '穴あけ・タップもオンライン。')}
                  </span>
                </h2>

                <p className="text-sm font-medium leading-relaxed text-[#4E5B55] sm:text-base">
                  {L(
                    `涵盖 1515、2020、2040、2047、3030、4040、6630R 等 27 种截面（封边 N1–N4 可选），单根最长 3150mm。支持 ABCD 四面可视化打孔、端面攻丝与 45° 斜切。`,
                    `27 cross-sections from 1515 to 4080 & 6630R (sealed N1–N4 variants available), cut up to 3150 mm with visual ABCD-face drilling, tapping and 45° miter cuts.`,
                    `1515から4080・6630Rまで全27断面（封止N1〜N4対応）、最長3150mm。ABCD面ビジュアル穴あけ・端面タップ・45°斜めカット対応。`,
                  )}
                </p>

                <div className="inline-flex items-center gap-2 rounded-full bg-white/85 px-4 py-1.5 text-xs font-black text-brand-600 shadow-sm">
                  <span>
                    {L(
                      `1515 型材 ${currency}${rate1515.toFixed(1)} / 米起 · 2020 型材 ${currency}${rate2020.toFixed(1)} / 米起`,
                      `1515 from ${currency}${rate1515.toFixed(1)}/m · 2020 from ${currency}${rate2020.toFixed(1)}/m`,
                      `1515形材 ${currency}${rate1515.toFixed(1)}/m〜 · 2020形材 ${currency}${rate2020.toFixed(1)}/m〜`,
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to="/product/p2"
                    className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700"
                  >
                    <span>{L('选截面与配孔位', 'Pick Section & Holes', '断面と穴位置を選ぶ')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/section/a-pillar-milling"
                    className="inline-flex items-center gap-2 rounded-2xl border border-[#C8D0C7] bg-white/90 px-5 py-3.5 text-sm font-black text-[#14211D] transition hover:border-brand-600 hover:text-brand-600"
                  >
                    <span>{L('A 柱铣型开槽', 'A-Pillar Milling', 'A柱溝加工')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              {/* Right 4-Color Anodized Photo + Floating 32-BC Quick Cutter Card */}
              <div className="lg:col-span-7 space-y-4">
                <div className="overflow-hidden rounded-[1.75rem] bg-[#E3E6E0]">
                  <img
                    src="/images/homepage/profiles-4color-hero.jpg"
                    alt={L('多色喷砂阳极氧化铝型材截面', 'Multi-color anodized aluminum profiles', '多色アルマイト形材')}
                    loading="lazy"
                    decoding="async"
                    className="h-56 w-full object-cover object-right sm:h-72"
                  />
                </div>

                {/* Floating 32-BC Quick-Cutter Strip */}
                <div className="rounded-2xl border border-[#DCE1D9] bg-white p-4 shadow-xl sm:px-6 sm:py-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-[#14211D]">{L('切一根试试', 'Quick Cut Trial', '1本試し切り試算')}</span>
                      <select
                        aria-label="Quick cut profile model"
                        value={cutModel}
                        onChange={(e) => setCutModel(e.target.value)}
                        className="rounded-lg border border-[#DCE1D9] bg-[#F7F8F5] px-2 py-1 text-xs font-black text-brand-600 outline-none"
                      >
                        {QUICK_CUT_MODELS.map((m) => (
                          <option key={m} value={m}>
                            {m} {L('型材', 'Series', '形材')}
                          </option>
                        ))}
                      </select>
                      <span className="text-[#9AA59F]">/</span>
                      <span className="font-bold text-[#56655F]">{cutColorName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTrialTab('rack');
                        jumpTo('home-trial');
                      }}
                      className="font-black text-brand-600 hover:underline"
                    >
                      {L('换成架子 ⇆', 'Switch to Rack ⇆', '棚の試算へ ⇆')}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {FEATURED_COLOR_IDS.slice(0, 7).map((cid) => (
                        <button
                          key={cid}
                          type="button"
                          aria-label={`Quick color ${cid}`}
                          onClick={() => setCutColorId(cid)}
                          className={`h-6 w-6 rounded-full border transition ${
                            cutColorId === cid
                              ? 'scale-110 ring-2 ring-brand-600 ring-offset-2 border-white'
                              : 'border-black/15 hover:scale-105'
                          }`}
                          style={{ backgroundColor: PROFILE_COLOR_HEX[cid] || '#ccc' }}
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex w-24 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5">
                        <DraftNumberInput
                          type="number"
                          min={21}
                          max={cutMaxLength}
                          value={effectiveCutLength}
                          onChange={(e) => setCutLengthMm(Number(e.target.value) || 100)}
                          className="w-full bg-transparent text-right text-xs font-black text-[#14211D] outline-none"
                        />
                        <span className="ml-1 text-[11px] font-bold text-[#7D8A84]">mm</span>
                      </div>

                      <div className="text-lg font-black text-brand-600">
                        {currency}
                        {cutBarPrice.toFixed(1)}
                        <span className="ml-0.5 text-xs font-bold text-[#7D8A84]">/{L('根', 'bar', '本')}</span>
                      </div>

                      <button
                        type="button"
                        onClick={goConfigureProfile}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-black text-white transition hover:bg-brand-700"
                      >
                        <span>{L('配孔位', 'Add Holes', '穴あけ設定')}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 32-BC Quick Quote Lightning Banner */}
          <Link
            to="/quick-quote"
            className="group flex flex-col items-start justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-6 py-4 transition hover:border-brand-600 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-3 text-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
                <Zap className="h-4 w-4" />
              </span>
              <div>
                <span className="font-black text-brand-600">{L('已有下料清单？', 'Already have a cut list?', 'カット寸法リストをお持ちですか？')}</span>
                <span className="ml-2 font-medium text-[#465650]">
                  {L(
                    '批量填写型号、长度和打孔攻丝数量，一次算清材料、加工和全国物流运费。',
                    'Enter models, lengths and hole counts in bulk to calculate material, machining and shipping at once.',
                    '型番・長さ・加工数を一括入力して、材料費・加工費・送料をまとめて見積もり。',
                  )}
                </span>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-black text-brand-600 group-hover:translate-x-0.5 transition">
              {L('进入快速报价表', 'Open Quick Quote', '一括見積シートへ')}
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          {/* 3 Specialized Aluminum Profile Cards */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <Link
              to="/product/p2"
              className="group flex flex-col overflow-hidden rounded-[1.75rem] border border-[#E4E7E0] bg-[#FAFBF8] transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="h-48 overflow-hidden bg-white">
                <img
                  src="/images/catalog/aluminum-profile.jpg"
                  alt={L('全系铝型材定制', 'All Aluminum Profile Series', 'アルミ形材全シリーズ')}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-black text-[#14211D]">
                    {L('全系铝型材在线配孔', '27 Profile Sections & Drilling', '全27断面・穴あけタップ')}
                  </h3>
                  <span className="text-sm font-black text-brand-600">
                    {currency}
                    {rate1515.toFixed(1)}/{L('米起', 'm+', 'm〜')}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#5C6A64]">
                  {L(
                    '1515 – 4080 及封边 N1–N4、圆弧 R 型材。ABCD 四面实时预览通孔、沉头孔、螺纹孔与两端攻丝。',
                    '1515–4080, sealed N1–N4 & rounded R profiles. Visual ABCD-face through, countersunk & threaded holes.',
                    '1515〜4080、封止N1〜N4・R形材対応。ABCD面ビジュアル穴あけ・皿穴・タップ加工。',
                  )}
                </p>
                <span className="mt-auto pt-4 inline-flex items-center gap-1 text-xs font-black text-brand-600">
                  {L('选截面与孔位 →', 'Select Section & Holes →', '断面と穴位置を選ぶ →')}
                </span>
              </div>
            </Link>

            <Link
              to="/section/a-pillar-milling"
              className="group flex flex-col overflow-hidden rounded-[1.75rem] border border-[#E4E7E0] bg-[#FAFBF8] transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="h-48 overflow-hidden bg-white">
                <img
                  src="/images/a-pillar-main.jpg"
                  alt={L('铝型材铣型 A 柱开槽', 'A-Pillar Slotted Profile Milling', 'A柱溝フライス加工')}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-black text-[#14211D]">
                    {L('A 柱铣型一体化开槽', 'A-Pillar Integrated Milling', 'A柱一体型溝加工')}
                  </h3>
                  <span className="text-sm font-black text-brand-600">
                    +{currency}
                    {aPillarMinFee}/{L('米起', 'm+', 'm〜')}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#5C6A64]">
                  {L(
                    `适配 2040 / 2047 / 3030-N1/N2，25mm 中心距圆角长孔阵列（2040 含料约 ${currency}${(rate2040 + aPillarMinFee).toFixed(1)}/米起），层板挂钩随手调高。`,
                    `For 2040, 2047 & 3030-N1/N2 with 25 mm pitch vertical slots (2040 incl. material from ${currency}${(rate2040 + aPillarMinFee).toFixed(1)}/m).`,
                    `2040・2047・3030-N1/N2対応、25mmピッチ縦長穴加工（2040材料込 ${currency}${(rate2040 + aPillarMinFee).toFixed(1)}/m〜）。`,
                  )}
                </p>
                <span className="mt-auto pt-4 inline-flex items-center gap-1 text-xs font-black text-brand-600">
                  {L('查看三种铣型规格 →', 'View 3 Milling Specs →', '3種の加工仕様を見る →')}
                </span>
              </div>
            </Link>

            <Link
              to="/product/accessory"
              className="group flex flex-col overflow-hidden rounded-[1.75rem] border border-[#E4E7E0] bg-[#FAFBF8] transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="h-48 overflow-hidden bg-white">
                <img
                  src="/images/accessories/color-aluminum-01.jpg"
                  alt={L('彩色铝型材连接件与紧固件', 'Colored Profile Brackets & Fasteners', 'カラー接続金具・ねじ')}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-black text-[#14211D]">
                    {L('同色连接件与紧固件', 'Color-Matched Hardware', '同色ブラケット＆ねじ')}
                  </h3>
                  <span className="text-sm font-black text-brand-600">
                    {L('满 20 件批量价', '20+ Bulk Tier', '20個〜割引')}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#5C6A64]">
                  {L(
                    '外置/挤压角码、隐藏式槽内连接件、三维角连接、同色铝合金端盖、脚轮与调节脚，按规格独立加购改色。',
                    'Corner brackets, concealed slot connectors, 3-way cubes, colored aluminum end caps, casters & leveling feet.',
                    '外付・押出ブラケット、隠しコネクタ、3方向ジョイント、同色エンドキャップ、キャスター・調整脚。',
                  )}
                </p>
                <span className="mt-auto pt-4 inline-flex items-center gap-1 text-xs font-black text-brand-600">
                  {L('按系列挑选配件 →', 'Shop Profile Hardware →', '専用金具を選ぶ →')}
                </span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SCREEN 4: 洞洞板与定制板材品类首页 (Pegboards & Custom Panels Mini-Homepage)
      ===================================================================== */}
      <section id="home-boards" className="scroll-mt-20 bg-[#F4F5F0] py-16 sm:py-22 border-b border-[#E3E6DE]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2.5 text-xs font-black tracking-wider text-brand-600">
                <span className="h-0.5 w-6 bg-brand-600" />
                <span>
                  {L('洞洞板与定制板材专区  /  按图开孔 · 毫米级裁切', 'PEGBOARDS & CUSTOM PANELS', '有孔ボード＆特注パネル')}
                </span>
              </div>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-[#14211D] sm:text-4xl">
                {L('一块洞洞板，把墙面变成收纳系统。', 'Custom Pegboards & Russian Birch Marine Boards.', '壁面を美しい収納に変える、特注ペグボードとマリンボード。')}
              </h2>
            </div>
          </div>

          {/* 2 Featured Lead Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Pegboard Lead Card */}
            <div className="group flex flex-col overflow-hidden rounded-[2rem] border border-[#DFE3DA] bg-white shadow-sm transition hover:shadow-xl">
              <div className="h-64 overflow-hidden bg-[#EAECE7] sm:h-72">
                <img
                  src="/images/catalog-editorial/pegboard.jpg"
                  alt={L('定制彩色铝合金与海洋板洞洞板', 'Custom Colored Pegboards', '特注カラーペグボード')}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-6 sm:p-8">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-2xl font-black text-[#14211D]">
                    {L('定制洞洞板（铝板 / 镀锌板 / 海洋板）', 'Custom Pegboards (Alu / Steel / Birch)', 'カスタム有孔ボード（アルミ・鋼板・バーチ）')}
                  </h3>
                  <span className="text-base font-black text-brand-600">
                    {currency}
                    {MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_plain[12] + 100}/{L('㎡ 起', '㎡+', '㎡〜')}
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-medium leading-relaxed text-[#57655F]">
                  {L(
                    `可选宜家竖槽孔、圆孔或方孔；金属洞洞板最大单张 3000 × 1500mm（1mm 镀锌板 ${currency}${PEGBOARD_PRICE_PER_SQM[1]}/㎡、2mm 铝板 ${currency}${PEGBOARD_PRICE_PER_SQM[2]}/㎡），支持 17 色喷涂/氧化及四角安装孔出图。`,
                    `Choose IKEA slots, round or square holes. Metal sheets up to 3000×1500 mm in 17 colors, or 5/12/18 mm Russian birch marine plywood.`,
                    `IKEA長穴・丸穴・角穴に対応。金属板は最大3000×1500mm・17色対応、5/12/18mmバーチ合板も選択可能。`,
                  )}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    to="/product/p1"
                    className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-5 py-3 text-xs font-black text-white shadow-md shadow-brand-600/15 transition hover:bg-brand-700 sm:text-sm"
                  >
                    <span>{L('选材质与孔型算价', 'Configure Pegboard', '材質と穴形状を選ぶ')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/pegboard-cad"
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D8DDD5] bg-[#FAFBF9] px-4 py-3 text-xs font-black text-[#14211D] transition hover:border-brand-600 hover:text-brand-600 sm:text-sm"
                  >
                    <span>{L('在线 CAD 排孔出图', 'Online CAD Layout', 'オンラインCAD作図')}</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Russian BBB Marine Board Lead Card */}
            <div className="group flex flex-col overflow-hidden rounded-[2rem] border border-[#DFE3DA] bg-white shadow-sm transition hover:shadow-xl">
              <div className="h-64 overflow-hidden bg-[#EAECE7] sm:h-72">
                <img
                  src="/images/catalog-editorial/birch-marine-board.jpg"
                  alt={L('俄罗斯全进口桦木 BBB 海洋板', 'Russian Imported BBB Birch Marine Board', 'ロシア産輸入バーチマリンボード')}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-6 sm:p-8">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-2xl font-black text-[#14211D]">
                    {L('俄罗斯进口 BBB 桦木海洋板', 'Russian BBB Birch Marine Board', 'ロシア産BBBバーチマリンボード')}
                  </h3>
                  <span className="text-base font-black text-brand-600">
                    {currency}
                    {MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_plain[12]}/{L('㎡ 起', '㎡+', '㎡〜')}
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-medium leading-relaxed text-[#57655F]">
                  {L(
                    `全桦木多层防潮结构、层理清晰紧实。提供 5 / 12 / 18mm 三种厚度、素板或双面 UV 清漆及彩色水性漆，支持按整数毫米任意零切或 2440×1220mm 整张直发（整张 ${currency}${Math.round(MARINE_BOARD_FULL_SHEET_PRICE.marine_bbb_plain[12])} 起）。`,
                    `100% multi-ply birch with crisp edge plies in 5, 12 or 18 mm. Available raw, clear UV-coated or painted — cut to exact integer millimeters or full 2440×1220 mm sheets.`,
                    `5・12・18mmの3厚展開。素板・UVクリア塗装・カラー塗装に対応し、ミリ単位のオーダーカットまたは2440×1220mm原板販売が可能。`,
                  )}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    to="/product/p6"
                    className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-5 py-3 text-xs font-black text-white shadow-md shadow-brand-600/15 transition hover:bg-brand-700 sm:text-sm"
                  >
                    <span>{L('定制零切 / 整张选购', 'Cut-to-Size or Full Sheet', '寸法カット・原板購入')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/pegboard-cad"
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D8DDD5] bg-[#FAFBF9] px-4 py-3 text-xs font-black text-[#14211D] transition hover:border-brand-600 hover:text-brand-600 sm:text-sm"
                  >
                    <span>{L('在线 CAD 出图', 'Online CAD Layout', 'CAD作図')}</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Supporting Panel & Pegboard Ecosystem Cards */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Link
              to="/product/p5"
              className="group flex items-center gap-4 rounded-2xl border border-[#DFE3DA] bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-md"
            >
              <img
                src="/images/catalog/aluminum-plate.jpg"
                alt={L('彩色金属平板', 'Colored Metal Plate', 'カラー金属プレート')}
                loading="lazy"
                className="h-20 w-20 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="truncate text-base font-black text-[#14211D]">
                    {L('彩色铝平板 / 镀锌板', 'Colored Metal Plates', 'カラーアルミ平板')}
                  </h4>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" />
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium text-[#5C6A64]">
                  {L('柜体背板、桌面金属面板与挡板，最大 3000×1500mm 任意裁切。', 'Back panels, desk tops & enclosures up to 3000×1500 mm.', '背板・天板パネルに最適、最大3000×1500mm対応。')}
                </p>
              </div>
            </Link>

            <Link
              to="/product/p3"
              className="group flex items-center gap-4 rounded-2xl border border-[#DFE3DA] bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-md"
            >
              <img
                src="/images/catalog/cabinet-door.jpg"
                alt={L('定制金属柜门', 'Custom Metal Cabinet Doors', 'カスタム金属扉')}
                loading="lazy"
                className="h-20 w-20 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="truncate text-base font-black text-[#14211D]">
                    {L('定制金属门 / 洞洞板门', 'Metal & Pegboard Doors', '金属扉・有孔ボード扉')}
                  </h4>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" />
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium text-[#5C6A64]">
                  {L('适配铝型材柜体，可选左开/右开、平板或透气洞洞板门叶与铰链加工。', 'Left/right swing metal or ventilated pegboard cabinet doors.', '左右開き・平板または通気有孔扉・ヒンジ加工対応。')}
                </p>
              </div>
            </Link>

            <Link
              to="/section/pegboard-accessories"
              className="group flex items-center gap-4 rounded-2xl border border-[#DFE3DA] bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-md"
            >
              <img
                src="/images/accessories/pegboard-01.jpg"
                alt={L('洞洞板挂件配件', 'Pegboard Hooks & Trays', 'ペグボード専用フック・棚')}
                loading="lazy"
                className="h-20 w-20 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="truncate text-base font-black text-[#14211D]">
                    {L('洞洞板挂杆与置物托盘', 'Pegboard Rods & Trays', '専用ロッド・フック・トレー')}
                  </h4>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" />
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium text-[#5C6A64]">
                  {L('免打孔彩色铝合金挂杆、长短直插挂钩与定长置物盘 ¥2.5 起。', 'No-drill colored rods, hooks & custom-length trays from ¥2.5.', '穴あけ不要のカラーロッド・フック・トレー ¥2.5〜。')}
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SCREEN 5: 17 色表面工艺与实物色样 (31-samples.png)
      ===================================================================== */}
      <section id="home-colors" className="scroll-mt-20 bg-[#EEF1EC] py-16 sm:py-22 border-b border-[#DCE1D9]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Real Factory Photography Collage */}
            <div className="lg:col-span-6 grid grid-cols-12 gap-3.5 sm:gap-4">
              {/* Main Active Physical Swatch Photo */}
              <div className="col-span-7 relative overflow-hidden rounded-[1.75rem] border border-white/80 bg-[#E4E1DA] shadow-lg">
                <img
                  src={samplePhotoSrc}
                  alt={activeSampleColor?.name[language] || 'Color swatch'}
                  loading="lazy"
                  decoding="async"
                  className="h-[340px] w-full object-cover sm:h-[430px]"
                />
                <div className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-black text-[#14211D] shadow-md backdrop-blur">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: PROFILE_COLOR_HEX[activeSampleColor?.id || 'green'] || '#5a7d4c' }}
                  />
                  <span>
                    {activeSampleColor?.name[language]}
                    {sampleProcess === 'anodized'
                      ? ` / ${sampleAnodizedFinish === 'gloss' ? L('亮光', 'Gloss', '光沢') : L('哑光', 'Matte', 'マット')}`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Right Two Stacked Comparison Photos */}
              <div className="col-span-5 flex flex-col gap-3.5 sm:gap-4">
                <div className="relative flex-1 overflow-hidden rounded-[1.5rem] border border-white/80 bg-white shadow-md">
                  <img
                    src="/images/profile-section-natural-vs-colored.jpg"
                    alt={L('截面本色 vs 截面彩色对比', 'Natural vs Colored Cut Section', '素地断面 vs カラー断面')}
                    loading="lazy"
                    decoding="async"
                    className="h-40 w-full object-cover sm:h-[205px]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent p-3">
                    <span className="text-[11px] font-black text-white">
                      {L('截面本色 vs 截面彩色', 'Natural vs. Colored Ends', '素地断面 vs 同色断面')}
                    </span>
                  </div>
                </div>

                <div className="relative flex-1 overflow-hidden rounded-[1.5rem] border border-white/80 bg-white shadow-md">
                  <img
                    src="/images/profile-color-overview.jpg"
                    alt={L('17 色实物铝样板总览', '17 Physical Aluminum Color Swatches', '17色実物サンプル一覧')}
                    loading="lazy"
                    decoding="async"
                    className="h-40 w-full object-cover sm:h-[205px]"
                  />
                </div>
              </div>
            </div>

            {/* Right Interactive Surface Process & Sample Kit Column */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2.5 text-xs font-black tracking-wider text-brand-600">
                <span className="h-0.5 w-6 bg-brand-600" />
                <span>{L('表面工艺  /  实物色样', 'SURFACE CRAFTSMANSHIP  /  PHYSICAL SWATCHES', '表面処理工芸  /  実物サンプル')}</span>
              </div>

              <h2 className="text-3xl font-black leading-[1.18] tracking-tight text-[#14211D] sm:text-4xl">
                <span className="block">{L('把颜色带回家，', 'Bring the swatches home,', '色見本を自宅に取り寄せて、')}</span>
                <span className="mt-1 block">{L('在自己的光线下选。', 'choose under your own room light.', '実際の照明の下で選ぶ。')}</span>
              </h2>

              {/* 3 Surface Process Tabs */}
              <div className="flex flex-wrap gap-6 border-b border-[#D8DDD5]">
                {SURFACE_PROCESSES.map((proc) => {
                  const active = sampleProcess === proc.id;
                  return (
                    <button
                      key={proc.id}
                      type="button"
                      onClick={() => setSampleProcess(proc.id)}
                      className={`pb-3 text-sm font-black transition border-b-2 ${
                        active
                          ? 'border-brand-600 text-brand-600'
                          : 'border-transparent text-[#6B7872] hover:text-[#14211D]'
                      }`}
                    >
                      {proc.name[language]}
                    </button>
                  );
                })}
              </div>

              {/* Color Dots for Selected Process */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {processColors.map((c) => {
                    const selected = c.id === activeSampleColor?.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.name[language]}
                        aria-label={c.name[language]}
                        onClick={() => setSampleColorId(c.id)}
                        className={`h-7 w-7 rounded-full border transition ${
                          selected
                            ? 'scale-110 ring-2 ring-brand-600 ring-offset-2 ring-offset-[#EEF1EC] border-white'
                            : 'border-black/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#ccc' }}
                      />
                    );
                  })}
                </div>

                {/* Selected Color Metadata & Matte/Gloss Switch */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#4E5B55]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-[#14211D]">{activeSampleColor?.name[language]}</span>
                    <span>·</span>
                    <span>
                      {L('单根最长', 'Max length', '最長')} {sampleMaxLength} mm
                    </span>
                    <span>·</span>
                    <span>
                      {sampleCutEnds.length === 2
                        ? L('可选截面本色 / 截面同色', 'Natural or colored ends', '素地/同色断面選択可')
                        : sampleCutEnds[0] === 'colored'
                          ? L('截面同色', 'Colored cut ends', '同色断面')
                          : L('截面本色', 'Natural cut ends', '素地断面')}
                    </span>
                  </div>

                  {sampleFinishes.length > 1 && (
                    <div className="inline-flex rounded-full border border-[#D4DAD1] bg-white p-0.5">
                      {sampleFinishes.map((fin) => (
                        <button
                          key={fin}
                          type="button"
                          onClick={() => setSampleAnodizedFinish(fin)}
                          className={`rounded-full px-3 py-1 text-[11px] font-black transition ${
                            sampleAnodizedFinish === fin ? 'bg-brand-600 text-white' : 'text-[#5C6A64]'
                          }`}
                        >
                          {fin === 'matte' ? L('哑光', 'Matte', 'マット') : L('亮光', 'Gloss', '光沢')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 17-Color Sample Pack Card -> Taobao */}
              <div className="rounded-2xl border border-[#DCE1D9] bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-lg font-black text-[#14211D]">
                        {L('17 色实物样品套装', '17-Color Physical Swatch Pack', '17色実物サンプルセット')}
                      </span>
                      <span className="text-xl font-black text-brand-600">¥35</span>
                    </div>
                    <p className="mt-1 text-xs font-medium leading-relaxed text-[#62706A]">
                      {L(
                        '含 11 色喷砂阳极氧化 + 6 色高定水性漆铝样板',
                        '11 anodized + 6 custom water-based paint plates',
                        'アルマイト11色＋水性塗装6色プレート',
                      )}
                    </p>
                  </div>
                  <a
                    href={TAOBAO_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 py-3 text-xs font-black text-white shadow-md shadow-brand-600/15 transition hover:bg-brand-700 sm:text-sm"
                  >
                    <span>{L('去淘宝选购', 'Order on Taobao', '淘宝で購入')}</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#37453F]">
                <span>
                  {L(
                    '2020 / 3030 彩色铝型材 100mm 样段 ¥6 起 · 桦木海洋板样板 ¥49 起',
                    '2020 / 3030 100mm profile sample cuts from ¥6 · Birch marine samples from ¥49',
                    '2020/3030形材100mmカット見本 ¥6〜 · バーチ板見本 ¥49〜',
                  )}
                </span>
                <Link to="/section/samples" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                  <span>{L('查看全部样段清单', 'All Sample Packs', 'サンプル一覧')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SCREEN 6: 配件与定制相框 + 3 步直达车间 + 深松绿页脚
      ===================================================================== */}
      <section id="home-hardware" className="scroll-mt-20 bg-white py-16 sm:py-20 border-b border-[#E6E8E2]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-[#14211D] sm:text-3xl">
                {L('配件与特色加工', 'Hardware, Milling & Custom Frames', '専用金具・特殊加工・額縁')}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#5C6A64]">
                {L('从一个同色角码、一根开槽立柱，到一幅实木贴皮铝合金画框。', 'From a single colored corner bracket to custom-milled uprights and art frames.', '同色ブラケット1個からA柱フライス加工、特注アートフレームまで。')}
              </p>
            </div>
            <Link to="/catalog" className="inline-flex items-center gap-1 text-sm font-black text-brand-600 hover:underline">
              <span>{L('查看完整配件价格图册 →', 'Browse Full Hardware Catalog →', '金具価格カタログを見る →')}</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: L('连接件与紧固件', 'Connectors & Fasteners', '接続金具＆ねじ類'),
                desc: L('角码、隐藏连接件、端盖、脚轮，按规格独立加购', 'Brackets, hidden joints, end caps & casters', 'ブラケット・隠し金具・キャップ'),
                img: '/images/accessories/color-aluminum-01.jpg',
                to: '/product/accessory',
              },
              {
                title: L('A 柱铣型开槽', 'A-Pillar Slot Milling', 'A柱溝フライス加工'),
                desc: L('25mm 孔距窄面单/双排与加宽单排，层高自由调', '25 mm pitch single/double vertical slot arrays', '25mmピッチ棚柱スリット加工'),
                img: '/images/a-pillar-main.jpg',
                to: '/section/a-pillar-milling',
              },
              {
                title: L('洞洞板专属挂件', 'Pegboard Accessories', '有孔ボード専用金具'),
                desc: L('免打孔铝合金挂杆、长短挂钩与定长置物盘', 'No-drill rods, short/long hooks & display trays', 'ロッド・フック・カスタムトレー'),
                img: '/images/accessories/pegboard-01.jpg',
                to: '/section/pegboard-accessories',
              },
              {
                title: L('铝合金 / 实木相框', 'Custom Art Frames', 'カスタムアートフレーム'),
                desc: L('铝合金、实木及铝木复合画框，按内径厘米计价包邮', 'Aluminum, solid wood & wood-veneer frames', 'アルミ・無垢材・木目フレーム'),
                img: '/images/catalog/art-frame.jpg',
                to: '/product/p4',
              },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex flex-col overflow-hidden rounded-[1.5rem] border border-[#E4E7E0] bg-[#FAFBF8] transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="aspect-[16/10] overflow-hidden bg-white">
                  <img
                    src={item.img}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-black text-[#14211D]">{item.title}</h3>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600 transition group-hover:translate-x-0.5" />
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#61706A]">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          Delivered-cases gallery — hidden until real photos are supplied.
          Flip SHOW_DELIVERED_CASES (top of this file) to true to activate.
      ===================================================================== */}
      {SHOW_DELIVERED_CASES && (
      <section id="home-delivered" className="scroll-mt-20 bg-white py-14 sm:py-20 border-b border-[#E6E8E2]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <h2 className="text-2xl font-black tracking-tight text-[#14211D] sm:text-3xl">
              {L('已交付实拍案例', 'Delivered & Built', '納品実例')}
            </h2>
            <p className="mt-1 text-sm font-medium text-[#5C6A64]">
              {L('真实客户到货安装后的成品，尺寸与配色可供参考。', 'Real customer builds with dimensions and finishes for reference.', '実際のお客様の納品後の完成例です。')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {([
              { name: L('三列开放架 · 松绿', '3-bay open rack · pine green', '3列オープンラック'), size: '1200×400×2000 mm', img: '' },
              { name: L('八百库衣柜 · 直排', '800-ku wardrobe · straight', '八百庫ワードローブ'), size: '2000×600×2400 mm', img: '' },
              { name: L('书桌洞洞板墙', 'Pegboard desk wall', '有孔ボードデスク壁'), size: '1500×900 mm', img: '' },
              { name: L('移动推车 · 白', 'Rolling cart · white', '移動ワゴン'), size: '600×400×900 mm', img: '' },
              { name: L('L 型转角衣柜', 'L-corner wardrobe', 'L字ワードローブ'), size: '1600+900×600×2400 mm', img: '' },
              { name: L('客厅整墙书架', 'Living room wall shelf', 'リビング壁面書棚'), size: '2800×320×2200 mm', img: '' },
            ]).map((c, i) => (
              <figure key={i} className="group overflow-hidden rounded-2xl border border-[#E6E8E2] bg-[#FAFBF8]">
                <div className="flex aspect-[4/5] w-full items-center justify-center overflow-hidden bg-[#EEF1EC]">
                  {c.img ? (
                    <img src={c.img} alt={c.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 border-2 border-dashed border-[#D8DED6] text-center text-[#A9B3AC]">
                      <span className="text-[11px] font-black">{L('待填实拍图', 'Photo TBD', '写真待ち')}</span>
                      <span className="text-[10px] font-bold">{c.size}</span>
                    </div>
                  )}
                </div>
                <figcaption className="p-3">
                  <div className="truncate text-xs font-black text-[#14211D]">{c.name}</div>
                  <div className="mt-0.5 text-[10px] font-bold text-[#828F89]">{c.size}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* 3-Step Direct-to-Workshop Process */}
      <section id="home-workflow" className="bg-[#EAECE7] py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-8 space-y-6">
              <h2 className="text-2xl font-black tracking-tight text-[#14211D] sm:text-3xl">
                {L('从尺寸到生产，自己就能完成。', 'From dimensions to CNC workshop, all in your browser.', '寸法指定から工場加工まで、オンラインで完結。')}
              </h2>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                {[
                  {
                    step: '01',
                    title: L('选规格，定尺寸', 'Pick Specs & Dimensions', '仕様と寸法を決める'),
                    desc: L('网页调宽高、切单根型材，或用 3D 设计器拼装 / 导入 STEP 文件。', 'Adjust rack sizes, cut single bars, or import STEP assemblies in 3D.', 'Webでサイズ調整、または3DデザイナーでSTEP読込・自由設計。'),
                  },
                  {
                    step: '02',
                    title: L('核对透明到手价', 'Review Transparent Pricing', '明細と送料を確認'),
                    desc: L('实时列出每根材料、每处打孔攻丝、分项配件与全国各省物流运费。', 'See every profile, hole fee, categorized hardware SKU and courier rate.', '材料・穴加工・個別パーツ単価と配送先別送料を即座に表示。'),
                  },
                  {
                    step: '03',
                    title: L('确认后交给车间', 'Direct to Factory Floor', 'そのまま工場で製作・出荷'),
                    desc: L('系统自动生成带孔位坐标的生产工单 PDF，源头车间按清单加工直发。', 'Auto-generates dimensioned production PDFs for our CNC workshop.', '穴座標付きの生産指示書PDFを自動生成し、自社工場から直送。'),
                  },
                ].map((s) => (
                  <div key={s.step} className="rounded-2xl border border-[#DCE1D9] bg-white/80 p-5">
                    <div className="text-xs font-black tracking-widest text-brand-600">{s.step}</div>
                    <h3 className="mt-1.5 text-base font-black text-[#14211D]">{s.title}</h3>
                    <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#5A6862]">{s.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="overflow-hidden rounded-[1.75rem] border border-white/70 bg-white shadow-lg">
                <img
                  src="/images/catalog-editorial/factory.jpg"
                  alt={L('萌开了源头 CNC 加工车间', 'Mengkaile CNC Machining Workshop', '萌开了自社CNC加工工場')}
                  loading="lazy"
                  decoding="async"
                  className="h-52 w-full object-cover sm:h-60"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Deep Pine-Green Footer */}
      <footer className="bg-brand-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-8 border-b border-white/10 pb-10 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-xl font-black text-brand-600">
                M
              </div>
              <div>
                <div className="text-lg font-black tracking-tight">
                  {L('萌开了家居 · 源头工厂直供', 'MENGKAILE HOME · FACTORY DIRECT', '萌开了家居 · 工場直販')}
                </div>
                <div className="text-[11px] font-bold tracking-[0.22em] text-brand-200/75">
                  MENGKAILE ALUMINUM &amp; MODULAR HOME
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-bold text-brand-100/85">
              <button type="button" onClick={() => jumpTo('home-furniture')} className="hover:text-white">
                {L('模块化家具', 'Modular Furniture', 'モジュール家具')}
              </button>
              <button type="button" onClick={() => jumpTo('home-profiles')} className="hover:text-white">
                {L('定制铝型材', 'Aluminum Profiles', 'アルミ形材')}
              </button>
              <button type="button" onClick={() => jumpTo('home-boards')} className="hover:text-white">
                {L('洞洞板与海洋板', 'Pegboards & Panels', '有孔ボード・板材')}
              </button>
              <button type="button" onClick={() => jumpTo('home-colors')} className="hover:text-white">
                {L('17色工艺与色样', '17 Colors & Swatches', '17色サンプル')}
              </button>
              <Link to="/catalog" className="hover:text-white">
                {L('2026 电子价格图册', '2026 Price Catalog', '2026 価格カタログ')}
              </Link>
              <Link to="/quick-quote" className="hover:text-white">
                {L('快速报价表', 'Quick Quote', 'クイック見積')}
              </Link>
              <a href={TAOBAO_STORE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-white">
                <span>{L('淘宝官方店铺', 'Taobao Store', '公式淘宝店')}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => setShowWeChatModal(true)}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-white hover:bg-white/20"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{L('微信客服：19821200413', 'WeChat: 19821200413', 'WeChat: 19821200413')}</span>
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-col justify-between gap-2 text-[11px] font-medium text-brand-200/60 sm:flex-row">
            <span>© {new Date().getFullYear()} 萌开了家居 (mengkaile.top) · 铝合金型材、洞洞板与模块化家具源头定制工厂</span>
            <span>{L('全国物流直发（普通快递 / 德邦 / 顺丰 / 安能） · 支持增值税普票与专票', 'Nationwide Courier & Freight Shipping · VAT Invoice Available', '全国配送対応・インボイス発行可能')}</span>
          </div>
        </div>
      </footer>

      {/* WeChat Support QR Modal */}
      {showWeChatModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowWeChatModal(false)}
        >
          <div
            className="relative w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowWeChatModal(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="text-xs font-black uppercase tracking-widest text-brand-600">MENGKAILE SUPPORT</div>
            <h3 className="mt-1 text-lg font-black text-[#14211D]">
              {L('添加微信客服咨询', 'WeChat Customer Support', 'WeChatカスタマーサポート')}
            </h3>
            <p className="mt-1 text-xs font-bold text-[#5C6A64]">微信号 / 电话：19821200413</p>
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#E4E7E0] p-3">
              <img src="/images/wechat-qr.jpg" alt="WeChat QR" className="mx-auto h-48 w-48 object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;
