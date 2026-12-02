import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
var ProductType = /* @__PURE__ */ ((ProductType2) => {
  ProductType2["PEGBOARD"] = "PEGBOARD";
  ProductType2["PROFILE"] = "PROFILE";
  ProductType2["CABINET_DOOR"] = "CABINET_DOOR";
  ProductType2["FRAME"] = "FRAME";
  ProductType2["ALUMINUM_PLATE"] = "ALUMINUM_PLATE";
  ProductType2["MARINE_BOARD"] = "MARINE_BOARD";
  ProductType2["CALLIGRAPHY_CABINET"] = "CALLIGRAPHY_CABINET";
  ProductType2["WARDROBE"] = "WARDROBE";
  ProductType2["DISPLAY_RACK_3_0"] = "DISPLAY_RACK_3_0";
  ProductType2["ACCESSORY"] = "ACCESSORY";
  ProductType2["STOREFRONT_SKU"] = "STOREFRONT_SKU";
  return ProductType2;
})(ProductType || {});
const PROFILE_COLORS = [
  {
    id: "natural",
    name: { en: "Silver White", cn: "银白", jp: "シルバーホワイト" },
    maxLength: 3e3
  },
  {
    id: "silver",
    name: { en: "Bright Silver", cn: "亮银色", jp: "ブライトシルバー" },
    maxLength: 3e3
  },
  // { id: 'orange_gold', name: { en: 'Orange K Gold', cn: '橙K金', jp: 'オレンジKゴールド' }, maxLength: 3000 },
  {
    id: "red",
    name: { en: "China Red", cn: "中国红", jp: "チャイナレッド" },
    maxLength: 3e3
  },
  {
    id: "cola_red",
    name: { en: "Cola Red", cn: "可乐红", jp: "コーラレッド" },
    maxLength: 3e3
  },
  {
    id: "sapphire_blue",
    name: { en: "Gem Blue", cn: "宝石蓝", jp: "ジェムブルー" },
    maxLength: 3e3
  },
  {
    id: "purple",
    name: { en: "Purple", cn: "紫色", jp: "パープル" },
    maxLength: 3e3
  },
  {
    id: "sky_blue",
    name: { en: "Light Cyan Blue", cn: "浅青蓝/天蓝色", jp: "ライトシアンブルー" },
    maxLength: 3e3
  },
  {
    id: "green",
    name: { en: "Pine Green", cn: "松绿", jp: "松緑" },
    maxLength: 3e3
  },
  {
    id: "willow_green",
    name: { en: "Willow Green", cn: "柳绿", jp: "柳緑" },
    maxLength: 3e3
  },
  {
    id: "qingli_coffee",
    name: { en: "Qingli Coffee", cn: "青骊咖", jp: "青驪コーヒー" },
    maxLength: 3e3
  },
  {
    id: "beige",
    name: { en: "Beige", cn: "米白", jp: "ベージュ" },
    maxLength: 3e3
  },
  {
    id: "indigo_blue",
    name: { en: "Indigo Blue", cn: "黛蓝", jp: "インディゴブルー" },
    maxLength: 3e3
  },
  {
    id: "cool_green",
    name: { en: "Cool Cyan Green", cn: "冷青绿", jp: "クールシアングリーン" },
    maxLength: 3e3
  },
  {
    id: "ink_green",
    name: { en: "Ink Green", cn: "墨青绿", jp: "インクグリーン" },
    maxLength: 3e3
  },
  {
    id: "apple_gold",
    name: { en: "Apple Gold", cn: "苹果金", jp: "アップルゴールド" },
    maxLength: 3e3
  },
  {
    id: "olive_brown",
    name: { en: "Olive Brown", cn: "橄榄棕", jp: "オリーブブラウン" },
    maxLength: 3e3
  },
  {
    id: "lime_gold",
    name: { en: "Qingjin", cn: "青金", jp: "青金" },
    maxLength: 3e3
  },
  {
    id: "pink",
    name: { en: "Lilac Pink", cn: "丁香粉", jp: "ライラックピンク" },
    maxLength: 3e3
  },
  {
    id: "coffee",
    name: { en: "Mocha", cn: "摩卡咖", jp: "モカ" },
    maxLength: 3e3
  },
  {
    id: "black",
    name: { en: "Midnight Black", cn: "暗夜黑", jp: "ミッドナイトブラック" },
    maxLength: 3e3
  },
  {
    id: "british_grey",
    name: { en: "Deep Space Gray", cn: "深空灰", jp: "ディープスペースグレー" },
    maxLength: 3e3
  }
];
const MARINE_WOOD_NATURAL_COLOR = {
  id: "wood_natural",
  name: { en: "Natural Wood", cn: "木材原色", jp: "木材原色" },
  maxLength: 3e3
};
[
  MARINE_WOOD_NATURAL_COLOR,
  ...PROFILE_COLORS.filter((color) => color.id !== "natural")
];
const PROFILE_VARIANTS = [
  {
    id: "1515",
    name: "1515",
    wallThickness: 1,
    price: { oxidized: 12, electrophoretic: 16, powder: 19 }
  },
  {
    id: "1515-N1",
    name: "1515 N1",
    wallThickness: 1,
    price: { oxidized: 12.5, electrophoretic: 16.5, powder: 19.5 }
  },
  {
    id: "1515-N2",
    name: "1515 N2",
    wallThickness: 1,
    price: { oxidized: 13, electrophoretic: 17, powder: 20 }
  },
  {
    id: "2020",
    name: "2020",
    wallThickness: 1.5,
    price: { oxidized: 16, electrophoretic: 20, powder: 24 }
  },
  {
    id: "2020-N1",
    name: "2020 N1",
    wallThickness: 1.5,
    price: { oxidized: 17, electrophoretic: 21, powder: 25 }
  },
  {
    id: "2020-N2",
    name: "2020 N2",
    wallThickness: 1.5,
    price: { oxidized: 18, electrophoretic: 23, powder: 27 }
  },
  {
    id: "2020-N2-OPP",
    name: "2020 N2 对边",
    wallThickness: 1.5,
    price: { oxidized: 18, electrophoretic: 23, powder: 27 }
  },
  {
    id: "2020-N3",
    name: "2020 N3",
    wallThickness: 1.5,
    price: { oxidized: 19, electrophoretic: 23, powder: 27 }
  },
  {
    id: "2020-N4-SQ",
    name: "2020 N4 方形",
    wallThickness: 1.5,
    price: { oxidized: 19.5, electrophoretic: 23.5, powder: 27.5 }
  },
  {
    id: "2020-N4-RD",
    name: "2020 N4 圆形",
    wallThickness: 1.5,
    price: { oxidized: 16.5, electrophoretic: 20.5, powder: 24.5 }
  },
  {
    id: "2020R",
    name: "2020R",
    wallThickness: 1.5,
    price: { oxidized: 17, electrophoretic: 21, powder: 25 }
  },
  {
    id: "2040",
    name: "2040",
    wallThickness: 1.5,
    price: { oxidized: 27, electrophoretic: 32, powder: 38 }
  },
  {
    id: "2040-N1-20",
    name: "2040 N1-20",
    wallThickness: 1.5,
    price: { oxidized: 28, electrophoretic: 34, powder: 40 }
  },
  {
    id: "2040-N1-40",
    name: "2040 N1-40",
    wallThickness: 1.5,
    price: { oxidized: 29, electrophoretic: 35, powder: 41 }
  },
  {
    id: "2047",
    name: "2047",
    wallThickness: 1.5,
    price: { oxidized: 41, electrophoretic: 48, powder: 58 }
  },
  {
    id: "2060",
    name: "2060",
    wallThickness: 1.5,
    price: { oxidized: 65, electrophoretic: 90, powder: 120 }
  },
  {
    id: "20100",
    name: "20100",
    wallThickness: 1.5,
    price: { oxidized: 80, electrophoretic: 110, powder: 140 }
  },
  {
    id: "3030",
    name: "3030",
    wallThickness: 1.8,
    price: { oxidized: 29, electrophoretic: 35, powder: 41 }
  },
  {
    id: "3030-N1",
    name: "3030 N1",
    wallThickness: 1.8,
    price: { oxidized: 31, electrophoretic: 36, powder: 42 }
  },
  {
    id: "3030-N2",
    name: "3030 N2",
    wallThickness: 1.8,
    price: { oxidized: 32, electrophoretic: 38, powder: 44 }
  },
  {
    id: "3030R",
    name: "3030R",
    wallThickness: 2,
    price: { oxidized: 32, electrophoretic: 38, powder: 44 }
  },
  {
    id: "3060",
    name: "3060",
    wallThickness: 1.8,
    price: { oxidized: 53, electrophoretic: 60, powder: 70 }
  },
  {
    id: "3060-N1-60",
    name: "3060 N1-60",
    wallThickness: 2,
    price: { oxidized: 59, electrophoretic: 63, powder: 73 }
  },
  {
    id: "3090",
    name: "3090",
    wallThickness: 1.8,
    price: { oxidized: 77, electrophoretic: 87, powder: 101 }
  },
  {
    id: "4040",
    name: "4040",
    wallThickness: 2,
    price: { oxidized: 45, electrophoretic: 52, powder: 62 }
  },
  {
    id: "4080",
    name: "4080",
    wallThickness: 2,
    price: { oxidized: 80, electrophoretic: 110, powder: 140 }
  }
];
[
  {
    id: "p2",
    type: ProductType.PROFILE,
    name: {
      en: "Aluminum Profile Series",
      cn: "铝型材系列",
      jp: "アルミプロファイルシリーズ"
    },
    description: {
      en: `Supports customized length cutting, drilling, and tapping.

    N1 means no groove on one side, N2 means no groove on two sides, N3 means no groove on three sides, N4 means no groove on all four sides.
    2020 N2 对边 (Opposite): A/C sides sealed, B/D sides have grooves.

    By default, faces A, B, C, and D are adjacent in sequence. On the left side, the order is clockwise A-B-C-D; on the right side, the order is counterclockwise A-D-C-B.

    Drilling holes must be at least 5 mm away from the end edge.

    For 1515, the default tapping is M4; for 2020 and 2040, the default tapping is M6; for 3030, 3060, and 4040, the default tapping is M8.
    
    Lengths ≤100mm incur a ¥5 danger fee per piece (waived for VIP+).`,
      cn: `支持定制定长、打孔、攻丝。	


    N1 为一面封边, N2 为两面封边, N3 为三面封边, N4 为四面封边。	

    2020 N2 对边：AC面封边，BD面凹槽。	


    默认ABCD面依次相邻, 左边是顺时针ABCD, 右边是逆时针ADCB。	


    打孔需要和端边至少隔开5mm。	


    1515默认攻丝M4, 2020及2040默认攻丝M6, 3030, 3060和4040默认攻丝M8。	

    
    长度≤100mm每根加收5元危险费，VIP+免收。`,
      jp: `定寸カット、穴あけ、タップ加工のカスタム対応が可能です。

    N1は一面封止、N2は両面封止、N3は三面封止、N4は四面封止を示します。
    2020 N2 対辺：AC面封止、BD面溝あり。

    デフォルトではA・B・C・D面は順に隣接しており、左側は時計回りにABCD、右側は反時計回りにADCBとなります。

    穴あけ位置は端面から最低5mm以上離す必要があります。

    1515は標準タップM4、2020および2040は標準タップM6、3030・3060・4040は標準タップM8です。
    
    長さ≤100mmの場合、1本あたり¥5の危険料金が発生します。`
    },
    basePrice: 0,
    imageUrl: "/images/catalog/aluminum-profile.jpg"
  },
  {
    id: "p1",
    type: ProductType.PEGBOARD,
    name: {
      en: "Aluminum Pegboard",
      cn: "铝合金洞洞板",
      jp: "アルミペグボード"
    },
    description: {
      en: "Customizable pegboard for tool organization.",
      cn: "用于工具收纳的定制洞洞板，拼单享优惠。",
      jp: "ツール整理用のカスタマイズ可能なペグボード。"
    },
    basePrice: 100,
    imageUrl: "/images/catalog/pegboard.jpg"
  },
  {
    id: "p3",
    type: ProductType.CABINET_DOOR,
    name: { en: "Aluminum Frame Door", cn: "铝框门", jp: "アルミフレームドア" },
    description: {
      en: "Uses the same setup and pricing as 2mm aluminum plate.",
      cn: "配置与2mm铝板一致，价格与2mm铝板相同。",
      jp: "2mmアルミ板と同じ設定・価格です。"
    },
    basePrice: 700,
    imageUrl: "/images/catalog/cabinet-door.jpg"
  },
  {
    id: "p4",
    type: ProductType.FRAME,
    name: { en: "Art Frame", cn: "相框", jp: "アートフレーム" },
    description: {
      en: "Custom frames for your art.",
      cn: "为您的艺术品定制相框。",
      jp: "アート用のカスタムフレーム。"
    },
    basePrice: 80,
    imageUrl: "/images/catalog/art-frame.jpg"
  },
  {
    id: "p5",
    type: ProductType.ALUMINUM_PLATE,
    name: { en: "Aluminum Plate", cn: "铝板", jp: "アルミ板" },
    description: {
      en: "Same configuration workflow as aluminum pegboard.",
      cn: "与铝合金洞洞板使用相同配置流程。",
      jp: "アルミペグボードと同じ設定フローです。"
    },
    basePrice: 700,
    imageUrl: "/images/catalog/aluminum-plate.jpg"
  },
  {
    id: "p6",
    type: ProductType.MARINE_BOARD,
    name: {
      en: "Russian BBB Marine Board",
      cn: "俄罗斯全进口BBB海洋板",
      jp: "ロシア製マリンボードBBB"
    },
    description: {
      en: "Moisture-resistant marine board for custom applications.",
      cn: "适用于定制场景的防潮海洋板。",
      jp: "カスタム用途向け耐湿マリンボード。"
    },
    basePrice: 200,
    imageUrl: "/images/catalog/marine-board.jpg"
  },
  {
    id: "p7",
    type: ProductType.CALLIGRAPHY_CABINET,
    category: "finished_furniture",
    name: {
      en: "IKEA TROFAST Cabinet",
      cn: "宜家舒法特柜子",
      jp: "IKEA TROFASTキャビネット"
    },
    description: {
      en: "Special cabinet solution for calligraphy storage and display.",
      cn: "用于书法收纳与展示的宜家专用柜体。",
      jp: "書道用品の収納・展示向けIKEA特注キャビネット。"
    },
    basePrice: 0,
    imageUrl: "/images/catalog/calligraphy-cabinet.jpg"
  },
  {
    id: "p8",
    type: ProductType.WARDROBE,
    category: "finished_furniture",
    name: { en: "Wardrobe", cn: "八百库", jp: "ワードローブ" },
    description: {
      en: "Custom wardrobe solutions.",
      cn: "支持定制的八百库方案。",
      jp: "カスタムワードローブソリューション。"
    },
    basePrice: 0,
    imageUrl: "/images/catalog/wardrobe.jpg"
  },
  {
    id: "p9",
    type: ProductType.DISPLAY_RACK_3_0,
    category: "finished_furniture",
    name: {
      en: "3.0 Parametric Display Rack",
      cn: "3.0参数化展示架",
      jp: "3.0パラメトリック展示棚"
    },
    description: {
      en: "A verified complete display-rack module with live dimensions and protected fixed hardware.",
      cn: "经3.0母版验证的完整展架，可实时调尺寸并保护固定轨道与夹具参数。",
      jp: "3.0基準モデルで検証済み。寸法をリアルタイム調整し、固定金具の仕様を保護します。"
    },
    basePrice: 0,
    imageUrl: "/images/catalog/display-rack-3-0.png"
  }
];
const weights = { "1515": 0.206, "2020": 0.431, "2040": 0.731, "2047": 1.077, "2060": 1.103, "3030": 0.777, "3060": 1.419, "3090": 2.052, "4040": 1.222, "4080": 2.132, "20100": 1.782, "1515-N1": 0.222, "1515-N2": 0.239, "2020-N1": 0.457, "2020-N2": 0.483, "2020-N2-OPP": 0.483, "2020-N3": 0.509, "2020-N4-SQ": 0.536, "2020-N4-RD": 0.408, "2020R": 0.451, "2040-N1-20": 0.758, "2040-N1-40": 0.784, "3030-N1": 0.822, "3030-N2": 0.866, "3030R": 0.864, "3060-N1-60": 1.596 };
const defaults = { "mode": "auto", "manualPrice": 22960, "effectivePrice": 22960, "roundedPrice": 23e3, "lossRate": 0.06, "constants": { "standard": { "oxidized": 6e3, "electrophoretic": 9e3, "powder": 2e4 }, "vip": { "oxidized": 4e3, "electrophoretic": 7e3, "powder": 15e3 }, "vip_plus": { "oxidized": 2e3, "electrophoretic": 6e3, "powder": 9e3 } } };
const configuration = {
  weights,
  defaults
};
const PROFILE_PRICING_WEIGHTS = configuration.weights;
const DEFAULT_PROFILE_MATERIAL_PRICING = configuration.defaults;
let currentPricing = DEFAULT_PROFILE_MATERIAL_PRICING;
const roundAluminumPrice = (price) => Math.ceil(price / 500) * 500;
function calculateProfileMaterialRate(weight, finish, membership, pricing = currentPricing) {
  const raw = (roundAluminumPrice(pricing.effectivePrice) + pricing.constants[membership][finish]) / 1e3 * (1 + pricing.lossRate) * weight;
  return Math.ceil(raw * 10 - 1e-10) / 10;
}
const normalizeMembershipLevel = (value) => {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return "standard";
  if (raw === "vip_plus" || raw === "vip+" || raw === "vip plus" || raw === "vipp" || raw === "vplus" || raw === "高级vip" || raw === "会员plus") {
    return "vip_plus";
  }
  if (raw === "vip" || raw === "会员vip" || raw === "会员") {
    return "vip";
  }
  return "standard";
};
const hasProfilePricingWeight = (variantId) => Object.hasOwn(PROFILE_PRICING_WEIGHTS, variantId);
function getProfilePricePerMeter(variantId, finish, membership = "standard") {
  const tier = normalizeMembershipLevel(membership);
  if (hasProfilePricingWeight(variantId)) {
    return calculateProfileMaterialRate(PROFILE_PRICING_WEIGHTS[variantId], finish, tier);
  }
  const variant = PROFILE_VARIANTS.find((entry) => entry.id === variantId);
  if (!variant) throw new Error(`Unknown profile model: ${variantId}`);
  return Math.max(0, variant.price[finish] - (tier === "vip_plus" ? 4 : tier === "vip" ? 2 : 0));
}
const money = (value) => `¥${Number(value.toFixed(2))}`;
const TIER_LABEL = {
  standard: "标准零售价",
  vip: "VIP 会员价",
  vip_plus: "VIP+ 会员价"
};
function PricePage({ tier }) {
  return createElement(
    "section",
    { className: "mkl-page", id: "catalog-profiles" },
    createElement(
      "header",
      { className: "mkl-running" },
      createElement("span", null, "萌开了家居 / ALUMEN"),
      createElement("span", null, "铝型材规格与价格")
    ),
    createElement(
      "div",
      { className: "mkl-page-body" },
      createElement(
        "div",
        { className: "mkl-heading" },
        createElement("div", { className: "mkl-eyebrow" }, "02 / COLLECTION"),
        createElement("h2", null, "从一根线条开始。"),
        createElement("p", null, "按长度定制，用于收纳、家具框架、展示与空间构造。以下为材料米价，加工另计。")
      ),
      createElement(
        "table",
        { className: "mkl-table mkl-profile-table" },
        createElement("caption", null, `${TIER_LABEL[tier]} · 人民币元 / 米`),
        createElement("thead", null, createElement(
          "tr",
          null,
          createElement("th", null, "型号"),
          createElement("th", null, "喷砂氧化银白"),
          createElement("th", null, "彩色截面本色"),
          createElement("th", null, "彩色截面同色"),
          createElement("th", null, "壁厚 mm"),
          createElement("th", null, "米重 kg/m")
        )),
        createElement(
          "tbody",
          null,
          PROFILE_VARIANTS.map((p) => {
            var _a;
            return createElement(
              "tr",
              { key: p.id },
              createElement("th", null, p.name + (!hasProfilePricingWeight(p.id) ? " *" : "")),
              createElement("td", null, money(getProfilePricePerMeter(p.id, "oxidized", tier))),
              createElement("td", null, money(getProfilePricePerMeter(p.id, "electrophoretic", tier))),
              createElement("td", null, money(getProfilePricePerMeter(p.id, "powder", tier))),
              createElement("td", null, p.wallThickness.toFixed(1)),
              createElement("td", null, ((_a = PROFILE_PRICING_WEIGHTS[p.id]) == null ? void 0 : _a.toFixed(3)) ?? "—")
            );
          })
        )
      )
    ),
    createElement(
      "footer",
      { className: "mkl-folio" },
      createElement("span", null, "mengkaile.top"),
      createElement("span", null, "产品与价格画册 · 2026.11"),
      createElement("b", null, "04")
    )
  );
}
const CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { color: #173d38; font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", Arial, sans-serif; font-size: 16px; line-height: 1.6; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@page { size: A4 landscape; margin: 0; }

.mkl-page { width: 297mm; height: 210mm; min-height: 210mm; background: #fff; padding: 9mm 12mm 7mm; display: flex; flex-direction: column; position: relative; overflow: hidden; }

.mkl-running, .mkl-folio { display: flex; justify-content: space-between; align-items: center; font-size: 11px; letter-spacing: .06em; color: #53645f; }
.mkl-running { padding-bottom: 3mm; border-bottom: 1px solid #b9c7bd; }
.mkl-folio { border-top: 1px solid #b9c7bd; padding-top: 2mm; }
.mkl-folio b { font-size: 15px; color: #173d38; }

.mkl-page-body { flex: 1; padding: 5mm 0 4mm; }

.mkl-eyebrow { font-size: 12px; letter-spacing: .18em; font-weight: 700; }
.mkl-heading { margin-bottom: 3mm; }
.mkl-heading h2 { font-size: 27px; letter-spacing: -.04em; line-height: 1.35; margin: 2mm 0; }
.mkl-heading p { font-size: 13px; color: #53645f; max-width: 96%; margin: 0; }

.mkl-table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 0 0 3mm; }
.mkl-table caption { caption-side: top; text-align: left; padding-bottom: 2mm; font-size: 11px; color: #53645f; }
.mkl-profile-table { font-size: 11px; line-height: 1.3; }
.mkl-profile-table th, .mkl-profile-table td { border: 0.5pt solid #b9c7bd; padding: .5mm 1.5mm; text-align: center; }
.mkl-profile-table thead th { background: #eef2ec; font-weight: 700; white-space: normal; }
.mkl-profile-table tbody th { text-align: left; font-weight: 700; }
.mkl-profile-table tbody tr:nth-child(even) { background: #f7f9f6; }
`;
const html = (tier) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>萌开了家居 · 铝型材价格 · ${TIER_LABEL[tier]}</title><style>${CSS}</style></head>
<body>${renderToStaticMarkup(createElement(PricePage, { tier }))}</body></html>`;
const tiers = ["standard", "vip", "vip_plus"];
const outDir = "outputs/profile-price-pdf";
for (const tier of tiers) {
  writeFileSync(`${outDir}/profile-price-${tier}.html`, html(tier));
}
console.log(`生成 3 份 HTML：${tiers.map((t) => `profile-price-${t}.html`).join(" / ")}`);
