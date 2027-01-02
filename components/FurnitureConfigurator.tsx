import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import WardrobeEdgeToggle from './WardrobeEdgeToggle';
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, ChevronDown, Grid3X3, Ruler, Sparkles, Truck } from 'lucide-react';
import { Language, ProductType, User } from '../types';
import {
  buildCalligraphyCabinetTemplate,
  buildWardrobeTemplate,
  CALLIGRAPHY_MAX_HEIGHT_MM,
  CALLIGRAPHY_MAX_LENGTH_MM,
  CalligraphyOpeningSide,
  DIY_TEMPLATE_STORAGE_PREFIX,
  getCalligraphyCabinetDimensions,
  getCalligraphyColumnLimit,
  getCalligraphyGridForBounds,
  getCalligraphyInnerDepthMm,
  getCalligraphyMinLengthMm,
  getWardrobeColumnLimit,
  getWardrobeProfileCount,
  getWardrobeStorageLayerLimit,
  MAX_FURNITURE_PROFILE_MM,
  ParametricTemplatePayload,
  WardrobeFrameOption,
  WardrobeBaseOption,
  WardrobeEdgeOption,
} from '../utils/parametricFurniture';
import { DESIGNER_SHIPPING_PROVINCES, estimateDesignerShipping } from '../utils/designerLandedEstimate';
import { SHIPPING_METHOD_NAMES } from '../constants';
import { useProfileMaterialPricing } from './useProfileMaterialPricing';
import DisplayRackConfigurator from './DisplayRackConfigurator';

const CornerWardrobeConfigurator = React.lazy(() => import('./CornerWardrobeConfigurator'));

type DesignerPricingModule = {
  completeParametricFurnitureTemplate: (payload: ParametricTemplatePayload) => { items: any[] };
  calculatePrice: (item: any, user?: User | null) => number;
};

interface FurnitureConfiguratorProps {
  initialCorner?: boolean;
  initialAdvice?: {length?:number;width?:number;height?:number;wheels?:boolean};
  language: Language;
  type: ProductType.CALLIGRAPHY_CABINET | ProductType.WARDROBE | ProductType.DISPLAY_RACK_3_0;
  user?: User | null;
}

const COPY = {
  cn: {
    gridMode: '按层数和列数', sizeMode: '按空间上限', columns: '列数', layers: '层数',
    totalLength: '最长不能超过 (mm)', totalWidth: '整体宽/深 (mm)', totalHeight: '最高不能超过 (mm)',
    generatedSize: '实际生成尺寸', requestedLimit: '这里填写柜体允许占用的最大长度和最大高度。系统会在不超过这两个上限的前提下，生成可容纳最多列、最多层篓子的完整柜体；实际尺寸通常小于输入值，并非按输入尺寸严丝合缝定做。舒法特柜最长不超过3150mm、最高不超过1600mm。',
    calligraphyTitle: '舒法特篓子柜参数化生成', calligraphyHint: '每格按300×420×100mm篓子预留；可选择300mm短边朝前或420mm长边朝前，中间承托层距130mm。',
    openingLabel: '篓子开口方向', openingShort: '短边开口 · 300mm朝前', openingLong: '长边开口 · 420mm朝前',
    openingShortHint: '篓子竖着放，420mm进深，柜深460mm', openingLongHint: '篓子横着放，300mm进深，柜深340mm',
    openingNote: '切换开口方向会同时改变列宽和柜体深度：长边开口每格更宽、柜体更浅，同样的最大长度下可容纳的列数更少。',
    depthLabel: '柜深',
    wardrobeTitle: '参数化八百库框架', wardrobeHint: '可选择N列，系统沿正面总长平均分配每列宽度；每列每个收纳层生成完整四边层框和一块内嵌12mm UV层板，相邻列共享中间深度横杆。任一型材最长不超过3150mm，进入设计器后会自动启用柜门。',
    length: '长 (mm)', width: '宽/深 (mm)', height: '高 (mm)',
    wardrobeLayers: '中间层板层数', wardrobeColumnWidth: '平均列宽', wardrobeGenerated: '实际型材数量',
    profileSummary: '型材配置', machiningSummary: '加工配置',
    calligraphyProfiles: '全部2020；最底和最顶各有一层与横梁同高的框架深度梁且不装层板托；中间每层每道分隔线共用一根420mm承托梁并安装层板托；顶部为12mm海洋板，超过2440mm时在型材分隔线上自动分成两片。',
    calligraphyMachining: '5层柜共有底框+5层篮筐承托+顶框共7层深度梁；孔位从底端130mm起按130mm递增，最后一孔距立柱顶端65mm；原框架型材两端攻丝并默认配螺丝；每层每列背面另加同高2020横梁，两端使用1号角码，不打孔攻丝。',
    wardrobeProfiles: 'N列沿正面总长等分并生成N+1道前后2040立柱边界。上下框使用贯通前后横梁和每道边界的深度梁；每个中间收纳层的前后横杆按列分段，避免穿过中间立柱，相邻列共享边界深度横杆，因此每列都形成完整四边框。每个四边框内嵌一块12mm UV层板，板长和板宽分别比框内净空小2mm。',
    wardrobeMachining: '收纳层在上下框之间均匀分布；前后2020横杆均接在2040宽面外侧槽位，与柜体外缘齐平。每根分段横杆和共享深度横杆都在各自立柱接点使用1号角码，角码两条90°贴边分别紧贴横杆和立柱。层框不做打孔攻丝连接，2040立柱也不增加对应层孔。每块12mm UV层板四周各留1mm，并自动配8套12mm板专用层板托套装，每套含1只托及配套螺丝，2元/套。设计器会识别各列正面框架，可继续添加外框四周和相邻门间均留3mm的柜门。',
    generate: '生成并进入3D设计器', editable: '3D设计器将在新标签页打开；生成后可继续移动、改尺寸、改孔位并人工审核。',
    supportPricing: '层板托按实际长度计价：喷砂氧化本色8元/米，彩色截面本色10元/米，彩色截面彩色12元/米。',
  },
  en: {
    gridMode: 'Rows & columns', sizeMode: 'Space limits', columns: 'Columns', layers: 'Layers',
    totalLength: 'Maximum allowed length (mm)', totalWidth: 'Fixed depth (mm)', totalHeight: 'Maximum allowed height (mm)',
    generatedSize: 'Generated size', requestedLimit: 'Enter the maximum length and height the cabinet may occupy. The system generates the complete cabinet with the most basket columns and layers that fit within both limits. The actual size will usually be smaller than the entered limits; it is not built to match them exactly. The cabinet is capped at 3150 mm long and 1600 mm high.',
    calligraphyTitle: 'Parametric calligraphy basket cabinet', calligraphyHint: 'Each bay fits a 300×420×100 mm basket with either the 300 mm short side or the 420 mm long side facing front; intermediate support pitch is 130 mm.',
    openingLabel: 'Basket opening face', openingShort: 'Short side · 300 mm front', openingLong: 'Long side · 420 mm front',
    openingShortHint: 'Basket stands in, 420 mm deep, cabinet 460 mm', openingLongHint: 'Basket lies across, 300 mm deep, cabinet 340 mm',
    openingNote: 'Changing the opening face changes both bay width and cabinet depth: the long-side opening makes every bay wider and the cabinet shallower, so fewer columns fit into the same maximum length.',
    depthLabel: 'Depth',
    wardrobeTitle: 'Parametric wardrobe frame', wardrobeHint: 'Choose N columns and the system divides the front length evenly. Every storage level in every column receives a complete four-sided frame and an inset 12mm UV shelf board, with adjacent columns sharing the middle depth rail. No profile may exceed 3150 mm. Cabinet doors are enabled automatically in the designer.',
    length: 'Length (mm)', width: 'Width/depth (mm)', height: 'Height (mm)',
    wardrobeLayers: 'Intermediate shelf levels', wardrobeColumnWidth: 'Average column width', wardrobeGenerated: 'Total profiles',
    profileSummary: 'Profile configuration', machiningSummary: 'Machining',
    calligraphyProfiles: 'All 2020. Frame-only depth rails sit level with the bottom and top cross rails and receive no shelf supports. Every intermediate basket level has one shared 420 mm support rail per divider. The 12 mm marine-board top is split on a supported profile divider when the cabinet exceeds 2440 mm.',
    calligraphyMachining: 'A five-layer cabinet has seven depth levels. Upright holes start 130 mm from the bottom, repeat every 130 mm, and the final hole is 65 mm from the upright top. Original frame profiles are tapped at both ends with screws prefilled. Each intermediate level has one rear 2020 rail per bay, joined to posts by No.1 brackets at both ends without drilling or tapping.',
    wardrobeProfiles: 'N columns are divided evenly along the front length and use N+1 front/rear 2040 post boundaries. Top and bottom frames keep continuous front/rear rails plus one depth rail at every boundary. At each internal level, front/rear rails are split by column so they cannot pass through divider posts, while neighboring columns share their boundary depth rail; every column is therefore a closed four-sided frame. Each frame receives one inset 12mm UV board, 2mm smaller than the clear opening in both dimensions.',
    wardrobeMachining: 'Storage levels are evenly spaced between the top and bottom frames. Front and rear 2020 rails use the outer groove of each 2040 wide face, flush with the cabinet edges. Every segmented rail and shared depth rail uses a No.1 bracket at each post contact, with both perpendicular seating edges flush to the rail and post. Shelf-frame drill-and-tap machining and matching post holes are omitted. Every 12mm UV board has a 1mm gap on all four sides and eight shelf support kits at ¥2 each (one support and matching screws). The designer can detect each front bay and add doors with 3mm around the outer frame and 3mm between neighboring leaves.',
    generate: 'Generate in 3D designer', editable: 'The 3D designer opens in a new tab; the generated assembly remains editable and must be reviewed before ordering.',
    supportPricing: 'Shelf supports are priced by actual length: sandblasted natural anodized ¥8/m, colored with a natural section ¥10/m, and colored with a colored section ¥12/m.',
  },
  jp: {
    gridMode: '段数・列数で指定', sizeMode: '設置上限で指定', columns: '列数', layers: '段数',
    totalLength: '超えられない最大全長 (mm)', totalWidth: '固定奥行 (mm)', totalHeight: '超えられない最大高さ (mm)',
    generatedSize: '生成寸法', requestedLimit: 'キャビネットを設置できる最大全長と最大高さを入力してください。両方の上限を超えない範囲で、かごの列数・段数が最大になる完成形を生成します。実寸は通常、入力した上限より小さく、入力寸法ぴったりに製作する指定ではありません。最大長さは3150mm、最大高さは1600mmです。',
    calligraphyTitle: '書道バスケット棚のパラメトリック生成', calligraphyHint: '各区画は300×420×100mm。300mm短辺を前にするか420mm長辺を前にするか選べます。中間棚受けピッチは130mmです。',
    openingLabel: 'かごの開口面', openingShort: '短辺開口・300mmが前面', openingLong: '長辺開口・420mmが前面',
    openingShortHint: 'かご縦置き、奥行420mm、棚奥行460mm', openingLongHint: 'かご横置き、奥行300mm、棚奥行340mm',
    openingNote: '開口面を変えると区画幅と棚奥行が同時に変わります。長辺開口は1区画が広く棚が浅くなり、同じ最大全長では列数が減ります。',
    depthLabel: '奥行',
    wardrobeTitle: 'パラメトリックワードローブ枠', wardrobeHint: 'N列を選ぶと正面全長を均等に分割します。各列の各収納段に完全な四辺棚枠と12mm UV棚板を内蔵し、隣接列は中央の奥行材を共有します。形材は最長3150mmで、デザイナーでは扉機能が自動で有効になります。',
    length: '長さ (mm)', width: '幅／奥行 (mm)', height: '高さ (mm)',
    wardrobeLayers: '中間棚板の段数', wardrobeColumnWidth: '平均列幅', wardrobeGenerated: '形材の合計本数',
    profileSummary: 'プロファイル構成', machiningSummary: '加工構成',
    calligraphyProfiles: '全て2020。最下部と最上部は横材と同じ高さの枠用奥行材で棚受けなし。中間の各かご段は仕切り線ごとに420mm棚受け材を1本共有。12mmマリンボード天板は2440mmを超える場合、形材仕切り上で2枚に分割します。',
    calligraphyMachining: '5段棚は下枠＋かご5段＋上枠の計7段。縦柱の穴は下端130mmから130mm間隔で、最後の穴から上端までは65mm。既存枠材は両端タップし、ねじを初期配置。各中間段・各列の背面に同じ高さの2020横材を追加し、両端を1号ブラケットで柱に接続します。追加横材は穴あけ・タップ不要です。',
    wardrobeProfiles: '正面全長をN列に均等分割し、前後にN+1本ずつの2040境界柱を配置します。上下枠は連続した前後横材と各境界の奥行材で構成。中間段の前後横材は列ごとに分割して中間柱との干渉を防ぎ、隣接列は境界奥行材を共有するため、各列が完全な四辺枠になります。各四辺枠には、内寸より長さ・幅を各2mm小さくした12mm UV棚板を1枚内蔵します。',
    wardrobeMachining: '収納段は上下枠の間に等間隔で配置し、前後の2020横材は2040幅広面の外側溝へ接続し、キャビネット外縁と揃えます。分割横材と共有奥行材の各柱接点に1号ブラケットを置き、直角2辺を横材と柱へ密着させます。棚枠の穴あけ・タップ接続と2040柱の対応穴は追加しません。12mm UV棚板は四周各1mmの隙間を取り、1枚ごとに棚受けセット（棚受け1個と取付ねじ）を8セット、単価2元で自動配置します。各列の正面枠には外枠四周と隣接扉間を3mm空けた扉を追加できます。',
    generate: '3Dデザイナーで生成', editable: '3Dデザイナーは新しいタブで開きます。生成後も移動・寸法・穴位置を編集し、注文前に確認できます。',
    supportPricing: '棚受けは実長で計算します：サンドブラスト・ナチュラルアルマイト8元/m、カラー・ナチュラル断面10元/m、カラー・カラー断面12元/m。',
  },
} as const;

const NumericInput: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}> = ({ label, value, min, max, onChange, disabled }) => (
  <label className="block">
    <span className="mb-2 block text-xs font-black uppercase tracking-wider text-slate-500">{label}</span>
    <DraftNumberInput
      data-testid={`furniture-input-${label}`}
      type="number"
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value) || min)}
      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-black text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:text-slate-400"
    />
  </label>
);

const openTemplateInDesigner = (payload: ParametricTemplatePayload) => {
  const token = `${payload.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  localStorage.setItem(`${DIY_TEMPLATE_STORAGE_PREFIX}${token}`, JSON.stringify(payload));
  const base = `${window.location.origin}${window.location.pathname}`;
  const url = `${base}#/diy-designer?template=${encodeURIComponent(token)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

const CabinetElevationPreview: React.FC<{
  isCalligraphy: boolean;
  lengthMm: number;
  depthMm: number;
  heightMm: number;
  columns: number;
  layers: number;
  baseOption?: WardrobeBaseOption;
  frameLabel?: string;
  language: Language;
}> = ({ isCalligraphy, lengthMm, depthMm, heightMm, columns, layers, baseOption = 'none', frameLabel, language }) => {
  const safeL = Math.max(200, lengthMm);
  const safeH = Math.max(200, heightMm);
  const maxW = 250;
  const maxH = 152;
  const scale = Math.min(maxW / safeL, maxH / safeH);
  const w = Math.max(48, safeL * scale);
  const h = Math.max(44, safeH * scale);
  const x0 = (330 - w) / 2;
  const y0 = 26 + (maxH - h) / 2;
  const postW = Math.max(2.5, Math.min(5, (frameLabel?.includes('3030') ? 30 : 20) * scale));
  const bayW = (w - postW * (columns + 1)) / Math.max(1, columns);
  const innerH = Math.max(10, h - postW * 2);

  return (
    <svg
      viewBox="0 0 330 212"
      className="mx-auto w-full max-w-sm"
      role="img"
      data-testid="furniture-elevation-preview"
      aria-label={`${lengthMm} × ${depthMm} × ${heightMm} mm`}
    >
      {/* Dimension lines */}
      <g fill="none" stroke="#94a3b8" strokeWidth="1">
        <path d={`M${x0} ${y0 - 6}v-6 M${x0} ${y0 - 9}h${w} M${x0 + w} ${y0 - 6}v-6`} />
        <path d={`M${x0 + w + 6} ${y0}h6 M${x0 + w + 9} ${y0}v${h} M${x0 + w + 6} ${y0 + h}h6`} />
      </g>
      <g fontSize="10.5" fontWeight="700" textAnchor="middle" fill="#475569">
        <text x={x0 + w / 2} y={y0 - 13}>{lengthMm} mm</text>
        <text transform={`translate(${x0 + w + 21} ${y0 + h / 2}) rotate(90)`}>{heightMm} mm</text>
      </g>

      {/* Top marine board cap for Calligraphy cabinet */}
      {isCalligraphy && (
        <rect x={x0 - 1} y={y0 - 3.5} width={w + 2} height={3.5} rx={1} fill="#d97706" opacity="0.85" />
      )}

      {/* Cabinet interior backdrop */}
      <rect x={x0} y={y0} width={w} height={h} rx={2} fill="#f8fafc" stroke="#334155" strokeWidth={postW} />

      {/* Top & bottom inset boards for Wardrobe */}
      {!isCalligraphy && (
        <>
          <rect x={x0 + postW / 2} y={y0 + postW / 2} width={w - postW} height={2.5} fill="#cbd5e1" />
          <rect x={x0 + postW / 2} y={y0 + h - postW / 2 - 2.5} width={w - postW} height={2.5} fill="#cbd5e1" />
        </>
      )}

      {/* Column divider posts */}
      {Array.from({ length: Math.max(0, columns - 1) }, (_, idx) => {
        const px = x0 + postW + (idx + 1) * bayW + idx * postW + postW / 2;
        return <line key={`col-${idx}`} x1={px} y1={y0} x2={px} y2={y0 + h} stroke="#475569" strokeWidth={postW * 0.85} />;
      })}

      {/* Horizontal shelves / basket levels */}
      {Array.from({ length: Math.max(0, layers) }, (_, layerIdx) => {
        const ratio = (layerIdx + 1) / (layers + 1);
        const sy = y0 + h - postW - innerH * ratio;
        return (
          <g key={`lvl-${layerIdx}`}>
            <line x1={x0 + postW / 2} y1={sy} x2={x0 + w - postW / 2} y2={sy} stroke={isCalligraphy ? '#3b82f6' : '#64748b'} strokeWidth={isCalligraphy ? 1.6 : 2.2} />
            {isCalligraphy && bayW > 10 && Array.from({ length: columns }, (_, cIdx) => {
              const bx = x0 + postW * (cIdx + 1) + bayW * cIdx + 2;
              const bw = Math.max(4, bayW - 4);
              const bh = Math.min(12, Math.max(4, (innerH / (layers + 1)) * 0.62));
              return (
                <rect
                  key={`basket-${layerIdx}-${cIdx}`}
                  x={bx}
                  y={sy - bh - 0.8}
                  width={bw}
                  height={bh}
                  rx={1.5}
                  fill="#dbeafe"
                  stroke="#60a5fa"
                  strokeWidth="0.9"
                />
              );
            })}
          </g>
        );
      })}

      {/* Base casters or adjustable feet */}
      {!isCalligraphy && baseOption === 'caster' && (
        <g fill="#334155">
          <circle cx={x0 + 8} cy={y0 + h + 5.5} r={3.8} />
          <circle cx={x0 + w - 8} cy={y0 + h + 5.5} r={3.8} />
        </g>
      )}
      {!isCalligraphy && baseOption === 'foot' && (
        <g stroke="#475569" strokeWidth="2">
          {Array.from({ length: columns + 1 }, (_, idx) => {
            const fx = idx === 0 ? x0 + 4 : idx === columns ? x0 + w - 4 : x0 + postW + idx * bayW + (idx - 0.5) * postW;
            return <path key={`foot-${idx}`} d={`M${fx} ${y0 + h}v5 M${fx - 3.5} ${y0 + h + 5}h7`} />;
          })}
        </g>
      )}

      {/* Footer caption */}
      <text x="165" y="204" fontSize="10" fontWeight="700" textAnchor="middle" fill="#64748b">
        {language === 'cn'
          ? `正面结构示意 · 进深 ${depthMm} mm · ${columns} 列${isCalligraphy ? ` × ${layers} 层篓位` : ` · ${layers} 层中间层板`}`
          : language === 'jp'
            ? `正面構造図 · 奥行 ${depthMm} mm · ${columns} 列 × ${layers} 段`
            : `Front elevation · Depth ${depthMm} mm · ${columns} col × ${layers} levels`}
      </text>
    </svg>
  );
};

const StandardFurnitureConfigurator: React.FC<{
  language: Language;
  type: ProductType.CALLIGRAPHY_CABINET | ProductType.WARDROBE;
  initialCorner?: boolean;
  initialAdvice?: FurnitureConfiguratorProps["initialAdvice"];
  user?: User | null;
}> = ({ language, type, initialAdvice, initialCorner, user }) => {
  const copy = COPY[language];
  const profilePricing = useProfileMaterialPricing();
  const [pricingMod, setPricingMod] = useState<DesignerPricingModule | null>(null);
  const [estimateProvince, setEstimateProvince] = useState('上海');
  useEffect(() => {
    let active = true;
    import('./DIYDesigner')
      .then((mod) => {
        if (active) {
          setPricingMod({
            completeParametricFurnitureTemplate: mod.completeParametricFurnitureTemplate,
            calculatePrice: mod.calculatePrice,
          });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  const isCalligraphy = type === ProductType.CALLIGRAPHY_CABINET;
  const [layout, setLayout] = useState<'straight' | 'corner'>(initialCorner ? 'corner' : 'straight');
  const corner = !isCalligraphy && layout === 'corner';
  const [mode, setMode] = useState<'grid' | 'size'>('grid');
  const [columns, setColumns] = useState(3);
  const [layers, setLayers] = useState(5);
  const [targetLength, setTargetLength] = useState(980);
  const [targetHeight, setTargetHeight] = useState(755);
  const [searchParams] = useSearchParams();
  const qLen = Number(searchParams.get('length'));
  const qWid = Number(searchParams.get('width'));
  const qHei = Number(searchParams.get('height'));
  const qCols = Number(searchParams.get('columns'));
  const qLayers = Number(searchParams.get('layers'));
  const [wardrobeLength, setWardrobeLength] = useState(
    (Number.isFinite(qLen) && qLen >= 200 && qLen <= 3150 ? Math.round(qLen) : 0) || initialAdvice?.length || 1200,
  );
  const [wardrobeWidth, setWardrobeWidth] = useState(
    (Number.isFinite(qWid) && qWid >= 200 && qWid <= 3150 ? Math.round(qWid) : 0) || initialAdvice?.width || 600,
  );
  const [wardrobeHeight, setWardrobeHeight] = useState(
    (Number.isFinite(qHei) && qHei >= 300 && qHei <= 3150 ? Math.round(qHei) : 0) || initialAdvice?.height || 2200,
  );
  const [wardrobeLayers, setWardrobeLayers] = useState(
    Number.isFinite(qLayers) && qLayers >= 0 && qLayers <= 8 ? Math.round(qLayers) : 5,
  );
  const [wardrobeColumns, setWardrobeColumns] = useState(
    Number.isFinite(qCols) && qCols >= 1 && qCols <= 6 ? Math.round(qCols) : 1,
  );
  const [wardrobeFrame, setWardrobeFrame] = useState<WardrobeFrameOption>(initialAdvice?.wheels ? '2047_2020' : '2040_2020');
  const [wardrobeBases, setWardrobeBases] = useState<Record<string, WardrobeBaseOption>>({ '2047_2020': 'caster', '3030': 'none' });
  const [wardrobeEdges, setWardrobeEdges] = useState<Record<string, WardrobeEdgeOption>>({ '2040_2020': 'open', '3030': 'open' });
  const wardrobeEdge = wardrobeFrame === '2020' ? 'open' : wardrobeFrame === '2047_2020' ? 'sealed' : wardrobeEdges[wardrobeFrame];
  const wardrobeBase = wardrobeFrame === '2020' || wardrobeFrame === '2040_2020' ? 'none' : wardrobeBases[wardrobeFrame];
  const [openingSide, setOpeningSide] = useState<CalligraphyOpeningSide>('short');
  const wardrobeLayerLimit = getWardrobeStorageLayerLimit(wardrobeHeight);
  const effectiveWardrobeLayers = Math.min(wardrobeLayers, wardrobeLayerLimit);
  const wardrobeColumnLimit = getWardrobeColumnLimit(wardrobeLength, wardrobeFrame);
  const effectiveWardrobeColumns = Math.min(wardrobeColumns, wardrobeColumnLimit);
  const wardrobeProfileCount = getWardrobeProfileCount(
    effectiveWardrobeColumns,
    effectiveWardrobeLayers,
    wardrobeFrame,
  );
  const wardrobeColumnWidthMm = Number((wardrobeLength / effectiveWardrobeColumns).toFixed(1));

  const calligraphyColumnLimit = getCalligraphyColumnLimit(openingSide);
  const effectiveCalligraphyColumns = Math.min(columns, calligraphyColumnLimit);
  const calligraphyMinLengthMm = getCalligraphyMinLengthMm(openingSide);
  const calligraphyDepthMm = getCalligraphyInnerDepthMm(openingSide);

  const calligraphyDimensions = useMemo(() => (
    mode === 'grid'
      ? getCalligraphyCabinetDimensions(effectiveCalligraphyColumns, layers, openingSide)
      : getCalligraphyGridForBounds(targetLength, targetHeight, openingSide)
  ), [effectiveCalligraphyColumns, layers, mode, openingSide, targetHeight, targetLength]);

  // The depth-rail length follows the selected opening face, so the profile
  // summary must show 420mm for a short-side opening and 300mm for a long one.
  const calligraphyProfilesCopy = copy.calligraphyProfiles.replace(
    /420(\s?)mm/g,
    `${calligraphyDepthMm}$1mm`,
  );

  const wardrobeDetails = wardrobeFrame === '2020'
    ? {
      profiles: {
        cn: '全2020立柱和横梁，12mm内嵌层板；不提供封边、轮子或杯脚。',
        en: 'All-2020 posts and rails with inset 12mm shelf boards; sealed faces, casters, and feet are unavailable.',
        jp: '全て2020支柱・横材と12mm内嵌棚板。溝なし封鎖面・キャスター・調整脚は選択できません。',
      }[language],
      machining: {
        cn: '在2040+2020基础上改为2020立柱。顶底前后横梁上下通孔连接立柱端面攻丝，侧向沉头孔从柜体外侧连接深度梁端面攻丝；取消深度梁向立柱的重复孔位。中间层板框沿用1号角码，可调节层高。',
        en: 'Replaces 2040 posts with 2020 posts. Top/bottom front and rear rails join tapped post ends via vertical through-holes and tapped depth rails via side countersunk holes. Intermediate shelf frames use No.1 brackets for adjustable shelf heights.',
        jp: '2040支柱を2020支柱に変更。上下の前後横材は上下貫通穴で支柱端面タップに接続し、側面皿穴で奥行材端面タップに接続します。中間棚枠は1号ブラケットで高さ調整可能です。',
      }[language],
    }
    : wardrobeFrame === '2040_2020'
    ? { profiles: copy.wardrobeProfiles, machining: wardrobeEdge === 'sealed' ? { cn: '中间层默认齐平，仅安装大弯柜门后前横梁内退20mm，使用1号角码接立柱内侧槽；12mm内嵌层板同步缩短20mm，层板托随板调整，预留大弯柜门空间。顶底框和后横梁保持原位。', en: 'Intermediate front rails are flush by default and recess 20mm only after inset doors are installed, with No.1 brackets on the inner post grooves. Inset 12mm boards shorten by 20mm and their supports follow. Top/bottom frames and rear rails stay unchanged for inset-door clearance.', jp: '中間前横材は標準で面一。インセット扉を取り付けた場合のみ20mm後退し、柱の内側溝に1号ブラケットで接続。12mm棚板と棚受けも調整し、インセット扉の空間を確保します。上下枠と後横材は変更しません。' }[language] : copy.wardrobeMachining }
    : wardrobeFrame === '2047_2020'
      ? {
        profiles: { cn: '2047立柱＋2020横梁，前后横梁使用2020-N1，封闭面朝外。保留等分列数和12mm UV内嵌层板，每块板配8个专用层板托。底部可选四角M8轮子、每根立柱M8调整脚或不选；柜体尺寸不含底部配件高度。按实际材料和加工计价。', en: '2047 posts with 2020 rails and outward-facing sealed 2020-N1 front and rear rails. Equal bays retain inset 12mm UV boards with eight supports each. Choose four corner M8 casters, M8 feet at every post, or none. Dimensions exclude base accessories. Priced by actual materials and machining.', jp: '2047柱＋2020横材。前後横材は2020-N1で溝なし面を外向きに配置。均等列と12mm UV棚板、1枚あたり8個の棚受けを維持します。四隅のM8キャスター、各柱のM8調整脚、またはなしを選択。寸法は底部パーツを含まず、実際の材料・加工で計算します。' }[language],
        machining: { cn: '顶部横梁压立柱，按 2047 两侧端孔 27 mm 中心距连接。顶部深度梁孔距端面 17 mm。中间前横梁齐平，底端中央孔攻 M8 安装底部配件。2047 适配的铰链支持全盖和半盖柜门，不支持内嵌柜门。', en: 'Top rails cap the posts at the 27 mm outer-bore spacing. Top depth-rail holes are 17 mm from each end. Intermediate front rails sit flush. The central bore at the base is tapped M8. The hinges for 2047 support full and half overlay doors only.', jp: '上部横材は柱の端孔の 27 mm ピッチに合わせ、上部奥行材の穴は端面から 17 mm に加工します。中間前横材は面一で、柱下端の中央穴は M8 タップです。2047 用のヒンジは全かぶせと半かぶせの扉に対応します。' }[language],
      }
      : {
        profiles: { cn: '全3030框架，复用3.0展示架的柜体结构，保留八百库等分列数与中间层板层数。中间层默认齐平，仅安装大弯柜门后前横梁内退30mm，以5号隐藏角码连接深度梁，为大弯门预留空间；中间层板前缘同步后退30mm。18mm海洋板全部内嵌，每板8套18mm层板托套装（¥2.5/套），不配置抽屉。按实际材料和加工计价。', en: 'All-3030 cabinet frame shared with the 3.0 rack, with wardrobe bays and storage levels. Intermediate front rails and boards are flush by default and recess 30mm only after inset doors are installed, with No.5 hidden brackets joining the depth rails. All 18mm marine boards are inset, with eight shelf support kits per board (¥2.5/kit). No drawers. Priced by actual materials and machining.', jp: '3.0展示棚と共通の3030キャビネット構造を使用し、八百库の均等列・収納段数を維持。中間段は標準で面一。インセット扉を取り付けた場合のみ前横材と棚板を30mm後退し、5号隠しブラケットで奥行材に接続。18mmマリンボードはすべて内嵌し、棚受けセットを8セットずつ配置（¥2.5/セット）。引き出しは含まず、実際の材料・加工で計算します。' }[language],
        machining: { cn: '顶底框不打孔，用立面1号角码连接，避开内嵌板；中间层按层高打孔攻丝。沿用展示架的连接规则：同一节点优先打孔攻丝，螺丝路径冲突处使用角码，避免两颗螺丝相撞。', en: 'Top and bottom frames use vertical-plane No.1 brackets without drilling, leaving inset boards clear; intermediate holes follow shelf heights. Drill-and-tap joints use corner brackets where screw paths would collide, following the rack connection rules.', jp: '上下枠は穴加工せず、縦面の1号ブラケットで接続。中間段は棚高さに合わせて穴あけ・タップ加工。同一節点でねじが干渉する接続には展示棚と同じブラケットを使用します。' }[language],
      };

  const currentPayload = useMemo(() => {
    if (corner) return null;
    try {
      return isCalligraphy
        ? buildCalligraphyCabinetTemplate(
          calligraphyDimensions.columns,
          calligraphyDimensions.layers,
          openingSide,
        )
        : buildWardrobeTemplate(
          wardrobeLength,
          wardrobeWidth,
          wardrobeHeight,
          effectiveWardrobeLayers,
          effectiveWardrobeColumns,
          wardrobeFrame,
          wardrobeBase,
          wardrobeEdge,
        );
    } catch {
      return null;
    }
  }, [
    corner,
    isCalligraphy,
    calligraphyDimensions.columns,
    calligraphyDimensions.layers,
    openingSide,
    wardrobeLength,
    wardrobeWidth,
    wardrobeHeight,
    effectiveWardrobeLayers,
    effectiveWardrobeColumns,
    wardrobeFrame,
    wardrobeBase,
    wardrobeEdge,
  ]);

  const estimatePayloadTotal = useMemo(() => {
    if (!pricingMod) return null;
    return (payload: ParametricTemplatePayload): number | null => {
      try {
        const completed = pricingMod.completeParametricFurnitureTemplate(payload);
        const total = completed.items.reduce((sum, item) => sum + pricingMod.calculatePrice(item, user), 0);
        return Number(total.toFixed(1));
      } catch {
        return null;
      }
    };
  }, [pricingMod, user, profilePricing]);

  const liveEstimate = useMemo(() => {
    if (!currentPayload || !pricingMod) return null;
    try {
      const completed = pricingMod.completeParametricFurnitureTemplate(currentPayload);
      const subtotal = Number(
        completed.items.reduce((sum, item) => sum + pricingMod.calculatePrice(item, user), 0).toFixed(1),
      );
      const shipping = estimateProvince
        ? estimateDesignerShipping(completed.items, subtotal, estimateProvince, user)
        : null;
      return { subtotal, shipping, partCount: completed.items.length };
    } catch {
      return null;
    }
  }, [currentPayload, pricingMod, user, profilePricing, estimateProvince]);

  const generate = () => {
    const payload = currentPayload || (isCalligraphy
      ? buildCalligraphyCabinetTemplate(
        calligraphyDimensions.columns,
        calligraphyDimensions.layers,
        openingSide,
      )
      : buildWardrobeTemplate(
        wardrobeLength,
        wardrobeWidth,
        wardrobeHeight,
        effectiveWardrobeLayers,
        effectiveWardrobeColumns,
        wardrobeFrame,
        wardrobeBase,
        wardrobeEdge,
      ));
    openTemplateInDesigner(payload);
  };

  return (
    <div data-numeric-scope data-testid={`furniture-configurator-${isCalligraphy ? 'calligraphy' : 'wardrobe'}`} className="space-y-6 rounded-[2.5rem] border border-slate-100 bg-white p-5 shadow-xl sm:p-8">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          {isCalligraphy ? <Grid3X3 className="h-6 w-6" /> : <Box className="h-6 w-6" />}
        </span>
        <div>
          <h3 className="text-2xl font-black text-slate-900">{isCalligraphy ? copy.calligraphyTitle : copy.wardrobeTitle}</h3>
          {corner ? <p className="mt-2 text-sm font-medium leading-relaxed text-slate-500">
            {{ cn: '一体式 L 型框架，各列层板等高，顶层和底层也铺满。', en: 'One L-shaped frame with matching shelf heights. Every bay includes inset shelves, a base and a top.', jp: '一体型のL字フレームです。棚の高さを揃え、全区画に底板・天板と棚板を取り付けます。' }[language]}
          </p> :
          <p className="mt-2 text-sm font-medium leading-relaxed text-slate-500">{isCalligraphy ? copy.calligraphyHint : (wardrobeFrame === '3030' ? ({ cn: '选择柜体尺寸、等分列数和中间层板层数，生成可编辑的3030八百库。层板为18mm海洋板。', en: 'Choose cabinet dimensions, equal bays and intermediate storage levels to generate an editable 3030 wardrobe with 18mm marine boards.', jp: '寸法・均等列・中間収納段数を選んで、18mmマリンボード付きの編集可能な3030八百库を生成します。' }[language]) : copy.wardrobeHint)}</p>
          }
        </div>
      </div>

      {!isCalligraphy && <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
        {(['straight', 'corner'] as const).map(key => (
          <button key={key} data-testid={'wardrobe-' + key} type="button" aria-pressed={layout === key}
            className={`rounded-xl px-2 py-3 text-sm font-black transition ${layout === key ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-blue-700'}`}
            onClick={() => setLayout(key)}>
            {key === 'corner' ? { cn: 'L 型转角柜', en: 'L-shaped', jp: 'L型収納' }[language] : { cn: '直排柜', en: 'Straight', jp: '直線収納' }[language]}
          </button>
        ))}
      </div>}

      {corner ? <React.Suspense fallback={<div aria-busy="true" className="h-60 animate-pulse rounded-2xl bg-slate-50" />}>
        <CornerWardrobeConfigurator language={language} onGenerate={openTemplateInDesigner} estimatePayload={estimatePayloadTotal || undefined} />
      </React.Suspense> : <>
      {isCalligraphy ? (
        <>
          <div>
            <span className="mb-2 block text-xs font-black uppercase tracking-wider text-slate-500">{copy.openingLabel}</span>
            <div className="grid grid-cols-1 gap-2 rounded-2xl bg-slate-100 p-1.5 sm:grid-cols-2">
              {(['short', 'long'] as CalligraphyOpeningSide[]).map((side) => (
                <button
                  key={side}
                  type="button"
                  data-testid={`furniture-opening-${side}`}
                  onClick={() => setOpeningSide(side)}
                  className={`rounded-xl px-3 py-2.5 text-left transition ${openingSide === side ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}
                >
                  <span className="block text-xs font-black">{side === 'short' ? copy.openingShort : copy.openingLong}</span>
                  <span className={`mt-0.5 block text-[10px] font-bold ${openingSide === side ? 'text-blue-400' : 'text-slate-400'}`}>{side === 'short' ? copy.openingShortHint : copy.openingLongHint}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs font-bold text-slate-400">{copy.openingNote}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
            <button type="button" onClick={() => setMode('grid')} className={`rounded-xl px-3 py-2.5 text-xs font-black transition ${mode === 'grid' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>{copy.gridMode}</button>
            <button type="button" onClick={() => setMode('size')} className={`rounded-xl px-3 py-2.5 text-xs font-black transition ${mode === 'size' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}>{copy.sizeMode}</button>
          </div>
          {mode === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <NumericInput label={copy.columns} value={effectiveCalligraphyColumns} min={1} max={calligraphyColumnLimit} onChange={(value) => setColumns(Math.min(value, calligraphyColumnLimit))} />
              <NumericInput label={copy.layers} value={layers} min={1} max={11} onChange={setLayers} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <NumericInput label={copy.totalLength} value={targetLength} min={calligraphyMinLengthMm} max={CALLIGRAPHY_MAX_LENGTH_MM} onChange={setTargetLength} />
              <NumericInput label={copy.totalHeight} value={targetHeight} min={235} max={CALLIGRAPHY_MAX_HEIGHT_MM} onChange={setTargetHeight} />
            </div>
          )}
          <p className="text-xs text-slate-500">{language === 'cn' ? '中间层板层数不含顶板和底板；设为0时只保留顶、底两层。' : language === 'jp' ? '天板・底板を含みません。0段では天板と底板のみです。' : 'Excludes the top and bottom boards. Set to 0 for top and bottom only.'}</p>
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:grid-cols-4">
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.generatedSize}</div><div className="mt-1 font-black text-blue-950">{calligraphyDimensions.lengthMm} × {calligraphyDimensions.depthMm} × {calligraphyDimensions.heightMm}mm</div></div>
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.depthLabel}</div><div className="mt-1 font-black text-blue-950">{calligraphyDimensions.depthMm}mm / 内{calligraphyDepthMm}mm</div></div>
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.columns}</div><div className="mt-1 font-black text-blue-950">{calligraphyDimensions.columns}</div></div>
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.layers}</div><div className="mt-1 font-black text-blue-950">{calligraphyDimensions.layers}</div></div>
          </div>
          {mode === 'size' && <p className="text-xs font-bold text-amber-700">{copy.requestedLimit}</p>}
        </>
      ) : (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-2 block text-xs font-black text-slate-500">{language === 'cn' ? '框架方案' : language === 'jp' ? 'フレーム構成' : 'Frame option'}</span>
            <select data-testid="wardrobe-frame-option" value={wardrobeFrame} onChange={(event) => setWardrobeFrame(event.target.value as WardrobeFrameOption)} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-black text-slate-800">
              <option value="2020">{language === 'cn' ? '全2020 · 12mm层板 · 建议高度≤1500mm' : language === 'jp' ? '全2020 · 12mm棚板 · 推奨高さ≤1500mm' : 'All 2020 · 12mm shelves · Recommended ≤1500mm H'}</option>
              <option value="2040_2020">2040 + 2020 · {language === 'cn' ? '12mm层板' : language === 'jp' ? '12mm棚板' : '12mm shelves'}</option>
              <option value="2047_2020">2047 + 2020 · {language === 'cn' ? '前后封边 / 12mm层板' : language === 'jp' ? '前後溝なし / 12mm棚板' : 'Sealed front & rear / 12mm shelves'}</option>
              <option value="3030">3030 · {language === 'cn' ? '18mm层板' : language === 'jp' ? '18mm棚板' : '18mm shelves'}</option>
            </select>
          </label>
          {wardrobeFrame === '2020' && <div role="alert" className="rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-base font-black text-red-800">{language === 'cn'
            ? `全2020方案强烈建议高度不超过1500mm。${wardrobeHeight > 1500 ? '当前高度已超过建议值，建议改用2040+2020或其他加强方案。' : '较高柜体建议选择2040+2020或其他加强方案。'}`
            : language === 'jp'
              ? `全2020構成は高さ1500mm以下を強く推奨します。${wardrobeHeight > 1500 ? '現在の高さは推奨値を超えています。2040+2020等の補強構成をご検討ください。' : '背の高い棚には2040+2020等の補強構成をおすすめします。'}`
              : `All-2020 frames are strongly recommended up to 1500mm tall. ${wardrobeHeight > 1500 ? 'Current height exceeds 1500mm; consider 2040+2020 or 3030 posts.' : 'For taller units, choose 2040+2020 or 3030 posts.'}`}</div>}
          {wardrobeFrame !== '2020' && <>
          {wardrobeFrame === '2040_2020' ? (
            <WardrobeEdgeToggle language={language} value={wardrobeEdge} testId="wardrobe-edge-option"
              onChange={edge => setWardrobeEdges(previous => ({ ...previous, [wardrobeFrame]: edge }))} />
          ) : <label className="block">
            <span className="mb-2 block text-xs font-black text-slate-500">{language === 'cn' ? '前后封边' : language === 'jp' ? '前後の溝なし面' : 'Front/rear sealed faces'}</span>
            <select data-testid="wardrobe-edge-option" value={wardrobeEdge} disabled={wardrobeFrame === '2047_2020'} onChange={event => setWardrobeEdges(previous => ({ ...previous, [wardrobeFrame]: event.target.value as WardrobeEdgeOption }))} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-black text-slate-800 disabled:cursor-not-allowed disabled:opacity-60">
              <option value="sealed">{language === 'cn' ? '封边' : language === 'jp' ? '溝なし' : 'Sealed'}</option>
              {wardrobeFrame !== '2047_2020' && <option value="open">{language === 'cn' ? '不封边' : language === 'jp' ? '溝あり' : 'Open grooves'}</option>}
            </select>
          </label>}
          {wardrobeEdge === 'sealed' && <p className="text-xs font-medium text-slate-500">
            {wardrobeFrame === '2040_2020' ? '2040-N1-20 + 2020-N1' : wardrobeFrame === '3030' ? '3030-N1' : '2047 + 2020-N1'}
            {' · '}{language === 'cn' ? '前后封闭面朝外；深度梁保持普通型材；不开破坏封边面的连接孔。' : language === 'jp' ? '前後の溝なし面を外向きに配置。奥行材は標準形材。封鎖面への接続穴は加工しません。' : 'Closed faces point outward front and rear. Depth rails remain standard. No connection holes pierce the sealed faces.'}
          </p>}
          <label className="block">
            <span className="mb-2 block text-xs font-black text-slate-500">{language === 'cn' ? '底部配件' : language === 'jp' ? '底部パーツ' : 'Base accessories'}</span>
            <select data-testid="wardrobe-base-option" value={wardrobeBase} disabled={wardrobeFrame === '2040_2020'} onChange={event => setWardrobeBases(previous => ({ ...previous, [wardrobeFrame]: event.target.value as WardrobeBaseOption }))} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-black text-slate-800 disabled:cursor-not-allowed disabled:text-slate-400 disabled:opacity-60">
              <option value="caster">{language === 'cn' ? '轮子 · 四角各1只 M8' : language === 'jp' ? 'M8キャスター · 四隅' : 'M8 casters · four corners'}</option>
              <option value="foot">{language === 'cn' ? '调整脚 · 每根立柱底部 M8' : language === 'jp' ? 'M8調整脚 · 各柱底部' : 'M8 feet · every post'}</option>
              <option value="none">{language === 'cn' ? '不选' : language === 'jp' ? 'なし' : 'None'}</option>
            </select>
          </label>
          </>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <NumericInput label={copy.length} value={wardrobeLength} min={100} max={MAX_FURNITURE_PROFILE_MM} onChange={setWardrobeLength} />
          <NumericInput label={copy.width} value={wardrobeWidth} min={100} max={MAX_FURNITURE_PROFILE_MM} onChange={setWardrobeWidth} />
          <NumericInput label={copy.height} value={wardrobeHeight} min={100} max={MAX_FURNITURE_PROFILE_MM} onChange={setWardrobeHeight} />
          <NumericInput label={copy.columns} value={effectiveWardrobeColumns} min={1} max={wardrobeColumnLimit} onChange={setWardrobeColumns} />
          <NumericInput label={copy.wardrobeLayers} value={effectiveWardrobeLayers} min={0} max={wardrobeLayerLimit} onChange={setWardrobeLayers} />
          </div>
          <p className="text-xs text-slate-500">{language === 'cn' ? '中间层板层数不含顶板和底板；设为0时只保留顶、底两层。' : language === 'jp' ? '天板・底板を含みません。0段では天板と底板のみです。' : 'Excludes the top and bottom boards. Set to 0 for top and bottom only.'}</p>
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:grid-cols-4">
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.columns}</div><div className="mt-1 font-black text-blue-950">{effectiveWardrobeColumns}</div></div>
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.wardrobeColumnWidth}</div><div className="mt-1 font-black text-blue-950">{wardrobeColumnWidthMm}mm</div></div>
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.wardrobeLayers}</div><div className="mt-1 font-black text-blue-950">{effectiveWardrobeLayers}</div></div>
            <div><div className="text-[10px] font-black uppercase text-blue-400">{copy.wardrobeGenerated}</div><div className="mt-1 font-black text-blue-950">{wardrobeProfileCount}</div></div>
          </div>
        </div>
      )}

      {/* Live Elevation Preview + Real-Time Price & Shipping Estimator */}
      <div data-testid="furniture-live-preview-card" className="grid grid-cols-1 gap-4 rounded-3xl border border-blue-100 bg-gradient-to-br from-slate-50 via-white to-blue-50/50 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-center rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
          <CabinetElevationPreview
            isCalligraphy={isCalligraphy}
            lengthMm={isCalligraphy ? calligraphyDimensions.lengthMm : wardrobeLength}
            depthMm={isCalligraphy ? calligraphyDimensions.depthMm : wardrobeWidth}
            heightMm={isCalligraphy ? calligraphyDimensions.heightMm : wardrobeHeight}
            columns={isCalligraphy ? calligraphyDimensions.columns : effectiveWardrobeColumns}
            layers={isCalligraphy ? calligraphyDimensions.layers : effectiveWardrobeLayers}
            baseOption={isCalligraphy ? 'none' : wardrobeBase}
            frameLabel={isCalligraphy ? '2020' : wardrobeFrame}
            language={language}
          />
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-blue-100 bg-white p-4 shadow-sm space-y-3">
          <div>
            <div className="text-[11px] font-black uppercase tracking-wider text-blue-600">
              {language === 'cn' ? '实时材料与配件预估价（本色基准）' : language === 'jp' ? 'リアルタイム概算価格（標準シルバー基準）' : 'Live Parts & Hardware Estimate (Natural Finish)'}
            </div>
            <div data-testid="furniture-estimated-subtotal" className="mt-1.5 flex flex-wrap items-baseline gap-2">
              {liveEstimate ? (
                <>
                  <span className="text-3xl font-black tracking-tight text-slate-900">¥{liveEstimate.subtotal.toFixed(1)}</span>
                  <span className="text-xs font-bold text-slate-500">
                    {language === 'cn'
                      ? (isCalligraphy ? '含2020框架、海洋板顶板、层板托及连接件（不含宜家塑料篓）' : '含全套铝型材、内嵌层板、层板托及连接紧固件（柜门可在3D设计器一键加装）')
                      : language === 'jp'
                        ? (isCalligraphy ? '形材・天板・棚受け・金具込み（バスケット別売）' : '形材・内嵌棚板・棚受け・接続金具込み（扉は3D画面で追加可）')
                        : (isCalligraphy ? 'Includes profiles, top board, supports & fasteners (baskets excluded)' : 'Includes profiles, inset shelves, supports & fasteners (doors optional in 3D)')}
                  </span>
                </>
              ) : (
                <span className="text-sm font-bold text-slate-400">
                  {language === 'cn' ? '正在计算实时组件报价…' : language === 'jp' ? '概算価格を計算中…' : 'Calculating live estimate…'}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-600">
                <Truck className="h-3.5 w-3.5 text-blue-600" />
                {language === 'cn' ? '试算配送省份运费' : language === 'jp' ? '配送先の送料試算' : 'Shipping estimate'}
              </span>
              <select
                aria-label={language === 'cn' ? '试算配送省份运费' : 'Shipping province'}
                value={estimateProvince}
                onChange={(e) => setEstimateProvince(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-black text-slate-800 outline-none focus:border-blue-500"
              >
                {DESIGNER_SHIPPING_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            {liveEstimate?.shipping && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-slate-700">
                <span>
                  {SHIPPING_METHOD_NAMES[liveEstimate.shipping.cheapest][language]} · {liveEstimate.shipping.totalWeightKg.toFixed(1)}kg · +{language === 'cn' ? '¥' : '¥'}{liveEstimate.shipping.fee.toFixed(1)}
                </span>
                <span className="font-black text-blue-700">
                  {language === 'cn' ? `预计到手 ¥${liveEstimate.shipping.landed.toFixed(1)}` : language === 'jp' ? `送料込概算 ¥${liveEstimate.shipping.landed.toFixed(1)}` : `Est. landed ¥${liveEstimate.shipping.landed.toFixed(1)}`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <details className="group rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-black text-slate-700">
          <span className="inline-flex items-center gap-2">
            <Ruler className="h-4 w-4 text-blue-600" />
            {language === 'cn' ? '查看详细型材结构与加工连接说明' : language === 'jp' ? 'プロファイル構造と加工・接続仕様を表示' : 'View detailed profile & connection specifications'}
          </span>
          <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5"><div className="flex items-center gap-2 text-xs font-black text-slate-800"><Ruler className="h-4 w-4 text-blue-600" />{copy.profileSummary}</div><p className="mt-2 text-xs font-medium leading-relaxed text-slate-500">{isCalligraphy ? calligraphyProfilesCopy : wardrobeDetails.profiles}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5"><div className="flex items-center gap-2 text-xs font-black text-slate-800"><Sparkles className="h-4 w-4 text-amber-500" />{copy.machiningSummary}</div><p className="mt-2 text-xs font-medium leading-relaxed text-slate-500">{isCalligraphy ? copy.calligraphyMachining : wardrobeDetails.machining}</p></div>
        </div>
      </details>

      {isCalligraphy && <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold leading-relaxed text-amber-800">{copy.supportPricing}</p>}

      <NumericActionButton data-testid="furniture-generate" type="button" onClick={generate} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-4 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500">
        <Sparkles className="h-5 w-5" />{copy.generate}
      </NumericActionButton>
      <p className="text-center text-xs font-bold text-slate-400">{copy.editable}</p>
      </>}
    </div>
  );
};

const FurnitureConfigurator: React.FC<FurnitureConfiguratorProps> = ({ language, type, initialAdvice, initialCorner, user }) => (
  type === ProductType.DISPLAY_RACK_3_0
    ? <DisplayRackConfigurator language={language} />
    : <StandardFurnitureConfigurator language={language} type={type} initialAdvice={initialAdvice} initialCorner={initialCorner} user={user} />
);

export default FurnitureConfigurator;
