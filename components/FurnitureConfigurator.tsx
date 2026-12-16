import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import React, { useMemo, useState } from 'react';
import { Box, Grid3X3, Ruler, Sparkles } from 'lucide-react';
import { Language, ProductType } from '../types';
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
import DisplayRackConfigurator from './DisplayRackConfigurator';

const CornerWardrobeConfigurator = React.lazy(() => import('./CornerWardrobeConfigurator'));

interface FurnitureConfiguratorProps {
  initialCorner?: boolean;
  initialAdvice?: {length?:number;width?:number;height?:number;wheels?:boolean};
  language: Language;
  type: ProductType.CALLIGRAPHY_CABINET | ProductType.WARDROBE | ProductType.DISPLAY_RACK_3_0;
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

const StandardFurnitureConfigurator: React.FC<{
  language: Language;
  type: ProductType.CALLIGRAPHY_CABINET | ProductType.WARDROBE;
  initialCorner?: boolean;
  initialAdvice?: FurnitureConfiguratorProps["initialAdvice"];
}> = ({ language, type, initialAdvice, initialCorner }) => {
  const copy = COPY[language];
  const isCalligraphy = type === ProductType.CALLIGRAPHY_CABINET;
  const [layout, setLayout] = useState<'straight' | 'corner'>(initialCorner ? 'corner' : 'straight');
  const corner = !isCalligraphy && layout === 'corner';
  const [mode, setMode] = useState<'grid' | 'size'>('grid');
  const [columns, setColumns] = useState(3);
  const [layers, setLayers] = useState(5);
  const [targetLength, setTargetLength] = useState(980);
  const [targetHeight, setTargetHeight] = useState(755);
  const [wardrobeLength, setWardrobeLength] = useState(initialAdvice?.length || 1200);
  const [wardrobeWidth, setWardrobeWidth] = useState(initialAdvice?.width || 600);
  const [wardrobeHeight, setWardrobeHeight] = useState(initialAdvice?.height || 2200);
  const [wardrobeLayers, setWardrobeLayers] = useState(5);
  const [wardrobeColumns, setWardrobeColumns] = useState(1);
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
    ? { profiles: '全2020立柱和横梁，12mm内嵌层板；不提供封边、轮子或杯脚。', machining: '在2040+2020基础上改为2020立柱。顶底前后横梁上下通孔连接立柱端面攻丝，侧向沉头孔从柜体外侧连接深度梁端面攻丝；取消深度梁向立柱的重复孔位。中间层板框沿用1号角码，可调节层高。' }
    : wardrobeFrame === '2040_2020'
    ? { profiles: copy.wardrobeProfiles, machining: wardrobeEdge === 'sealed' ? { cn: '中间层默认齐平，仅安装大弯柜门后前横梁内退20mm，使用1号角码接立柱内侧槽；12mm内嵌层板同步缩短20mm，层板托随板调整，预留大弯柜门空间。顶底框和后横梁保持原位。', en: 'Intermediate front rails are flush by default and recess 20mm only after inset doors are installed, with No.1 brackets on the inner post grooves. Inset 12mm boards shorten by 20mm and their supports follow. Top/bottom frames and rear rails stay unchanged for inset-door clearance.', jp: '中間前横材は標準で面一。インセット扉を取り付けた場合のみ20mm後退し、柱の内側溝に1号ブラケットで接続。12mm棚板と棚受けも調整し、インセット扉の空間を確保します。上下枠と後横材は変更しません。' }[language] : copy.wardrobeMachining }
    : wardrobeFrame === '2047_2020'
      ? {
        profiles: { cn: '2047立柱＋2020横梁，前后横梁使用2020-N1，封闭面朝外。保留等分列数和12mm UV内嵌层板，每块板配8个专用层板托。底部可选四角M8轮子、每根立柱M8调整脚或不选；柜体尺寸不含底部配件高度。按实际材料和加工计价。', en: '2047 posts with 2020 rails and outward-facing sealed 2020-N1 front and rear rails. Equal bays retain inset 12mm UV boards with eight supports each. Choose four corner M8 casters, M8 feet at every post, or none. Dimensions exclude base accessories. Priced by actual materials and machining.', jp: '2047柱＋2020横材。前後横材は2020-N1で溝なし面を外向きに配置。均等列と12mm UV棚板、1枚あたり8個の棚受けを維持します。四隅のM8キャスター、各柱のM8調整脚、またはなしを選択。寸法は底部パーツを含まず、実際の材料・加工で計算します。' }[language],
        machining: { cn: '顶部横梁压立柱，按2047两侧端孔27mm中心距连接；顶部深度梁孔距端面17mm。中间层默认齐平，仅安装大弯柜门后前横梁内退27mm，以1号角码接立柱内侧槽；层板缩短27mm，层板托同步调整，避让大弯柜门。顶底框和后横梁不动，底端中央孔攻M8安装底部配件。', en: 'Top rails cap the posts, matching the 27mm outer-bore spacing; top depth-rail holes are 17mm from each end. Intermediate front rails are flush by default and recess 27mm only after inset doors are installed onto the inner post grooves using No.1 brackets; boards shorten 27mm and supports follow for inset doors. Top/bottom frames and rear rails stay unchanged.', jp: '上枠は柱端に重ね、端孔の27mmピッチに合わせます。上部奥行材の穴位置は端面から17mm。中間前横材は標準で面一。インセット扉を取り付けた場合のみ27mm後退し、柱の内側溝に1号ブラケットで接続。棚板と棚受けも調整し、インセット扉の空間を確保します。上下枠と後横材は変更しません。' }[language],
      }
      : {
        profiles: { cn: '全3030框架，复用3.0展示架的柜体结构，保留八百库等分列数与中间层板层数。中间层默认齐平，仅安装大弯柜门后前横梁内退30mm，以5号隐藏角码连接深度梁，为大弯门预留空间；中间层板前缘同步后退30mm。18mm海洋板全部内嵌，每板8套18mm层板托套装（¥2.5/套），不配置抽屉。按实际材料和加工计价。', en: 'All-3030 cabinet frame shared with the 3.0 rack, with wardrobe bays and storage levels. Intermediate front rails and boards are flush by default and recess 30mm only after inset doors are installed, with No.5 hidden brackets joining the depth rails. All 18mm marine boards are inset, with eight shelf support kits per board (¥2.5/kit). No drawers. Priced by actual materials and machining.', jp: '3.0展示棚と共通の3030キャビネット構造を使用し、八百库の均等列・収納段数を維持。中間段は標準で面一。インセット扉を取り付けた場合のみ前横材と棚板を30mm後退し、5号隠しブラケットで奥行材に接続。18mmマリンボードはすべて内嵌し、棚受けセットを8セットずつ配置（¥2.5/セット）。引き出しは含まず、実際の材料・加工で計算します。' }[language],
        machining: { cn: '顶底框不打孔，用立面1号角码连接，避开内嵌板；中间层按层高打孔攻丝。沿用展示架的连接规则：同一节点优先打孔攻丝，螺丝路径冲突处使用角码，避免两颗螺丝相撞。', en: 'Top and bottom frames use vertical-plane No.1 brackets without drilling, leaving inset boards clear; intermediate holes follow shelf heights. Drill-and-tap joints use corner brackets where screw paths would collide, following the rack connection rules.', jp: '上下枠は穴加工せず、縦面の1号ブラケットで接続。中間段は棚高さに合わせて穴あけ・タップ加工。同一節点でねじが干渉する接続には展示棚と同じブラケットを使用します。' }[language],
      };

  const generate = () => {
    const payload = isCalligraphy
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
            {{ cn: '主柜和转角柜共用层高，每格都装内嵌层板，含底板和顶板。', en: 'Matching shelf heights in both units. Every bay includes inset shelves, a base and a top.', jp: '両棚の段の高さを揃え、底板・天板を含む全ての区画に棚板を内蔵します。' }[language]}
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
        <CornerWardrobeConfigurator language={language} onGenerate={openTemplateInDesigner} />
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
              <option value="2020">全2020 · 12mm层板 · 建议高度≤1500mm</option>
              <option value="2040_2020">2040 + 2020 · {language === 'cn' ? '12mm层板' : language === 'jp' ? '12mm棚板' : '12mm shelves'}</option>
              <option value="2047_2020">2047 + 2020 · {language === 'cn' ? '前后封边 / 12mm层板' : language === 'jp' ? '前後溝なし / 12mm棚板' : 'Sealed front & rear / 12mm shelves'}</option>
              <option value="3030">3030 · {language === 'cn' ? '18mm层板' : language === 'jp' ? '18mm棚板' : '18mm shelves'}</option>
            </select>
          </label>
          {wardrobeFrame === '2020' && <div role="alert" className="rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-base font-black text-red-800">全2020方案强烈建议高度不超过1500mm。{wardrobeHeight > 1500 ? '当前高度已超过建议值，建议改用2040+2020或其他加强方案。' : '较高柜体建议选择2040+2020或其他加强方案。'}</div>}
          {wardrobeFrame !== '2020' && <>
          <label className="block">
            <span className="mb-2 block text-xs font-black text-slate-500">{language === 'cn' ? '前后封边' : language === 'jp' ? '前後の溝なし面' : 'Front/rear sealed faces'}</span>
            <select data-testid="wardrobe-edge-option" value={wardrobeEdge} disabled={wardrobeFrame === '2047_2020'} onChange={event => setWardrobeEdges(previous => ({ ...previous, [wardrobeFrame]: event.target.value as WardrobeEdgeOption }))} className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-black text-slate-800 disabled:cursor-not-allowed disabled:opacity-60">
              <option value="sealed">{language === 'cn' ? '封边' : language === 'jp' ? '溝なし' : 'Sealed'}</option>
              {wardrobeFrame !== '2047_2020' && <option value="open">{language === 'cn' ? '不封边' : language === 'jp' ? '溝あり' : 'Open grooves'}</option>}
            </select>
          </label>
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

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs font-black text-slate-800"><Ruler className="h-4 w-4 text-blue-600" />{copy.profileSummary}</div><p className="mt-2 text-xs font-medium leading-relaxed text-slate-500">{isCalligraphy ? calligraphyProfilesCopy : wardrobeDetails.profiles}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs font-black text-slate-800"><Sparkles className="h-4 w-4 text-amber-500" />{copy.machiningSummary}</div><p className="mt-2 text-xs font-medium leading-relaxed text-slate-500">{isCalligraphy ? copy.calligraphyMachining : wardrobeDetails.machining}</p></div>
      </div>

      {isCalligraphy && <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold leading-relaxed text-amber-800">{copy.supportPricing}</p>}

      <NumericActionButton data-testid="furniture-generate" type="button" onClick={generate} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-4 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500">
        <Sparkles className="h-5 w-5" />{copy.generate}
      </NumericActionButton>
      <p className="text-center text-xs font-bold text-slate-400">{copy.editable}</p>
      </>}
    </div>
  );
};

const FurnitureConfigurator: React.FC<FurnitureConfiguratorProps> = ({ language, type, initialAdvice, initialCorner }) => (
  type === ProductType.DISPLAY_RACK_3_0
    ? <DisplayRackConfigurator language={language} />
    : <StandardFurnitureConfigurator language={language} type={type} initialAdvice={initialAdvice} initialCorner={initialCorner} />
);

export default FurnitureConfigurator;
