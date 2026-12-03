var _a, _b;
import { jsxs, Fragment, jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import React, { useSyncExternalStore, useState, useEffect } from "react";
const PROFILE_MACHINING_RATES = {
  through_hole_count: 1,
  countersunk_count: 1.8,
  threaded_hole_count: 1.8,
  end_tapping: 1.5
};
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
  { id: "6630R", name: "6630R", wallThickness: 1.8, price: { oxidized: 60.9, electrophoretic: 67.2, powder: 90.3 } },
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
const INITIAL_PRODUCTS = [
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
const weights = { "1515": 0.206, "2020": 0.431, "2040": 0.731, "2047": 1.077, "2060": 1.103, "3030": 0.777, "3060": 1.419, "3090": 2.052, "4040": 1.222, "4080": 2.132, "20100": 1.782, "6630R": 1.979, "1515-N1": 0.222, "1515-N2": 0.239, "2020-N1": 0.457, "2020-N2": 0.483, "2020-N2-OPP": 0.483, "2020-N3": 0.509, "2020-N4-SQ": 0.536, "2020-N4-RD": 0.408, "2020R": 0.451, "2040-N1-20": 0.758, "2040-N1-40": 0.784, "3030-N1": 0.822, "3030-N2": 0.866, "3030R": 0.864, "3060-N1-60": 1.596 };
const defaults = { "mode": "auto", "manualPrice": 22960, "effectivePrice": 22960, "roundedPrice": 23e3, "lossRate": 0.06, "constants": { "standard": { "oxidized": 6e3, "electrophoretic": 9e3, "powder": 2e4 }, "vip": { "oxidized": 4e3, "electrophoretic": 7e3, "powder": 15e3 }, "vip_plus": { "oxidized": 2e3, "electrophoretic": 6e3, "powder": 9e3 } } };
const configuration = {
  weights,
  defaults
};
const PROFILE_PRICING_WEIGHTS = configuration.weights;
const DEFAULT_PROFILE_MATERIAL_PRICING = configuration.defaults;
let currentPricing = DEFAULT_PROFILE_MATERIAL_PRICING;
const listeners$1 = /* @__PURE__ */ new Set();
const getProfileMaterialPricing = () => currentPricing;
const subscribeProfileMaterialPricing = (listener) => {
  listeners$1.add(listener);
  return () => {
    listeners$1.delete(listener);
  };
};
const roundAluminumPrice = (price) => Math.ceil(price / 500) * 500;
function setProfileMaterialPricing(value) {
  if (!value || !["auto", "manual"].includes(value.mode) || !Number.isFinite(value.effectivePrice) || value.effectivePrice <= 0 || !Number.isFinite(value.lossRate) || value.lossRate < 0 || value.lossRate > 1 || !["standard", "vip", "vip_plus"].every((tier) => ["oxidized", "electrophoretic", "powder"].every((finish) => {
    var _a2, _b2;
    return Number.isFinite((_b2 = (_a2 = value.constants) == null ? void 0 : _a2[tier]) == null ? void 0 : _b2[finish]) && value.constants[tier][finish] >= 0;
  }))) {
    throw new Error("Invalid profile pricing response");
  }
  const next = { ...value, roundedPrice: roundAluminumPrice(value.effectivePrice) };
  if (JSON.stringify(currentPricing) === JSON.stringify(next)) return;
  currentPricing = next;
  listeners$1.forEach((listener) => listener());
}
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
function getProfileCatalogPricingSnapshot() {
  return {
    pricing: getProfileMaterialPricing(),
    profiles: PROFILE_VARIANTS.map((variant) => ({
      ...variant,
      pricingWeightKgPerM: PROFILE_PRICING_WEIGHTS[variant.id] ?? null,
      pricingPending: !hasProfilePricingWeight(variant.id),
      price: Object.fromEntries(["oxidized", "electrophoretic", "powder"].map((finish) => [finish, getProfilePricePerMeter(variant.id, finish)])),
      memberPrices: Object.fromEntries(["vip", "vip_plus"].map((tier) => [
        tier,
        Object.fromEntries(["oxidized", "electrophoretic", "powder"].map((finish) => [finish, getProfilePricePerMeter(variant.id, finish, tier)]))
      ]))
    }))
  };
}
function useProfileMaterialPricing() {
  return useSyncExternalStore(subscribeProfileMaterialPricing, getProfileMaterialPricing, getProfileMaterialPricing);
}
const SURFACE_PROCESSES = [
  { id: "anodized", name: { cn: "喷砂阳极氧化", en: "Sandblasted anodizing", jp: "サンドブラスト・アルマイト" }, description: { cn: "喷砂阳极氧化", en: "Sandblasted anodizing", jp: "サンドブラスト・アルマイト" }, allowedCutEnds: ["natural", "colored"], defaultCutEnd: "natural" },
  { id: "water_based", name: { cn: "喷砂高定水性漆", en: "Sandblasted custom water-based paint", jp: "サンドブラスト・水性塗装" }, description: { cn: "喷砂高定水性漆", en: "Sandblasted custom water-based paint", jp: "サンドブラスト・水性塗装" }, allowedCutEnds: ["colored"], defaultCutEnd: "colored" },
  { id: "textured", name: { cn: "喷涂砂纹", en: "Textured powder coating", jp: "砂目粉体塗装" }, description: { cn: "喷涂砂纹", en: "Textured powder coating", jp: "砂目粉体塗装" }, allowedCutEnds: ["natural"], defaultCutEnd: "natural" }
];
let catalog = { enabled: false, processes: SURFACE_PROCESSES, colors: [], legacyColors: PROFILE_COLORS.map((c) => ({ ...c, active: true, allowedProcesses: [], mappingStatus: "pending" })), retiredColors: [] };
const listeners = /* @__PURE__ */ new Set();
const getColorProcessCatalog = () => catalog;
const subscribeColorProcessCatalog = (listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
function setColorProcessCatalog(value) {
  if (!value || !Array.isArray(value.processes) || !Array.isArray(value.colors)) throw new Error("Invalid color/process catalog");
  catalog = { ...value, legacyColors: value.legacyColors || [], retiredColors: value.retiredColors || [] };
  listeners.forEach((listener) => listener());
}
let loading = null;
let lastLoaded = 0;
function useColorProcessCatalog(enabled = true) {
  const catalog2 = useSyncExternalStore(subscribeColorProcessCatalog, getColorProcessCatalog, getColorProcessCatalog);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const refresh = () => {
      if (!loading && Date.now() - lastLoaded > 1e4) {
        loading = import("./assets/apiService-BMphATBQ.js").then(({ ApiService }) => ApiService.getProfileColorProcesses()).then((value) => {
          setColorProcessCatalog(value);
          lastLoaded = Date.now();
        }).finally(() => {
          loading = null;
        });
      }
      loading == null ? void 0 : loading.then(() => {
        if (active) setError("");
      }).catch(() => {
        if (active) setError("工艺试验目录暂未启用或加载失败，请在后台启用后重试。");
      });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [enabled]);
  return { catalog: catalog2, error };
}
const translations = {
  "萌开了家居 / ALUMEN": { "en": "MENGKAILE HOME / ALUMEN", "jp": "萌開了ホーム / ALUMEN" },
  "产品与价格画册 ·": { "en": "Product & Price Catalog · ", "jp": "製品・価格カタログ · " },
  "标准零售价 · 人民币元 / 米": { "en": "Retail prices · CNY / m", "jp": "標準価格 · 人民元 / m" },
  "型号": { "en": "Model", "jp": "型番" },
  "截面图": { "en": "Section", "jp": "断面図" },
  "壁厚 mm": { "en": "Wall mm", "jp": "肉厚 mm" },
  "喷砂氧化银白": { "en": "Sandblasted anodized silver", "jp": "サンドブラスト・アルマイト銀白" },
  "彩色": { "en": "Colored", "jp": "カラー" },
  "截面本色": { "en": "Natural ends", "jp": "切断面：素地" },
  "截面同色": { "en": "Matching ends", "jp": "切断面：同色" },
  "截面图待补": { "en": "Diagram pending", "jp": "断面図準備中" },
  "（不含螺丝）": { "en": "(screws excluded)", "jp": "（ねじ別売）" },
  "10号螺丝 ·": { "en": "No.10 Screw · ", "jp": "10番ねじ · " },
  "10号配件 ·": { "en": "No.10 Part · ", "jp": "10番部品 · " },
  "配件": { "en": "Accessory", "jp": "部品" },
  "规格": { "en": "Size", "jp": "規格" },
  "本色": { "en": "Natural", "jp": "素地色" },
  "本色批量": { "en": "Natural bulk", "jp": "素地色・まとめ買い" },
  "彩色配件批量价 · 元 / 件 · 同一明细 ≥": { "en": "Colored accessory bulk · CNY / pc · Same line ≥", "jp": "カラー部品まとめ買い · 元 / 個 · 同一明細 ≥" },
  "件": { "en": " pcs", "jp": " 個" },
  "萌开了家居原画册首页": { "en": "Original Mengkaile catalog cover", "jp": "萌開了ホーム原画冊表紙" },
  "萌开了家居画册2026原版完整首页": { "en": "Complete original cover of the 2026 Mengkaile Home catalog", "jp": "萌開了ホーム2026年版の表紙全体" },
  "关于我们": { "en": "About us", "jp": "会社紹介" },
  "从铝材，到家居成品。": { "en": "From aluminum to home.", "jp": "アルミから、暮らしへ。" },
  "拥有20多年经验，生产基地位于山东临沂，拥有 30,000 多平方米生产车间。公司以艺术品装裱用实木线条、铝合金线条为基础，延伸至极简铝合金家居的成品与半成品制造。": { "en": "Over 20 years of experience, with a production base in Linyi, Shandong and over 30,000 m² of workshops. Starting with solid-wood and aluminum picture-frame mouldings, we have expanded into minimalist aluminum furniture and components.", "jp": "20年以上の経験を持ち、山東省臨沂の生産拠点に30,000㎡以上の工場を構えています。額装用の無垢材・アルミ製モールディングを基盤に、ミニマルなアルミ家具の完成品・半製品へと事業を広げています。" },
  "从熔铸、挤压到表面处理与精密加工，将材料、色彩和成品制造衔接在一起，为不同的设计需求提供铝应用方案。": { "en": "From casting and extrusion to finishing and precision machining, we connect materials, color and finished products to meet different design needs.", "jp": "鋳造・押出から表面処理・精密加工まで、素材と色、製品づくりをつなぎ、多様なデザインに応えます。" },
  "公司画册中的数控加工设备": { "en": "CNC equipment from the company catalog", "jp": "会社画冊掲載のCNC加工設備" },
  "材料与成形": { "en": "Material & forming", "jp": "素材と成形" },
  "熔铸、挤压，形成不同用途的铝合金线条与型材。": { "en": "Casting and extrusion create aluminum mouldings and profiles for different applications.", "jp": "鋳造・押出により、用途に合わせたアルミモールディングとプロファイルを製造します。" },
  "表面与色彩": { "en": "Surface & color", "jp": "表面と色" },
  "阳极氧化、电泳、喷涂、木纹转印、水性烤漆，以及喷砂、拉丝与抛光。": { "en": "Anodizing, electrophoretic coating, spraying, wood-grain transfer, water-based baked finishes, sandblasting, brushing and polishing.", "jp": "アルマイト、電着塗装、吹付塗装、木目転写、水性焼付塗装、サンドブラスト、ヘアライン、研磨に対応。" },
  "加工与成品": { "en": "Machining & products", "jp": "加工と製品" },
  "CNC 加工、钻孔、铣槽与攻牙，连接家居成品及半成品制造。": { "en": "CNC machining, drilling, milling and tapping for finished furniture and components.", "jp": "CNC加工、穴あけ、溝加工、タップ加工から家具の完成品・半製品まで。" },
  "画册导览": { "en": "In this catalog", "jp": "目次" },
  "工艺与色彩": { "en": "Finishes & colors", "jp": "加工と色" },
  "铝型材规格与价格": { "en": "Profile specifications and prices", "jp": "形材の仕様・価格" },
  "板材与铝框门": { "en": "Panels & framed doors", "jp": "パネル・アルミ枠扉" },
  "连接配件与阶梯价格": { "en": "Connectors & volume prices", "jp": "接続部品・数量別価格" },
  "家居应用与选购联系": { "en": "Home applications & ordering", "jp": "使用例・ご注文" },
  "金属的线条，生活的色彩。": { "en": "Metal lines. Everyday color.", "jp": "金属のライン、暮らしの色。" },
  "从画册中的阳极氧化与水性喷漆工艺，到可以按尺寸选购的型材和板材，让材质与空间一起表达。": { "en": "Anodized and water-based painted finishes, with profiles and panels made to your dimensions. Let materials express your space.", "jp": "アルマイトと水性塗装の仕上げを、サイズ指定のプロファイルやパネルに。素材で空間を表現します。" },
  "原画册阳极氧化彩色型材": { "en": "Anodized colored profiles from the original catalog", "jp": "原画冊のカラーアルマイト材" },
  "阳极氧化": { "en": "Anodizing", "jp": "アルマイト" },
  "保留金属质感，为型材与家居细节赋予色彩。": { "en": "Retain the metallic character while adding color to profiles and home details.", "jp": "金属の質感を生かし、プロファイルや暮らしの細部に色を添えます。" },
  "原画册水性喷漆工艺": { "en": "Water-based painting from the original catalog", "jp": "原画冊の水性塗装工程" },
  "水性喷漆": { "en": "Water-based painting", "jp": "水性塗装" },
  "呈现柔和的色彩与触感。特殊颜色及非标工艺请联系确认。": { "en": "Soft colors and feel. Please confirm special colors and non-standard finishes with us.", "jp": "柔らかな色と触感。特注色・特殊仕上げはお問い合わせください。" },
  "型材实拍色卡": { "en": "Photographed color samples", "jp": "実物カラーサンプル" },
  "型材全部色卡合照及颜色名称": { "en": "Complete photographed color-sample set with labels", "jp": "色名付きカラーサンプル集合写真" },
  "屏幕与打印颜色仅供参考，实际以确认色样为准。颜色及截面处理的可选组合，以网站配置器为准。": { "en": "Screen and print colors are references only; approved physical samples take priority. Available color and cut-end combinations are shown in the website configurator.", "jp": "画面・印刷の色は参考です。承認済み実物サンプルを優先し、色と切断面処理の組合せはサイトでご確認ください。" },
  "截面处理备注：型材可选截面本色（切口保留铝材银白本色）或截面彩色（表面与切口均为所选颜色，价格表称「截面同色」）。": { "en": 'Cut-end note: choose natural ends (silver aluminum at the cut) or matching ends (same color as the surface, labeled "matching ends" in the price table).', "jp": "切断面処理メモ：素地（切断面はアルミ本来の銀白色）または同色（表面と同じ色、価格表では「断面同色」）を選択できます。" },
  "铝型材 / 15与20系列": { "en": "Profiles / 15 & 20 series", "jp": "プロファイル / 15・20シリーズ" },
  "从一根线条开始。": { "en": "Start with a single line.", "jp": "一本のラインから。" },
  "按长度定制，用于收纳、家具框架、展示与空间构造。以下为材料米价，加工另计。": { "en": "Cut-to-length profiles for storage, furniture, displays and structures. Prices below are per meter of material; machining is extra.", "jp": "収納、家具、展示、構造用の長さ指定プロファイル。材料のメートル単価です。加工費は別途。" },
  "N1 / N2 / N3 / N4 表示一至四面封边，N2 对边为相对两面封边。「截面本色」与「截面同色」为两种彩色截面处理选项。": { "en": "N1 / N2 / N3 / N4 mean one to four closed faces. N2 opposite has two opposing closed faces. Natural and matching cut ends are two finishing options for colored profiles.", "jp": "N1 / N2 / N3 / N4は1〜4面の溝なし仕様。N2対向は向かい合う2面が溝なしです。カラー材の切断面は素地または同色仕上げを選べます。" },
  "铝型材 / 扩展规格": { "en": "Profiles / Extended sizes", "jp": "プロファイル / 拡張規格" },
  "更多尺度，更多可能。": { "en": "More sizes. More possibilities.", "jp": "広がるサイズ、広がる可能性。" },
  "20系列扩展规格，以及30、40系列。标准材料米价，加工另计。": { "en": "Extended 20-series sizes plus 30 and 40 series. Retail material prices; machining extra.", "jp": "20シリーズの拡張規格と30・40シリーズ。標準材料価格、加工費別途。" },
  "材料金额 = 长度（mm）÷ 1000 × 米价；加工费另计，最终按网站规则保留一位小数。长度须大于 20mm、最长 3000mm；不超过 100mm 的短料每根加收 ¥5 危险加工费。孔位、攻丝、斜切等按确认图纸下单。": { "en": "Material cost = length (mm) ÷ 1000 × price/m. Add machining and round to one decimal per website rules. Length must be over 20mm and at most 3000mm. Pieces up to 100mm incur a ¥5 short-piece machining surcharge each. Confirm holes, tapping and angled cuts on drawings.", "jp": "材料費＝長さ(mm)÷1000×メートル単価。加工費を加え、サイト規則に従い小数1桁に丸めます。長さは20mm超〜3000mm。100mm以下は1本につき短尺危険加工費¥5。穴・タップ・斜め切断は図面で確認します。" },
  "铝板、洞洞板与铝框门": { "en": "Aluminum panels, pegboards & doors", "jp": "アルミ板・有孔板・アルミ枠扉" },
  "一面墙，也可以有自己的秩序。": { "en": "Give every wall its own order.", "jp": "壁にも、自分らしい秩序を。" },
  "铝合金洞洞板用于收纳与展示；铝板适合桌面、层板及定制构件。按尺寸与厚度计价。": { "en": "Aluminum pegboards for storage and display; solid panels for tabletops, shelves and custom parts. Priced by size and thickness.", "jp": "収納・展示用のアルミ有孔板、天板・棚板・特注部材用のアルミ板。寸法と厚さで価格を計算します。" },
  "铝合金洞洞板": { "en": "Aluminum alloy pegboard", "jp": "アルミ合金ペグボード" },
  "铝板": { "en": "Aluminum panel", "jp": "アルミ板" },
  "铝框门": { "en": "Aluminum framed door", "jp": "アルミ枠扉" },
  "标准零售价 · 人民币元 / ㎡": { "en": "Retail prices · CNY / m²", "jp": "標準価格 · 人民元 / ㎡" },
  "厚度": { "en": "Thickness", "jp": "厚さ" },
  "洞洞板": { "en": "Pegboard", "jp": "有孔板" },
  "按块计费，最低": { "en": "Per panel, minimum ", "jp": "1枚ごと、最低面積 " },
  "每块金额 = max（宽 × 高 ÷ 1,000,000，": { "en": "Panel cost = max(width × height ÷ 1,000,000, ", "jp": "1枚の価格＝max(幅×高さ÷1,000,000, " },
  "）× 平方米单价。尺寸单位为 mm，单块金额保留一位小数，再乘数量。": { "en": ") × price/m². Dimensions in mm. Round each panel to one decimal, then multiply by quantity.", "jp": ")×㎡単価。寸法はmm。1枚の価格を小数1桁に丸めてから数量を掛けます。" },
  "例：2mm 铝板 500 × 300mm，按 0.2㎡计，标准零售价为": { "en": "Example: 2mm panel, 500 × 300mm, charged as 0.2m². Retail price: ", "jp": "例：厚さ2mm、500×300mmのアルミ板は0.2㎡で計算。標準価格 " },
  "/ 块。": { "en": " / panel.", "jp": " / 枚。" },
  "常规规格为 2mm、5mm。洞洞板最长边 ≤2400mm、最短边 ≤1200mm；具体尺寸范围以对应产品页面为准。": { "en": "Standard thicknesses: 2mm and 5mm. Pegboard long side ≤2400mm, short side ≤1200mm. See each product page for full dimension limits.", "jp": "標準厚さは2mm・5mm。有孔板の長辺≤2400mm、短辺≤1200mm。寸法範囲は各製品ページをご確認ください。" },
  "铝框门 / 2mm 门板 · 18mm 门框": { "en": "Framed door / 2mm panel · 18mm frame", "jp": "アルミ枠扉 / 扉板2mm・枠18mm" },
  "标准价": { "en": "Retail: ", "jp": "標準価格 " },
  "/ ㎡；每扇最低": { "en": " / m²; minimum per door ", "jp": " / ㎡、1枚の最低面積 " },
  "㎡。另加铰链": { "en": "m². Hinges extra: ", "jp": "㎡。ヒンジ別途 " },
  "/ 个。": { "en": " / hinge.", "jp": " / 個。" },
  "门高 ≤1500 / ≤2000 / ≤2500 / ≤3000mm，分别配置 2 / 3 / 4 / 5 个铰链。最大单扇 1500 × 3000mm，默认 200mm 居中拉手。": { "en": "Door heights ≤1500 / ≤2000 / ≤2500 / ≤3000mm use 2 / 3 / 4 / 5 hinges respectively. Maximum door 1500 × 3000mm; default centered 200mm handle.", "jp": "扉高さ≤1500 / ≤2000 / ≤2500 / ≤3000mmに対しヒンジ2 / 3 / 4 / 5個。最大1500×3000mm、標準は中央配置の200mm取手。" },
  "计价示例：标准价 500 × 2000mm 铝框门，面积 1㎡ + 3 个铰链，共": { "en": "Example: retail 500 × 2000mm door, 1m² + 3 hinges = ", "jp": "例：標準価格の500×2000mm扉、1㎡＋ヒンジ3個＝" },
  "/ 扇。": { "en": " / door.", "jp": " / 枚。" },
  "BBB 海洋板": { "en": "BBB marine plywood", "jp": "BBBマリン合板" },
  "木的温度，铝的轮廓。": { "en": "Warm wood. Aluminum lines.", "jp": "木の温もり、アルミの輪郭。" },
  "俄罗斯全进口 BBB 海洋板，为框架补上温润的面。": { "en": "Russian-imported BBB marine plywood adds a warm surface to your frame.", "jp": "ロシア輸入BBBマリン合板で、フレームに温かな面を添えます。" },
  "BBB海洋板": { "en": "BBB marine plywood", "jp": "BBBマリン合板" },
  "海洋板与铝型材框架搭配实拍": { "en": "Marine plywood installed in an aluminum frame", "jp": "アルミフレームに組み合わせたマリン合板の実例" },
  "海洋板应用实拍": { "en": "Marine plywood in use", "jp": "マリン合板使用例" },
  "海洋板原色 · 人民币元 / ㎡": { "en": "Natural marine plywood · CNY / m²", "jp": "マリン合板・ナチュラル · 元 / ㎡" },
  "海洋板家具": { "en": "Marine plywood furniture", "jp": "マリン合板家具" },
  "海洋板家具 · 续表": { "en": "Marine plywood furniture · continued", "jp": "マリン合板家具・続き" },
  "展会上精选样品：从层凳、收纳到桌椅与展示架。以俄罗斯桦木多层板为基材，色彩与造型都有更多可能。": { "en": "Show samples, from tiered stools and storage to tables, chairs and display stands. Built on Russian birch plywood, with a wider range of colors and forms.", "jp": "展覧会の精选サンプル：段重ねスツール、収納からテーブル・チェア・展示スタンドまで。ロシア産バーチ合板を基材に、色彩と形の可能性を広げます。" },
  "海洋板家具 · 2026 摩登展样品价 · 人民币元": { "en": "Marine plywood furniture · 2026 Maison show sample prices · CNY", "jp": "マリン合板家具・2026メゾン展出展価格・元" },
  "图": { "en": "Photo", "jp": "写真" },
  "规格 mm": { "en": "Size mm", "jp": "サイズ mm" },
  "材质": { "en": "Material", "jp": "素材" },
  "颜色": { "en": "Color", "jp": "色" },
  "零售价": { "en": "Retail", "jp": "通常価格" },
  "会员价": { "en": "Member", "jp": "会員価格" },
  "备注": { "en": "Note", "jp": "備考" },
  "俄罗斯桦木多层板": { "en": "Russian birch plywood", "jp": "ロシア産バーチ合板" },
  "俄罗斯桦木多层板 + 桦木实木腿": { "en": "Russian birch plywood + solid birch legs", "jp": "ロシア産バーチ合板 + 桦材無垢脚" },
  "北美黑胡桃面 + 桦木实木腿": { "en": "Black walnut top + solid birch legs", "jp": "ブラックウォルナット天板 + 桦材無垢脚" },
  "俄罗斯桦木多层板 + 不锈钢腿": { "en": "Russian birch plywood + stainless steel legs", "jp": "ロシア産バーチ合板 + ステンレス脚" },
  "俄罗斯桦木多层板 + 桦木实木腿 + 桦木实木腿": { "en": "Russian birch plywood + solid birch legs", "jp": "ロシア産バーチ合板 + 桦材無垢脚" },
  "全桦木腿 + 拼面": { "en": "Solid birch legs + patterned top", "jp": "桦材無垢脚 + 寄せ木天板" },
  "海洋板拼色 + 桦木实木腿": { "en": "Marine plywood color-blocked + solid birch legs", "jp": "マリン合板色分け + 桦材無垢脚" },
  "海洋板 + 桦木实木腿": { "en": "Marine plywood + solid birch legs", "jp": "マリン合板 + 桦材無垢脚" },
  "俄罗斯桦木多层板 + 北美黑胡桃木拼条": { "en": "Russian birch plywood + black walnut accents", "jp": "ロシア産バーチ合板 + ブラックウォルナット" },
  "俄罗斯桦木多层板 + 北美黑胡桃木": { "en": "Russian birch plywood + black walnut", "jp": "ロシア産バーチ合板 + ブラックウォルナット" },
  "北美黑胡桃木": { "en": "Black walnut", "jp": "ブラックウォルナット" },
  "胡桃色 / 柚木色": { "en": "Walnut / teak", "jp": "ウォルナット / チーク" },
  "胡桃色 / 柚木色 / 樱桃色": { "en": "Walnut / teak / cherry", "jp": "ウォルナット / チーク / チェリー" },
  "原木色": { "en": "Natural wood", "jp": "ナチュラル" },
  "彩色桦芯": { "en": "Colorful birch core", "jp": "カラーバーチ芯" },
  "原色": { "en": "Natural", "jp": "ナチュラル" },
  "黑色": { "en": "Black", "jp": "ブラック" },
  "清漆": { "en": "Clear coat", "jp": "クリア塗装" },
  "原木 + 拼色": { "en": "Natural + color-blocked", "jp": "ナチュラル + 色分け" },
  "原木 + 绿松石拼色": { "en": "Natural + turquoise", "jp": "ナチュラル + ターコイズ" },
  "可定做": { "en": "Made to order", "jp": "別注可" },
  "2026 摩登展": { "en": "Maison 2026", "jp": "メゾン2026" },
  "9#层凳": { "en": "9# Tiered Stool", "jp": "9# 段重ねスツール" },
  "三屉收纳盒": { "en": "3-Drawer Box", "jp": "3段収納ボックス" },
  "小收纳柜": { "en": "Small Storage", "jp": "小型収納キャビネット" },
  "托盘": { "en": "Tray", "jp": "トレー" },
  "手机托": { "en": "Phone Tray", "jp": "スマホスタンド" },
  "茶托": { "en": "Tea Tray", "jp": "茶托" },
  "抽纸盒": { "en": "Tissue Box", "jp": "ティッシュケース" },
  "磁吸抽纸盒": { "en": "Magnetic Tissue Box", "jp": "マグネットティッシュケース" },
  "置物架": { "en": "Display Stand", "jp": "ディスプレイスタンド" },
  "马年画框": { "en": "Year-of-Horse Frame", "jp": "午年フレーム" },
  "马年A3画框": { "en": "Year-of-Horse A3 Frame", "jp": "午年A3フレーム" },
  "10#边柜": { "en": "10# Sideboard", "jp": "10# サイドボード" },
  "工艺展示木板（大）": { "en": "Process Display Board (Large)", "jp": "工程見本板（大）" },
  "工艺展示木板（小）": { "en": "Process Display Board (Small)", "jp": "工程見本板（小）" },
  "方木表": { "en": "Square Clock", "jp": "角型時計" },
  "圆木表": { "en": "Round Clock", "jp": "丸型時計" },
  "长方木表": { "en": "Rectangle Clock", "jp": "長方形時計" },
  "小木盒": { "en": "Small Box", "jp": "小木箱" },
  "大木盒": { "en": "Large Box", "jp": "大木箱" },
  "logo支架": { "en": "ALUMEN Logo Stand", "jp": "ALUMEN ロゴスタンド" },
  "蚂蚁椅": { "en": "Ant Chair", "jp": "アントチェア" },
  "5#衣架": { "en": "5# Coat Rack", "jp": "5# コートラック" },
  "木牌": { "en": "Wood Sign", "jp": "木製サイン" },
  "圆桌": { "en": "Round Table", "jp": "丸テーブル" },
  "样板（原木）": { "en": "Sample (Natural)", "jp": "サンプル（ナチュラル）" },
  "样板（多色）": { "en": "Sample (Multi-color)", "jp": "サンプル（マルチカラー）" },
  "样板（黑色）": { "en": "Sample (Black)", "jp": "サンプル（ブラック）" },
  "8#长方凳": { "en": "8# Long Stool", "jp": "8# 長形スツール" },
  "咖啡托盘": { "en": "Coffee Tray", "jp": "コーヒートレー" },
  "5#长条凳": { "en": "5# Long Bench", "jp": "5# ロングベンチ" },
  "拼色椅子": { "en": "Color-Block Chair", "jp": "色分けチェア" },
  "四瓣凳": { "en": "Four-Petal Stool", "jp": "四弁スツール" },
  "三瓣椅": { "en": "Three-Petal Chair", "jp": "三弁チェア" },
  "BBB 素板": { "en": "BBB unfinished", "jp": "BBB無塗装" },
  "BBB 两面 UV 清漆 + 覆膜": { "en": "BBB clear UV both sides + film", "jp": "BBB両面UVクリア＋保護フィルム" },
  "彩色海洋板在所选板材单价上加": { "en": "Colored marine plywood adds ", "jp": "カラーマリン合板は選択した板の単価に " },
  "/ ㎡。每块最低计费": { "en": " / m² to the selected price. Minimum per panel ", "jp": " / ㎡加算。1枚の最低面積 " },
  "㎡；最大尺寸 2440 × 1220mm。网站当前提供 12mm、18mm。": { "en": "m²; maximum 2440 × 1220mm. Available thicknesses: 12mm and 18mm.", "jp": "㎡、最大2440×1220mm。現在の厚さは12mm・18mm。" },
  "配件 / 全规格价格": { "en": "Accessories / All sizes", "jp": "部品 / 全規格価格" },
  "连接，一页选齐。": { "en": "Every connection, one page.", "jp": "接続部品を、一ページに。" },
  "1515 / 2020 / 3030 / 4040 适配规格 · 人民币元 / 件。本色批量价适用于同一配件明细达到 20 件，不同明细不合并计算。": { "en": "1515 / 2020 / 3030 / 4040 · CNY / pc. Natural bulk prices apply to 20+ pieces of the same line; different lines are not combined.", "jp": "1515 / 2020 / 3030 / 4040対応 · 元 / 個。素地色のまとめ買い価格は同一明細20個以上に適用。異なる明細の数量は合算しません。" },
  "1至10号铝型材连接配件编号识别图": { "en": "Numbered identification photo of aluminum connectors 1–10", "jp": "アルミ接続部品1〜10番の番号付き識別写真" },
  "1–10号配件识别图": { "en": "Accessories 1–10 reference", "jp": "1〜10番部品識別図" },
  "1号含配套螺丝，5号含顶丝，2号不含螺丝；其余配件与螺丝按明细选购。请核对配件与型材的适配规格。": { "en": "No.1 includes screws; No.5 includes set screws; No.2 excludes screws. Other fittings and screws are ordered separately. Check profile compatibility.", "jp": "1番はねじ付き、5番は止めねじ付き、2番はねじ別売。他の部品・ねじは明細ごとに選択し、プロファイルとの適合をご確認ください。" },
  "家居与应用": { "en": "Home & applications", "jp": "家具と使用例" },
  "把想法，装进日常。": { "en": "Bring ideas into everyday life.", "jp": "アイデアを、日常へ。" },
  "从工作室的一面收纳墙，到家中的柜体和展架。产品组合随尺寸、板材、颜色与配件变化。": { "en": "From a studio storage wall to cabinets and displays at home. Combinations vary with dimensions, panels, colors and fittings.", "jp": "スタジオの収納壁から住まいのキャビネットや展示棚まで。寸法・板材・色・部品に合わせて組み合わせます。" },
  "原画册中的洞洞板收纳应用": { "en": "Pegboard application from the original catalog", "jp": "原画冊の有孔板使用例" },
  "尺寸与工艺确认后报价": { "en": "Quote after size and finish confirmation", "jp": "寸法・仕上げ確認後に見積り" },
  "按尺寸与材料配置报价": { "en": "Quoted by size and materials", "jp": "寸法・素材に応じて見積り" },
  "查看产品 ↗": { "en": "View product ↗", "jp": "製品を見る ↗" },
  "家居照片为应用参考，不对应固定套装价。定制柜体、展架与相框请通过网站或微信确认完整配置后报价。": { "en": "Home photos illustrate applications, not fixed-price sets. For cabinets, displays and frames, confirm the complete configuration on the website or WeChat for a quote.", "jp": "写真は使用例で、固定価格のセットではありません。キャビネット・展示棚・額縁は、サイトまたはWeChatで仕様を確認してお見積りします。" },
  "真实生活，各有秩序。": { "en": "Real lives. Personal spaces.", "jp": "暮らしごとに、心地よい秩序。" },
  "洞洞板应用实景 / 从工作室到家中的一角。": { "en": "Pegboards in use / From the studio to a corner of your home.", "jp": "有孔板の使用例 / スタジオから住まいの一角まで。" },
  "工作空间，原画册案例图片": { "en": "Workspace, original catalog example", "jp": "原画冊のワークスペース例" },
  "工作空间": { "en": "Workspace", "jp": "ワークスペース" },
  "咖啡角，原画册案例图片": { "en": "Coffee corner, original catalog example", "jp": "原画冊のコーヒーコーナー例" },
  "咖啡角": { "en": "Coffee corner", "jp": "コーヒーコーナー" },
  "彩色洞洞板，原画册案例图片": { "en": "Colored pegboards, original catalog example", "jp": "原画冊のカラー有孔板例" },
  "彩色洞洞板": { "en": "Colored pegboards", "jp": "カラー有孔板" },
  "极简铝框 & 实木框": { "en": "Minimal aluminum & solid-wood frames", "jp": "ミニマルなアルミ額・無垢材額" },
  "让作品，有自己的边界。": { "en": "Give each work its own space.", "jp": "作品に、ふさわしい輪郭を。" },
  "金属的利落与木材的温度，为照片、绘画与生活收藏留出位置。": { "en": "Clean metal lines and warm wood frame photographs, paintings and everyday collections.", "jp": "金属のすっきりした線と木の温もりで、写真・絵画・暮らしのコレクションを引き立てます。" },
  "极简画框组合，原画册案例图片": { "en": "Minimal frame arrangement, original catalog example", "jp": "原画冊のミニマル額縁組合せ例" },
  "极简画框组合": { "en": "Minimal frame arrangement", "jp": "ミニマルな額縁の組合せ" },
  "边角与材质细节，原画册案例图片": { "en": "Corner and material detail, original catalog example", "jp": "原画冊の角部・素材の細部" },
  "边角与材质细节": { "en": "Corners & materials", "jp": "角部と素材" },
  "相框定价 · ¥50 / 米": { "en": "Frame pricing · ¥50 / m", "jp": "額縁価格 · ¥50 / m" },
  "按周长计价：价格 = 2 ×（宽 + 高）÷ 1000 × ¥50，宽高单位为 mm。": { "en": "By perimeter: price = 2 × (width + height) ÷ 1000 × ¥50. Dimensions in mm.", "jp": "周長で計算：価格＝2×(幅＋高さ)÷1000×¥50。幅・高さはmm。" },
  "例如 500 × 700mm：周长 2.4 米，价格 ¥120。": { "en": "Example: 500 × 700mm = 2.4m perimeter = ¥120.", "jp": "例：500×700mm＝周長2.4m＝¥120。" },
  "把喜欢，认真装裱。": { "en": "Frame what you love.", "jp": "大切なものを、丁寧に額装。" },
  "艺术空间陈列 / 从单幅作品到一整面收藏。": { "en": "Art displays / From one piece to a complete collection.", "jp": "アートの展示 / 一作品からコレクション全体まで。" },
  "金属框，原画册案例图片": { "en": "Metal frame, original catalog example", "jp": "原画冊の金属額例" },
  "金属框": { "en": "Metal frame", "jp": "金属額" },
  "实木框样，原画册案例图片": { "en": "Solid-wood samples, original catalog example", "jp": "原画冊の無垢材額サンプル" },
  "实木框样": { "en": "Solid-wood frame samples", "jp": "無垢材額サンプル" },
  "细节，回应你的想法。": { "en": "Details shaped around your ideas.", "jp": "アイデアに応える、細部。" },
  "定制案例细节 / 从结构到色彩，让设计落在实处。": { "en": "Custom details / Bring design to life through structure and color.", "jp": "カスタムの細部 / 構造と色でデザインを形に。" },
  "每根单独包装，无铝屑，原画册案例图片": { "en": "Each profile individually wrapped, no aluminum chips, original catalog example", "jp": "原画冊の一本ずつ包装でアルミ屑なし例" },
  "每根单独包装，无铝屑": { "en": "Each profile individually wrapped, no chips", "jp": "一本ずつ包装、アルミ屑なし" },
  "彩色铝型材，原画册案例图片": { "en": "Colored aluminum profiles, original catalog example", "jp": "原画冊のカラーアルミプロファイル例" },
  "彩色铝型材": { "en": "Colored aluminum profiles", "jp": "カラーアルミプロファイル" },
  "打孔精准无毛刺，原画册案例图片": { "en": "Precision drilling, no burrs, original catalog example", "jp": "原画冊の精密な穴あけ・バリなし例" },
  "打孔精准无毛刺": { "en": "Precision drilling, no burrs", "jp": "正確な穴あけ、バリなし" },
  "让定制，融入日常。": { "en": "Make custom part of daily life.", "jp": "カスタムを、日常に。" },
  "全屋定制案例 / 收纳、展示与家务空间，按生活的尺度安排。": { "en": "Whole-home examples / Storage, display and utility spaces sized for your life.", "jp": "住まいのカスタム例 / 収納・展示・家事空間を暮らしに合うサイズで。" },
  "移动收纳，原画册案例图片": { "en": "Mobile storage, original catalog example", "jp": "原画冊の可動式収納例" },
  "移动收纳": { "en": "Mobile storage", "jp": "可動式収納" },
  "开放展示架，原画册案例图片": { "en": "Open display shelves, original catalog example", "jp": "原画冊のオープン展示棚例" },
  "开放展示架": { "en": "Open display shelves", "jp": "オープン展示棚" },
  "家务空间柜体，原画册案例图片": { "en": "Utility-room cabinets, original catalog example", "jp": "原画冊の家事スペース収納例" },
  "家务空间柜体": { "en": "Utility-room cabinets", "jp": "家事スペース収納" },
  "他们都选择了我们": { "en": "They chose us", "jp": "私たちを選んだ空間" },
  "不同的空间，同样的用心。": { "en": "Different spaces. The same care.", "jp": "異なる空間に、同じ心配りを。" },
  "从商业空间到家居品牌，与设计师一起探索材料的更多可能。": { "en": "From commercial spaces to home brands, we explore new material possibilities with designers.", "jp": "商業空間から家具ブランドまで、デザイナーとともに素材の可能性を探ります。" },
  "商业空间，原画册案例图片": { "en": "Commercial space, original catalog example", "jp": "原画冊の商業空間例" },
  "商业空间": { "en": "Commercial spaces", "jp": "商業空間" },
  "家居品牌，原画册案例图片": { "en": "Home brand, original catalog example", "jp": "原画冊の家具ブランド例" },
  "家居品牌": { "en": "Home brands", "jp": "家具ブランド" },
  "设计师合作，原画册案例图片": { "en": "Designer collaboration, original catalog example", "jp": "原画冊のデザイナー協業例" },
  "设计师合作": { "en": "Designer collaborations", "jp": "デザイナーとの協業" },
  "选购与联系": { "en": "Ordering & contact", "jp": "ご注文・お問い合わせ" },
  "下一步，让它成为你的家。": { "en": "Next, make it yours.", "jp": "次は、あなたの暮らしへ。" },
  "在网站选好材料与尺寸，确认报价与图纸，再安排制作。": { "en": "Choose materials and dimensions online, confirm the quote and drawings, then arrange production.", "jp": "サイトで素材・寸法を選び、見積りと図面を確認してから製作へ。" },
  "选择材料与颜色": { "en": "Choose materials & colors", "jp": "素材と色を選ぶ" },
  "核对型号、厚度、表面颜色与截面处理。": { "en": "Check model, thickness, surface color and cut-end finish.", "jp": "型番・厚さ・表面色・切断面処理を確認します。" },
  "填写尺寸与加工": { "en": "Specify size & machining", "jp": "寸法と加工を指定" },
  "尺寸统一使用 mm；注明孔位、攻丝、斜切和数量。": { "en": "Use mm throughout; specify holes, tapping, angled cuts and quantity.", "jp": "寸法はmmに統一。穴・タップ・斜め切断・数量を指定します。" },
  "核对订单与图纸": { "en": "Confirm order & drawings", "jp": "注文と図面を確認" },
  "在网站查看完整报价，确认图纸后下单生产。": { "en": "Review the complete online quote and confirm drawings before production.", "jp": "サイトで見積り全体を確認し、図面承認後に製作します。" },
  "萌开了家居": { "en": "Mengkaile Home", "jp": "萌開了ホーム" },
  "微信 / 19821200413": { "en": "WeChat / 19821200413", "jp": "WeChat / 19821200413" },
  "萌开了微信联系二维码": { "en": "Mengkaile WeChat contact QR code", "jp": "萌開了WeChat連絡用QRコード" },
  "扫码确认方案与图纸": { "en": "Scan to confirm plans & drawings", "jp": "スキャンして仕様・図面を確認" },
  "价格阅读说明": { "en": "About these prices", "jp": "価格について" },
  "本画册以人民币标价，按材料的米、平方米或件计价。除明确标注的配件批量价外，均为标准零售价。运输费用按实际订单计算。": { "en": "Prices are in Chinese yuan (CNY), per meter, square meter or piece. Unless marked as accessory bulk prices, they are retail prices. Shipping is calculated for each order.", "jp": "価格は人民元(CNY)、単位はm・㎡・個です。部品のまとめ買い価格を除き標準価格です。送料は注文ごとに計算します。" },
  "画册版本": { "en": "Edition ", "jp": "カタログ版 " },
  "。下载的 HTML、PDF 与 Excel 为当时价格快照；下单前请在网站确认当前价格、账户资格、可选规格和库存。": { "en": ". Downloaded HTML, PDF and Excel files are price snapshots. Confirm current prices, account eligibility, options and stock on the website before ordering.", "jp": "。ダウンロードしたHTML・PDF・Excelは作成時点の価格です。注文前にサイトで最新価格・アカウント資格・仕様・在庫をご確認ください。" },
  "品牌与应用图片参考《萌开了家居画册2026》。定制项目以双方确认的尺寸、工艺、图纸和最终订单为准。": { "en": "Brand and application images reference the original Mengkaile Home 2026 catalog. Custom orders follow the mutually approved dimensions, finishes, drawings and final order.", "jp": "ブランド・使用例の画像は「萌開了ホーム画冊2026」を参照。特注品は双方で確認した寸法・仕上げ・図面・最終注文に従います。" },
  "VIP+ 专属权益": { "en": "VIP+ exclusive benefits", "jp": "VIP+限定特典" },
  "为你专属，更多选择。": { "en": "More choice, just for you.", "jp": "あなただけの、より多くの選択肢。" },
  "VIP+ 用户专属权益 · 本页仅向已登录的 VIP+ 账户提供": { "en": "VIP+ benefits / This page is available only to signed-in VIP+ accounts.", "jp": "VIP+限定特典 / ログイン中のVIP+アカウント専用ページです。" },
  "本页专属于 VIP+ 用户": { "en": "Prepared exclusively for this VIP+ account", "jp": "このVIP+アカウント専用" },
  "账号手机号：": { "en": "Account phone: ", "jp": "アカウント電話番号：" },
  "此为该账号的专属权益页，随画册浏览、下载及打印一同附在最后。": { "en": "Your account-specific benefits page is appended when viewing, downloading or printing the catalog.", "jp": "閲覧・ダウンロード・印刷時に、このアカウント専用の特典ページを巻末に追加します。" },
  "铝型材专属价格": { "en": "Exclusive profile prices", "jp": "プロファイル限定価格" },
  "在第 04—05 页所列标准材料米价基础上，每米减 ¥4。加工费用按网站规则另计。": { "en": "Deduct ¥4/m from the retail material prices on pages 04–05. Machining charges follow website rules.", "jp": "04〜05ページの標準材料価格から1mにつき¥4割引。加工費はサイト規則に従います。" },
  "VIP+ 专享规格与价格 · 人民币元 / ㎡": { "en": "VIP+ sizes & prices · CNY / m²", "jp": "VIP+専用規格・価格 · 元 / ㎡" },
  "铝框门专属价格": { "en": "Exclusive framed-door prices", "jp": "アルミ枠扉限定価格" },
  "2mm 门板 · 18mm 门框：": { "en": "2mm panel · 18mm frame: ", "jp": "扉板2mm・枠18mm：" },
  "/ ㎡，每扇最低计费": { "en": " / m², minimum per door ", "jp": " / ㎡、1枚の最低面積 " },
  "㎡，另加铰链": { "en": "m², plus hinges at ", "jp": "㎡、ヒンジ別途 " },
  "板材按块计费，每块最低": { "en": "Panels are charged individually, minimum ", "jp": "板材は1枚ごとに計算、最低面積 " },
  "㎡。上述权益仅适用于本页所列 VIP+ 账号，下单时以该账号当前资格及网站报价为准。": { "en": "m² each. These benefits apply only to the VIP+ account shown here; current account eligibility and website prices apply at checkout.", "jp": "㎡。特典は記載のVIP+アカウント専用です。注文時の資格とサイト価格を適用します。" },
  "正在准备图片…": { "en": "Preparing images…", "jp": "画像を準備中…" },
  "打印 / 保存 PDF": { "en": "Print / Save PDF", "jp": "印刷 / PDF保存" },
  "打印时选择 A4 横向、缩放 100%，关闭浏览器页眉页脚。目标打印机选择「另存为 PDF」。": { "en": "Print on A4 landscape at 100% scale, with browser headers and footers off. Select “Save as PDF” as the printer.", "jp": "A4横・倍率100%で印刷し、ブラウザのヘッダーとフッターをオフにしてください。送信先に「PDFに保存」を選択します。" },
  "下载失败，请检查网络后重试。": { "en": "Download failed. Check your connection and retry.", "jp": "ダウンロードに失敗しました。接続を確認して再試行してください。" },
  "正在准备下载…": { "en": "Preparing download…", "jp": "ダウンロード準備中…" },
  "下载离线 HTML": { "en": "Download offline HTML", "jp": "オフラインHTMLをダウンロード" },
  "官方网站": { "en": "Official website", "jp": "公式サイト" },
  "微信咨询": { "en": "WeChat inquiries", "jp": "WeChatで相談" },
  "萌开了淘宝店二维码": { "en": "Mengkaile Taobao store QR code", "jp": "萌開了タオバオ店のQRコード" },
  "淘宝店": { "en": "Taobao store", "jp": "タオバオ店" },
  "使用淘宝扫一扫": { "en": "Scan with Taobao", "jp": "タオバオでスキャン" },
  "萌开了家居小红书二维码": { "en": "Mengkaile Home Xiaohongshu QR code", "jp": "萌開了ホームの小紅書QRコード" },
  "小红书": { "en": "Xiaohongshu (RED)", "jp": "小紅書（RED）" },
  "发现更多家居灵感": { "en": "Discover more home ideas", "jp": "暮らしのアイデアを探す" },
  "探索金属的色彩美学": { "en": "Explore the beauty of color in metal", "jp": "金属に宿る、色彩の美しさを探る" },
  "20多年经验 · 铝合金表面处理专家 · 为设计赋予色彩": { "en": "Over 20 years of experience · Aluminum finishing specialists · Color for design", "jp": "20年以上の経験 · アルミ表面処理の専門家 · デザインに彩りを" },
  "名称": { "en": "Item", "jp": "名称" },
  "VIP+ 会员价": { "en": "VIP+ Member price", "jp": "VIP+会員価格" },
  "海洋板家具 VIP+ 会员价": { "en": "Marine plywood furniture · VIP+ member prices", "jp": "マリン合板家具・VIP+会員価格" },
  "海洋板家具，VIP+ 专属会员价。": { "en": "Marine plywood furniture — exclusive VIP+ member prices.", "jp": "マリン合板家具、VIP+専属会員価格。" },
  "下方海洋板家具所列会员价为 VIP+ 专属价，普通页面不展示。会员价同步于萌开了家居小程序与淘宝店；非 VIP+ 用户请以本画册零售价为准。": { "en": "Member prices shown here are VIP+-exclusive and are not shown on the regular page. They are mirrored in the Mengkaile mini program and Taobao shop; non-VIP+ buyers should follow the retail prices in this catalog.", "jp": "ここの会員価格はVIP+専属で、一般ページには表示されません。会員価格は「萌開了家居」ミニプログラムと淘宝店舗と同額です。VIP+以外のお客様は本カタログの通常価格をご参照ください。" },
  "VIP+ 专属价": { "en": "VIP+ Exclusive", "jp": "VIP+専属価格" },
  "海洋板家具 · 2026 摩登展 VIP+ 会员价 · 人民币元": { "en": "Marine plywood furniture · VIP+ member prices, 2026 Maison show · CNY", "jp": "マリン合板家具・2026メゾン展 VIP+会員価格・元" },
  "本页仅适用于已登录的 VIP+ 账户；下单时以该账号当前资格及网站报价为准。VIP+ 会员价为表列零售价的 VIP+ 优惠价。": { "en": "This page is for logged-in VIP+ accounts only; prices at checkout follow the account eligibility and website quote. VIP+ member prices are the VIP+ discounted prices of the retail prices listed above.", "jp": "本ページはログイン中のVIP+アカウント専用です。ご注文時は当アカウントの資格とウェブサイトの見積りに従います。VIP+会員価格は上記通常価格のVIP+優待価格です。" },
  "所有价格为 2026 上海摩登展期间样品价，面向零售买家。展品多为小批量，可按要求定做尺寸与颜色；具体货期请通过微信或淘宝确认。": { "en": "Prices are the retail sample prices from the 2026 Shanghai Maison show, for retail buyers. Most pieces are small-batch and can be made to custom sizes and colors; please confirm lead times via WeChat or Taobao.", "jp": "価格は2026上海メゾン展の出展サンプル小売価格（小売向け）です。展示品は小ロット中心で、サイズ・色は別注可能。納期はWeChatまたは淘宝でご確認ください。" },
  "展品 3 件": { "en": "3 pcs on display", "jp": "展示品 3 点" },
  "各 1 件": { "en": "1 pc each", "jp": "各 1 点" },
  "各 1 块": { "en": "1 pc each", "jp": "各 1 枚" },
  "锯齿工艺": { "en": "jigsaw-cut edge", "jp": "鋸目仕上げ" },
  "600×400（座面）": { "en": "600×400 (seat)", "jp": "600×400（座面）" },
  "约 320×320×450": { "en": "Approx. 320×320×450", "jp": "約 320×320×450" },
  "约 350×350×780": { "en": "Approx. 350×350×780", "jp": "約 350×350×780" },
  "铝合金包覆木皮框": { "en": "Aluminum-wrapped wood-veneer frame", "jp": "アルミ包覆木製突板枠" },
  "铝合金包覆木皮框，原画册案例图片": { "en": "Aluminum-wrapped wood-veneer frame, original catalog example", "jp": "アルミ包覆木製突板枠、原画冊の事例画像" },
  "铝合金全制程制造与家居应用": { "en": "Integrated aluminum manufacturing for the home", "jp": "アルミの一貫製造と住空間への応用" },
  "进口俄罗斯桦木多层板": { "en": "Imported Russian birch plywood", "jp": "輸入ロシア産バーチ合板" },
  "进口俄罗斯桦木多层板 + 桦木实木腿": { "en": "Imported Russian birch plywood + solid birch legs", "jp": "輸入ロシア産バーチ合板 + 桦材無垢脚" },
  "进口俄罗斯桦木多层板 + 不锈钢腿": { "en": "Imported Russian birch plywood + stainless steel legs", "jp": "輸入ロシア産バーチ合板 + ステンレス脚" },
  "进口俄罗斯桦木多层板 + 北美黑胡桃木": { "en": "Imported Russian birch plywood + North American black walnut", "jp": "輸入ロシア産バーチ合板 + 北米ブラックウォルナット" },
  "进口俄罗斯桦木多层板 + 北美黑胡桃木拼条": { "en": "Imported Russian birch plywood + black walnut inlay", "jp": "輸入ロシア産バーチ合板 + ブラックウォルナット象嵌" },
  "北美黑胡桃面": { "en": "Black walnut top", "jp": "ブラックウォルナット天板" },
  "自然涂饰": { "en": "Natural finish", "jp": "ナチュラル仕上げ" },
  "样板（黑色 / 锯齿）": { "en": "Sample (black / jigsaw-cut)", "jp": "サンプル（ブラック / 鋸目）" },
  "——": { "en": "—", "jp": "—" },
  "米重 kg/m": { "en": "Weight kg/m", "jp": "メートル重量 kg/m" },
  "彩色截面本色": { "en": "Colored / natural ends", "jp": "カラー・本色断面" },
  "彩色截面同色": { "en": "Colored / matching ends", "jp": "カラー・同色断面" },
  "俄罗斯进口 B/BB 桦木海洋板": { "en": "Russian birch marine plywood · B/BB grade", "jp": "ロシア産バーチマリン合板・B/BB級" },
  "俄罗斯进口桦木海洋板": { "en": "Russian birch marine plywood", "jp": "ロシア産バーチマリン合板" },
  "高颜值，高强度，易安装": { "en": "Refined looks, high strength, easy installation", "jp": "美しい外観、高強度、簡単施工" },
  "专利自锁配件，后装超高强度": { "en": "Patented self-locking connector · high-strength retrofit", "jp": "特許取得のセルフロック部品・後付け対応・高強度" },
  "含配件 1个12元，100个800元": { "en": "Hardware included · CNY 12 each / CNY 800 per 100", "jp": "部品付き・1個12元／100個800元" },
  "木板 25元 可定制长度": { "en": "Wood shelf · CNY 25 · custom lengths available", "jp": "木製棚板・25元・長さ指定可" },
  "短挂钩 2.5元": { "en": "Short hook · CNY 2.5", "jp": "ショートフック・2.5元" },
  "长挂钩 5元": { "en": "Long hook · CNY 5", "jp": "ロングフック・5元" },
  "彩色配件 / Color Profiles": { "en": "Colored accessories", "jp": "カラー部品" },
  "洞洞板配件 / Pegboard": { "en": "Pegboard accessories", "jp": "ペグボード用部品" },
  "彩色配件 · 一组识别。": { "en": "Colored accessories at a glance.", "jp": "カラー部品一覧。" },
  "洞洞板配件 · 让墙面也长出秩序。": { "en": "Pegboard accessories · organize your wall.", "jp": "ペグボード用部品・壁面をすっきり収納。" },
  "多款彩色型材端盖、角件与连接件按 1515 / 2020 / 3030 / 4040 规格配套。": { "en": "Colored end caps, brackets and connectors for 1515 / 2020 / 3030 / 4040 profiles.", "jp": "1515／2020／3030／4040形材に対応するカラーエンドキャップ、金具、ジョイント。" },
  "挂钩 · 角件 · 面板盖，配宜家孔通用孔距，10种彩色按房间分区搭配。": { "en": "Hooks, brackets and panel covers for IKEA-compatible hole spacing. Coordinate spaces with 10 colors.", "jp": "IKEA互換の穴ピッチに対応するフック・金具・パネルカバー。10色で空間をコーディネート。" },
  "挂钩与角件按宜家孔通用孔距；颜色以实际色样为准。本批次外另色需 50 件起订。": { "en": "Hooks and brackets use IKEA-compatible hole spacing. Refer to physical color samples. Other batch colors: minimum 50 pieces.", "jp": "フックと金具はIKEA互換の穴ピッチに対応。色は実物見本をご確認ください。現行ロット以外の色は50個から。" },
  "颜色以实际色样为准；本批次外另色需 50 件起订。详细规格与适配型材请见配件页或微信确认。": { "en": "Refer to physical color samples. Other batch colors: minimum 50 pieces. Check the accessories page or confirm specifications and profile compatibility via WeChat.", "jp": "色は実物見本をご確認ください。現行ロット以外の色は50個から。仕様・対応形材は部品ページまたはWeChatでご確認ください。" },
  "全家福 / 端盖 · 法兰 · 角件 · 盖板": { "en": "Full range / end caps · flanges · brackets · covers", "jp": "全ラインアップ／エンドキャップ・フランジ・金具・カバー" },
  "彩色配件全家福 · 总览": { "en": "Colored accessories · full range", "jp": "カラー部品・全ラインアップ" },
  "彩色1号和5号角码": { "en": "Colored No. 1 and No. 5 brackets", "jp": "カラー1号・5号金具" },
  "彩色2号挤压角码": { "en": "Colored No. 2 extruded brackets", "jp": "カラー2号押出金具" },
  "L型和T型，彩色7号角码": { "en": "Colored No. 7 L- and T-brackets", "jp": "カラー7号L型・T型金具" },
  "彩色9号三通 / 含配套螺栓": { "en": "Colored No. 9 three-way connector / bolts included", "jp": "カラー9号三方向ジョイント／ボルト付き" },
  "方盒连接件 · 含螺栓": { "en": "Box connector · bolts included", "jp": "ボックスジョイント・ボルト付き" },
  "端盖和螺丝 / 9 色可定制": { "en": "End caps and screws / 9 color options", "jp": "エンドキャップとねじ／9色対応" },
  "彩色端盖和螺丝 · 多色一字铺": { "en": "End caps and screws · color lineup", "jp": "エンドキャップとねじ・カラー一覧" },
  "L 与 T 形角件 · 多色一字铺": { "en": "L- and T-brackets · color lineup", "jp": "L型・T型金具・カラー一覧" },
  "L 形角件 · 多色一字铺": { "en": "L-brackets · color lineup", "jp": "L型金具・カラー一覧" },
  "T 形角件 · 多色一字铺": { "en": "T-brackets · color lineup", "jp": "T型金具・カラー一覧" },
  "彩色圆头挂钩 · 多色一字铺": { "en": "Round-tip hooks · color lineup", "jp": "丸先フック・カラー一覧" },
  "粗挂钩 · 彩色一字排": { "en": "Heavy-duty hooks · color lineup", "jp": "太型フック・カラー一覧" },
  "单钩细节 · 哑光白": { "en": "Hook detail · matte white", "jp": "フック詳細・マットホワイト" },
  "装饰边框 · 三色": { "en": "Decorative trim · three colors", "jp": "装飾フレーム・3色" },
  "长方形面板螺丝堵盖 · 多色": { "en": "Rectangular panel screw covers · color options", "jp": "長方形パネルねじカバー・各色" },
  "彩色铝合金洞洞板挂杆": { "en": "Colored aluminum pegboard rail", "jp": "カラーアルミペグボード用バー" },
  "挂杆配件和垫片": { "en": "Rail hardware and washers", "jp": "バー用部品とワッシャー" },
  "彩色高定水性漆海洋板": { "en": "Marine plywood · custom water-based colors", "jp": "マリン合板・特注水性カラー塗装" },
  "彩色铝板 · 阳极氧化亮光": { "en": "Colored aluminum plates · gloss anodizing", "jp": "カラーアルミ板・光沢アルマイト" },
  "彩色铝板 · 阳极氧化哑光": { "en": "Colored aluminum plates · matte anodizing", "jp": "カラーアルミ板・マットアルマイト" },
  "阳极氧化实物色样": { "en": "Anodized physical color samples", "jp": "アルマイト実物色見本" },
  "高定水性漆实物色样": { "en": "Custom water-based paint samples", "jp": "特注水性塗装の実物色見本" },
  "阳极氧化样段": { "en": "Anodized profile sample", "jp": "アルマイト形材サンプル" },
  "高定水性漆样段": { "en": "Custom water-based painted profile sample", "jp": "特注水性塗装の形材サンプル" },
  "阳极氧化铝板实拍色卡": { "en": "Anodized aluminum plate color samples", "jp": "アルマイトアルミ板の実物色見本" },
  "高定水性漆铝板实拍色卡": { "en": "Water-based painted aluminum plate samples", "jp": "水性塗装アルミ板の実物色見本" },
  "奶白": { "en": "Milk White", "jp": "ミルクホワイト" },
  "橙色": { "en": "Orange", "jp": "オレンジ" },
  "咖啡": { "en": "Coffee", "jp": "コーヒー" },
  "棕砂纹": { "en": "Textured Brown", "jp": "ブラウン砂目" },
  "含螺丝螺母：1515 配 M4×8，2020 配 M5×10，3030 配 M6×14（各 2 颗螺丝 + 2 颗 T 型螺母）": { "en": "Includes 2 screws + 2 T-nuts: 1515 M4×8; 2020 M5×10; 3030 M6×14.", "jp": "ねじ2本＋Tナット2個付き：1515 M4×8、2020 M5×10、3030 M6×14。" },
  "含螺丝螺母：2020 配 M5×10，3030 配 M6×14（各 2 颗螺丝 + 2 颗 T 型螺母）": { "en": "Includes 2 screws + 2 T-nuts: 2020 M5×10; 3030 M6×14.", "jp": "ねじ2本＋Tナット2個付き：2020 M5×10、3030 M6×14。" },
  "含顶丝：2020 配 M5×6，3030 配 M6×8": { "en": "Set screws included: 2020 M5×6; 3030 M6×8.", "jp": "止めねじ付き：2020 M5×6、3030 M6×8。" },
  "1515 系列 · 304 不锈钢 · No.10 配件": { "en": "1515 series · 304 stainless steel · No. 10 hardware", "jp": "1515シリーズ・ステンレス304・10号部品" },
  "2020 系列 · 304 不锈钢 · No.10 配件": { "en": "2020 series · 304 stainless steel · No. 10 hardware", "jp": "2020シリーズ・ステンレス304・10号部品" },
  "3030 系列 · 304 不锈钢 · No.10 配件": { "en": "3030 series · 304 stainless steel · No. 10 hardware", "jp": "3030シリーズ・ステンレス304・10号部品" },
  "设计器结构螺丝 · 2020 · ISO 10642 · 2020柜体沉头连接：M6×8": { "en": "Designer structural screw · 2020 · ISO 10642 · cabinet countersunk joint: M6×8", "jp": "設計ツール用構造ねじ・2020・ISO 10642・キャビネット皿ねじ接合：M6×8" },
  "设计器结构螺丝 · 2020 · ISO 4762 · 2020直锁连接：M6×30圆柱头": { "en": "Designer structural screw · 2020 · ISO 4762 · direct-lock joint: M6×30 socket head", "jp": "設計ツール用構造ねじ・2020・ISO 4762・直接固定：M6×30六角穴付きボルト" },
  "设计器结构螺丝 · 2020 · ISO 7380-1 · 2020槽内半圆头连接：M6×20": { "en": "Designer structural screw · 2020 · ISO 7380-1 · in-slot button-head joint: M6×20", "jp": "設計ツール用構造ねじ・2020・ISO 7380-1・溝内ボタンボルト接合：M6×20" },
  "设计器结构螺丝 · 3030 · ISO 4762 · 3030直锁连接：M8×45圆柱头": { "en": "Designer structural screw · 3030 · ISO 4762 · direct-lock joint: M8×45 socket head", "jp": "設計ツール用構造ねじ・3030・ISO 4762・直接固定：M8×45六角穴付きボルト" },
  "设计器结构螺丝 · 3030 · ISO 7380-1＋弹性紧固件 · 3030槽内半圆头连接：M8×20＋弹性紧固件": { "en": "Designer structural screw · 3030 · ISO 7380-1 + spring fastener · in-slot button-head joint: M8×20 + spring fastener", "jp": "設計ツール用構造ねじ・3030・ISO 7380-1＋スプリングファスナー・溝内ボタンボルト接合：M8×20＋スプリングファスナー" },
  "铝板、铝合金洞洞板与铝框门": { "en": "Aluminum plates, aluminum alloy pegboards & aluminum doors", "jp": "アルミ板・アルミ合金ペグボード・アルミ枠扉" },
  "常规规格为 2mm、5mm。铝合金洞洞板最长边 ≤2400mm、最短边 ≤1200mm；具体尺寸范围以对应产品页面为准。": { "en": "Standard thicknesses: 2 mm and 5 mm. Aluminum alloy pegboards: longest side ≤2400 mm, shortest side ≤1200 mm. See the product page for available dimensions.", "jp": "標準厚さは2mm・5mm。アルミ合金ペグボードは長辺2400mm以下、短辺1200mm以下。対応寸法は各製品ページをご確認ください。" },
  "按长度定制，用于收纳、家具框架、展示与空间构造。以下为材料米价，税运另计。": { "en": "Cut to length for storage, furniture frames, displays and spatial structures. Material prices per metre; tax and shipping are extra.", "jp": "収納・家具フレーム・展示・空間構成に合わせて長さを指定できます。以下は材料のメートル単価です。税・送料別。" }
};
const DISPLAY_RACK_COMPONENT_CATALOG = {
  SHAFT_8: {
    id: "LINEAR_SHAFT_D8_G6",
    category: "linear_shaft",
    name: "Ø8直线光轴 g6",
    model: "Ø8",
    diameterMm: 8,
    source: "叶总展示柜2026.9.1。3.0.skp",
    geometryStatus: "parametric_by_length",
    scalePolicy: "length_only",
    unitPriceStatus: "confirmed",
    unitPriceCny: 10,
    priceUnit: "meter"
  },
  SK8: {
    id: "MODEL_REF_SK8_SUPPORT",
    category: "shaft_support",
    name: "SK8单轴支座",
    model: "SK8",
    dimensionsMm: [42, 32.8, 14],
    diameterMm: 8,
    source: "固定数据库／原模型组#119",
    geometryStatus: "source_exact_1_to_1",
    scalePolicy: "no_stretch",
    unitPriceStatus: "confirmed",
    unitPriceCny: 2,
    priceUnit: "piece"
  },
  SHF8: {
    id: "MODEL_REF_SHF8_SUPPORT",
    category: "shaft_support",
    name: "SHF8法兰式光轴支座",
    model: "SHF8",
    dimensionsMm: [43, 24, 10],
    diameterMm: 8,
    source: "固定数据库／原模型组#51",
    geometryStatus: "source_exact_1_to_1",
    scalePolicy: "no_stretch",
    unitPriceStatus: "confirmed",
    unitPriceCny: 2,
    priceUnit: "piece"
  },
  DRAWER_SLIDE_PAIR: {
    id: "DRAWER_SLIDE_PAIR_13MM",
    category: "drawer_hardware",
    name: "三节滚珠抽屉滑轨（一套左右）",
    model: "抽屉滑轨套装",
    source: "插件既有抽屉规则：单侧安装间隙13mm；长度按柜深匹配标准规格",
    geometryStatus: "parametric_by_length",
    scalePolicy: "length_only",
    unitPriceStatus: "confirmed",
    priceUnit: "pair",
    pairConfiguration: "left_and_right",
    sideClearanceMm: 13,
    railHeightMm: 45,
    lengthOptions: [
      { lengthMm: 700, unitPriceCny: 42 },
      { lengthMm: 650, unitPriceCny: 40 },
      { lengthMm: 600, unitPriceCny: 38 },
      { lengthMm: 550, unitPriceCny: 36 },
      { lengthMm: 500, unitPriceCny: 34 },
      { lengthMm: 450, unitPriceCny: 32 },
      { lengthMm: 400, unitPriceCny: 30 },
      { lengthMm: 350, unitPriceCny: 28 },
      { lengthMm: 300, unitPriceCny: 26 },
      { lengthMm: 250, unitPriceCny: 24 }
    ]
  }
};
const ACCESSORY_BULK_THRESHOLD = 20;
const END_CAP_PRICES = {
  "2020": { retail: 3, bulk: 2.7 },
  "3030": { retail: 4, bulk: 3.5 }
};
const DRIVE_REFERENCE_URL = "https://media.bossard.com/za-en/-/media/bossard-group/website/documents/technical-resources/en/f-077-en.pdf";
const makeEntry = (entry) => {
  const { driveSizeMm, designRule, ...identity } = entry;
  return Object.freeze({
    ...identity,
    names: Object.freeze(identity.names),
    supplierSku: null,
    specificationEvidence: "design_rule_confirmed",
    tool: Object.freeze({
      family: "hex_key",
      driveSizeMm,
      driveSizeEvidence: "standard_reference",
      screeningStraightReachMm: 80,
      screeningEnvelopeRadiusMm: 12,
      measuredStraightReachMm: null,
      measuredEnvelopeRadiusMm: null,
      clearanceEvidence: "pending_measurement"
    }),
    evidence: Object.freeze({
      designRule,
      driveReferenceUrl: DRIVE_REFERENCE_URL
    })
  });
};
const DESIGNER_FASTENER_CATALOG = Object.freeze([
  makeEntry({
    id: "aluformula.fastener.2020.socket_cylinder.m6x30",
    profileId: "2020",
    names: { "zh-CN": "M6×30 内六角圆柱头螺钉", en: "M6×30 hex socket head cap screw", ja: "M6×30 六角穴付きボルト" },
    headType: "socket_cylinder",
    threadSize: "M6",
    lengthMm: 30,
    includesElasticFastener: false,
    standard: "ISO 4762",
    driveSizeMm: 5,
    designRule: "2020直锁连接：M6×30圆柱头"
  }),
  makeEntry({
    id: "aluformula.fastener.2020.button_socket.m6x20",
    profileId: "2020",
    names: { "zh-CN": "M6×20 内六角半圆头螺钉", en: "M6×20 hex socket button head screw", ja: "M6×20 六角穴付きボタンボルト" },
    headType: "button_socket",
    threadSize: "M6",
    lengthMm: 20,
    includesElasticFastener: false,
    standard: "ISO 7380-1",
    driveSizeMm: 4,
    designRule: "2020槽内半圆头连接：M6×20"
  }),
  makeEntry({
    id: "aluformula.fastener.2020.flat_socket.m6x8",
    profileId: "2020",
    names: { "zh-CN": "M6×8 内六角沉头螺钉", en: "M6×8 hex socket countersunk screw", ja: "M6×8 六角穴付き皿ボルト" },
    headType: "flat_socket",
    threadSize: "M6",
    lengthMm: 8,
    includesElasticFastener: false,
    standard: "ISO 10642",
    driveSizeMm: 4,
    designRule: "2020柜体沉头连接：M6×8"
  }),
  makeEntry({
    id: "aluformula.fastener.3030.socket_cylinder.m8x45",
    profileId: "3030",
    names: { "zh-CN": "M8×45 内六角圆柱头螺钉", en: "M8×45 hex socket head cap screw", ja: "M8×45 六角穴付きボルト" },
    headType: "socket_cylinder",
    threadSize: "M8",
    lengthMm: 45,
    includesElasticFastener: false,
    standard: "ISO 4762",
    driveSizeMm: 6,
    designRule: "3030直锁连接：M8×45圆柱头"
  }),
  makeEntry({
    id: "aluformula.fastener.3030.button_socket.m8x20-spring-kit",
    profileId: "3030",
    names: { "zh-CN": "M8×20 内六角半圆头螺钉＋弹性紧固件", en: "M8×20 hex socket button head screw + elastic fastener", ja: "M8×20 六角穴付きボタンボルト＋弾性ナット" },
    headType: "button_socket",
    threadSize: "M8",
    lengthMm: 20,
    includesElasticFastener: true,
    standard: "ISO 7380-1",
    driveSizeMm: 5,
    designRule: "3030槽内半圆头连接：M8×20＋弹性紧固件"
  })
]);
const DEFAULT_SCREW_UNIT_PRICE = 0.5;
const SCREW_UNIT_PRICE_BY_SERIES = {
  "1515": DEFAULT_SCREW_UNIT_PRICE,
  "2020": DEFAULT_SCREW_UNIT_PRICE,
  "3030": 0.75,
  "4040": 1.5
};
const resolveScrewUnitPriceForSeries = (series) => SCREW_UNIT_PRICE_BY_SERIES[String(series || "").trim()] ?? DEFAULT_SCREW_UNIT_PRICE;
const SCREW_HEAD_ID_SUFFIX = {
  socket_cylinder: "cap",
  button_socket: "btn",
  flat_socket: "cs"
};
const SCREW_HEAD_STANDARD = {
  socket_cylinder: "ISO 4762",
  button_socket: "ISO 7380-1",
  flat_socket: "ISO 10642"
};
const SCREW_HEAD_NAMES = {
  socket_cylinder: { cn: "圆柱头内六角", en: "Socket Cap", jp: "六角穴付きボルト" },
  button_socket: { cn: "半圆头内六角", en: "Button-Head Socket", jp: "六角穴付きボタンボルト" },
  flat_socket: { cn: "沉头内六角", en: "Countersunk Socket", jp: "皿六角" }
};
const formatScrewLength = (lengthMm) => {
  const value = Math.max(0, Number(lengthMm) || 0);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
};
const buildScrewSizeToken = (threadSize, lengthMm) => `${String(threadSize || "").trim().toLowerCase()}x${formatScrewLength(lengthMm)}`;
const buildScrewAccessoryDefinitionId = (spec) => {
  const length = Number(spec.lengthMm);
  const sizeToken = Number.isFinite(length) && length > 0 ? buildScrewSizeToken(spec.threadSize, length) : String(spec.threadSize || "").trim().toLowerCase();
  return `10_${spec.series}_${sizeToken}_${SCREW_HEAD_ID_SUFFIX[spec.screwHead]}`;
};
const inferScrewThreadSizeForSeries = (series) => {
  const moduleSize = Number(String(series || "").slice(0, 2));
  if (moduleSize <= 15) return "M4";
  if (moduleSize <= 20) return "M6";
  return "M8";
};
const DESIGNER_SCREW_SERIES = ["1515", "2020", "3030", "4040"];
const DESIGNER_SCREW_HEADS = ["socket_cylinder", "button_socket", "flat_socket"];
const findConfirmedDesignerScrewRule = (series, screwHead) => DESIGNER_FASTENER_CATALOG.find((entry) => entry.profileId === series && entry.headType === screwHead) || null;
const CONFIRMED_DESIGNER_SCREW_SPECS = DESIGNER_FASTENER_CATALOG.map((entry) => ({
  series: entry.profileId,
  threadSize: entry.threadSize,
  lengthMm: entry.lengthMm,
  screwHead: entry.headType
}));
DESIGNER_SCREW_SERIES.flatMap((series) => DESIGNER_SCREW_HEADS.map((screwHead) => {
  const confirmed = findConfirmedDesignerScrewRule(series, screwHead);
  return confirmed ? { series, screwHead, threadSize: confirmed.threadSize, lengthMm: confirmed.lengthMm } : { series, screwHead, threadSize: inferScrewThreadSizeForSeries(series), lengthMm: null };
}));
const buildPrices = (series) => {
  const unitPrice = resolveScrewUnitPriceForSeries(series);
  return {
    [series]: {
      natural: unitPrice,
      colored: unitPrice + 0.5,
      naturalBulk: unitPrice,
      coloredBulk: unitPrice + 0.5
    }
  };
};
const buildName = (spec) => {
  const head = SCREW_HEAD_NAMES[spec.screwHead];
  const length = Number(spec.lengthMm);
  const hasLength = Number.isFinite(length) && length > 0;
  const dimensions = hasLength ? `${spec.threadSize}×${Number.isInteger(length) ? length : length.toFixed(1)}` : spec.threadSize;
  return {
    cn: `${dimensions} ${head.cn}螺丝`,
    en: `${dimensions} ${head.en}`,
    jp: `${dimensions} ${head.jp}`
  };
};
const buildDefinition = (spec, note, designerInternalOnly = false) => ({
  id: buildScrewAccessoryDefinitionId(spec),
  code: 10,
  name: buildName(spec),
  note,
  designerInternalOnly: designerInternalOnly || void 0,
  imageKey: `screw_${spec.screwHead}`,
  prices: buildPrices(spec.series)
});
const DESIGNER_CONFIRMED_SCREW_DEFINITIONS = CONFIRMED_DESIGNER_SCREW_SPECS.map((spec) => {
  const entry = findConfirmedDesignerScrewRule(spec.series, spec.screwHead);
  const kit = (entry == null ? void 0 : entry.includesElasticFastener) ? "＋弹性紧固件" : "";
  const rule = (entry == null ? void 0 : entry.evidence.designRule) || "";
  return buildDefinition(spec, `设计器结构螺丝 · ${spec.series} · ${SCREW_HEAD_STANDARD[spec.screwHead]}${kit} · ${rule}`.trim());
});
const DESIGNER_SCREW_FAMILY_DEFINITIONS = DESIGNER_SCREW_SERIES.flatMap((series) => DESIGNER_SCREW_HEADS.flatMap((screwHead) => {
  const confirmed = findConfirmedDesignerScrewRule(series, screwHead);
  const threadSize = (confirmed == null ? void 0 : confirmed.threadSize) || inferScrewThreadSizeForSeries(series);
  const note = confirmed ? `设计器结构螺丝 · ${series} · 长度按设计取值（已确认 ${confirmed.threadSize}×${confirmed.lengthMm}）` : `设计器结构螺丝 · ${series} · 长度按设计取值`;
  return [buildDefinition({ series, screwHead, threadSize, lengthMm: null }, note, true)];
}));
const DESIGNER_SCREW_ACCESSORY_DEFINITIONS = [
  ...DESIGNER_CONFIRMED_SCREW_DEFINITIONS,
  ...DESIGNER_SCREW_FAMILY_DEFINITIONS
];
const ACCESSORY_SERIES_ORDER = ["1515", "2020", "3030", "4040"];
const ACCESSORY_UNIVERSAL_SERIES = "universal";
const ACCESSORY_IMAGE = "/images/accessory/accessory_codes.jpg";
const ACCESSORY_ROW_KEY_SEPARATOR = "::";
const buildAccessoryRowKey = (defId, series) => `${defId}${ACCESSORY_ROW_KEY_SEPARATOR}${series}`;
const NO3_AND_NO7_PRICES = {
  "1515": { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
  "2020": { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
  "3030": { natural: 4.5, colored: 5, naturalBulk: 3.5, coloredBulk: 4 },
  "4040": { natural: 6, colored: 8, naturalBulk: 4.5, coloredBulk: 6 }
};
const AUTHORED_ACCESSORY_DEFINITIONS = [
  ...["SHAFT_8", "SK8", "SHF8"].map((key, index) => {
    const item = DISPLAY_RACK_COMPONENT_CATALOG[key];
    const price = item.unitPriceCny;
    return {
      id: item.id,
      code: 80 + index,
      codeLabel: { cn: key === "SHAFT_8" ? "Ø8" : key, en: key === "SHAFT_8" ? "Ø8" : key, jp: key === "SHAFT_8" ? "Ø8" : key },
      name: { cn: key === "SHAFT_8" ? "8mm 光轴（g6）" : `${key} 光轴座（8mm）`, en: key === "SHAFT_8" ? "8mm linear shaft (g6)" : `${key} shaft support (8mm)`, jp: key === "SHAFT_8" ? "8mm シャフト（g6）" : `${key} シャフトサポート（8mm）` },
      naturalOnly: true,
      lengthPriced: key === "SHAFT_8",
      prices: Object.fromEntries(["1515", "2020", "3030", "4040"].map((size) => [size, { natural: price, colored: price, naturalBulk: price, coloredBulk: price }]))
    };
  }),
  {
    id: "1",
    code: 1,
    name: { en: "No.1 External Corner Bracket (with screws)", cn: "1号 外置角码（含螺丝）", jp: "1番コーナーブラケット+ねじ" },
    note: "含螺丝螺母：2020 配 M5×10，3030 配 M6×14（各 2 颗螺丝 + 2 颗 T 型螺母）",
    prices: {
      "2020": { natural: 1, colored: 3, naturalBulk: 0.9, coloredBulk: 2.5 },
      "3030": { natural: 2, colored: 4, naturalBulk: 1.5, coloredBulk: 3.1 }
    }
  },
  {
    id: "2",
    code: 2,
    name: { en: "No.2 Extruded Corner Bracket (without screws)", cn: "2号 挤压角码（不含螺丝）", jp: "2番コーナーブラケットのみ" },
    prices: {
      "1515": { natural: 3, colored: 3.5, naturalBulk: 2.5, coloredBulk: 3 },
      "2020": { natural: 4, colored: 5, naturalBulk: 3.2, coloredBulk: 4 },
      "3030": { natural: 6, colored: 8, naturalBulk: 4.5, coloredBulk: 6 }
    }
  },
  {
    id: "3",
    code: 3,
    name: { en: "No.3 Aluminum Angle", cn: "3号 角铝", jp: "3番コーナーブラケット" },
    note: "含螺丝螺母：1515 配 M4×8，2020 配 M5×10，3030 配 M6×14（各 2 颗螺丝 + 2 颗 T 型螺母）",
    prices: NO3_AND_NO7_PRICES
  },
  {
    id: "5",
    code: 5,
    name: { en: "No.5 Inner Slot Connector (hidden bracket, with set screw)", cn: "5号 内置角槽连接件（隐藏角码 · 含顶丝）", jp: "5番コーナーブラケット+止めねじ" },
    note: "含顶丝：2020 配 M5×6，3030 配 M6×8",
    prices: {
      "2020": { natural: 1, colored: 3, naturalBulk: 0.9, coloredBulk: 2.5 },
      "3030": { natural: 1.5, colored: 3.5, naturalBulk: 1.3, coloredBulk: 3.1 }
    }
  },
  {
    id: "7L",
    code: 7,
    imageKey: "7L",
    name: { en: "No.7 L-shaped Connecting Plate", cn: "7号 L型连接片", jp: "7番コーナーブラケット L型" },
    prices: NO3_AND_NO7_PRICES
  },
  {
    id: "7T",
    code: 7,
    imageKey: "7T",
    name: { en: "No.7 T-shaped Connecting Plate", cn: "7号 T型连接片", jp: "7番コーナーブラケット T型" },
    prices: NO3_AND_NO7_PRICES
  },
  {
    id: "9",
    code: 9,
    name: { en: "No.9 Tee Connector", cn: "9号 三通连接件", jp: "9番T字コネクタ" },
    prices: {
      "1515": { natural: 3, colored: 4, naturalBulk: 2.5, coloredBulk: 3 },
      "2020": { natural: 4, colored: 5, naturalBulk: 3.5, coloredBulk: 4 },
      "3030": { natural: 6, colored: 7, naturalBulk: 5.5, coloredBulk: 6 }
    }
  },
  {
    id: "end_cap_2020",
    code: 0,
    codeLabel: { en: "End cap", cn: "端盖", jp: "エンドキャップ" },
    name: { en: "2020 Aluminum Profile End Cap", cn: "2020铝型材端盖", jp: "2020アルミプロファイル端キャップ" },
    prices: {
      "2020": {
        natural: END_CAP_PRICES["2020"].retail,
        colored: END_CAP_PRICES["2020"].retail,
        naturalBulk: END_CAP_PRICES["2020"].bulk,
        coloredBulk: END_CAP_PRICES["2020"].bulk
      }
    }
  },
  {
    id: "end_cap_3030",
    code: 0,
    codeLabel: { en: "End cap", cn: "端盖", jp: "エンドキャップ" },
    name: { en: "3030 Aluminum Profile End Cap", cn: "3030铝型材端盖", jp: "3030アルミプロファイル端キャップ" },
    prices: {
      "3030": {
        natural: END_CAP_PRICES["3030"].retail,
        colored: END_CAP_PRICES["3030"].retail,
        naturalBulk: END_CAP_PRICES["3030"].bulk,
        coloredBulk: END_CAP_PRICES["3030"].bulk
      }
    }
  },
  {
    id: "10_1515_m4x6_cap",
    code: 10,
    name: { en: "M4×6 Socket Cap", cn: "M4×6 圆柱头内六角螺丝", jp: "M4×6 六角穴付きボルト" },
    note: "1515：搭配7号配件",
    prices: {
      "1515": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_1515_m4x12_cap",
    code: 10,
    name: { en: "M4×12 Socket Cap", cn: "M4×12 圆柱头内六角螺丝", jp: "M4×12 六角穴付きボルト" },
    note: "1515：搭配2号配件",
    prices: {
      "1515": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_1515_m4x10_cs",
    code: 10,
    name: { en: "M4×10 Countersunk", cn: "M4×10 沉头内六角螺丝", jp: "M4×10 皿六角" },
    note: "1515：搭配9号配件",
    prices: {
      "1515": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_1515_m4_tnut",
    code: 10,
    name: { en: "M4 T-Nut (1515 series)", cn: "M4 T型螺母", jp: "M4 Tナット" },
    note: "1515 系列 · 304 不锈钢 · No.10 配件",
    prices: {
      "1515": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_2020_m5x14_cap",
    code: 10,
    name: { en: "M5×14 Socket Cap", cn: "M5×14 圆柱头内六角螺丝", jp: "M5×14 六角穴付きボルト" },
    note: "2020：搭配2号配件",
    prices: {
      "2020": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_2020_m5x8_cap",
    code: 10,
    name: { en: "M5×8 Socket Cap", cn: "M5×8 圆柱头内六角螺丝", jp: "M5×8 六角穴付きボルト" },
    note: "2020：搭配7号配件",
    prices: {
      "2020": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_2020_m6x20_cs",
    code: 10,
    name: { en: "M6×20 Countersunk", cn: "M6×20 沉头内六角螺丝", jp: "M6×20 皿六角" },
    note: "2020：搭配9号配件",
    prices: {
      "2020": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_2020_m5_tnut",
    code: 10,
    name: { en: "M5 T-Nut (2020 series)", cn: "M5 T型螺母", jp: "M5 Tナット" },
    note: "2020 系列 · 304 不锈钢 · No.10 配件",
    prices: {
      "2020": { natural: 0.5, colored: 1, naturalBulk: 0.33, coloredBulk: 0.8 }
    }
  },
  {
    id: "10_3030_m6x18_cap",
    code: 10,
    name: { en: "M6×18 Socket Cap", cn: "M6×18 圆柱头内六角螺丝", jp: "M6×18 六角穴付きボルト" },
    note: "3030：搭配2号配件",
    prices: {
      "3030": { natural: 0.75, colored: 1.25, naturalBulk: 0.5, coloredBulk: 1 }
    }
  },
  {
    id: "10_3030_m6x12_cap",
    code: 10,
    name: { en: "M6×12 Socket Cap", cn: "M6×12 圆柱头内六角螺丝", jp: "M6×12 六角穴付きボルト" },
    note: "3030：搭配7号配件",
    prices: {
      "3030": { natural: 0.75, colored: 1.25, naturalBulk: 0.5, coloredBulk: 1 }
    }
  },
  {
    id: "10_3030_m8x20_cs",
    code: 10,
    name: { en: "M8×20 Countersunk", cn: "M8×20 沉头内六角螺丝", jp: "M8×20 皿六角" },
    note: "3030：搭配9号配件",
    prices: {
      "3030": { natural: 0.75, colored: 1.25, naturalBulk: 0.5, coloredBulk: 1 }
    }
  },
  {
    id: "10_3030_m6_tnut",
    code: 10,
    name: { en: "M6 T-Nut (3030 series)", cn: "M6 T型螺母", jp: "M6 Tナット" },
    note: "3030 系列 · 304 不锈钢 · No.10 配件",
    prices: {
      "3030": { natural: 0.75, colored: 1.25, naturalBulk: 0.5, coloredBulk: 1 }
    }
  }
  // 暂不提供（图片有但当前无完整单价）
  // { code: 4, ... }
  // { code: 6, ... }
  // { code: 8, ... }
];
const ACCESSORY_DEFINITIONS = [
  ...AUTHORED_ACCESSORY_DEFINITIONS,
  ...DESIGNER_SCREW_ACCESSORY_DEFINITIONS.filter((definition) => !AUTHORED_ACCESSORY_DEFINITIONS.some((authored) => authored.id === definition.id))
];
const getAccessorySeriesOf = (def) => ACCESSORY_SERIES_ORDER.filter((size) => Boolean(def.prices[size]));
const ACCESSORY_ROWS = ACCESSORY_DEFINITIONS.flatMap((def) => {
  const available = getAccessorySeriesOf(def);
  if (def.naturalOnly) {
    const source = available[0];
    if (!source) return [];
    return [{
      key: buildAccessoryRowKey(def.id, ACCESSORY_UNIVERSAL_SERIES),
      defId: def.id,
      code: def.code,
      codeLabel: def.codeLabel,
      name: def.name,
      series: ACCESSORY_UNIVERSAL_SERIES,
      note: def.note,
      lengthPriced: def.lengthPriced,
      naturalOnly: true,
      designerInternalOnly: def.designerInternalOnly,
      imageKey: def.imageKey,
      price: def.prices[source]
    }];
  }
  return available.map((series) => ({
    key: buildAccessoryRowKey(def.id, series),
    defId: def.id,
    code: def.code,
    codeLabel: def.codeLabel,
    name: def.name,
    series,
    note: def.note,
    lengthPriced: def.lengthPriced,
    designerInternalOnly: def.designerInternalOnly,
    imageKey: def.imageKey,
    price: def.prices[series]
  }));
});
ACCESSORY_ROWS.filter(
  (row) => !row.designerInternalOnly
);
const CUSTOMER_ACCESSORY_DEFINITIONS = ACCESSORY_DEFINITIONS.filter(
  (definition) => !definition.designerInternalOnly
);
const catalogLocale = { cn: "zh-CN", en: "en", jp: "ja" };
const copy = { ...translations };
const cleanAccessory = (s) => s.replace(" only", "（不含螺丝）").replace("10号螺丝 · ", "").replace("10号配件 · ", "");
for (const item of INITIAL_PRODUCTS) copy[_a = item.name.cn] ?? (copy[_a] = { en: item.name.en, jp: item.name.jp });
for (const item of ACCESSORY_DEFINITIONS) {
  copy[cleanAccessory(item.name.cn)] = {
    en: item.name.en.replace("No.10 Screw · ", "").replace("No.10 · ", "").replace("Aluminum Profile ", "").replace("Corner Bracket", "Bracket").replace("(Only)", "(no screws)"),
    jp: item.name.jp.replace("10番ねじ · ", "").replace("10番部品 · ", "").replace("コーナーブラケット", "金具")
  };
  if (item.note) copy[_b = item.note] ?? (copy[_b] = {
    en: item.note.replace("：搭配", ": for No.").replace("号配件", "").replace("：T型螺母", ": T-nut"),
    jp: item.note.replace("：搭配", "：").replace("号配件", "番用").replace("：T型螺母", "：Tナット")
  });
}
for (const item of PROFILE_VARIANTS) {
  copy[item.name] = { en: item.name.replace("方形", "square").replace("圆形", "round").replace("对边", "opposite"), jp: item.name.replace("方形", "角型").replace("圆形", "丸型").replace("对边", "対向") };
  copy[`${item.name}截面图`] = { en: `${copy[item.name].en} section`, jp: `${copy[item.name].jp}断面図` };
}
function catalogText(text, language) {
  var _a2;
  if (language === "cn") return text;
  const key = text.trim();
  const value = (_a2 = copy[key]) == null ? void 0 : _a2[language];
  if (value === void 0) return text;
  return text.slice(0, text.indexOf(key)) + value + text.slice(text.indexOf(key) + key.length);
}
function localizeCatalog(node, language) {
  if (language === "cn") return node;
  if (typeof node === "string") return catalogText(node, language);
  if (Array.isArray(node)) return React.Children.toArray(node).map((child) => localizeCatalog(child, language));
  if (!React.isValidElement(node)) return node;
  const element = node;
  if (typeof element.type === "function") {
    const render = element.type;
    const rendered = localizeCatalog(render(element.props), language);
    return React.isValidElement(rendered) ? React.cloneElement(rendered, { key: element.key }) : rendered;
  }
  const props = { ...element.props };
  if (props.lang) props.lang = catalogLocale[language];
  for (const attribute of ["alt", "title", "aria-label"]) if (typeof props[attribute] === "string") props[attribute] = catalogText(props[attribute], language);
  if ("children" in props) props.children = localizeCatalog(props.children, language);
  return React.cloneElement(element, props);
}
const words = {
  cn: { title: "颜色 × 工艺 × 截面", lead: "先选颜色与工艺，再对应前页的米价。表内为当前开放选项与单根长度上限。", color: "颜色", natural: "本色", colored: "同色", both: "本色 / 同色", limit: "最长", metal: "截面本色", painted: "截面同色", metalNote: "表面有颜色，切口露出银白铝色。", paintedNote: "表面与切口均为所选颜色。", advantage: "优点", tradeoff: "需留意", sandblast: "喷砂，是表面质感的一部分。", sandblastNote: "阳极氧化与高定水性漆均先做喷砂处理，形成细腻纹理；涂装前的喷砂有助于增强附着。", foot: "“同色”即截面彩色。— 表示未开放。金色与苹果金为同一颜色；咖啡（氧化）与摩卡咖（水性漆）为不同选项。颜色以实物色样为准。", sale: "彩色截面本色：黑、金、灰、亮银默认喷砂阳极氧化，最长 3 米；砂纹另按表选。其他非砂纹彩色仅开放截面同色。" },
  en: { title: "Color × process × cut ends", lead: "Choose a color and process, then use the preceding price table. Cells show offered cut ends and maximum piece length.", color: "Color", natural: "Natural", colored: "Colored", both: "Natural / colored", limit: "Max.", metal: "Natural cut ends", painted: "Colored cut ends", metalNote: "Colored surfaces with exposed silver aluminum at the cuts.", paintedNote: "The surface and cut ends share the chosen color.", advantage: "Strengths", tradeoff: "Considerations", sandblast: "Sandblasting shapes the surface.", sandblastNote: "Anodizing and custom water-based painting both start with sandblasting for a fine texture. Blasting before painting helps adhesion.", foot: "— Not offered. Gold / Apple Gold is one color. Anodized Coffee differs from water-based Mocha. Refer to physical samples for color.", sale: "Natural cut ends: black, gold, gray and bright silver default to sandblasted anodizing, up to 3 m. Textured options are listed separately. Other non-textured colors offer colored ends only." },
  jp: { title: "色 × 表面処理 × 切断面", lead: "色と処理を選び、前ページのメートル単価をご確認ください。各欄は購入可能な断面処理と単材の最大長です。", color: "色", natural: "素地", colored: "同色", both: "素地 / 同色", limit: "最大", metal: "切断面は素地", painted: "切断面も同色", metalNote: "表面はカラー、切り口はアルミの銀白色。", paintedNote: "表面と切り口を選択した色に仕上げます。", advantage: "長所", tradeoff: "留意点", sandblast: "サンドブラストが生む質感。", sandblastNote: "アルマイトと特注水性塗装はいずれも前処理にサンドブラストを採用。細かな質感を生み、塗装前の処理は密着性を高めます。", foot: "— は取扱なし。ゴールドとアップルゴールドは同一色。アルマイトのコーヒー色と水性塗装のモカは別色です。実物の色見本をご確認ください。", sale: "カラーの素地断面：黒・金・グレー・ブライトシルバーは標準でサンドブラストアルマイト、最大3m。砂目は表を参照。その他のカラーは同色断面のみ。" }
};
const processCopy = {
  anodized: {
    cn: ["自然金属光泽，耐磨性较好；可搭配拉丝等效果。", "不同批次可能有色差，部分颜色的耐光性有限；长度按颜色区分。"],
    en: ["Natural metallic luster and good wear resistance; compatible with brushed effects.", "Shade may vary between batches; some colors have limited lightfastness. Length depends on color."],
    jp: ["自然な金属光沢と耐摩耗性。ヘアライン等の表現も可能。", "ロット間の色差や、一部の色の耐光性に留意。最大長は色によります。"]
  },
  water_based: {
    cn: ["色彩表现稳定，批次间色差较小；可搭配不同材质配件。", "耐磨性通常略逊于氧化；采用喷砂预处理增强附着，仍需避免硬物刮碰。"],
    en: ["Consistent color with smaller batch variations; can coordinate with accessories of other materials.", "Usually less wear-resistant than anodizing. Sandblasting improves adhesion; avoid sharp impacts and scratches."],
    jp: ["色が安定し、ロット間の差が比較的小さい。異素材の部品とも色を合わせやすい。", "耐摩耗性は通常アルマイトにやや劣ります。ブラストで密着性を高めますが、強い擦傷は避けてください。"]
  },
  textured: {
    cn: ["价格经济，砂纹触感，耐磨。", "仅截面本色；涂层会增加厚度，部分紧配合配件需先确认适配。"],
    en: ["Economical, with a textured feel and good wear resistance.", "Natural cut ends only. Added coating thickness may affect tight-fitting accessories; check fit first."],
    jp: ["経済的で、砂目の手触りと耐摩耗性が特長。", "断面は素地のみ。塗膜の厚みで一部の嵌合部品が入らない場合があるため、適合確認が必要です。"]
  }
};
function CutEndDrawing({ colored }) {
  return /* @__PURE__ */ jsxs("svg", { viewBox: "0 0 136 48", "aria-hidden": "true", children: [
    /* @__PURE__ */ jsx("path", { d: "M6 19 101 5 130 19 35 34Z", fill: "#67928b" }),
    /* @__PURE__ */ jsx("path", { d: "M6 19 35 34 35 47 6 32Z", fill: colored ? "#3f726b" : "#ced5d5" }),
    /* @__PURE__ */ jsx("path", { d: "M35 34 130 19 130 32 35 47Z", fill: "#24534c" }),
    /* @__PURE__ */ jsx("path", { d: "m13 24 15 8v6l-15-8Z", fill: colored ? "#1c5149" : "#899a98" })
  ] });
}
function CatalogSurfaceGuide({ language, colors }) {
  const t = words[language];
  const groups = /* @__PURE__ */ new Map();
  colors.filter((c) => c.active && c.mappingStatus === "confirmed").forEach((color) => {
    const key = JSON.stringify(SURFACE_PROCESSES.map((p) => {
      var _a2, _b2;
      return color.allowedProcesses.includes(p.id) ? [(_a2 = color.allowedCutEndsByProcess) == null ? void 0 : _a2[p.id], (_b2 = color.maxLengthMmByProcess) == null ? void 0 : _b2[p.id]] : null;
    }));
    groups.set(key, [...groups.get(key) || [], color]);
  });
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("div", { className: "mkl-surface-heading", children: [
      /* @__PURE__ */ jsx("span", { children: "COLOR & FINISH GUIDE" }),
      /* @__PURE__ */ jsx("h2", { children: t.title }),
      /* @__PURE__ */ jsx("p", { children: t.lead })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "mkl-surface-swatches", children: [
      /* @__PURE__ */ jsxs("figure", { children: [
        /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/water-based-swatches.jpg", alt: "高定水性漆实物色样" }),
        /* @__PURE__ */ jsx("figcaption", { children: language === "cn" ? "高定水性漆 · 实物色样" : language === "en" ? "Custom water-based paint · physical swatches" : "特注水性塗装・実物色見本" })
      ] }),
      /* @__PURE__ */ jsxs("figure", { children: [
        /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/anodizing-swatches.jpg", alt: "阳极氧化实物色样" }),
        /* @__PURE__ */ jsx("figcaption", { children: language === "cn" ? "喷砂阳极氧化 · 实物色样" : language === "en" ? "Sandblasted anodizing · physical swatches" : "サンドブラストアルマイト・実物色見本" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "mkl-surface-layout", children: [
      /* @__PURE__ */ jsxs("div", { className: "mkl-surface-options", children: [
        /* @__PURE__ */ jsx("div", { className: "mkl-cut-legend", children: [false, true].map((colored) => /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx(CutEndDrawing, { colored }),
          /* @__PURE__ */ jsxs("section", { children: [
            /* @__PURE__ */ jsx("b", { children: colored ? t.painted : t.metal }),
            /* @__PURE__ */ jsx("p", { children: colored ? t.paintedNote : t.metalNote })
          ] })
        ] }, String(colored))) }),
        /* @__PURE__ */ jsxs("table", { className: "mkl-surface-matrix", children: [
          /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
            /* @__PURE__ */ jsx("th", { children: t.color }),
            SURFACE_PROCESSES.map((p) => /* @__PURE__ */ jsx("th", { children: p.name[language] }, p.id))
          ] }) }),
          /* @__PURE__ */ jsx("tbody", { children: [...groups.values()].map((group) => /* @__PURE__ */ jsxs("tr", { children: [
            /* @__PURE__ */ jsx("th", { children: group.map((c) => catalogText(c.name[language] || c.name.cn, language)).join(language === "en" ? ", " : "、") }),
            SURFACE_PROCESSES.map((p) => {
              var _a2, _b2;
              const color = group[0];
              if (!color.allowedProcesses.includes(p.id)) return /* @__PURE__ */ jsx("td", { className: "unavailable", children: "—" }, p.id);
              const ends = ((_a2 = color.allowedCutEndsByProcess) == null ? void 0 : _a2[p.id]) || p.allowedCutEnds;
              const label = ends.length > 1 ? t.both : ends[0] === "natural" ? t.natural : t.colored;
              return /* @__PURE__ */ jsxs("td", { children: [
                /* @__PURE__ */ jsx("b", { children: label }),
                /* @__PURE__ */ jsxs("small", { children: [
                  "≤ ",
                  (((_b2 = color.maxLengthMmByProcess) == null ? void 0 : _b2[p.id]) || 3e3) / 1e3,
                  " m"
                ] })
              ] }, p.id);
            })
          ] }, group[0].id)) })
        ] }),
        /* @__PURE__ */ jsx("p", { className: "mkl-surface-sale", children: t.sale }),
        /* @__PURE__ */ jsx("p", { className: "mkl-surface-footnote", children: t.foot })
      ] }),
      /* @__PURE__ */ jsxs("aside", { className: "mkl-surface-benefits", children: [
        /* @__PURE__ */ jsxs("div", { className: "mkl-sandblast-note", children: [
          /* @__PURE__ */ jsx("h3", { children: t.sandblast }),
          /* @__PURE__ */ jsx("p", { children: t.sandblastNote })
        ] }),
        SURFACE_PROCESSES.map((p, index) => /* @__PURE__ */ jsxs("article", { children: [
          /* @__PURE__ */ jsxs("div", { className: "mkl-process-title", children: [
            /* @__PURE__ */ jsxs("span", { children: [
              "0",
              index + 1
            ] }),
            /* @__PURE__ */ jsx("h3", { children: p.name[language] })
          ] }),
          /* @__PURE__ */ jsxs("p", { children: [
            /* @__PURE__ */ jsx("b", { children: t.advantage }),
            processCopy[p.id][language][0]
          ] }),
          /* @__PURE__ */ jsxs("p", { children: [
            /* @__PURE__ */ jsx("b", { children: t.tradeoff }),
            processCopy[p.id][language][1]
          ] })
        ] }, p.id)),
        /* @__PURE__ */ jsxs("article", { className: "mkl-product-surface-note", children: [
          /* @__PURE__ */ jsx("h3", { children: language === "cn" ? "其他产品的工艺范围" : language === "en" ? "Other product finishes" : "他の製品の表面処理" }),
          /* @__PURE__ */ jsx("p", { children: language === "cn" ? "铝板、洞洞板：氧化／水性漆，氧化任意一边按颜色限长。海洋板、木框：本色不上色，彩色仅水性漆。铝框同型材；包木皮无上色选项。" : language === "en" ? "Aluminum plates / pegboards: anodizing or water-based paint; anodizing limits both dimensions. Marine boards / wood frames: unpainted or water-based paint. Aluminum frames follow profiles; veneer has no coating option." : "アルミ板・ペグボード：アルマイト／水性塗装。アルマイトは各辺に色別上限。マリン板・木枠：無着色／水性塗装。アルミ枠は形材と同じ。木皮は着色なし。" }),
          /* @__PURE__ */ jsx("p", { children: language === "cn" ? "配件不做砂纹。2、3、7号及1515的9号：氧化／水性漆；其他彩色配件仅水性漆。所有选择仍须符合该颜色支持的工艺。" : language === "en" ? "No textured coating on accessories. Nos. 2, 3, 7 and No. 9 in 1515: anodizing or water-based paint; other colored parts: water-based only. Color availability still applies." : "部品は砂目不可。2・3・7号と1515の9号はアルマイト／水性塗装。他のカラー部品は水性のみ。色ごとの対応処理に従います。" })
        ] })
      ] })
    ] })
  ] });
}
function ProfilePriceLegend({ language }) {
  const entries = language === "cn" ? [
    ["银白", "喷砂阳极氧化 · 最长 3 米"],
    ["彩色截面本色", "黑 / 金 / 灰 / 亮银：默认氧化；砂纹另选"],
    ["彩色截面同色", "按颜色选氧化 / 水性漆；长度见第 05 页"]
  ] : language === "en" ? [
    ["Silver white", "Sandblasted anodizing · up to 3 m"],
    ["Colored / natural ends", "Black, gold, gray, bright silver: anodizing by default; textured options separate"],
    ["Colored / colored ends", "Anodizing or water-based paint; lengths on page 05"]
  ] : [
    ["銀白", "サンドブラストアルマイト・最大3m"],
    ["カラー・素地断面", "黒・金・灰・亮銀は標準でアルマイト。砂目は別選択"],
    ["カラー・同色断面", "色ごとにアルマイト／水性塗装。最大長は05ページへ"]
  ];
  return /* @__PURE__ */ jsx("div", { className: "mkl-price-legend", children: entries.map(([title, detail], i) => /* @__PURE__ */ jsxs("div", { children: [
    /* @__PURE__ */ jsx("span", { children: String.fromCharCode(65 + i) }),
    /* @__PURE__ */ jsxs("section", { children: [
      /* @__PURE__ */ jsx("b", { children: title }),
      /* @__PURE__ */ jsx("small", { children: detail })
    ] })
  ] }, title)) });
}
const surfaceColorSeeds = /* @__PURE__ */ JSON.parse('[{"id":"natural","name":{"en":"Silver White","cn":"银白","jp":"シルバーホワイト"},"allowedProcesses":["anodized"],"allowedCutEndsByProcess":{"anodized":["natural"]},"maxLengthMmByProcess":{"anodized":3000},"mappingStatus":"confirmed","active":true,"sortOrder":0,"maxLength":3000,"anodizedFinishes":["matte"]},{"id":"silver","name":{"en":"Bright Silver","cn":"亮银色","jp":"ブライトシルバー"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["natural","colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":3000,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":1,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"red","name":{"en":"China Red","cn":"中国红","jp":"チャイナレッド"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":1500,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":2,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"cola_red","name":{"en":"Cola Red","cn":"可乐红","jp":"コーラレッド"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":3,"maxLength":3000,"anodizedFinishes":null},{"id":"sapphire_blue","name":{"en":"Gem Blue","cn":"宝石蓝","jp":"ジェムブルー"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":1500,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":4,"maxLength":3000,"anodizedFinishes":["matte"]},{"id":"purple","name":{"en":"Purple","cn":"紫色","jp":"パープル"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":1500,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":5,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"sky_blue","name":{"en":"Light Cyan Blue","cn":"浅青蓝/天蓝色","jp":"ライトシアンブルー"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":1500,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":6,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"green","name":{"en":"Pine Green","cn":"松绿","jp":"松緑"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":1500,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":7,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"willow_green","name":{"en":"Willow Green","cn":"柳绿","jp":"柳緑"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":8,"maxLength":3000,"anodizedFinishes":null},{"id":"qingli_coffee","name":{"en":"Qingli Coffee","cn":"青骊咖","jp":"青驪コーヒー"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":9,"maxLength":3000,"anodizedFinishes":null},{"id":"beige","name":{"en":"Beige","cn":"米白","jp":"ベージュ"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":10,"maxLength":3000,"anodizedFinishes":null},{"id":"indigo_blue","name":{"en":"Indigo Blue","cn":"黛蓝","jp":"インディゴブルー"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":11,"maxLength":3000,"anodizedFinishes":null},{"id":"cool_green","name":{"en":"Cool Cyan Green","cn":"冷青绿","jp":"クールシアングリーン"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":12,"maxLength":3000,"anodizedFinishes":null},{"id":"ink_green","name":{"en":"Ink Green","cn":"墨青绿","jp":"インクグリーン"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":13,"maxLength":3000,"anodizedFinishes":null},{"id":"apple_gold","name":{"en":"Apple Gold","cn":"金色(苹果金)","jp":"アップルゴールド"},"allowedProcesses":["anodized"],"allowedCutEndsByProcess":{"anodized":["natural","colored"]},"maxLengthMmByProcess":{"anodized":3000},"mappingStatus":"confirmed","active":true,"sortOrder":14,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"olive_brown","name":{"en":"Olive Brown","cn":"橄榄棕","jp":"オリーブブラウン"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":15,"maxLength":3000,"anodizedFinishes":null},{"id":"lime_gold","name":{"en":"Qingjin","cn":"青金","jp":"青金"},"allowedProcesses":["anodized"],"allowedCutEndsByProcess":{"anodized":["colored"]},"maxLengthMmByProcess":{"anodized":1500},"mappingStatus":"confirmed","active":true,"sortOrder":16,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"pink","name":{"en":"Lilac Pink","cn":"丁香粉","jp":"ライラックピンク"},"allowedProcesses":["anodized"],"allowedCutEndsByProcess":{"anodized":["colored"]},"maxLengthMmByProcess":{"anodized":1500},"mappingStatus":"confirmed","active":true,"sortOrder":17,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"coffee","name":{"en":"Mocha","cn":"摩卡咖","jp":"モカ"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":18,"maxLength":3000,"anodizedFinishes":null},{"id":"black","name":{"en":"Midnight Black","cn":"暗夜黑","jp":"ミッドナイトブラック"},"allowedProcesses":["anodized","water_based","textured"],"allowedCutEndsByProcess":{"anodized":["natural","colored"],"water_based":["colored"],"textured":["natural"]},"maxLengthMmByProcess":{"anodized":3000,"water_based":3000,"textured":3000},"mappingStatus":"confirmed","active":true,"sortOrder":19,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"british_grey","name":{"en":"Deep Space Gray","cn":"深空灰","jp":"ディープスペースグレー"},"allowedProcesses":["anodized","water_based"],"allowedCutEndsByProcess":{"anodized":["natural","colored"],"water_based":["colored"]},"maxLengthMmByProcess":{"anodized":3000,"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":20,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"cream_white","name":{"cn":"奶白","en":"奶白","jp":"奶白"},"allowedProcesses":["water_based"],"allowedCutEndsByProcess":{"water_based":["colored"]},"maxLengthMmByProcess":{"water_based":3000},"mappingStatus":"confirmed","active":true,"sortOrder":21,"maxLength":3000,"anodizedFinishes":null},{"id":"orange","name":{"cn":"橙色","en":"橙色","jp":"橙色"},"allowedProcesses":["anodized"],"allowedCutEndsByProcess":{"anodized":["colored"]},"maxLengthMmByProcess":{"anodized":1500},"mappingStatus":"confirmed","active":true,"sortOrder":22,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"anodized_coffee","name":{"cn":"咖啡","en":"咖啡","jp":"咖啡"},"allowedProcesses":["anodized"],"allowedCutEndsByProcess":{"anodized":["colored"]},"maxLengthMmByProcess":{"anodized":1500},"mappingStatus":"confirmed","active":true,"sortOrder":23,"maxLength":3000,"anodizedFinishes":["matte","gloss"]},{"id":"textured_brown","name":{"cn":"棕砂纹","en":"棕砂纹","jp":"棕砂纹"},"allowedProcesses":["textured"],"allowedCutEndsByProcess":{"textured":["natural"]},"maxLengthMmByProcess":{"textured":3000},"mappingStatus":"confirmed","active":true,"sortOrder":24,"maxLength":3000,"anodizedFinishes":null}]');
const PEGBOARD_PRICE_PER_SQM = { 1: 780, 2: 1080, 3: 1380, 4: 1680, 5: 1980 };
const ALUMINUM_PLATE_PRICE_PER_SQM = { 1: 500, 2: 700, 3: 1e3, 4: 1300, 5: 1600 };
const VIP_PLUS_PEGBOARD_PRICE_PER_SQM = { 1: 400, 2: 520, 3: 720, 4: 920, 5: 1120 };
const VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM = { 1: 300, 2: 420, 3: 600, 4: 780, 5: 960 };
const MARINE_BOARD_SPEC_PRICE_PER_SQM = {
  marine_bbb_uv_film: { 12: 155, 18: 200 },
  marine_bbb_plain: { 12: 136, 18: 176 }
};
const MARINE_BOARD_COLORED_SURCHARGE_PER_SQM = 100;
const MIN_BOARD_CHARGE_AREA_SQM = 0.2;
const MAX_BOARD_WIDTH_MM = 2400;
const MAX_BOARD_HEIGHT_MM = 1200;
const MARINE_BOARD_MAX_WIDTH_MM = 2440;
const MARINE_BOARD_MAX_HEIGHT_MM = 1220;
const MAX_DOOR_HEIGHT_MM = 3e3;
const MAX_DOOR_WIDTH_MM = 1500;
const DOOR_HINGE_UNIT_PRICE = 10;
const ENABLED_METAL_BOARD_THICKNESSES = [2, 5];
const MARINE_BOARD_FULL_SHEET_PRICE = {
  marine_bbb_uv_film: { 12: 258, 18: 388 },
  marine_bbb_plain: { 12: 226, 18: 339 }
};
const boardPricing = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ALUMINUM_PLATE_PRICE_PER_SQM,
  DOOR_HINGE_UNIT_PRICE,
  ENABLED_METAL_BOARD_THICKNESSES,
  MARINE_BOARD_COLORED_SURCHARGE_PER_SQM,
  MARINE_BOARD_FULL_SHEET_PRICE,
  MARINE_BOARD_MAX_HEIGHT_MM,
  MARINE_BOARD_MAX_WIDTH_MM,
  MARINE_BOARD_SPEC_PRICE_PER_SQM,
  MAX_BOARD_HEIGHT_MM,
  MAX_BOARD_WIDTH_MM,
  MAX_DOOR_HEIGHT_MM,
  MAX_DOOR_WIDTH_MM,
  MIN_BOARD_CHARGE_AREA_SQM,
  PEGBOARD_PRICE_PER_SQM,
  VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM,
  VIP_PLUS_PEGBOARD_PRICE_PER_SQM
}, Symbol.toStringTag, { value: "Module" }));
const catalogCss = '.mkl-catalog{--mkl-ink:#173d38;--mkl-accent:#cbdd6c;--mkl-muted:#53645f;color:#173d38;background:#e8ece9;font-family:PingFang SC,Microsoft YaHei,Noto Sans CJK SC,Arial,sans-serif;font-size:16px;line-height:1.6;-webkit-print-color-adjust:exact;print-color-adjust:exact}.mkl-catalog *{box-sizing:border-box}.mkl-catalog a{color:inherit}.mkl-toolbar{position:sticky;top:0;z-index:45;background:#173d38;color:#fff;padding:16px max(24px,calc((100% - 1040px)/2));display:flex;align-items:center;justify-content:space-between;gap:20px}.mkl-toolbar>div{display:flex;align-items:center;gap:22px}.mkl-toolbar a{font-weight:800;text-decoration:none}.mkl-toolbar span{font-size:14px;color:#d6e1da}.mkl-toolbar button{border:0;background:#cbdd6c;color:#173d38;border-radius:5px;padding:12px 20px;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}.mkl-toolbar button:disabled{opacity:.6}.mkl-catalog a:focus-visible,.mkl-catalog button:focus-visible{outline:3px solid #b29b36;outline-offset:4px}.mkl-print-help{max-width:1040px;margin:20px auto;padding:0 24px;font-size:14px;color:#53645f}.mkl-print-help a{margin-left:20px;text-underline-offset:4px}.mkl-pages{padding:4px 20px 48px}.mkl-page{width:210mm;min-height:297mm;margin:24px auto;background:#fff;padding:13mm 15mm 9mm;display:flex;flex-direction:column;box-shadow:0 3px 22px #173d3812;position:relative}.mkl-running,.mkl-folio{display:flex;justify-content:space-between;align-items:center;font-size:11px;letter-spacing:.06em}.mkl-running{padding-bottom:6mm;border-bottom:1px solid #b9c7bd;color:#53645f}.mkl-page-body{flex:1;padding:8mm 0 6mm}.mkl-folio{border-top:1px solid #b9c7bd;padding-top:4mm;color:#53645f}.mkl-folio b{font-size:15px;color:#173d38}.mkl-eyebrow{font-size:12px;letter-spacing:.18em;font-weight:700}.mkl-heading{margin-bottom:6mm}.mkl-heading h2{font-size:30px;letter-spacing:-.04em;line-height:1.35;margin:3mm 0}.mkl-heading p{font-size:14px;color:#53645f;max-width:96%;margin:0}.mkl-catalog h3{font-size:16px;line-height:1.4;margin:0 0 2mm;font-weight:750}.mkl-catalog p{margin:0 0 3mm}.mkl-cover{background:#173d38;color:#fff}.mkl-cover .mkl-running,.mkl-cover .mkl-folio{color:#d8e2d6;border-color:#ffffff40}.mkl-cover .mkl-folio b{color:#fff}.mkl-cover .mkl-page-body{display:flex;flex-direction:column;padding-top:10mm}.mkl-cover-title h1{font-size:52px;font-weight:750;line-height:1.28;letter-spacing:-.04em;margin:7mm 0;color:#fff}.mkl-cover-title>p{font-size:15px;color:#d8e2d6;margin-bottom:8mm}.mkl-cover-image{width:100%;height:119mm;-o-object-fit:cover;object-fit:cover;-o-object-position:center;object-position:center;border-radius:1px}.mkl-cover-bottom{display:flex;flex-direction:column;gap:3mm;margin-top:7mm;font-size:13px;color:#d8e2d6}.mkl-cover-bottom b{font-size:18px;color:#cbdd6c}.mkl-craft-grid{display:grid;grid-template-columns:1.15fr 1fr;gap:6mm;margin:6mm 0}.mkl-craft-grid>img{width:100%;height:50mm;-o-object-fit:cover;object-fit:cover}.mkl-craft-grid>div{padding:3mm 0}.mkl-craft-grid p{font-size:14px;color:#53645f;margin-bottom:5mm}.mkl-section-label{padding-top:3mm}.mkl-swatches{display:grid;grid-template-columns:repeat(5,1fr);gap:4mm 3mm;margin:4mm 0}.mkl-swatches figure,.mkl-accessory-photos figure,.mkl-two-products figure,.mkl-contact figure{margin:0}.mkl-swatches img{width:100%;height:18mm;-o-object-fit:cover;object-fit:cover}.mkl-swatches figcaption{font-size:12px;text-align:center;margin-top:1mm}.mkl-note{font-size:12px;line-height:1.7;color:#53645f;margin-top:4mm!important}.mkl-profile-banner{display:grid;grid-template-columns:39mm 1fr;gap:6mm;align-items:center;margin:4mm 0 6mm}.mkl-profile-banner img{width:39mm;height:32mm;-o-object-fit:cover;object-fit:cover}.mkl-profile-banner b{font-size:19px}.mkl-profile-banner p{font-size:13px;color:#53645f;margin:2mm 0 0}.mkl-table{width:100%;border-collapse:collapse;font-size:13px;line-height:1.45;font-variant-numeric:tabular-nums;margin:4mm 0 5mm}.mkl-table caption{text-align:left;font-size:12px;color:#53645f;padding-bottom:3mm}.mkl-table th,.mkl-table td{padding:2.3mm 2.5mm;border-bottom:1px solid #dce3dd;text-align:right;vertical-align:middle}.mkl-table th:first-child{text-align:left}.mkl-table thead{background:#173d38;color:#fff}.mkl-table thead th{font-weight:600}.mkl-table tbody th{font-weight:650}.mkl-table tbody tr:nth-child(2n){background:#f2f5f0}.mkl-table td{white-space:nowrap}.mkl-table small{display:block;font-size:11px;color:#53645f;font-weight:400;margin-top:1mm}.mkl-callout{background:#edf2de;border-left:3px solid #8a9d36;padding:5mm;margin:6mm 0}.mkl-callout p{font-size:13px;line-height:1.75;margin:1mm 0}.mkl-two-columns{display:grid;grid-template-columns:1fr 1fr;gap:7mm;margin:6mm 0}.mkl-two-columns p{font-size:13px;color:#53645f}.mkl-product-link{font-size:13px;text-underline-offset:4px}.mkl-two-products{display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin:4mm 0 6mm}.mkl-two-products img{height:44mm;width:100%;-o-object-fit:cover;object-fit:cover}.mkl-two-products figcaption{font-size:13px;margin-top:2mm}.mkl-compact th,.mkl-compact td{padding:2.8mm 2mm}.mkl-accessory-photos{display:grid;grid-template-columns:repeat(6,1fr);gap:3mm;margin:5mm 0 7mm}.mkl-accessory-photos img{width:100%;height:20mm;-o-object-fit:contain;object-fit:contain}.mkl-accessory-photos figcaption{text-align:center;font-size:12px}.mkl-accessory-table{font-size:12px}.mkl-accessory-table th,.mkl-accessory-table td{padding:2mm}.mkl-accessory-table th:first-child{width:48%}.mkl-lifestyle{width:100%;height:70mm;-o-object-fit:cover;object-fit:cover;margin-bottom:7mm}.mkl-home-products{display:grid;grid-template-columns:repeat(2,1fr);gap:6mm}.mkl-home-products img{width:100%;height:35mm;-o-object-fit:cover;object-fit:cover}.mkl-home-products h3{font-size:14px;margin:2mm 0 1mm}.mkl-home-products p,.mkl-home-products a{font-size:12px;margin:0}.mkl-order-steps{list-style:none;counter-reset:steps;padding:0;margin:8mm 0}.mkl-order-steps li{counter-increment:steps;position:relative;padding:4mm 0 4mm 16mm;border-bottom:1px solid #dce3dd}.mkl-order-steps li:before{content:"0" counter(steps);position:absolute;left:0;top:3mm;font-size:24px;color:#71842c}.mkl-order-steps p{font-size:14px;color:#53645f;margin:1mm 0}.mkl-contact{display:flex;justify-content:space-between;align-items:center;background:#173d38;color:#fff;padding:8mm;margin:10mm 0}.mkl-contact h2{font-size:28px;margin:2mm 0}.mkl-contact p{font-size:15px;margin:3mm 0 0}.mkl-contact img{width:37mm;height:37mm;-o-object-fit:contain;object-fit:contain;background:#fff}.mkl-contact figcaption{font-size:11px;text-align:center;margin-top:2mm}.mkl-price-notes{margin-top:7mm}.mkl-price-notes p{font-size:12px;color:#53645f;line-height:1.85;margin:3mm 0}@media screen and (max-width:850px){.mkl-pages{padding:0 12px 24px}.mkl-page{width:100%;min-height:0;padding:24px;margin:16px auto}.mkl-page-body{padding:24px 0}.mkl-running,.mkl-folio{font-size:10px}.mkl-toolbar{padding:12px 16px;gap:12px}.mkl-toolbar>div{display:block}.mkl-toolbar span{display:block;font-size:12px}.mkl-toolbar button{font-size:14px;padding:10px}.mkl-print-help{padding:0 16px;font-size:13px}.mkl-print-help a{display:block;margin:8px 0 0}.mkl-cover-title h1{font-size:clamp(34px,7vw,52px)}.mkl-cover-image{height:64vw;max-height:450px}.mkl-heading h2{font-size:26px}.mkl-craft-grid{grid-template-columns:1fr}.mkl-craft-grid>img{height:180px}.mkl-craft-grid>div{display:grid;grid-template-columns:90px 1fr;gap:6px}.mkl-swatches{grid-template-columns:repeat(4,1fr)}.mkl-swatches img{height:65px}.mkl-table{font-size:12px}.mkl-table th,.mkl-table td{padding:10px 5px}.mkl-accessory-table{font-size:11px}.mkl-accessory-table th,.mkl-accessory-table td{padding:9px 3px}.mkl-accessory-table small{font-size:10px}.mkl-contact{padding:20px;gap:12px}.mkl-contact h2{font-size:23px}.mkl-contact img{width:90px;height:90px}.mkl-contact p{font-size:13px}.mkl-folio span:nth-child(2){display:none}.mkl-two-columns{gap:16px}.mkl-accessory-photos{grid-template-columns:repeat(3,1fr)}.mkl-profile-banner{grid-template-columns:100px 1fr}.mkl-profile-banner img{width:100px;height:100px}}@page{size:A4 portrait;margin:0}@media print{html,body,#root{margin:0!important;padding:0!important;background:#fff!important;width:210mm!important}.mkl-toolbar,.mkl-print-help{display:none!important}body:has(.mkl-catalog) #root>div>nav{display:none!important}body:has(.mkl-catalog) #root>div{padding:0!important;min-height:0!important;background:#fff!important}body:has(.mkl-catalog) .ai-entry,body:has(.mkl-catalog) .ai-restore-bar{display:none!important}.mkl-catalog{background:#fff}.mkl-pages{padding:0}.mkl-page{width:210mm;min-height:297mm;height:297mm;margin:0;box-shadow:none;-moz-column-break-after:page;break-after:page;page-break-after:always}.mkl-page:last-child{-moz-column-break-after:auto;break-after:auto;page-break-after:auto}.mkl-page-body{min-height:0}.mkl-table tr,.mkl-catalog figure,.mkl-callout{-moz-column-break-inside:avoid;break-inside:avoid}.mkl-catalog a{text-decoration:none}.mkl-product-link{display:none}}.mkl-company-intro{font-size:15px;line-height:1.9;margin:6mm 0}.mkl-company-grid{display:grid;grid-template-columns:1fr 1fr;gap:7mm;margin:8mm 0}.mkl-company-grid>img{width:100%;height:85mm;-o-object-fit:cover;object-fit:cover}.mkl-company-grid p{font-size:13px;color:#53645f;margin-bottom:5mm}.mkl-contents{margin:8mm 0}.mkl-contents>div{display:flex;justify-content:space-between;border-bottom:1px solid #dce3dd;padding:2.5mm 0;font-size:14px}.mkl-contents b{font-variant-numeric:tabular-nums}.mkl-catalog h2{font-weight:700}.mkl-original-crafts{display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin:5mm 0}.mkl-original-crafts figure{margin:0}.mkl-original-crafts img{width:100%;height:52mm;-o-object-fit:contain;object-fit:contain}.mkl-original-crafts figcaption{margin-top:3mm}.mkl-original-crafts p{font-size:13px;color:#53645f}.mkl-color-overview{display:flex;flex-direction:column;width:100%;margin:2mm auto}.mkl-color-overview img{display:block;width:100%;-o-object-fit:contain;object-fit:contain;margin:0 auto}.mkl-color-overview figcaption{font-size:11px;letter-spacing:.04em;color:#53645f;text-align:center;margin-top:1mm}.mkl-cover-image{-o-object-fit:contain;object-fit:contain;background:#fff}.mkl-profile-table{font-size:12px}.mkl-profile-table th,.mkl-profile-table td{padding:1mm 1.5mm}.mkl-profile-table thead th{white-space:normal;max-width:28mm}.mkl-profile-table .mkl-section-cell{text-align:center;width:24mm}.mkl-section-cell img{display:block;width:21mm;height:10mm;-o-object-fit:contain;object-fit:contain;margin:auto}.mkl-section-missing{font-size:10px;color:#66736f}.mkl-profile-banner img{height:23mm}.mkl-vip-account{background:#173d38;color:#fff;padding:8mm;margin:9mm 0}.mkl-vip-account span{font-size:13px;color:#cbdd6c}.mkl-vip-account h3{font-size:23px;margin:3mm 0}.mkl-vip-account p{font-size:13px;margin:0}.mkl-print-help button{border:0;background:none;font:inherit;color:inherit;text-decoration:underline;text-underline-offset:4px;margin-left:20px;cursor:pointer}.mkl-print-help button:disabled{opacity:.6}.mkl-print-help [role=alert]{display:block;color:#a22}@media screen and (max-width:600px){.mkl-profile-table{font-size:10px}.mkl-profile-table th,.mkl-profile-table td{padding:5px 2px}.mkl-profile-table .mkl-section-cell{width:42px}.mkl-section-cell img{width:38px;height:38px}.mkl-profile-table th:first-child{overflow-wrap:anywhere}.mkl-original-crafts img{height:130px}.mkl-color-overview{height:auto}.mkl-vip-account h3{font-size:18px}.mkl-print-help button{margin:8px 0 0;display:block}}.mkl-page{width:297mm;min-height:210mm;padding:9mm 12mm 7mm}.mkl-page-body{padding:5mm 0 4mm}.mkl-running{padding-bottom:3mm}.mkl-folio{padding-top:2mm}.mkl-heading{margin-bottom:3mm}.mkl-heading h2{font-size:27px}.mkl-heading p{font-size:13px}.mkl-catalog img{-o-object-fit:contain!important;object-fit:contain!important}.mkl-original-cover{padding:0;background:#fff;justify-content:center}.mkl-original-cover>img{display:block;width:100%;height:210mm}.mkl-page:not(.mkl-original-cover) .mkl-page-body{display:grid;grid-template-columns:1fr 1.35fr;-moz-column-gap:9mm;column-gap:9mm;align-content:start;align-items:start}.mkl-heading{grid-column:1}.mkl-catalog h3{font-size:15px}.mkl-note{margin-top:2mm!important}.mkl-table{margin:0 0 3mm;font-size:12px}.mkl-table th,.mkl-table td{padding:1.5mm 2mm}.mkl-table caption{padding-bottom:2mm}.mkl-callout{margin:3mm 0;padding:4mm}.mkl-two-columns{margin:3mm 0}.mkl-company-intro{grid-column:1;font-size:13px;margin:2mm 0}.mkl-company-grid{grid-column:2;grid-row:1 / span 2;margin:0;gap:5mm}.mkl-company-grid>img{height:80mm}.mkl-company-grid p{font-size:12px}.mkl-contents{grid-column:2;margin:3mm 0}.mkl-contents>div{padding:1mm 0;font-size:13px}.mkl-page-3 .mkl-heading{grid-column:1 / -1}.mkl-original-crafts{grid-column:1;grid-row:2 / span 2;grid-template-columns:1fr;gap:3mm;margin:1mm 0}.mkl-original-crafts img{height:42mm}.mkl-original-crafts p{font-size:11px}.mkl-page-3 .mkl-section-label{grid-column:2;grid-row:2}.mkl-profile-banner{grid-column:1;margin:4mm 0;grid-template-columns:40mm 1fr}.mkl-profile-banner img{height:35mm}.mkl-profile-table{grid-column:2;grid-row:1 / span 5;font-size:11px}.mkl-profile-table th,.mkl-profile-table td{padding:.5mm 1.5mm}.mkl-section-cell img{height:8mm;width:21mm}.mkl-page-4 .mkl-note,.mkl-page-5 .mkl-callout,.mkl-page-5 .mkl-two-columns,.mkl-page-5 .mkl-product-link{grid-column:1}.mkl-page-5 .mkl-two-columns{grid-template-columns:1fr;gap:3mm}.mkl-page-6 .mkl-heading{grid-column:1 / -1}.mkl-color-plate-showcase{grid-column:1 / -1;display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin:1mm 0 3mm}.mkl-color-plate-showcase figure{margin:0}.mkl-color-plate-showcase img{display:block;width:100%;height:38mm;-o-object-fit:contain;object-fit:contain;-o-object-position:center;object-position:center}.mkl-color-plate-showcase figcaption{margin-top:1.5mm;font-size:11px;letter-spacing:.04em;color:#53645f;text-align:center}.mkl-two-products{grid-column:1;grid-row:3 / span 2;margin:3mm 0;gap:3mm}.mkl-two-products img{height:58mm}.mkl-page-6 .mkl-table,.mkl-page-7 .mkl-table{grid-column:2;grid-row:3}.mkl-page-6 .mkl-callout{grid-column:2;grid-row:4;padding:3mm;margin:2mm 0}.mkl-page-6 .mkl-note{grid-column:2;grid-row:5;font-size:10px;margin:0!important}.mkl-page-6 .mkl-door-description{grid-column:1;grid-row:5 / span 2}.mkl-page-7 .mkl-note,.mkl-page-7 .mkl-callout{grid-column:2}.mkl-page-7 .mkl-callout p{font-size:12px}.mkl-accessory-table{grid-column:2;grid-row:1 / span 5;font-size:11px}.mkl-accessory-table th,.mkl-accessory-table td{padding:1.3mm 1.5mm}.mkl-accessory-table small{font-size:10px;margin-top:0}.mkl-accessory-photos{grid-column:1;grid-template-columns:repeat(3,1fr);margin:5mm 0;gap:5mm}.mkl-accessory-photos img{height:27mm}.mkl-page-8 .mkl-note,.mkl-page-9 .mkl-callout,.mkl-page-9 .mkl-product-link,.mkl-page-10 .mkl-note{grid-column:1}#catalog-home .mkl-heading{grid-column:1 / -1}.mkl-lifestyle{grid-column:1;height:105mm;margin:0}.mkl-home-products{grid-column:2;gap:4mm}.mkl-home-products img{height:36mm}#catalog-home .mkl-note{grid-column:1 / -1}.mkl-order-steps{grid-column:1;margin:2mm 0}.mkl-order-steps li{padding-top:2mm;padding-bottom:2mm}.mkl-order-steps p{font-size:12px}.mkl-contact{grid-column:2;grid-row:1;margin:0;padding:5mm}.mkl-contact img{height:30mm;width:30mm}.mkl-contact h2{font-size:24px}.mkl-price-notes{grid-column:2;grid-row:2;margin:3mm 0}.mkl-price-notes p{font-size:12px;margin:2mm 0}#catalog-vip-plus .mkl-vip-account{grid-column:1;grid-row:2;margin:3mm 0;padding:5mm}#catalog-vip-plus .mkl-table{grid-column:2;grid-row:1 / span 2}#catalog-vip-plus .mkl-callout{grid-column:2}#catalog-vip-plus .mkl-note{grid-column:1 / -1}@page{size:A4 landscape;margin:0}@media print{html,body,#root{width:297mm!important}.mkl-page{width:297mm;height:210mm;min-height:210mm}.mkl-original-cover>img{height:210mm}}@media screen and (max-width:1150px){.mkl-page{width:100%;min-height:0;padding:24px}.mkl-original-cover{padding:0}.mkl-original-cover>img{height:auto}.mkl-pages{padding:0 12px 24px}}@media screen and (max-width:700px){.mkl-page:not(.mkl-original-cover) .mkl-page-body{display:flex;flex-direction:column;gap:16px}.mkl-page-body>*{width:100%}.mkl-page-3 .mkl-original-crafts{display:grid}.mkl-color-overview{height:auto}.mkl-profile-table{font-size:10px}.mkl-home-products{width:100%}.mkl-lifestyle{height:auto;max-height:100mm}.mkl-company-grid{gap:16px}.mkl-print-help button{margin-left:0}}.mkl-page-4 .mkl-page-body,.mkl-page-5 .mkl-page-body{display:flex!important;flex-direction:column;gap:2mm}.mkl-page-4 .mkl-heading,.mkl-page-5 .mkl-heading{margin:0}.mkl-page-4 .mkl-heading h2,.mkl-page-5 .mkl-heading h2{font-size:24px;margin:1mm 0}.mkl-profile-pair{display:grid;grid-template-columns:1fr 1fr;gap:7mm;width:100%}.mkl-profile-pair .mkl-profile-table{grid-column:auto;grid-row:auto;width:100%;font-size:11px}.mkl-profile-pair .mkl-section-cell{width:31mm}.mkl-profile-pair .mkl-section-cell img{width:29mm;height:17mm}.mkl-profile-pair th,.mkl-profile-pair td{padding:.5mm 1mm}.mkl-profile-pair caption{font-size:10px;padding:0 0 1mm}.mkl-page-4 .mkl-note,.mkl-page-5 .mkl-note{font-size:11px;line-height:1.55;margin:0!important}.mkl-page-6 .mkl-two-products{grid-template-columns:repeat(3,1fr);grid-row:3}.mkl-page-6 .mkl-two-products img{height:34mm}.mkl-page-6 .mkl-callout{grid-row:auto}.mkl-page-6 .mkl-door-description{grid-column:1;grid-row:4 / span 2}.mkl-page-6 .mkl-door-description .mkl-callout{margin:0;padding:2.5mm}.mkl-page-6 .mkl-door-description p{font-size:10px}.mkl-page-7 .mkl-two-products{grid-template-columns:1fr}.mkl-page-7 .mkl-two-products img{height:95mm}.mkl-story-page .mkl-page-body{display:flex!important;flex-direction:column;gap:4mm}.mkl-story-page .mkl-heading{margin:0}.mkl-story-images{display:flex;gap:7mm;width:100%;flex:1;align-items:flex-start}.mkl-story-images figure{flex:1;min-width:0;margin:0;background:#f2f5f0;padding:3mm}.mkl-story-images img{display:block;width:100%;height:110mm;-o-object-fit:contain;object-fit:contain}.mkl-story-images figcaption{border-top:1px solid #dce3dd;padding-top:2mm;margin-top:3mm;font-size:13px;letter-spacing:.05em}.mkl-story-page .mkl-eyebrow{text-transform:uppercase;color:#71842c}@media screen and (max-width:700px){.mkl-profile-pair{grid-template-columns:1fr}.mkl-profile-pair .mkl-section-cell img{height:65px;width:90px}.mkl-story-images{flex-direction:column}.mkl-story-images figure{width:100%}.mkl-story-images img{height:auto;max-height:420px}.mkl-color-plate-showcase{grid-template-columns:1fr;gap:12px}.mkl-color-plate-showcase img{height:auto;max-height:360px;-o-object-fit:contain;object-fit:contain}}.mkl-accessories-gallery,.mkl-accessories-gallery-5{display:grid;grid-template-columns:repeat(3,1fr);gap:5mm 5mm;width:100%;align-content:start}.mkl-accessories-gallery figure,.mkl-accessories-gallery-5 figure{margin:0;background:#f2f5f0;padding:2mm;display:flex;flex-direction:column;min-width:0;align-self:start;height:auto}.mkl-accessories-gallery img,.mkl-accessories-gallery-5 img{display:block;width:100%;height:40mm;-o-object-fit:contain;object-fit:contain}.mkl-accessories-gallery figcaption,.mkl-accessories-gallery-5 figcaption{border-top:1px solid #dce3dd;padding-top:1.5mm;margin-top:2mm;font-size:10.5px;letter-spacing:.03em;line-height:1.3}.mkl-accessories-gallery-5 .mkl-wide-2{grid-column:span 2}.mkl-profile-pair .mkl-section-cell img{height:15mm}.mkl-page-4 .mkl-heading,.mkl-page-5 .mkl-heading{width:100%}.mkl-page-4 .mkl-heading p,.mkl-page-5 .mkl-heading p{max-width:100%}.mkl-all-accessories .mkl-page-body{display:flex!important;flex-direction:column;gap:2mm}.mkl-all-accessories .mkl-heading{width:100%;margin:0}.mkl-all-accessories .mkl-heading p{max-width:100%}.mkl-accessory-pair{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5mm;width:100%}.mkl-consolidated-table{font-size:11px;margin:0}.mkl-consolidated-table th,.mkl-consolidated-table td{padding:1.4mm 1mm}.mkl-consolidated-table th:first-child{width:45%}.mkl-consolidated-table small{font-size:9px;margin:0}.mkl-all-accessories .mkl-note{font-size:11px}.mkl-frame-story .mkl-story-images img{height:94mm}.mkl-frame-price{display:flex;flex-wrap:wrap;gap:2mm 6mm;background:#edf2de;border-left:3px solid #8a9d36;padding:3mm 5mm;font-size:12px;width:100%}.mkl-frame-price b{font-size:15px}#catalog-vip-plus .mkl-page-body{display:grid;grid-template-columns:1fr 1.2fr;gap:2mm 8mm}#catalog-vip-plus .mkl-heading{grid-column:1;grid-row:auto}#catalog-vip-plus .mkl-heading h2{font-size:24px}#catalog-vip-plus .mkl-vip-account{grid-column:1;grid-row:auto;padding:3mm;margin:0}#catalog-vip-plus .mkl-vip-account h3{font-size:17px}#catalog-vip-plus .mkl-vip-account p{font-size:11px}#catalog-vip-plus .mkl-callout{grid-column:1;grid-row:auto;margin:1mm 0;padding:2mm 3mm}#catalog-vip-plus .mkl-callout p{font-size:11px}#catalog-vip-plus .mkl-compact{grid-column:1;grid-row:auto;font-size:11px;margin:0}#catalog-vip-plus .mkl-compact th,#catalog-vip-plus .mkl-compact td{padding:1mm}#catalog-vip-plus .mkl-vip-accessories{grid-column:2;grid-row:1 / span 5;font-size:10px}#catalog-vip-plus .mkl-vip-accessories th,#catalog-vip-plus .mkl-vip-accessories td{padding:1.2mm 1mm}#catalog-vip-plus .mkl-note{font-size:10px;grid-column:1 / -1;margin:0!important}@media screen and (max-width:700px){.mkl-accessory-pair{grid-template-columns:1fr}#catalog-vip-plus .mkl-page-body{display:flex}.mkl-frame-story .mkl-story-images img{height:auto}}.mkl-all-accessories .mkl-heading h2{font-size:19px;margin:.5mm 0}.mkl-consolidated-table th,.mkl-consolidated-table td{padding:.8mm 1mm}.mkl-consolidated-table small{line-height:1.2}.mkl-all-accessories .mkl-note{margin:0!important}.mkl-page-7 .mkl-two-products{grid-column:1/-1;grid-row:auto;grid-template-columns:repeat(3,1fr);gap:5mm}.mkl-page-7 .mkl-two-products img{height:72mm;-o-object-fit:cover!important;object-fit:cover!important}.mkl-page-7 .mkl-two-products figcaption{text-align:center}.mkl-page-7 .mkl-table{grid-column:1/-1;grid-row:auto}.mkl-page-7 .mkl-note,.mkl-page-7 .mkl-heading{grid-column:1/-1}.mkl-accessory-layout{display:grid;grid-template-columns:53mm 1fr;gap:5mm;width:100%;align-items:start}.mkl-accessory-reference{margin:0;background:#f2f5f0;padding:2mm}.mkl-accessory-reference img{display:block;width:100%;height:55mm;-o-object-fit:contain;object-fit:contain}.mkl-accessory-reference figcaption{font-size:11px;text-align:center;margin-top:2mm}.mkl-accessory-layout .mkl-accessory-pair{gap:4mm}.mkl-accessory-layout .mkl-consolidated-table{font-size:8.5px}.mkl-accessory-layout .mkl-consolidated-table th,.mkl-accessory-layout .mkl-consolidated-table td{padding:.3mm .5mm}.mkl-accessory-layout .mkl-consolidated-table small{font-size:8px}.mkl-accessory-layout .mkl-consolidated-table th:first-child{width:46%}@media screen and (max-width:700px){.mkl-accessory-layout{grid-template-columns:1fr}.mkl-accessory-reference img{height:auto;max-height:450px}.mkl-page-7 .mkl-two-products{grid-template-columns:1fr 1fr}.mkl-page-7 .mkl-two-products img{height:70mm}}#catalog-colors .mkl-original-crafts{grid-row:2;grid-column:1;grid-template-columns:1fr;gap:3mm;margin:0}#catalog-colors .mkl-original-crafts img{height:42mm}#catalog-colors .mkl-original-crafts figcaption{margin-top:1mm}#catalog-colors .mkl-original-crafts p{font-size:11px}#catalog-colors .mkl-palette-panel{grid-column:2;grid-row:2 / span 2;display:flex;flex-direction:column;gap:1.5mm}#catalog-colors .mkl-color-overview{flex:0 0 auto;margin:0}#catalog-colors .mkl-color-overview img{height:48mm;min-height:0}.mkl-catalog:lang(en){font-family:Arial,Helvetica Neue,sans-serif}.mkl-catalog:lang(ja){font-family:Hiragino Sans,Yu Gothic,Noto Sans CJK JP,sans-serif}.mkl-catalog:lang(en) .mkl-heading h2{font-size:25px}.mkl-catalog:lang(en) .mkl-heading p{font-size:12px;line-height:1.5}.mkl-catalog:lang(en) .mkl-company-intro{font-size:12px;line-height:1.7}.mkl-catalog:lang(en) .mkl-company-grid p{font-size:11px}.mkl-catalog:lang(en) .mkl-running,.mkl-catalog:lang(en) .mkl-folio{font-size:10px;letter-spacing:0}.mkl-catalog:lang(en) .mkl-profile-pair .mkl-profile-table{font-size:10px}.mkl-catalog:lang(en) .mkl-profile-pair thead th{font-size:9px}.mkl-catalog:lang(en) .mkl-consolidated-table{font-size:9px}.mkl-catalog:lang(en) .mkl-consolidated-table th,.mkl-catalog:lang(en) .mkl-consolidated-table td{padding:.6mm}.mkl-catalog:lang(en) .mkl-consolidated-table th:first-child{width:49%}.mkl-catalog:lang(en) .mkl-consolidated-table small{font-size:8px}.mkl-catalog:lang(en) .mkl-vip-accessories{font-size:9px!important}.mkl-catalog:lang(en) .mkl-vip-accessories th,.mkl-catalog:lang(en) .mkl-vip-accessories td{padding:.8mm 1mm!important}.mkl-catalog:lang(en) .mkl-frame-price{font-size:11px}.mkl-catalog:lang(en) .mkl-price-notes p{font-size:11px}.mkl-catalog:lang(ja) .mkl-consolidated-table{font-size:9px}.mkl-catalog:lang(ja) .mkl-heading h2{font-size:25px}.mkl-catalog:lang(ja) .mkl-vip-accessories{font-size:9px!important}#catalog-contact .mkl-page-body{grid-template-columns:1fr 1.4fr;-moz-column-gap:8mm;column-gap:8mm}#catalog-contact .mkl-heading{grid-column:1;grid-row:1}#catalog-contact .mkl-order-steps{grid-column:1;grid-row:2 / span 2}#catalog-contact .mkl-contact{grid-column:2;grid-row:1;padding:4mm 6mm;width:100%}#catalog-contact .mkl-contact>div{display:grid;grid-template-columns:1fr 1fr;-moz-column-gap:5mm;column-gap:5mm;align-items:center;width:100%}#catalog-contact .mkl-contact .mkl-eyebrow{grid-column:1 / -1}#catalog-contact .mkl-contact h2{grid-column:1;grid-row:2 / span 2}#catalog-contact .mkl-contact p{font-size:12px;margin:0}#catalog-contact .mkl-contact a{font-size:20px;font-weight:700}#catalog-contact .mkl-contact p:last-child{grid-column:1 / -1;margin-top:1mm}.mkl-contact-channels{grid-column:2;grid-row:2;display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;margin:4mm 0}.mkl-contact-channels figure{margin:0;padding:2mm;background:#f2f5f0}.mkl-contact-channels img{display:block;width:100%;height:48mm;-o-object-fit:contain;object-fit:contain;background:#fff}.mkl-contact-channels figcaption{margin-top:2mm;font-size:12px;text-align:center}.mkl-contact-channels figcaption span{display:block;font-size:10px;margin-top:1mm}#catalog-contact .mkl-price-notes{grid-column:2;grid-row:3;margin:1mm 0}#catalog-contact .mkl-price-notes p{font-size:11px;line-height:1.6;margin:1.5mm 0}@media screen and (max-width:700px){#catalog-contact .mkl-page-body{display:flex}.mkl-contact-channels{width:100%;gap:8px}.mkl-contact-channels img{height:120px}#catalog-contact .mkl-contact>div{display:block}#catalog-contact .mkl-contact a{font-size:20px}}#catalog-cover{height:210mm;min-height:210mm;padding:0;overflow:hidden;background:#071621;display:flex;align-items:center;justify-content:center;isolation:isolate}#catalog-cover>.mkl-cover-background{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;-o-object-fit:cover!important;object-fit:cover!important;z-index:-2}#catalog-cover:after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(180deg,#00000005,#00000020 45%,#00000040);z-index:-1}.mkl-cover-copy{width:100%;padding:15mm 12mm;text-align:center;color:#fff;text-shadow:0 2px 12px #0006}.mkl-cover-brand{font-size:28px;letter-spacing:.025em}.mkl-cover-copy h1{font-family:Songti SC,"Noto Serif CJK SC",serif;font-size:66px;font-weight:650;font-style:italic;line-height:1.2;margin:12mm 0 11mm;letter-spacing:.06em}.mkl-cover-rule{display:block;width:27mm;height:.6mm;margin:0 auto 8mm;background:#e1b62d}.mkl-cover-copy .mkl-cover-tagline{font-size:19px;font-weight:600;margin:0 0 7mm}.mkl-cover-copy .mkl-cover-expertise{font-size:14px;letter-spacing:.03em;margin:0;color:#d5d7db}.mkl-catalog:lang(en) .mkl-cover-copy h1{font-family:Georgia,serif;font-size:58px;letter-spacing:0}.mkl-catalog:lang(ja) .mkl-cover-copy h1{font-family:Hiragino Mincho ProN,Yu Mincho,serif;font-size:60px;letter-spacing:.03em}.mkl-marine-furniture-page .mkl-page-body{display:flex!important;flex-direction:column;gap:3mm}.mkl-marine-furniture-page .mkl-heading{width:100%;margin:0}.mkl-marine-furniture-page .mkl-heading p{max-width:100%}.mkl-marine-table{font-size:10px;line-height:1.4;margin:0}.mkl-marine-table th,.mkl-marine-table td{padding:1.2mm 1.4mm;border-bottom:1px solid #dce3dd;vertical-align:middle}.mkl-marine-table thead th{background:#173d38;color:#fff;font-weight:600;padding:1.6mm 1.4mm;font-size:10px;letter-spacing:.02em}.mkl-marine-table tbody th{font-weight:650;font-size:10px;white-space:normal}.mkl-marine-table tbody tr:nth-child(2n){background:#f2f5f0}.mkl-marine-table .mkl-marine-img{width:18mm;padding:1mm 1.2mm;text-align:center}.mkl-marine-table .mkl-marine-img img{width:16mm;height:14mm;-o-object-fit:contain;object-fit:contain;display:block;margin:0 auto;background:#fff}.mkl-marine-table caption{text-align:left;font-size:11px;color:#53645f;padding-bottom:2mm}.mkl-marine-furniture-page .mkl-note{font-size:11px;line-height:1.55;margin:0!important;padding-top:2mm}.mkl-catalog:lang(en) .mkl-marine-table{font-size:9px}.mkl-catalog:lang(en) .mkl-marine-table th,.mkl-catalog:lang(en) .mkl-marine-table td{padding:1mm 1.2mm}.mkl-catalog:lang(en) .mkl-marine-table thead th{font-size:9px}.mkl-catalog:lang(ja) .mkl-marine-table{font-size:9px}.mkl-catalog:lang(ja) .mkl-marine-table th,.mkl-catalog:lang(ja) .mkl-marine-table td{padding:1mm 1.2mm}.mkl-catalog:lang(ja) .mkl-marine-table thead th{font-size:9px;white-space:normal;line-height:1.15}.mkl-marine-furniture-page .mkl-page-body{overflow:hidden}.mkl-marine-table{table-layout:fixed;width:100%;word-break:normal;overflow-wrap:break-word;overflow:hidden}.mkl-marine-table thead th{white-space:normal;line-height:1.15;vertical-align:bottom}.mkl-marine-table tbody td,.mkl-marine-table tbody th{overflow-wrap:break-word;word-break:normal;white-space:normal;overflow:hidden}.mkl-marine-table .mkl-wbr{display:inline}.mkl-marine-table thead th:nth-child(1),.mkl-marine-table tbody th:nth-child(1){width:7%}.mkl-marine-table thead th:nth-child(2),.mkl-marine-table tbody td:nth-child(2){width:18%}.mkl-marine-table thead th:nth-child(3),.mkl-marine-table tbody td:nth-child(3){width:14%}.mkl-marine-table thead th:nth-child(4),.mkl-marine-table tbody td:nth-child(4){width:24%}.mkl-marine-table thead th:nth-child(5),.mkl-marine-table tbody td:nth-child(5){width:13%}.mkl-marine-table thead th:nth-child(6),.mkl-marine-table tbody td:nth-child(6){width:9%}.mkl-marine-table thead th:nth-child(7),.mkl-marine-table tbody td:nth-child(7){width:8%}.mkl-marine-table thead th:nth-child(8),.mkl-marine-table tbody td:nth-child(8){width:7%}.mkl-marine-vip-table thead th:nth-child(1),.mkl-marine-vip-table tbody th:nth-child(1){width:18%}.mkl-marine-vip-table thead th:nth-child(2),.mkl-marine-vip-table tbody td:nth-child(2){width:16%}.mkl-marine-vip-table thead th:nth-child(3),.mkl-marine-vip-table tbody td:nth-child(3){width:24%}.mkl-marine-vip-table thead th:nth-child(4),.mkl-marine-vip-table tbody td:nth-child(4){width:18%}.mkl-marine-vip-table thead th:nth-child(5),.mkl-marine-vip-table tbody td:nth-child(5){width:24%}.mkl-marine-vip-page .mkl-page-body{display:flex!important;flex-direction:column;gap:3mm}.mkl-marine-vip-page .mkl-heading{width:100%;margin:0}.mkl-marine-vip-page .mkl-heading p{max-width:100%}.mkl-marine-vip-banner{display:flex;align-items:baseline;gap:6mm;padding:2mm 4mm;background:#173d38;color:#fff;border-radius:1mm;margin:1mm 0 1.5mm}.mkl-marine-vip-banner span{font-size:11px;letter-spacing:.05em;background:#e1b62d;color:#173d38;padding:1mm 3mm;border-radius:.5mm;font-weight:700;flex:0 0 auto}.mkl-marine-vip-banner h3{font-size:13px;font-weight:600;margin:0;line-height:1.3;flex:1 1 auto}.mkl-catalog:lang(en) .mkl-marine-vip-banner h3{font-size:12px}.mkl-catalog:lang(ja) .mkl-marine-vip-banner h3{font-size:12px}.mkl-marine-vip-table .mkl-vip-price{color:#173d38;font-weight:700;background:#fdf3d6;border-left:1.2mm solid #e1b62d;text-align:center}.mkl-catalog:lang(en) .mkl-marine-vip-table{font-size:9px}.mkl-catalog:lang(en) .mkl-marine-vip-table th,.mkl-catalog:lang(en) .mkl-marine-vip-table td{padding:1mm 1.2mm}.mkl-catalog:lang(en) .mkl-marine-vip-table thead th{font-size:9px}.mkl-catalog:lang(ja) .mkl-marine-vip-table{font-size:9px}.mkl-catalog:lang(ja) .mkl-marine-vip-table th,.mkl-catalog:lang(ja) .mkl-marine-vip-table td{padding:1mm 1.2mm}.mkl-catalog:lang(ja) .mkl-marine-vip-table thead th{font-size:9px;white-space:normal;line-height:1.15}.mkl-catalog:lang(ja) .mkl-marine-vip-banner h3{font-size:11px}@media screen and (max-width:700px){.mkl-marine-table{font-size:10px;table-layout:fixed;width:100%}.mkl-marine-table th,.mkl-marine-table td{padding:4px 3px;word-break:normal;overflow-wrap:break-word}.mkl-marine-table thead th{white-space:nowrap;padding:4px 2px}.mkl-marine-table .mkl-marine-img img{width:46px;height:38px;max-width:46px}.mkl-marine-table .mkl-marine-img{width:auto;padding:2px}.mkl-marine-furniture-page .mkl-page-body{gap:12px}.mkl-marine-table thead th:nth-child(1),.mkl-marine-table tbody th:nth-child(1){width:8%}.mkl-marine-table thead th:nth-child(2),.mkl-marine-table tbody td:nth-child(2){width:18%}.mkl-marine-table thead th:nth-child(3),.mkl-marine-table tbody td:nth-child(3){width:14%}.mkl-marine-table thead th:nth-child(4),.mkl-marine-table tbody td:nth-child(4){width:28%}.mkl-marine-table thead th:nth-child(5),.mkl-marine-table tbody td:nth-child(5){width:11%}.mkl-marine-table thead th:nth-child(6),.mkl-marine-table tbody td:nth-child(6){width:9%}.mkl-marine-table thead th:nth-child(7),.mkl-marine-table tbody td:nth-child(7){width:12%}}@media print{.mkl-marine-table tr{-moz-column-break-inside:avoid;break-inside:avoid}}.mkl-marine-cont-page .mkl-page-body{padding-top:1mm;gap:2mm}.mkl-marine-cont-page .mkl-running{border-bottom-color:#b9c7bd}.mkl-marine-vip-page .mkl-marine-vip-banner{display:flex;flex-wrap:wrap;gap:2mm 8mm;align-items:baseline;background:#173d38;color:#fff;padding:3mm 5mm;margin:0 0 3mm}.mkl-marine-vip-page .mkl-marine-vip-banner span{font-size:12px;letter-spacing:.08em;color:#cbdd6c;font-weight:700}.mkl-marine-vip-page .mkl-marine-vip-banner h3{font-size:16px;color:#fff;margin:0}.mkl-marine-vip-page .mkl-marine-vip-table thead th{background:#173d38}.mkl-marine-vip-page .mkl-marine-vip-table .mkl-vip-price{font-weight:750;color:#8a5a00}.mkl-marine-vip-page .mkl-marine-vip-table tbody th{width:22%}.mkl-marine-vip-page .mkl-marine-vip-table th,.mkl-marine-vip-page .mkl-marine-vip-table td{padding:1mm 1.4mm}.mkl-marine-vip-page .mkl-note{font-size:11px;line-height:1.55;margin:0!important;padding-top:2mm}@media screen and (max-width:700px){.mkl-marine-vip-page .mkl-marine-vip-banner{flex-direction:column;gap:2px}}@media screen and (max-width:1150px){#catalog-cover{height:auto;min-height:0;aspect-ratio:297 / 210}.mkl-cover-copy{padding:8vw 5vw}.mkl-cover-copy h1{font-size:clamp(30px,6vw,66px);margin:5vw 0}.mkl-catalog:lang(en) .mkl-cover-copy h1,.mkl-catalog:lang(ja) .mkl-cover-copy h1{font-size:clamp(27px,5.3vw,60px)}.mkl-cover-brand{font-size:clamp(17px,3vw,28px)}.mkl-cover-copy .mkl-cover-tagline{font-size:clamp(13px,2vw,19px);margin-bottom:4vw}.mkl-cover-copy .mkl-cover-expertise{font-size:clamp(10px,1.5vw,14px)}.mkl-cover-rule{margin-bottom:4vw}}.mkl-marine-furniture-page .mkl-mcgrid{display:grid;grid-template-columns:repeat(3,1fr);-moz-column-gap:4.5mm;column-gap:4.5mm;row-gap:1.6mm;align-items:start;width:100%}.mkl-mc{display:flex;gap:2.4mm;align-items:flex-start;margin:0;padding:1.5mm 0 1.6mm;border-bottom:1px solid #e0e6e1;-moz-column-break-inside:avoid;break-inside:avoid}.mkl-mc>img{width:13mm;height:12mm;-o-object-fit:contain;object-fit:contain;background:#fff;flex:0 0 auto;margin-top:.4mm}.mkl-mc-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.28}.mkl-mc-top{display:flex;align-items:baseline;gap:1.6mm;min-width:0}.mkl-mc-top b{font-size:10.5px;font-weight:650;color:#173d38;flex:1 1 auto;min-width:0;line-height:1.2}.mkl-mc-price{font-size:10.5px;font-weight:750;color:#b2451f;white-space:nowrap;flex:0 0 auto;order:-1;margin-right:1.6mm}.mkl-mc-line{font-size:8px;color:#5f7268;line-height:1.32;margin-top:.4mm}.mkl-mc-line .mkl-mc-sep{opacity:.6}.mkl-mc-note{color:#a05d2a}.mkl-catalog:lang(en) .mkl-mc-top b{font-size:9.5px}.mkl-catalog:lang(en) .mkl-mc-line{font-size:7.5px}@media screen and (max-width:700px){.mkl-marine-furniture-page .mkl-mcgrid{grid-template-columns:repeat(3,1fr);-moz-column-gap:6px;column-gap:6px;row-gap:6px;width:100%}.mkl-mc{gap:5px;padding:5px 0 6px}.mkl-mc>img{width:8.5mm;height:8mm;margin-top:1px}.mkl-mc-txt{line-height:1.2}.mkl-mc-top{flex-wrap:wrap;gap:2px 5px;align-items:baseline;min-width:0}.mkl-mc-top b{font-size:8.5px;line-height:1.15;flex:0 1 auto;min-width:0;word-break:break-word}.mkl-mc-price{font-size:8.5px;line-height:1.2}.mkl-mc-line{font-size:6.5px;line-height:1.25;margin-top:2px;word-break:break-word}.mkl-mc-note{word-break:break-word}}.mkl-profile-price-page .mkl-page-body{display:flex!important;flex-direction:column;gap:1.5mm;padding-top:3mm;padding-bottom:2mm}.mkl-profile-price-page .mkl-heading{margin:0}.mkl-profile-price-page .mkl-heading h2{font-size:22px;margin:0 0 1mm}.mkl-profile-price-page .mkl-eyebrow{display:none}.mkl-profile-price-page .mkl-heading p{font-size:11px;line-height:1.4}.mkl-profile-price-page .mkl-profile-table{width:100%;font-size:11px;line-height:1.3;table-layout:fixed;margin:1mm 0}.mkl-profile-price-page .mkl-profile-table caption{font-size:10px;padding-bottom:1mm}.mkl-profile-price-page .mkl-profile-table th,.mkl-profile-price-page .mkl-profile-table td{padding:.45mm 2mm;max-width:none;white-space:nowrap}.mkl-profile-price-page .mkl-profile-table th:first-child{width:25%;text-align:left}.mkl-profile-price-page .mkl-note{font-size:10px;line-height:1.45;margin:0!important}@media screen and (max-width:700px){.mkl-profile-price-page .mkl-profile-table{font-size:10px}.mkl-profile-price-page .mkl-profile-table th,.mkl-profile-price-page .mkl-profile-table td{padding:4px 2px;white-space:normal}}.mkl-profile-price-page .mkl-profile-table thead th{white-space:normal}.mkl-price-legend{display:grid;grid-template-columns:1fr 1.2fr 1.2fr;gap:3mm;margin:0;width:100%}.mkl-price-legend>div{display:flex;gap:2mm;align-items:flex-start;background:#f1f5eb;padding:2mm 3mm;border-radius:1mm;min-width:0}.mkl-price-legend>div>span{font-size:14px;font-weight:800;color:#73903d}.mkl-price-legend b{display:block;font-size:11px}.mkl-price-legend small{display:block;font-size:9px;line-height:1.45;color:#53645f}#catalog-color-guide .mkl-page-body{display:flex!important;flex-direction:column;gap:1.5mm;padding-top:2mm;padding-bottom:1.5mm}.mkl-surface-heading>span{font-size:9px;letter-spacing:.15em;color:#70876e;font-weight:700}.mkl-surface-heading h2{font-size:21px;line-height:1.15;margin:.5mm 0 1.5mm;font-weight:750}.mkl-surface-heading p{font-size:11px;line-height:1.4;margin:0}.mkl-surface-swatches{width:100%;min-width:0;display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin:2mm 0 1mm;align-items:stretch}.mkl-surface-swatches figure{min-width:0;margin:0;display:flex;flex-direction:column}.mkl-surface-swatches img{display:block;width:100%;height:auto;aspect-ratio:40/9;-o-object-fit:contain;object-fit:contain;-o-object-position:center;object-position:center}.mkl-surface-swatches figcaption{margin-top:1mm;font-size:10px;letter-spacing:.04em;color:#53645f;text-align:center}.mkl-surface-layout{display:grid;grid-template-columns:1.65fr 1fr;gap:6mm;align-items:start;min-width:0}.mkl-surface-options,.mkl-surface-benefits{min-width:0}.mkl-cut-legend{display:grid;grid-template-columns:1fr 1fr;gap:3mm;margin-bottom:3mm}.mkl-cut-legend>div{display:flex;align-items:center;gap:2mm;background:#f3f6f1;padding:2mm}.mkl-cut-legend svg{width:24mm;flex:0 0 24mm;height:10mm}.mkl-cut-legend b{font-size:11px}.mkl-cut-legend p{font-size:9px;line-height:1.4;margin:0;color:#53645f}.mkl-surface-matrix{border-collapse:collapse;width:100%;table-layout:fixed;font-size:10px;line-height:1.3}.mkl-surface-matrix thead{background:#173d38;color:#fff}.mkl-surface-matrix th,.mkl-surface-matrix td{padding:1.3mm;border-bottom:1px solid #dce3dd;vertical-align:middle;text-align:center;overflow-wrap:break-word}.mkl-surface-matrix thead th{font-size:10px;font-weight:650;line-height:1.45}.mkl-surface-matrix th:first-child{width:40%;text-align:left}.mkl-surface-matrix tbody th{font-weight:600}.mkl-surface-matrix tbody tr:nth-child(2n){background:#f3f6f1}.mkl-surface-matrix td b{font-size:10px;font-weight:700}.mkl-surface-matrix td small{display:block;font-size:10px;color:#63766c;font-variant-numeric:tabular-nums}.mkl-surface-matrix td.unavailable{color:#aab7b0}.mkl-surface-sale{font-size:10px!important;line-height:1.5;margin:2.5mm 0 0!important;background:#edf2de;border-left:2px solid #8c9d46;padding:2mm 3mm}.mkl-sandblast-note{background:#173d38;color:#fff;padding:3mm 4mm;margin-bottom:3mm}.mkl-sandblast-note h3{font-size:14px;color:#d6e590;margin:0 0 2mm}.mkl-sandblast-note p{font-size:11px;line-height:1.6;margin:0}.mkl-surface-benefits article{border-bottom:1px solid #cbd7cc;padding:1.5mm 0}.mkl-process-title{display:flex;gap:2mm;align-items:baseline;margin-bottom:1.5mm}.mkl-process-title span{font-size:11px;color:#789340;font-weight:700}.mkl-process-title h3{font-size:14px;margin:0;line-height:1.4}.mkl-surface-benefits article p{font-size:11px;line-height:1.6;margin:1.5mm 0;color:#53645f}.mkl-surface-benefits article p>b{font-size:10px;display:inline-block;margin-right:2mm;color:#173d38;font-weight:750}.mkl-surface-footnote{font-size:9px!important;color:#63766c;margin:2mm 0 0!important;line-height:1.5}.mkl-catalog:lang(en) .mkl-surface-matrix,.mkl-catalog:lang(ja) .mkl-surface-matrix{font-size:10px}.mkl-catalog:lang(en) .mkl-surface-matrix th,.mkl-catalog:lang(en) .mkl-surface-matrix td{padding:1.6mm 1.7mm}.mkl-catalog:lang(ja) .mkl-surface-matrix th,.mkl-catalog:lang(ja) .mkl-surface-matrix td{padding:1.6mm 1.7mm}.mkl-catalog:lang(en) .mkl-surface-benefits article p{font-size:10px;line-height:1.5}.mkl-catalog:lang(ja) .mkl-surface-benefits article p{font-size:10px;line-height:1.5}.mkl-catalog:lang(en) .mkl-process-title h3{font-size:13px}.mkl-profile-price-page .mkl-page-body{gap:1mm}.mkl-profile-price-page .mkl-profile-table{line-height:1.25}.mkl-profile-price-page .mkl-profile-table th,.mkl-profile-price-page .mkl-profile-table td{padding:.2mm 2mm}@media screen and (max-width:700px){.mkl-price-legend{grid-template-columns:1fr;gap:5px}.mkl-price-legend>div{padding:7px 10px}.mkl-price-legend small{font-size:11px}.mkl-surface-layout{grid-template-columns:1fr;gap:20px}.mkl-surface-matrix{font-size:11px}.mkl-surface-matrix th,.mkl-surface-matrix td{padding:8px 5px}.mkl-surface-swatches{grid-template-columns:1fr;gap:10px}.mkl-surface-swatches img{height:150px}.mkl-cut-legend svg{width:42px;flex-basis:42px}.mkl-cut-legend>div{gap:5px;padding:6px}.mkl-surface-heading h2{font-size:24px}.mkl-surface-benefits article p,.mkl-sandblast-note p{font-size:12px}.mkl-surface-footnote{font-size:10px!important}}.mkl-surface-benefits .mkl-product-surface-note{padding:1.5mm 0}.mkl-product-surface-note h3{font-size:12px;margin:0}.mkl-surface-benefits .mkl-product-surface-note p{font-size:9px!important;line-height:1.35!important;margin:1mm 0}#catalog-color-guide .mkl-surface-benefits article{padding:1mm 0}#catalog-color-guide .mkl-surface-benefits article p{margin:1mm 0}#catalog-color-guide .mkl-process-title{margin-bottom:1mm}.mkl-catalog:lang(en) #catalog-color-guide .mkl-surface-matrix th,.mkl-catalog:lang(en) #catalog-color-guide .mkl-surface-matrix td,.mkl-catalog:lang(ja) #catalog-color-guide .mkl-surface-matrix th,.mkl-catalog:lang(ja) #catalog-color-guide .mkl-surface-matrix td{padding:.5mm 1.7mm}.mkl-catalog:lang(en) #catalog-color-guide .mkl-surface-benefits article p,.mkl-catalog:lang(ja) #catalog-color-guide .mkl-surface-benefits article p{line-height:1.35}#catalog-color-guide{padding-top:6mm;padding-bottom:5mm}.mkl-catalog:lang(en) #catalog-color-guide .mkl-surface-benefits article,.mkl-catalog:lang(ja) #catalog-color-guide .mkl-surface-benefits article{padding:.5mm 0}.mkl-catalog:lang(en) #catalog-color-guide .mkl-surface-benefits article p,.mkl-catalog:lang(ja) #catalog-color-guide .mkl-surface-benefits article p{margin:.5mm 0}.mkl-catalog:lang(en) #catalog-color-guide .mkl-sandblast-note,.mkl-catalog:lang(ja) #catalog-color-guide .mkl-sandblast-note{padding:2mm 4mm;margin-bottom:2mm}@media print{#catalog-color-guide .mkl-running,#catalog-color-guide .mkl-folio{flex-shrink:0}#catalog-color-guide .mkl-page-body{padding-bottom:4mm}#catalog-color-guide .mkl-surface-matrix th,#catalog-color-guide .mkl-surface-matrix td{padding-top:1mm;padding-bottom:1mm}}.mkl-catalog:lang(en) #catalog-accessories .mkl-consolidated-table th,.mkl-catalog:lang(en) #catalog-accessories .mkl-consolidated-table td,.mkl-catalog:lang(ja) #catalog-accessories .mkl-consolidated-table th,.mkl-catalog:lang(ja) #catalog-accessories .mkl-consolidated-table td{padding:.3mm .5mm;line-height:1.2}.mkl-catalog:lang(en) #catalog-accessories .mkl-consolidated-table th:first-child,.mkl-catalog:lang(ja) #catalog-accessories .mkl-consolidated-table th:first-child{width:58%}.mkl-catalog:lang(en) #catalog-boards .mkl-color-plate-showcase img{height:34mm}.mkl-catalog:lang(en) #catalog-accessories .mkl-consolidated-table th,.mkl-catalog:lang(en) #catalog-accessories .mkl-consolidated-table td{padding-top:.15mm;padding-bottom:.15mm}.mkl-profile-price-page .mkl-heading{width:100%}#catalog-vip-plus .mkl-page-body{grid-template-columns:1fr 2fr;gap:3mm 5mm;align-content:start}#catalog-vip-plus .mkl-vip-accessory-pair{grid-column:2;grid-row:1 / span 5;display:grid;grid-template-columns:1fr 1fr;gap:4mm;align-items:start}#catalog-vip-plus .mkl-vip-accessory-pair .mkl-vip-accessories{grid-column:auto;grid-row:auto;table-layout:fixed;width:100%;font-size:9px!important;line-height:1.3;margin:0}#catalog-vip-plus .mkl-vip-accessory-pair th,#catalog-vip-plus .mkl-vip-accessory-pair td{padding:1mm .6mm!important;white-space:normal;overflow-wrap:break-word}#catalog-vip-plus .mkl-vip-accessory-pair th:first-child{width:52%}#catalog-vip-plus .mkl-vip-accessory-pair caption{font-size:9px;line-height:1.4;padding-bottom:2mm}#catalog-vip-plus .mkl-heading h2{font-size:21px}#catalog-vip-plus .mkl-heading p{font-size:11px;line-height:1.4}#catalog-vip-plus .mkl-vip-account h3{font-size:15px;margin:2mm 0}#catalog-vip-plus .mkl-vip-account span{font-size:11px}#catalog-vip-plus .mkl-note{font-size:9px;line-height:1.4}@media screen and (max-width:700px){#catalog-vip-plus .mkl-page-body{display:flex!important;flex-direction:column}#catalog-vip-plus .mkl-vip-accessory-pair{width:100%;grid-template-columns:1fr}}#catalog-vip-plus .mkl-vip-right{grid-column:2;grid-row:1 / span 4;min-width:0;display:flex;flex-direction:column;gap:3mm}#catalog-vip-plus .mkl-vip-right .mkl-vip-accessory-pair{grid-column:auto;grid-row:auto}#catalog-vip-plus .mkl-vip-common-profiles{margin:0;padding:2mm 3mm}#catalog-vip-plus .mkl-vip-common-profiles h3{font-size:14px;margin-bottom:1mm}#catalog-vip-plus .mkl-vip-common-profiles .mkl-table{font-size:10px;line-height:1.25;margin:1mm 0}#catalog-vip-plus .mkl-vip-common-profiles th,#catalog-vip-plus .mkl-vip-common-profiles td{padding:.6mm 2mm}#catalog-vip-plus .mkl-vip-common-profiles p{font-size:10px;line-height:1.3;margin:0}@media screen and (max-width:700px){#catalog-vip-plus .mkl-vip-right{width:100%}}#catalog-color-guide .mkl-machining-prices{width:auto;min-width:62mm;margin:1mm 0 0;font-size:9px;flex-shrink:0}#catalog-color-guide .mkl-machining-prices th,#catalog-color-guide .mkl-machining-prices td{text-align:left;padding:.7mm 3mm}#catalog-color-guide .mkl-surface-swatches img{height:16mm;aspect-ratio:auto}#catalog-color-guide .mkl-machining-prices{font-size:10px;margin-top:0}#catalog-color-guide{position:relative}#catalog-color-guide .mkl-surface-swatches{width:70%;min-height:29mm}#catalog-color-guide .mkl-surface-swatches img{height:24mm}#catalog-color-guide .mkl-machining-prices{position:absolute;top:35mm;right:12mm;width:24%;min-width:0;margin:0}';
async function downloadCatalogHtml(css, language = "cn") {
  const source = document.querySelector(".mkl-pages");
  if (!source) throw new Error("Catalog not mounted");
  const originalMarkup = source.innerHTML;
  const pages = source.cloneNode(true);
  const images = Array.from(pages.querySelectorAll("img"));
  const embedded = /* @__PURE__ */ new Map();
  await Promise.all(images.map(async (img) => {
    const src = img.src;
    if (!embedded.has(src)) embedded.set(src, (async () => {
      const response = await fetch(src);
      if (!response.ok) throw new Error("Image unavailable");
      const blob = await response.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    })());
    img.src = await embedded.get(src);
  }));
  if (source !== document.querySelector(".mkl-pages") || source.innerHTML !== originalMarkup) throw new Error("Catalog changed");
  const html = `<!doctype html><html lang="${catalogLocale[language]}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${catalogText("萌开了家居", language)} · ${catalogText("产品与价格画册 ·", language)}</title><style>${css}</style></head><body style="margin:0"><main class="mkl-catalog" lang="${catalogLocale[language]}"><div class="mkl-toolbar"><b>${catalogText("萌开了家居", language)} · ${catalogText("产品与价格画册 ·", language)}</b><button onclick="window.print()">${catalogText("打印 / 保存 PDF", language)}</button></div>${pages.outerHTML}</main></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = pages.querySelector("#catalog-vip-plus") ? `Mengkaile-2026-${language}-VIP+.html` : pages.querySelector("#catalog-member-profiles") ? `Mengkaile-2026-${language}-VIP.html` : `Mengkaile-2026-${language}.html`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
const CATALOG_EDITION = "2026.11";
const money = (value) => `¥${Number(value.toFixed(2))}`;
const productImage = (id) => INITIAL_PRODUCTS.find((p) => p.id === id).imageUrl;
const shop = (id) => `https://mengkaile.top/#/product/${id}`;
const marineImg = (n) => `/images/marine-furniture/Im${n}.png`;
const MARINE_FURNITURE = [
  // 行 3 — 9#层凳 (440×320×450 / 进口俄罗斯桦木多层板 + 桦木实木腿 / 原木色)
  { id: "e1", image: marineImg(1), name: "9#层凳", spec: "440×320×450", material: "进口俄罗斯桦木多层板 + 桦木实木腿", color: "原木色", retail: 398, member: 398 },
  // 行 4 — 9#层凳（承接行；不同材质/价：北美黑胡桃面 + 桦木实木腿 / 原木色）
  { id: "e2", image: marineImg(2), name: "9#层凳", spec: "440×320×450", material: "北美黑胡桃面 + 桦木实木腿", color: "原木色", retail: 498, member: 498 },
  // 行 5 — 三屉收纳盒（俄罗斯桦木多层板）
  { id: "e3", image: marineImg(3), name: "三屉收纳盒", spec: "—", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 358, member: 328 },
  // 行 6 — 三屉收纳盒（胡桃色 / 柚木色，各 1）
  { id: "e4", image: marineImg(4), name: "三屉收纳盒", spec: "—", material: "进口俄罗斯桦木多层板", color: "胡桃色 / 柚木色", retail: 398, member: 358, note: "各 1 件" },
  // 行 7 — 小收纳柜
  { id: "e5", image: marineImg(5), name: "小收纳柜", spec: "1200×400×400", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 1980, member: 1780 },
  // 行 8 — 托盘（彩色桦芯）
  { id: "e6", image: marineImg(6), name: "托盘", spec: "250×175", material: "进口俄罗斯桦木多层板", color: "彩色桦芯", retail: 158, member: 138 },
  // 行 9 — 托盘（承接行；原木色）
  { id: "e7", image: marineImg(7), name: "托盘", spec: "250×175", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 99, member: 89 },
  // 行 10 — 手机托
  { id: "e8", image: marineImg(8), name: "手机托", spec: "140×80×18", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 19.9, member: 17.8, note: "可定做" },
  // 行 11 — 茶托
  { id: "e9", image: marineImg(9), name: "茶托", spec: "95×95×18", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 19, member: 17.8, note: "可定做" },
  // 行 12 — 抽纸盒
  { id: "e10", image: marineImg(10), name: "抽纸盒", spec: "225×125×70", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 89, member: 79, note: "可定做" },
  // 行 13 — 磁吸抽纸盒
  { id: "e11", image: marineImg(11), name: "磁吸抽纸盒", spec: "170×130×95", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 89, member: 79, note: "可定做" },
  // 行 14 — 置物架
  { id: "e12", image: marineImg(12), name: "置物架", spec: "200×400×650", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 3980, member: 3680 },
  // 行 15 — 马年画框
  { id: "e13", image: marineImg(13), name: "马年画框", spec: "400×600", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 458, member: 458, note: "可定做" },
  // 行 16 — 马年A3画框
  { id: "e14", image: marineImg(14), name: "马年A3画框", spec: "320×45×450", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 298, member: 298, note: "可定做" },
  // 行 17 — 10#边柜（+ 北美黑胡桃木）
  { id: "e15", image: marineImg(15), name: "10#边柜", spec: "1200×400×800", material: "进口俄罗斯桦木多层板 + 北美黑胡桃木", color: "原木色", retail: 3980, member: 3680 },
  // 行 18 — 工艺展示木板（大）
  { id: "e16", image: marineImg(16), name: "工艺展示木板（大）", spec: "200×100×100", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 79, member: 69 },
  // 行 19 — 工艺展示木板（小；承接）
  { id: "e17", image: marineImg(17), name: "工艺展示木板（小）", spec: "100×100×100", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 59, member: 49 },
  // 行 20 — 方木表
  { id: "e18", image: marineImg(18), name: "方木表", spec: "200×300", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 198, member: 180, note: "可定做" },
  // 行 21 — 圆木表
  { id: "e19", image: marineImg(19), name: "圆木表", spec: "300×300", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 238, member: 198, note: "可定做" },
  // 行 22 — 圆木表（承接；¥398/¥380）
  { id: "e20", image: marineImg(20), name: "圆木表", spec: "300×300", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 398, member: 380, note: "可定做" },
  // 行 23 — 长方木表
  { id: "e21", image: marineImg(21), name: "长方木表", spec: "500×280", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 298, member: 268, note: "可定做" },
  // 行 24 — 小木盒
  { id: "e22", image: marineImg(22), name: "小木盒", spec: "245×135×90", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 128, member: 110, note: "可定做" },
  // 行 25 — 大木盒
  { id: "e23", image: marineImg(23), name: "大木盒", spec: "365×135×90", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 158, member: 138, note: "可定做" },
  // 行 26 — logo支架
  { id: "e24", image: marineImg(24), name: "logo支架", spec: "600×400", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 680, member: 630, note: "可定做" },
  // 行 27 — 蚂蚁椅（俄罗斯桦木多层板 + 不锈钢腿 / 原色）
  { id: "e25", image: marineImg(25), name: "蚂蚁椅", spec: "320×320×790", material: "进口俄罗斯桦木多层板 + 不锈钢腿", color: "原色", retail: 598, member: 498 },
  // 行 28 — 蚂蚁椅（黑色）
  { id: "e26", image: marineImg(26), name: "蚂蚁椅", spec: "320×320×790", material: "进口俄罗斯桦木多层板 + 不锈钢腿", color: "黑色", retail: 698, member: 598, note: "可定做" },
  // 行 29 — 5#衣架
  { id: "e27", image: marineImg(27), name: "5#衣架", spec: "636×400×1500", material: "进口俄罗斯桦木多层板 + 桦木实木腿", color: "原木色", retail: 358, member: 328, note: "可定做" },
  // 行 30 — 木牌 300*300
  { id: "e28", image: marineImg(28), name: "木牌", spec: "300×300", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 198, member: 178, note: "可定做" },
  // 行 31 — 木牌（承接；400*400）
  { id: "e29", image: marineImg(29), name: "木牌", spec: "400×400", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 398, member: 368, note: "可定做" },
  // 行 32 — 木牌（北美黑胡桃木 / 清漆 / 290*265）
  { id: "e30", image: marineImg(30), name: "木牌", spec: "290×265", material: "北美黑胡桃木", color: "清漆", retail: 458, member: 398, note: "可定做" },
  // 行 33 — 木牌（承接；345*180）
  { id: "e31", image: marineImg(31), name: "木牌", spec: "345×180", material: "北美黑胡桃木", color: "清漆", retail: 298, member: 268, note: "可定做" },
  // 行 34 — 圆桌（俄罗斯桦木多层板 + 不锈钢腿 / 清漆）
  { id: "e32", image: marineImg(32), name: "圆桌", spec: "600×600×600", material: "进口俄罗斯桦木多层板 + 不锈钢腿", color: "清漆", retail: 780, member: 690 },
  // 行 35 — 样板（原木）
  { id: "e33", image: marineImg(33), name: "样板（原木）", spec: "300×200", material: "进口俄罗斯桦木多层板", color: "原木色", retail: 49, member: 49 },
  // 行 36 — 样板（胡桃 / 柚木 / 樱桃；各 1 块）
  { id: "e34", image: marineImg(34), name: "样板（多色）", spec: "300×200", material: "进口俄罗斯桦木多层板", color: "胡桃色 / 柚木色 / 樱桃色", retail: 59, member: 59, note: "各 1 块" },
  // 行 37 — 样板（黑色 / 锯齿工艺）
  { id: "e35", image: marineImg(35), name: "样板（黑色 / 锯齿）", spec: "240×320", material: "进口俄罗斯桦木多层板", color: "黑色", retail: 99, member: 89, note: "锯齿工艺" },
  // 行 38 — 8#长方凳
  { id: "e36", image: marineImg(36), name: "8#长方凳", spec: "380×200×450", material: "全桦木腿 + 拼面", color: "清漆", retail: 298, member: 268 },
  // 行 39 — 咖啡托盘
  { id: "e37", image: marineImg(37), name: "咖啡托盘", spec: "250×120", material: "进口俄罗斯桦木多层板", color: "清漆", retail: 158, member: 138, note: "可定做" },
  // 行 40 — 5#长条凳
  { id: "e38", image: marineImg(38), name: "5#长条凳", spec: "1200×280×450", material: "进口俄罗斯桦木多层板 + 北美黑胡桃木拼条", color: "清漆", retail: 1680, member: 1580 },
  // 用户提供的 3 张图：拼色椅子 / 四瓣凳 / 三瓣椅（保留原 498 / 298 / 292 定价与原图占位 slug）
  { id: "u-1", image: "/images/marine-furniture/chair-colorful-498.jpg", name: "拼色椅子", spec: "600×400（座面）", material: "海洋板拼色 + 桦木实木腿", color: "原木 + 拼色", retail: 498, member: 498, note: "2026 摩登展" },
  { id: "u-2", image: "/images/marine-furniture/stool-four-petal-298.jpg", name: "四瓣凳", spec: "约 320×320×450", material: "海洋板 + 桦木实木腿", color: "原木 + 拼色", retail: 298, member: 298, note: "2026 摩登展" },
  { id: "u-3", image: "/images/marine-furniture/chair-three-petal-292.jpg", name: "三瓣椅", spec: "约 350×350×780", material: "海洋板 + 桦木实木腿", color: "原木 + 绿松石拼色", retail: 292, member: 292, note: "2026 摩登展" }
];
MARINE_FURNITURE.filter((item) => Number(item.retail) !== Number(item.member));
async function printCatalog() {
  await document.fonts.ready;
  await Promise.all(Array.from(document.querySelectorAll(".mkl-catalog img")).map((img) => img.decode().catch(() => void 0)));
  window.print();
}
function Page({ number, title, children, className = "", id }) {
  return /* @__PURE__ */ jsxs("section", { className: `mkl-page mkl-page-${number} ${className}`, id, "aria-label": title, children: [
    /* @__PURE__ */ jsxs("header", { className: "mkl-running", children: [
      /* @__PURE__ */ jsx("span", { children: "萌开了家居 / ALUMEN" }),
      /* @__PURE__ */ jsx("span", { children: title })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "mkl-page-body", children }),
    /* @__PURE__ */ jsxs("footer", { className: "mkl-folio", children: [
      /* @__PURE__ */ jsx("span", { children: "mengkaile.top" }),
      /* @__PURE__ */ jsxs("span", { children: [
        "产品与价格画册 · ",
        CATALOG_EDITION
      ] }),
      /* @__PURE__ */ jsx("b", { children: String(number).padStart(2, "0") })
    ] })
  ] });
}
function Heading({ index, title, text }) {
  return /* @__PURE__ */ jsxs("div", { className: "mkl-heading", children: [
    /* @__PURE__ */ jsxs("div", { className: "mkl-eyebrow", children: [
      index,
      " / COLLECTION"
    ] }),
    /* @__PURE__ */ jsx("h2", { children: title }),
    text ? /* @__PURE__ */ jsx("p", { children: text }) : null
  ] });
}
function ProfileTable({ start, end, membership = "standard" }) {
  return /* @__PURE__ */ jsxs("table", { className: "mkl-table mkl-profile-table", children: [
    /* @__PURE__ */ jsx("caption", { children: membership === "standard" ? "标准零售价 · 人民币元 / 米" : `${membership === "vip_plus" ? "VIP+" : "VIP"} · CNY / m` }),
    /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("th", { children: "型号" }),
      /* @__PURE__ */ jsx("th", { children: "喷砂氧化银白" }),
      /* @__PURE__ */ jsx("th", { children: "彩色截面本色" }),
      /* @__PURE__ */ jsx("th", { children: "彩色截面同色" }),
      /* @__PURE__ */ jsx("th", { children: "壁厚 mm" }),
      /* @__PURE__ */ jsx("th", { children: "米重 kg/m" })
    ] }) }),
    /* @__PURE__ */ jsx("tbody", { children: PROFILE_VARIANTS.slice(start, end).map((p) => /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsxs("th", { children: [
        p.name,
        !hasProfilePricingWeight(p.id) ? " *" : ""
      ] }),
      /* @__PURE__ */ jsx("td", { children: money(getProfilePricePerMeter(p.id, "oxidized", membership)) }),
      /* @__PURE__ */ jsx("td", { children: money(getProfilePricePerMeter(p.id, "electrophoretic", membership)) }),
      /* @__PURE__ */ jsx("td", { children: money(getProfilePricePerMeter(p.id, "powder", membership)) }),
      /* @__PURE__ */ jsx("td", { children: p.wallThickness.toFixed(1) }),
      /* @__PURE__ */ jsx("td", { children: PROFILE_PRICING_WEIGHTS[p.id] != null ? (Math.ceil(PROFILE_PRICING_WEIGHTS[p.id] * 100 - 1e-10) / 100).toFixed(2) : "—" })
    ] }, p.id)) })
  ] });
}
const accessoryRows = ["1515", "2020", "3030", "4040"].flatMap((size) => CUSTOMER_ACCESSORY_DEFINITIONS.filter((a) => a.prices[size]).map((a) => ({ a, size, price: a.prices[size] })));
const accessoryName = (a) => a.name.cn.replace(" only", "（不含螺丝）").replace("10号螺丝 · ", "").replace("10号配件 · ", "");
function AccessoryTable({ start, end }) {
  return /* @__PURE__ */ jsxs("table", { className: "mkl-table mkl-consolidated-table", children: [
    /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("th", { children: "配件" }),
      /* @__PURE__ */ jsx("th", { children: "规格" }),
      /* @__PURE__ */ jsx("th", { children: "本色" }),
      /* @__PURE__ */ jsx("th", { children: "彩色" }),
      /* @__PURE__ */ jsx("th", { children: "本色批量" })
    ] }) }),
    /* @__PURE__ */ jsx("tbody", { children: accessoryRows.slice(start, end).map(({ a, size, price }) => /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsxs("th", { children: [
        accessoryName(a),
        a.note && /* @__PURE__ */ jsx("small", { children: a.note })
      ] }),
      /* @__PURE__ */ jsx("td", { children: size }),
      /* @__PURE__ */ jsx("td", { children: money(price.natural) }),
      /* @__PURE__ */ jsx("td", { children: money(price.colored) }),
      /* @__PURE__ */ jsx("td", { children: money(price.naturalBulk) })
    ] }, `${size}-${a.id}`)) })
  ] });
}
function VipAccessoryTable() {
  const middle = Math.ceil(CUSTOMER_ACCESSORY_DEFINITIONS.length / 2);
  return /* @__PURE__ */ jsx("div", { className: "mkl-vip-accessory-pair", children: [CUSTOMER_ACCESSORY_DEFINITIONS.slice(0, middle), CUSTOMER_ACCESSORY_DEFINITIONS.slice(middle)].map((items, index) => /* @__PURE__ */ jsxs("table", { className: "mkl-table mkl-vip-accessories", children: [
    /* @__PURE__ */ jsxs("caption", { children: [
      "彩色配件批量价 · 元 / 件 · 同一明细 ≥",
      ACCESSORY_BULK_THRESHOLD,
      " 件"
    ] }),
    /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("th", { children: "配件" }),
      ["1515", "2020", "3030", "4040"].map((size) => /* @__PURE__ */ jsx("th", { children: size }, size))
    ] }) }),
    /* @__PURE__ */ jsx("tbody", { children: items.map((a) => /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("th", { children: accessoryName(a) }),
      ["1515", "2020", "3030", "4040"].map((size) => /* @__PURE__ */ jsx("td", { children: a.prices[size] ? money(a.prices[size].coloredBulk) : "—" }, size))
    ] }, a.id)) })
  ] }, index)) });
}
const MARINE_CARD_COUNTS = [20, 21];
function splitByCounts(arr, counts) {
  const out = [];
  let p = 0;
  for (const c of counts) {
    out.push(arr.slice(p, p + c));
    p += c;
  }
  if (p < arr.length) out.push(arr.slice(p));
  return out;
}
splitByCounts(MARINE_FURNITURE, MARINE_CARD_COUNTS);
function MemberProfileSummary({ language, membership }) {
  return /* @__PURE__ */ jsxs("div", { className: "mkl-callout mkl-vip-common-profiles", children: [
    /* @__PURE__ */ jsx("h3", { children: "铝型材专属价格" }),
    /* @__PURE__ */ jsx("p", { children: language === "cn" ? "价格根据铝价调整，税运另计。" : language === "en" ? "Prices adjust with aluminum prices. Tax and shipping are extra." : "価格はアルミ相場に応じて調整されます。税・送料別。" }),
    /* @__PURE__ */ jsxs("table", { className: "mkl-table", children: [
      /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
        /* @__PURE__ */ jsx("th", { children: "型号" }),
        /* @__PURE__ */ jsx("th", { children: "喷砂氧化银白" }),
        /* @__PURE__ */ jsx("th", { children: "彩色截面本色" }),
        /* @__PURE__ */ jsx("th", { children: "彩色截面同色" })
      ] }) }),
      /* @__PURE__ */ jsx("tbody", { children: ["1515", "2020", "2040", "3030", "4040", "6630R"].map((model) => /* @__PURE__ */ jsxs("tr", { children: [
        /* @__PURE__ */ jsx("th", { children: model }),
        ["oxidized", "electrophoretic", "powder"].map((finish) => /* @__PURE__ */ jsx("td", { children: money(getProfilePricePerMeter(model, finish, membership)) }, finish))
      ] }, model)) })
    ] }),
    /* @__PURE__ */ jsx("p", { children: language === "cn" ? "人民币元 / 米 · 完整型材报价见前页。" : language === "en" ? "CNY / m · Full profile prices on the preceding page." : "人民元 / m・全形材の価格は前ページへ。" })
  ] });
}
function ProfilePricePage({ language, membership = "standard", user }) {
  const member = membership !== "standard";
  const tier = membership === "vip_plus" ? "VIP+" : "VIP";
  return /* @__PURE__ */ jsxs(Page, { number: member ? 19 : 4, title: member ? `${tier} · ${catalogText("铝型材规格与价格", language)}` : "铝型材规格与价格", id: member ? "catalog-member-profiles" : "catalog-profiles", className: "mkl-profile-price-page", children: [
    /* @__PURE__ */ jsx(Heading, { index: "02", title: member ? `${tier} · ${catalogText("铝型材专属价格", language)}` : "从一根线条开始。", text: member ? `${catalogText("账号手机号：", language)}${(user == null ? void 0 : user.phone) || "—"} · ${language === "cn" ? "对应第 04 页标准价，以下为您的专属材料米价，税运另计。" : language === "en" ? "Compare with page 04 retail prices. Member material rates; tax and shipping extra." : "04ページの標準価格と比較。会員専用材料単価・税、送料別。"}` : "按长度定制，用于收纳、家具框架、展示与空间构造。以下为材料米价，税运另计。" }),
    /* @__PURE__ */ jsx(ProfilePriceLegend, { language }),
    /* @__PURE__ */ jsx(ProfileTable, { start: 0, end: PROFILE_VARIANTS.length, membership }),
    /* @__PURE__ */ jsx("p", { className: "mkl-note", children: language === "cn" ? "价格根据铝价调整。计价米重不含包装，运费另按包装重量计算。" : language === "en" ? "Prices adjust with aluminum prices. Pricing weights exclude packaging; shipping uses packaged weights." : "価格はアルミ価格に応じて調整されます。計価重量は梱包を含まず、送料は梱包後重量で算出。" }),
    /* @__PURE__ */ jsx("p", { className: "mkl-note", children: language === "cn" ? "截面本色 = 切口露出银白铝色；截面同色 = 切口也着色。可选颜色、工艺及长度上限见第 05 页。" : language === "en" ? "Natural ends expose silver aluminum; colored ends match the surface. See page 05 for available colors, processes and lengths." : "素地断面はアルミ銀白色、同色断面は表面と同じ色。選択可能な色・処理・最大長は05ページへ。" }),
    /* @__PURE__ */ jsx("p", { className: "mkl-note", children: language === "cn" ? "N1 / N2 / N3 / N4 表示一至四面封边；N2 对边为相对两面封边。" : language === "en" ? "N1 / N2 / N3 / N4 indicate one to four sealed faces; N2 opposite has two opposite sealed faces." : "N1 / N2 / N3 / N4 は1〜4面の閉鎖を示します。N2対向は向かい合う2面の閉鎖。" })
  ] });
}
function CatalogPages({ user, language = "cn", profilePricing = getProfileMaterialPricing(), surfaceColors = surfaceColorSeeds } = {}) {
  const membership = normalizeMembershipLevel(user == null ? void 0 : user.membershipLevel);
  const vipPlus = !!user && membership === "vip_plus";
  const member = !!user && (membership === "vip" || vipPlus);
  return localizeCatalog(/* @__PURE__ */ jsxs("div", { className: "mkl-pages", lang: catalogLocale[language], children: [
    /* @__PURE__ */ jsxs("section", { className: "mkl-page mkl-original-cover", id: "catalog-cover", "aria-label": "萌开了家居", children: [
      /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/cover-background.png", alt: "", className: "mkl-cover-background" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-cover-copy", children: [
        /* @__PURE__ */ jsx("b", { className: "mkl-cover-brand", children: "ALUMEN" }),
        /* @__PURE__ */ jsx("h1", { children: "萌开了家居" }),
        /* @__PURE__ */ jsx("span", { className: "mkl-cover-rule" }),
        /* @__PURE__ */ jsx("p", { className: "mkl-cover-tagline", children: "探索金属的色彩美学" }),
        /* @__PURE__ */ jsx("p", { className: "mkl-cover-expertise", children: "20多年经验 · 铝合金表面处理专家 · 为设计赋予色彩" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 2, title: "关于我们", children: [
      /* @__PURE__ */ jsx(Heading, { index: "00", title: "从铝材，到家居成品。", text: "铝合金全制程制造与家居应用" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-company-intro", children: [
        /* @__PURE__ */ jsx("p", { children: "拥有20多年经验，生产基地位于山东临沂，拥有 30,000 多平方米生产车间。公司以艺术品装裱用实木线条、铝合金线条为基础，延伸至极简铝合金家居的成品与半成品制造。" }),
        /* @__PURE__ */ jsx("p", { children: "从熔铸、挤压到表面处理与精密加工，将材料、色彩和成品制造衔接在一起，为不同的设计需求提供铝应用方案。" })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-company-grid", children: [
        /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/factory.jpg", alt: "公司画册中的数控加工设备" }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("h3", { children: "材料与成形" }),
          /* @__PURE__ */ jsx("p", { children: "熔铸、挤压，形成不同用途的铝合金线条与型材。" }),
          /* @__PURE__ */ jsx("h3", { children: "表面与色彩" }),
          /* @__PURE__ */ jsx("p", { children: "阳极氧化、电泳、喷涂、木纹转印、水性烤漆，以及喷砂、拉丝与抛光。" }),
          /* @__PURE__ */ jsx("h3", { children: "加工与成品" }),
          /* @__PURE__ */ jsx("p", { children: "CNC 加工、钻孔、铣槽与攻牙，连接家居成品及半成品制造。" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-contents", children: [
        /* @__PURE__ */ jsx("h3", { children: "画册导览" }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("span", { children: "工艺与色彩" }),
          /* @__PURE__ */ jsx("b", { children: "03 / 05" })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("span", { children: "铝型材规格与价格" }),
          /* @__PURE__ */ jsx("b", { children: "04" })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("span", { children: "板材与铝框门" }),
          /* @__PURE__ */ jsx("b", { children: "06—07" })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("span", { children: "连接配件与阶梯价格" }),
          /* @__PURE__ */ jsx("b", { children: "08" })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("span", { children: "家居应用与选购联系" }),
          /* @__PURE__ */ jsx("b", { children: "09—18" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 3, title: "工艺与色彩", id: "catalog-colors", children: [
      /* @__PURE__ */ jsx(Heading, { index: "01", title: "金属的线条，生活的色彩。", text: "从画册中的阳极氧化与水性喷漆工艺，到可以按尺寸选购的型材和板材，让材质与空间一起表达。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-original-crafts", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/anodizing.jpg", alt: "原画册阳极氧化彩色型材" }),
          /* @__PURE__ */ jsxs("figcaption", { children: [
            /* @__PURE__ */ jsx("h3", { children: language === "cn" ? "喷砂阳极氧化" : language === "en" ? "Sandblasted anodizing" : "サンドブラストアルマイト" }),
            /* @__PURE__ */ jsx("p", { children: "保留金属质感，为型材与家居细节赋予色彩。" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/painting.jpg", alt: "原画册水性喷漆工艺" }),
          /* @__PURE__ */ jsxs("figcaption", { children: [
            /* @__PURE__ */ jsx("h3", { children: language === "cn" ? "喷砂高定水性漆" : language === "en" ? "Sandblasted custom water-based paint" : "サンドブラスト特注水性塗装" }),
            /* @__PURE__ */ jsx("p", { children: language === "cn" ? "色彩与细腻纹理兼顾。颜色、截面与工艺选项见第 05 页。" : language === "en" ? "Color with a fine surface texture. See page 05 for colors, cut ends and processes." : "色彩と細かな質感を両立。色・断面・処理の選択肢は05ページへ。" })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-palette-panel", children: [
        /* @__PURE__ */ jsx("h3", { className: "mkl-section-label", children: language === "cn" ? "铝板实拍色卡" : language === "en" ? "Aluminum plate swatches" : "アルミ板実物色見本" }),
        /* @__PURE__ */ jsxs("figure", { className: "mkl-color-overview", children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/anodizing-matte-swatches.jpg", alt: "阳极氧化铝板实拍色卡" }),
          /* @__PURE__ */ jsx("figcaption", { children: language === "cn" ? "阳极氧化 · 哑光" : language === "en" ? "Anodizing · matte" : "アルマイト・マット" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { className: "mkl-color-overview", children: [
          /* @__PURE__ */ jsx("img", { src: "/images/profile-color-overview.jpg", alt: "高定水性漆铝板实拍色卡" }),
          /* @__PURE__ */ jsx("figcaption", { children: language === "cn" ? "高定水性漆" : language === "en" ? "Custom water-based paint" : "特注水性塗装" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx(ProfilePricePage, { language }),
    /* @__PURE__ */ jsxs(Page, { number: 5, title: language === "cn" ? "颜色、工艺与截面选择" : language === "en" ? "Color, process and cut-end guide" : "色・表面処理・断面ガイド", id: "catalog-color-guide", children: [
      /* @__PURE__ */ jsx(CatalogSurfaceGuide, { language, colors: surfaceColors }),
      /* @__PURE__ */ jsxs("table", { className: "mkl-table mkl-machining-prices", children: [
        /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
          /* @__PURE__ */ jsx("th", { children: language === "cn" ? "加工项目" : language === "en" ? "Machining" : "加工項目" }),
          /* @__PURE__ */ jsx("th", { children: language === "cn" ? "单价" : language === "en" ? "Unit price" : "単価" })
        ] }) }),
        /* @__PURE__ */ jsx("tbody", { children: [
          ["普通通孔", "Through hole", "貫通穴", PROFILE_MACHINING_RATES.through_hole_count],
          ["沉头孔", "Countersunk hole", "皿穴", PROFILE_MACHINING_RATES.countersunk_count],
          ["螺纹孔", "Threaded hole", "ねじ穴", PROFILE_MACHINING_RATES.threaded_hole_count],
          ["端面攻丝", "End tapping", "端面タップ", PROFILE_MACHINING_RATES.end_tapping]
        ].map(([cn, en, jp, rate]) => /* @__PURE__ */ jsxs("tr", { children: [
          /* @__PURE__ */ jsx("th", { children: language === "cn" ? cn : language === "en" ? en : jp }),
          /* @__PURE__ */ jsxs("td", { children: [
            money(Number(rate)),
            " / ",
            language === "cn" ? "孔" : language === "en" ? "hole" : "穴"
          ] })
        ] }, cn)) })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 6, title: "铝板、铝合金洞洞板与铝框门", id: "catalog-boards", children: [
      /* @__PURE__ */ jsx(Heading, { index: "03", title: "一面墙，也可以有自己的秩序。", text: "铝合金洞洞板用于收纳与展示；铝板适合桌面、层板及定制构件。按尺寸与厚度计价。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-color-plate-showcase", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/color-plates-gloss.jpg", alt: "彩色铝板 · 阳极氧化亮光" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色铝板 · 阳极氧化亮光" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/color-plates-matte.jpg", alt: "彩色铝板 · 阳极氧化哑光" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色铝板 · 阳极氧化哑光" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-two-products", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: productImage("p1"), alt: "铝合金洞洞板" }),
          /* @__PURE__ */ jsx("figcaption", { children: "铝合金洞洞板" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: productImage("p5"), alt: "铝板" }),
          /* @__PURE__ */ jsx("figcaption", { children: "铝板" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: productImage("p3"), alt: "铝框门" }),
          /* @__PURE__ */ jsx("figcaption", { children: "铝框门" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("table", { className: "mkl-table", children: [
        /* @__PURE__ */ jsx("caption", { children: "标准零售价 · 人民币元 / ㎡" }),
        /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
          /* @__PURE__ */ jsx("th", { children: "厚度" }),
          /* @__PURE__ */ jsx("th", { children: "铝合金洞洞板" }),
          /* @__PURE__ */ jsx("th", { children: "铝板" })
        ] }) }),
        /* @__PURE__ */ jsx("tbody", { children: [2, 5].map((t) => /* @__PURE__ */ jsxs("tr", { children: [
          /* @__PURE__ */ jsxs("th", { children: [
            t,
            "mm"
          ] }),
          /* @__PURE__ */ jsx("td", { children: money(PEGBOARD_PRICE_PER_SQM[t]) }),
          /* @__PURE__ */ jsx("td", { children: money(ALUMINUM_PLATE_PRICE_PER_SQM[t]) })
        ] }, t)) })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-callout", children: [
        /* @__PURE__ */ jsxs("h3", { children: [
          "按块计费，最低 ",
          MIN_BOARD_CHARGE_AREA_SQM,
          "㎡"
        ] }),
        /* @__PURE__ */ jsxs("p", { children: [
          "每块金额 = max（宽 × 高 ÷ 1,000,000，",
          MIN_BOARD_CHARGE_AREA_SQM,
          "）× 平方米单价。尺寸单位为 mm，单块金额保留一位小数，再乘数量。"
        ] }),
        /* @__PURE__ */ jsxs("p", { children: [
          "例：2mm 铝板 500 × 300mm，按 0.2㎡计，标准零售价为 ",
          money(ALUMINUM_PLATE_PRICE_PER_SQM[2] * MIN_BOARD_CHARGE_AREA_SQM),
          " / 块。"
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "mkl-note", children: "常规规格为 2mm、5mm。铝合金洞洞板最长边 ≤2400mm、最短边 ≤1200mm；具体尺寸范围以对应产品页面为准。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-door-description", children: [
        "      ",
        /* @__PURE__ */ jsxs("div", { className: "mkl-callout", children: [
          /* @__PURE__ */ jsx("h3", { children: "铝框门 / 2mm 门板 · 18mm 门框" }),
          /* @__PURE__ */ jsxs("p", { children: [
            "标准价 ",
            money(ALUMINUM_PLATE_PRICE_PER_SQM[2]),
            " / ㎡；每扇最低 ",
            MIN_BOARD_CHARGE_AREA_SQM,
            "㎡。另加铰链 ",
            money(DOOR_HINGE_UNIT_PRICE),
            " / 个。"
          ] }),
          /* @__PURE__ */ jsx("p", { children: "门高 ≤1500 / ≤2000 / ≤2500 / ≤3000mm，分别配置 2 / 3 / 4 / 5 个铰链。最大单扇 1500 × 3000mm，默认 200mm 居中拉手。" })
        ] }),
        /* @__PURE__ */ jsxs("p", { className: "mkl-note", children: [
          "计价示例：标准价 500 × 2000mm 铝框门，面积 1㎡ + 3 个铰链，共 ",
          money(ALUMINUM_PLATE_PRICE_PER_SQM[2] + 3 * DOOR_HINGE_UNIT_PRICE),
          " / 扇。"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 7, title: "BBB 海洋板", children: [
      /* @__PURE__ */ jsx(Heading, { index: "03", title: "木的温度，铝的轮廓。", text: "俄罗斯全进口 BBB 海洋板，为框架补上温润的面。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-two-products", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: productImage("p6"), alt: "彩色高定水性漆海洋板" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色高定水性漆海洋板" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/marine-board-real.jpg", alt: "海洋板与铝型材框架搭配实拍" }),
          /* @__PURE__ */ jsx("figcaption", { children: "海洋板应用实拍" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/birch-marine-board.jpg", alt: "俄罗斯进口桦木海洋板" }),
          /* @__PURE__ */ jsx("figcaption", { children: "俄罗斯进口 B/BB 桦木海洋板" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("table", { className: "mkl-table", children: [
        /* @__PURE__ */ jsx("caption", { children: "海洋板原色 · 人民币元 / ㎡" }),
        /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
          /* @__PURE__ */ jsx("th", { children: "规格" }),
          /* @__PURE__ */ jsx("th", { children: "12mm" }),
          /* @__PURE__ */ jsx("th", { children: "18mm" })
        ] }) }),
        /* @__PURE__ */ jsxs("tbody", { children: [
          /* @__PURE__ */ jsxs("tr", { children: [
            /* @__PURE__ */ jsx("th", { children: "BBB 素板" }),
            /* @__PURE__ */ jsx("td", { children: money(MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_plain[12]) }),
            /* @__PURE__ */ jsx("td", { children: money(MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_plain[18]) })
          ] }),
          /* @__PURE__ */ jsxs("tr", { children: [
            /* @__PURE__ */ jsx("th", { children: "BBB 两面 UV 清漆 + 覆膜" }),
            /* @__PURE__ */ jsx("td", { children: money(MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[12]) }),
            /* @__PURE__ */ jsx("td", { children: money(MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[18]) })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("p", { className: "mkl-note", children: [
        "彩色海洋板在所选板材单价上加 ",
        money(MARINE_BOARD_COLORED_SURCHARGE_PER_SQM),
        " / ㎡。每块最低计费 ",
        MIN_BOARD_CHARGE_AREA_SQM,
        "㎡；最大尺寸 2440 × 1220mm。网站当前提供 12mm、18mm。"
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 8, title: "配件 / 全规格价格", id: "catalog-accessories", className: "mkl-all-accessories", children: [
      /* @__PURE__ */ jsx(Heading, { index: "05", title: "连接，一页选齐。", text: "1515 / 2020 / 3030 / 4040 适配规格 · 人民币元 / 件。本色批量价适用于同一配件明细达到 20 件，不同明细不合并计算。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-accessory-layout", children: [
        /* @__PURE__ */ jsxs("figure", { className: "mkl-accessory-reference", children: [
          /* @__PURE__ */ jsx("img", { src: ACCESSORY_IMAGE, alt: "1至10号铝型材连接配件编号识别图" }),
          /* @__PURE__ */ jsx("figcaption", { children: "1–10号配件识别图" })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "mkl-accessory-pair", children: [
          /* @__PURE__ */ jsx(AccessoryTable, { start: 0, end: Math.ceil(accessoryRows.length / 3) }),
          /* @__PURE__ */ jsx(AccessoryTable, { start: Math.ceil(accessoryRows.length / 3), end: Math.ceil(accessoryRows.length * 2 / 3) }),
          /* @__PURE__ */ jsx(AccessoryTable, { start: Math.ceil(accessoryRows.length * 2 / 3), end: accessoryRows.length })
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "mkl-note", children: "1号含配套螺丝，5号含顶丝，2号不含螺丝；其余配件与螺丝按明细选购。请核对配件与型材的适配规格。" })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 9, title: "家居与应用", id: "catalog-home", children: [
      /* @__PURE__ */ jsx(Heading, { index: "05", title: "把想法，装进日常。", text: "从工作室的一面收纳墙，到家中的柜体和展架。产品组合随尺寸、板材、颜色与配件变化。" }),
      /* @__PURE__ */ jsx("img", { className: "mkl-lifestyle", src: "/images/catalog-editorial/pegboard.jpg", alt: "原画册中的洞洞板收纳应用" }),
      /* @__PURE__ */ jsx("div", { className: "mkl-home-products", children: ["p7", "p8", "p9", "p4"].map((id) => {
        const p = INITIAL_PRODUCTS.find((p2) => p2.id === id);
        return /* @__PURE__ */ jsxs("article", { children: [
          /* @__PURE__ */ jsx("img", { src: p.imageUrl, alt: p.name.cn }),
          /* @__PURE__ */ jsx("h3", { children: p.name.cn }),
          /* @__PURE__ */ jsx("p", { children: id === "p4" ? "尺寸与工艺确认后报价" : "按尺寸与材料配置报价" }),
          /* @__PURE__ */ jsx("a", { href: shop(id), children: "查看产品 ↗" })
        ] }, id);
      }) }),
      /* @__PURE__ */ jsx("p", { className: "mkl-note", children: "家居照片为应用参考，不对应固定套装价。定制柜体、展架与相框请通过网站或微信确认完整配置后报价。" })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 10, title: "彩色配件 / Color Profiles", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "06", title: "彩色配件 · 一组识别。", text: "多款彩色型材端盖、角件与连接件按 1515 / 2020 / 3030 / 4040 规格配套。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-accessories-gallery", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/color-aluminum-01.jpg", alt: "彩色配件全家福 · 总览" }),
          /* @__PURE__ */ jsx("figcaption", { children: "全家福 / 端盖 · 法兰 · 角件 · 盖板" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/color-aluminum-02.jpg", alt: "彩色端盖和螺丝 · 多色一字铺" }),
          /* @__PURE__ */ jsx("figcaption", { children: "端盖和螺丝 / 9 色可定制" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/color-aluminum-03.jpg", alt: "L 形角件 · 多色一字铺" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色1号和5号角码" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/color-aluminum-04.jpg", alt: "T 形角件 · 多色一字铺" }),
          /* @__PURE__ */ jsx("figcaption", { children: "L型和T型，彩色7号角码" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/color-aluminum-05.jpg", alt: "方盒连接件 · 含螺栓" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色9号三通 / 含配套螺栓" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/color-aluminum-06.jpg", alt: "装饰边框 · 三色" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色2号挤压角码" })
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "mkl-note", children: "颜色以实际色样为准；本批次外另色需 50 件起订。详细规格与适配型材请见配件页或微信确认。" })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 11, title: "User Stories", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "User Stories", title: "真实生活，各有秩序。", text: "洞洞板应用实景 / 从工作室到家中的一角。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-story-images", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-08-05.jpg", alt: "工作空间，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "工作空间" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-08-02.jpg", alt: "咖啡角，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "咖啡角" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-08-03.jpg", alt: "彩色洞洞板，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "彩色洞洞板" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 12, title: "洞洞板配件 / Pegboard", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "07", title: "洞洞板配件 · 让墙面也长出秩序。", text: "挂钩 · 角件 · 面板盖，配宜家孔通用孔距，10种彩色按房间分区搭配。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-accessories-gallery-5", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/pegboard-01.jpg", alt: "彩色圆头挂钩 · 多色一字铺" }),
          /* @__PURE__ */ jsxs("figcaption", { children: [
            "彩色铝合金洞洞板挂杆",
            /* @__PURE__ */ jsx("br", {}),
            "含配件 1个12元，100个800元"
          ] })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/pegboard-02.jpg", alt: "长方形面板螺丝堵盖 · 多色" }),
          /* @__PURE__ */ jsx("figcaption", { children: "高颜值，高强度，易安装" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/pegboard-06.jpg", alt: "挂杆配件和垫片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "专利自锁配件，后装超高强度" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/pegboard-04.jpg", alt: "粗挂钩 · 彩色一字排" }),
          /* @__PURE__ */ jsx("figcaption", { children: "短挂钩 2.5元" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/pegboard-05.jpg", alt: "单钩细节 · 哑光白" }),
          /* @__PURE__ */ jsx("figcaption", { children: "木板 25元 可定制长度" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/accessories/pegboard-03.jpg", alt: "L 与 T 形角件 · 多色一字铺" }),
          /* @__PURE__ */ jsx("figcaption", { children: "长挂钩 5元" })
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "mkl-note", children: "挂钩与角件按宜家孔通用孔距；颜色以实际色样为准。本批次外另色需 50 件起订。" })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 13, title: "极简铝框 & 实木框", className: "mkl-story-page mkl-frame-story", children: [
      /* @__PURE__ */ jsx(Heading, { index: "极简铝框 & 实木框", title: "让作品，有自己的边界。", text: "金属的利落与木材的温度，为照片、绘画与生活收藏留出位置。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-story-images", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-09-03.jpg", alt: "极简画框组合，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "极简画框组合" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-09-01.jpg", alt: "边角与材质细节，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "边角与材质细节" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-frame-price", children: [
        /* @__PURE__ */ jsx("b", { children: "相框定价 · ¥50 / 米" }),
        /* @__PURE__ */ jsx("span", { children: "按周长计价：价格 = 2 ×（宽 + 高）÷ 1000 × ¥50，宽高单位为 mm。" }),
        /* @__PURE__ */ jsx("span", { children: "例如 500 × 700mm：周长 2.4 米，价格 ¥120。" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 14, title: "Gallery View", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "Gallery View", title: "把喜欢，认真装裱。", text: "艺术空间陈列 / 从单幅作品到一整面收藏。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-story-images", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-10-07.jpg", alt: "金属框，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "金属框" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-10-08.jpg", alt: "铝合金包覆木皮框，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "铝合金包覆木皮框" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-10-09.jpg", alt: "实木框样，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "实木框样" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 15, title: "Custom Details", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "Custom Details", title: "细节，回应你的想法。", text: "定制案例细节 / 从结构到色彩，让设计落在实处。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-story-images", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-12-07.jpg", alt: "每根单独包装，无铝屑，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "每根单独包装，无铝屑" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/paint-sample.jpg", alt: "高定水性漆样段" }),
          /* @__PURE__ */ jsx("figcaption", { children: "高定水性漆样段" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/anodizing-sample.jpg", alt: "阳极氧化样段" }),
          /* @__PURE__ */ jsx("figcaption", { children: "阳极氧化样段" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-12-09.jpg", alt: "打孔精准无毛刺，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "打孔精准无毛刺" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 16, title: "Luxury Living", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "Luxury Living", title: "让定制，融入日常。", text: "全屋定制案例 / 收纳、展示与家务空间，按生活的尺度安排。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-story-images", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-14-06.jpg", alt: "移动收纳，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "移动收纳" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-14-07.jpg", alt: "开放展示架，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "开放展示架" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-14-08.jpg", alt: "家务空间柜体，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "家务空间柜体" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 17, title: "他们都选择了我们", className: "mkl-story-page", children: [
      /* @__PURE__ */ jsx(Heading, { index: "他们都选择了我们", title: "不同的空间，同样的用心。", text: "从商业空间到家居品牌，与设计师一起探索材料的更多可能。" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-story-images", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-17-02.jpg", alt: "商业空间，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "商业空间" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-17-03.jpg", alt: "家居品牌，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "家居品牌" })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/story-17-04.jpg", alt: "设计师合作，原画册案例图片" }),
          /* @__PURE__ */ jsx("figcaption", { children: "设计师合作" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs(Page, { number: 18, title: "选购与联系", id: "catalog-contact", children: [
      /* @__PURE__ */ jsx(Heading, { index: "06", title: "下一步，让它成为你的家。", text: "在网站选好材料与尺寸，确认报价与图纸，再安排制作。" }),
      /* @__PURE__ */ jsxs("ol", { className: "mkl-order-steps", children: [
        /* @__PURE__ */ jsxs("li", { children: [
          /* @__PURE__ */ jsx("b", { children: "选择材料与颜色" }),
          /* @__PURE__ */ jsx("p", { children: "核对型号、厚度、表面颜色与截面处理。" })
        ] }),
        /* @__PURE__ */ jsxs("li", { children: [
          /* @__PURE__ */ jsx("b", { children: "填写尺寸与加工" }),
          /* @__PURE__ */ jsx("p", { children: "尺寸统一使用 mm；注明孔位、攻丝、斜切和数量。" })
        ] }),
        /* @__PURE__ */ jsxs("li", { children: [
          /* @__PURE__ */ jsx("b", { children: "核对订单与图纸" }),
          /* @__PURE__ */ jsx("p", { children: "在网站查看完整报价，确认图纸后下单生产。" })
        ] })
      ] }),
      /* @__PURE__ */ jsx("div", { className: "mkl-contact", children: /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("div", { className: "mkl-eyebrow", children: "MENGKAILE HOME" }),
        /* @__PURE__ */ jsx("h2", { children: "萌开了家居" }),
        /* @__PURE__ */ jsx("p", { children: "官方网站" }),
        /* @__PURE__ */ jsx("a", { href: "https://mengkaile.top", children: "mengkaile.top" }),
        /* @__PURE__ */ jsx("p", { children: "微信 / 19821200413" })
      ] }) }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-contact-channels", children: [
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/wechat-qr.jpg", alt: "萌开了微信联系二维码" }),
          /* @__PURE__ */ jsxs("figcaption", { children: [
            /* @__PURE__ */ jsx("b", { children: "微信咨询" }),
            /* @__PURE__ */ jsx("span", { children: "扫码确认方案与图纸" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/taobao-qr.jpg", alt: "萌开了淘宝店二维码" }),
          /* @__PURE__ */ jsxs("figcaption", { children: [
            /* @__PURE__ */ jsx("b", { children: "淘宝店" }),
            /* @__PURE__ */ jsx("span", { children: "使用淘宝扫一扫" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("figure", { children: [
          /* @__PURE__ */ jsx("img", { src: "/images/catalog-editorial/xiaohongshu-qr.jpg", alt: "萌开了家居小红书二维码" }),
          /* @__PURE__ */ jsxs("figcaption", { children: [
            /* @__PURE__ */ jsx("b", { children: "小红书" }),
            /* @__PURE__ */ jsx("span", { children: "发现更多家居灵感" })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-price-notes", children: [
        /* @__PURE__ */ jsx("h3", { children: "价格阅读说明" }),
        /* @__PURE__ */ jsx("p", { children: "本画册以人民币标价，按材料的米、平方米或件计价。除明确标注的配件批量价外，均为标准零售价。运输费用按实际订单计算。" }),
        /* @__PURE__ */ jsxs("p", { children: [
          "画册版本 ",
          CATALOG_EDITION,
          "。下载的 HTML、PDF 与 Excel 为当时价格快照；下单前请在网站确认当前价格、账户资格、可选规格和库存。"
        ] }),
        /* @__PURE__ */ jsx("p", { children: "品牌与应用图片参考《萌开了家居画册2026》。定制项目以双方确认的尺寸、工艺、图纸和最终订单为准。" })
      ] })
    ] }),
    member && /* @__PURE__ */ jsx(ProfilePricePage, { language, membership, user }),
    member && !vipPlus && /* @__PURE__ */ jsxs(Page, { number: 20, title: "VIP · 铝型材专属价格摘要", id: "catalog-vip-summary", children: [
      /* @__PURE__ */ jsx(Heading, { index: "08", title: "VIP · 铝型材专属价格", text: "人民币元 / 米 · 常用型号价格摘要" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-vip-account", children: [
        /* @__PURE__ */ jsx("span", { children: "本页专属于 VIP 用户" }),
        /* @__PURE__ */ jsxs("h3", { children: [
          "账号手机号：",
          user.phone || "—"
        ] })
      ] }),
      /* @__PURE__ */ jsx(MemberProfileSummary, { language, membership: "vip" })
    ] }),
    vipPlus && /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsxs(Page, { number: 20, title: "VIP+ 专属权益", id: "catalog-vip-plus", children: [
      /* @__PURE__ */ jsx(Heading, { index: "08", title: "为你专属，更多选择。", text: "VIP+ 用户专属权益 · 本页仅向已登录的 VIP+ 账户提供" }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-vip-account", children: [
        /* @__PURE__ */ jsx("span", { children: "本页专属于 VIP+ 用户" }),
        /* @__PURE__ */ jsxs("h3", { children: [
          "账号手机号：",
          user.phone || "—"
        ] }),
        /* @__PURE__ */ jsx("p", { children: "此为该账号的专属权益页，随画册浏览、下载及打印一同附在最后。" })
      ] }),
      /* @__PURE__ */ jsxs("table", { className: "mkl-table mkl-compact", children: [
        /* @__PURE__ */ jsx("caption", { children: "VIP+ 专享规格与价格 · 人民币元 / ㎡" }),
        /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
          /* @__PURE__ */ jsx("th", { children: "厚度" }),
          [1, 2, 3, 4, 5].map((t) => /* @__PURE__ */ jsxs("th", { children: [
            t,
            "mm"
          ] }, t))
        ] }) }),
        /* @__PURE__ */ jsxs("tbody", { children: [
          /* @__PURE__ */ jsxs("tr", { children: [
            /* @__PURE__ */ jsx("th", { children: "铝合金洞洞板" }),
            [1, 2, 3, 4, 5].map((t) => /* @__PURE__ */ jsx("td", { children: money(VIP_PLUS_PEGBOARD_PRICE_PER_SQM[t]) }, t))
          ] }),
          /* @__PURE__ */ jsxs("tr", { children: [
            /* @__PURE__ */ jsx("th", { children: "铝板" }),
            [1, 2, 3, 4, 5].map((t) => /* @__PURE__ */ jsx("td", { children: money(VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM[t]) }, t))
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-callout", children: [
        /* @__PURE__ */ jsx("h3", { children: "铝框门专属价格" }),
        /* @__PURE__ */ jsxs("p", { children: [
          "2mm 门板 · 18mm 门框：",
          money(VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM[2]),
          " / ㎡，每扇最低计费 ",
          MIN_BOARD_CHARGE_AREA_SQM,
          "㎡，另加铰链 ",
          money(DOOR_HINGE_UNIT_PRICE),
          " / 个。"
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "mkl-vip-right", children: [
        /* @__PURE__ */ jsx(VipAccessoryTable, {}),
        /* @__PURE__ */ jsx(MemberProfileSummary, { language, membership: "vip_plus" })
      ] }),
      /* @__PURE__ */ jsxs("p", { className: "mkl-note", children: [
        "板材按块计费，每块最低 ",
        MIN_BOARD_CHARGE_AREA_SQM,
        "㎡。上述权益仅适用于本页所列 VIP+ 账号，下单时以该账号当前资格及网站报价为准。"
      ] })
    ] }) })
  ] }), language);
}
function PrintableCatalog({ user, language = "cn" } = {}) {
  const profilePricing = useProfileMaterialPricing();
  const { catalog: surfaceCatalog } = useColorProcessCatalog();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [printing, setPrinting] = useState(false);
  return localizeCatalog(/* @__PURE__ */ jsxs("main", { className: "mkl-catalog", lang: catalogLocale[language], children: [
    /* @__PURE__ */ jsxs("div", { className: "mkl-toolbar", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("a", { href: "https://mengkaile.top", children: "萌开了家居" }),
        /* @__PURE__ */ jsxs("span", { children: [
          "产品与价格画册 · ",
          CATALOG_EDITION
        ] })
      ] }),
      /* @__PURE__ */ jsx("button", { type: "button", "data-catalog-print": true, disabled: printing, onClick: async () => {
        setPrinting(true);
        try {
          await printCatalog();
        } finally {
          setPrinting(false);
        }
      }, children: printing ? "正在准备图片…" : "打印 / 保存 PDF" })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "mkl-print-help", children: [
      "打印时选择 A4 横向、缩放 100%，关闭浏览器页眉页脚。目标打印机选择「另存为 PDF」。",
      /* @__PURE__ */ jsx("button", { type: "button", "data-catalog-download": true, disabled: downloading, onClick: async () => {
        setDownloading(true);
        setDownloadError("");
        try {
          await downloadCatalogHtml(catalogCss, language);
        } catch {
          setDownloadError("下载失败，请检查网络后重试。");
        } finally {
          setDownloading(false);
        }
      }, children: downloading ? "正在准备下载…" : "下载离线 HTML" }),
      downloadError && /* @__PURE__ */ jsx("span", { role: "alert", children: downloadError })
    ] }),
    /* @__PURE__ */ jsx(CatalogPages, { user, language, profilePricing, surfaceColors: surfaceCatalog.enabled ? surfaceCatalog.colors : surfaceColorSeeds })
  ] }), language);
}
const COLOR_OPTION = () => ({
  id: "color",
  label: { cn: "颜色", en: "Color", jp: "色" },
  values: [
    { id: "natural", label: { cn: "银白（阳极氧化）", en: "Silver white (anodized)", jp: "シルバーホワイト（アルマイト）" } },
    { id: "colored", label: { cn: "彩色（喷涂）", en: "Colored (powder coated)", jp: "カラー（粉体塗装）" } }
  ]
});
const PEGBOARD_ITEMS = [
  {
    id: "sf-pb-rod",
    sectionId: "pegboard-accessories",
    name: { cn: "彩色铝合金洞洞板挂杆", en: "Colored aluminum pegboard rod", jp: "カラーアルミペグボード用ロッド" },
    summary: {
      cn: "宜家孔免打孔挂杆，含安装配件，适配 1–5mm 板厚。",
      en: "IKEA-hole rod, no drilling, fittings included, fits 1–5 mm boards.",
      jp: "IKEA穴対応・穴あけ不要のロッド。取付金具付き、板厚1〜5mm対応。"
    },
    spec: { cn: "单支 / 含配件", en: "Per rod / fittings included", jp: "1本 / 金具込み" },
    imageUrl: "/images/accessories/pegboard-01.jpg",
    unit: "pc",
    price: 12,
    priceSource: "website",
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 0.15,
    shopEvidence: [
      { platform: "淘宝", price: "¥2–12（多规格）" },
      { platform: "小红书", price: "¥2–12" },
      { platform: "1688", price: "¥12" }
    ],
    note: {
      cn: "100 支及以上按 ¥8/支，画册同价。",
      en: "From 100 pcs: ¥8 each, same as catalog.",
      jp: "100本以上は1本¥8（カタログ同価）。"
    }
  },
  {
    id: "sf-pb-hook-short",
    sectionId: "pegboard-accessories",
    name: { cn: "洞洞板短挂钩", en: "Pegboard short hook", jp: "ペグボード用ショートフック" },
    summary: {
      cn: "粗挂钩，挂钥匙、毛绒玩具、小工具，宜家孔直插。",
      en: "Thick hook for keys, plush toys and small tools; pushes straight into IKEA holes.",
      jp: "鍵・ぬいぐるみ・小物用の太フック。IKEA穴に直接差し込み。"
    },
    spec: { cn: "单支", en: "Per hook", jp: "1本" },
    imageUrl: "/images/accessories/pegboard-04.jpg",
    unit: "pc",
    price: 2.5,
    priceSource: "website",
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 0.05,
    shopEvidence: [
      { platform: "淘宝", price: "¥2" },
      { platform: "小红书", price: "¥2–12" }
    ]
  },
  {
    id: "sf-pb-hook-long",
    sectionId: "pegboard-accessories",
    name: { cn: "洞洞板长挂钩", en: "Pegboard long hook", jp: "ペグボード用ロングフック" },
    summary: {
      cn: "长钩，挂卷尺、耳机线、工具手柄，出墙更深不易掉。",
      en: "Long hook for tape measures, cables and tool handles; deeper reach holds better.",
      jp: "メジャー・ケーブル・工具用ロングフック。出寸が深く外れにくい。"
    },
    spec: { cn: "单支", en: "Per hook", jp: "1本" },
    imageUrl: "/images/accessories/pegboard-03.jpg",
    unit: "pc",
    price: 5,
    priceSource: "website",
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 0.06,
    shopEvidence: [
      { platform: "淘宝", price: "¥2" },
      { platform: "小红书", price: "¥2–12" }
    ]
  },
  {
    id: "sf-pb-shelf",
    sectionId: "pegboard-accessories",
    name: { cn: "洞洞板托盘 / 置物盘", en: "Pegboard tray", jp: "ペグボード用トレー" },
    summary: {
      cn: "铝合金置物盘，可定长，书法/文具/绿植摆件首选。",
      en: "Aluminum tray, length customizable; for stationery, plants and display items.",
      jp: "アルミトレー。長さ変更可。文具・植物・飾り用。"
    },
    spec: { cn: "可定制长度", en: "Custom length", jp: "長さ変更可" },
    imageUrl: "/images/accessories/pegboard-05.jpg",
    unit: "pc",
    price: 25,
    priceSource: "website",
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 0.3,
    shopEvidence: [
      { platform: "淘宝", price: "¥25" },
      { platform: "小红书", price: "¥25" },
      { platform: "1688", price: "¥25" }
    ],
    note: {
      cn: "长度超过 400mm 需按实际尺寸核价。",
      en: "Over 400 mm is priced by actual length.",
      jp: "400mm超は実寸で再見積。"
    }
  },
  {
    id: "sf-pb-selflock",
    imageFit: "contain",
    sectionId: "pegboard-accessories",
    name: { cn: "自锁挂杆配件（含垫片）", en: "Self-locking rod kit (with washers)", jp: "セルフロックロッドキット（ワッシャー付）" },
    summary: {
      cn: "专利自锁结构，后装也咬得住，适合已装好的洞洞板加装。",
      en: "Patented self-locking design; retrofits onto pegboards already installed.",
      jp: "特許セルフロック構造。設置済みペグボードにも後付け可能。"
    },
    spec: { cn: "按套报价", en: "Quoted per set", jp: "セット見積" },
    imageUrl: "/images/accessories/pegboard-06.jpg",
    unit: "set",
    priceSource: "shop",
    purchase: "quote",
    shippingWeightKg: 0.3,
    shopEvidence: [{ platform: "小红书", price: "¥2.5–99（按套）" }],
    note: {
      cn: "按洞洞板孔距和数量配货，先报规格再报价。",
      en: "Priced after hole pitch and quantity are confirmed.",
      jp: "穴ピッチと数量を確認してから見積。"
    }
  },
  {
    id: "sf-pb-cap",
    imageFit: "contain",
    sectionId: "pegboard-accessories",
    name: { cn: "洞洞板螺丝堵盖 / 面板", en: "Pegboard screw cap panel", jp: "ペグボード用ビスキャップ" },
    summary: {
      cn: "长方形面板堵盖，遮螺丝孔、收边，强度高、易安装。",
      en: "Rectangular cap panel that hides screws and finishes edges; strong and easy to fit.",
      jp: "長方形キャップ。ビス穴を隠して端部を仕上げ。高強度・取付簡単。"
    },
    spec: { cn: "多色 / 按套", en: "Multi-color / per set", jp: "多色 / セット" },
    imageUrl: "/images/accessories/pegboard-02.jpg",
    unit: "set",
    priceSource: "shop",
    purchase: "quote",
    shippingWeightKg: 0.2,
    note: {
      cn: "尺寸和孔位随洞洞板方案走，单独卖前先确认配比。",
      en: "Sizing follows the pegboard layout; confirm the ratio before selling standalone.",
      jp: "寸法・穴位置はペグボード仕様に依存。単品販売前に構成を確認。"
    }
  }
];
const FURNITURE_ITEMS = [
  {
    id: "sf-ff-phone-stand",
    sectionId: "finished-furniture",
    name: { cn: "极简铝合金手机支架", en: "Minimal aluminum phone stand", jp: "ミニマルアルミ携帯スタンド" },
    summary: {
      cn: "150g 铝合金放置式，旅行可拆，阳极氧化不掉色。",
      en: "150 g aluminum, collapsible for travel, anodized finish.",
      jp: "150gのアルミ製。旅行可、アルマイト仕上げ。"
    },
    spec: { cn: "150g / 放置式", en: "150 g / desk type", jp: "150g / 置き型" },
    imageUrl: "",
    unit: "pc",
    price: 29,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 0.25,
    shopEvidence: [{ platform: "淘宝", price: "¥29" }],
    note: {
      cn: "官网尚未定价，暂按网店现售价；确认后改为官网价。",
      en: "Not yet priced on the website; using the shop price until confirmed.",
      jp: "公式価格未設定。確認まで店舗価格を暫用。"
    }
  },
  {
    id: "sf-ff-led-lamp",
    sectionId: "finished-furniture",
    name: { cn: "极简铝合金 LED 台灯", en: "Minimal aluminum LED desk lamp", jp: "ミニマルアルミLEDデスクランプ" },
    summary: {
      cn: "铝型材灯体，书桌 / 床头 / 装饰三用，可调角度。",
      en: "Extruded aluminum body for desk, bedside or accent lighting; adjustable angle.",
      jp: "アルミ押出ボディ。机・ベッドサイド・装飾用。角度調整可。"
    },
    spec: { cn: "整灯 / 含电源", en: "Complete lamp / PSU included", jp: "完成品 / 電源付" },
    imageUrl: "",
    unit: "pc",
    price: 549,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 2.2,
    shopEvidence: [{ platform: "小红书", price: "¥549" }],
    note: {
      cn: "发货按整灯打包，偏远地区另计运费。",
      en: "Shipped as a complete lamp; remote areas incur extra freight.",
      jp: "完成品として発送。遠隔地は送料別途。"
    }
  },
  {
    id: "sf-ff-nursing-cart",
    sectionId: "finished-furniture",
    name: { cn: "铝型材婴儿护理台推车", en: "Aluminum baby care cart", jp: "アルミベビーケアワゴン" },
    summary: {
      cn: "带收纳架与万向轮，尿布台 + 收纳一体。",
      en: "Changing station with storage rack and castors, all in one.",
      jp: "収納ラックとキャスター付き。おむつ台＋収納一体型。"
    },
    spec: { cn: "整台 / 含轮组", en: "Complete cart / castors included", jp: "完成品 / キャスター込" },
    imageUrl: "",
    unit: "pc",
    price: 1099,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    options: [COLOR_OPTION()],
    shippingWeightKg: 12,
    shopEvidence: [{ platform: "小红书", price: "¥1099" }],
    note: {
      cn: "大件，默认走物流，下单前客服确认到货方式。",
      en: "Bulky item, ships by freight; confirm delivery method before ordering.",
      jp: "大型品。物流便で発送、注文前に配送方法を確認。"
    }
  },
  {
    id: "sf-ff-device-tree",
    sectionId: "finished-furniture",
    // 「姚老板」是设计归属，不是噱头：这个底座的原始想法是姚老板提的，名字上给他 credit。
    // 淘宝侧同一款本来就叫「姚老板设备树移动支撑底座」，这里对齐，免得同一个货两个名。
    name: { cn: "姚老板设备树移动支撑底座", en: "Boss Yao's Device tree mobile base", jp: "姚老板デバイスツリー移動ベース" },
    summary: {
      cn: "光轴 + 型材底座，支撑设备树整机，带刹车万向轮。",
      en: "Shaft-and-profile base that carries a full device tree, locking castors.",
      jp: "シャフト＋プロファイルのベース。デバイスツリー全体を支持、ロック付キャスター。"
    },
    spec: { cn: "标准款起 / 按配置", en: "From standard / by configuration", jp: "標準仕様〜 / 構成次第" },
    imageUrl: "",
    unit: "pc",
    priceFrom: 60,
    priceTo: 919,
    priceSource: "shop",
    purchase: "quote",
    shippingWeightKg: 6,
    shopEvidence: [
      { platform: "淘宝", price: "¥60" },
      { platform: "小红书", price: "¥30–919" }
    ],
    note: {
      cn: "价格随光轴长度、底座尺寸、轮组变化，按配置报价。",
      en: "Price varies with shaft length, base size and castors; quoted per configuration.",
      jp: "シャフト長・ベース寸法・キャスターで変動。構成ごと見積。"
    }
  },
  {
    id: "sf-ff-bed",
    sectionId: "finished-furniture",
    name: { cn: "Homepapa DIY 铝型材床（3060）", en: "Homepapa DIY aluminum bed (3060)", jp: "Homepapa DIYアルミベッド（3060）" },
    summary: {
      cn: "3060 主梁，可自装可拆，尺寸按房间定。",
      en: "3060 main beams, self-assembly, sized to the room.",
      jp: "3060主梁。組立式、部屋に合わせた寸法。"
    },
    spec: { cn: "按尺寸报价", en: "Quoted by size", jp: "寸法ごと見積" },
    imageUrl: "",
    unit: "pc",
    priceFrom: 1600,
    priceTo: 1980,
    priceSource: "shop",
    purchase: "quote",
    shippingWeightKg: 30,
    shopEvidence: [{ platform: "小红书", price: "¥1600–1980" }],
    note: {
      cn: "床架不含床垫；长料超 1500mm 走专线物流。",
      en: "Mattress not included; beams over 1500 mm ship by dedicated freight.",
      jp: "マットレス別。1500mm超は専用物流。"
    }
  },
  {
    id: "sf-ff-bike-cabinet",
    sectionId: "finished-furniture",
    name: { cn: "折叠自行车收纳柜", en: "Folding-bike storage cabinet", jp: "折りたたみ自転車収納キャビネット" },
    summary: {
      cn: "阳极氧化铝框 + 板体，室内立放折叠车，防尘不占地。",
      en: "Anodized aluminum frame and panels; stores a folding bike upright indoors.",
      jp: "アルマイトアルミフレーム＋パネル。室内に折りたたみ自転車を縦置き収納。"
    },
    spec: { cn: "按尺寸报价", en: "Quoted by size", jp: "寸法ごと見積" },
    imageUrl: "",
    unit: "pc",
    priceFrom: 1098,
    priceTo: 1998,
    priceSource: "shop",
    purchase: "quote",
    shippingWeightKg: 22,
    shopEvidence: [{ platform: "小红书", price: "¥1098–1998" }],
    note: {
      cn: "按自行车尺寸定内空，先量车再报价。",
      en: "Internal size follows the bike; measure first, then quote.",
      jp: "自転車寸法に合わせて内寸を決定。採寸後に見積。"
    }
  }
];
const SAMPLE_ITEMS = [
  {
    id: "sf-sp-set-16",
    sectionId: "samples",
    name: { cn: "彩色铝合金样品套装（11 色阳极氧化 + 6 色高定漆）", en: "Color sample set (11 anodized + 6 paint)", jp: "カラーサンプルセット（アルマイト11色＋塗装6色）" },
    summary: {
      cn: "选色用整套色板，签单前先寄这套。",
      en: "The full swatch set for color selection; ship it before the order is signed.",
      jp: "色決め用のフルセット。受注前に送付。"
    },
    spec: { cn: "整套 17 色", en: "17 colors / set", jp: "17色セット" },
    imageUrl: "/images/accessories/color-aluminum-01.jpg",
    unit: "set",
    price: 35,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    shippingWeightKg: 0.4,
    shopEvidence: [
      { platform: "淘宝", price: "¥35" },
      { platform: "小红书", price: "¥35" }
    ],
    note: {
      cn: "下单正品满 500 元可抵扣样品费。",
      en: "Sample fee is credited against orders of ¥500 or more.",
      jp: "¥500以上のご注文でサンプル代を相殺。"
    }
  },
  {
    id: "sf-sp-profile-2020",
    sectionId: "samples",
    name: { cn: "2020 彩色铝型材样段（约 100mm）", en: "2020 colored profile sample (~100 mm)", jp: "2020カラーアルミサンプル（約100mm）" },
    summary: {
      cn: "切面、封边、颜色一次看清，2020 全封边款可选。",
      en: "See the cut face, sealing and color at once; sealed variants available.",
      jp: "断面・封止・色が一度に確認できる。封止タイプ選択可。"
    },
    spec: { cn: "长 100mm", en: "100 mm length", jp: "長さ100mm" },
    imageUrl: "",
    unit: "pc",
    price: 6,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    shippingWeightKg: 0.06,
    options: [
      {
        id: "variant",
        label: { cn: "型号", en: "Model", jp: "型番" },
        values: [
          { id: "2020", label: { cn: "2020 标准", en: "2020 standard", jp: "2020 標準" } },
          { id: "2020-N2", label: { cn: "2020 N2 对边封", en: "2020 N2 sealed", jp: "2020 N2 封止" } }
        ]
      }
    ],
    shopEvidence: [{ platform: "淘宝", price: "¥6" }, { platform: "1688", price: "¥6" }]
  },
  {
    id: "sf-sp-profile-3030",
    sectionId: "samples",
    name: { cn: "3030 彩色铝型材样段", en: "3030 colored profile sample", jp: "3030カラーアルミサンプル" },
    summary: {
      cn: "大截面样段，做展示架 / 床架前先摸一下手感。",
      en: "Large-section sample; feel the finish before committing to a rack or bed.",
      jp: "大断面サンプル。ラック・ベッド前に質感確認。"
    },
    spec: { cn: "按段", en: "Per piece", jp: "1本" },
    imageUrl: "",
    unit: "pc",
    price: 10,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    shippingWeightKg: 0.12,
    shopEvidence: [{ platform: "小红书", price: "¥10–70" }]
  },
  {
    id: "sf-sp-plate-anodized",
    sectionId: "samples",
    name: { cn: "彩色雕刻阳极氧化铝样板（2mm）", en: "Anodized engraved aluminum sample (2 mm)", jp: "アルマイト彫刻サンプル（2mm）" },
    summary: {
      cn: "2mm 铝板 + 雕刻工艺，看孔型和标识效果。",
      en: "2 mm plate with engraving; check hole pattern and marking quality.",
      jp: "2mm板＋彫刻。穴形状と表示品質を確認。"
    },
    spec: { cn: "2mm 厚", en: "2 mm thick", jp: "厚さ2mm" },
    imageUrl: "",
    unit: "pc",
    price: 10,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    shippingWeightKg: 0.2,
    shopEvidence: [{ platform: "淘宝", price: "¥10" }, { platform: "小红书", price: "¥10–140" }]
  },
  {
    id: "sf-sp-plate-paint",
    sectionId: "samples",
    name: { cn: "彩色雕刻高定漆铝样板（2mm）", en: "High-end paint aluminum sample (2 mm)", jp: "高級塗装サンプル（2mm）" },
    summary: {
      cn: "意式高定漆工艺样板，和阳极氧化放一起比色。",
      en: "Italian-style paint finish sample; compare side by side with anodized.",
      jp: "イタリア系高級塗装サンプル。アルマイトと並べて比較。"
    },
    spec: { cn: "2mm 厚", en: "2 mm thick", jp: "厚さ2mm" },
    imageUrl: "",
    unit: "pc",
    price: 10,
    priceSource: "shop",
    needsReview: true,
    purchase: "cart",
    shippingWeightKg: 0.2,
    shopEvidence: [{ platform: "淘宝", price: "¥10" }, { platform: "小红书", price: "¥10–170" }]
  },
  {
    id: "sf-sp-marine-plain",
    sectionId: "samples",
    name: { cn: "BBB 海洋板样板（原木 300×200）", en: "BBB marine board sample (natural 300×200)", jp: "BBBマリンボードサンプル（無垢 300×200）" },
    summary: {
      cn: "原木色素板样板，看层数与断面。",
      en: "Natural plain board sample; inspect plies and cut edge.",
      jp: "無垢素板サンプル。積層と断面を確認。"
    },
    spec: { cn: "300×200mm", en: "300×200 mm", jp: "300×200mm" },
    imageUrl: "/images/catalog-editorial/marine-board-real.jpg",
    unit: "pc",
    price: 49,
    priceSource: "website",
    purchase: "cart",
    shippingWeightKg: 0.8,
    shopEvidence: [{ platform: "小红书", price: "¥155–200（正板）" }]
  },
  {
    id: "sf-sp-marine-multi",
    sectionId: "samples",
    name: { cn: "BBB 海洋板样板（胡桃 / 柚木 / 樱桃，各 1 块）", en: "BBB marine board sample set (walnut / teak / cherry)", jp: "BBBマリンボードサンプルセット（ウォールナット/チーク/チェリー）" },
    summary: {
      cn: "三色拼一套，定柜体前先定木色。",
      en: "Three colors as a set; pick the wood tone before the cabinet.",
      jp: "3色セット。キャビネット前に木色を決定。"
    },
    spec: { cn: "300×200mm × 3", en: "300×200 mm × 3", jp: "300×200mm × 3" },
    imageUrl: "/images/catalog-editorial/marine-board-real.jpg",
    unit: "set",
    price: 59,
    priceSource: "website",
    purchase: "cart",
    shippingWeightKg: 2.2
  }
];
const ALL_STOREFRONT_SECTIONS = [
  {
    id: "pegboard-accessories",
    title: { cn: "洞洞板配件", en: "Pegboard Accessories", jp: "ペグボード用アクセサリー" },
    eyebrow: { cn: "Pegboard Ecosystem", en: "Pegboard Ecosystem", jp: "ペグボードエコシステム" },
    description: {
      cn: "挂杆、挂钩、托盘与自锁件，按使用需求选购适配的洞洞板配件。",
      en: "Rods, hooks, trays and self-locking fittings for your pegboard setup.",
      jp: "ロッド・フック・トレー・セルフロック金具。用途に合うペグボード部品を選べます。"
    },
    coverImage: "/images/accessories/pegboard-01.jpg",
    accent: "emerald",
    items: PEGBOARD_ITEMS
  },
  {
    id: "finished-furniture",
    title: { cn: "成品家具", en: "Finished Furniture", jp: "完成家具" },
    eyebrow: { cn: "Ready-to-use", en: "Ready-to-use", jp: "完成品" },
    description: {
      cn: "铝型材成品：设备树底座、台灯、护理台推车、床架、收纳柜。固定价可直接下单，按尺寸做的走报价。",
      en: "Aluminum finished goods: device-tree base, lamp, care cart, bed frame, storage cabinet. Fixed prices order directly; sized builds are quoted.",
      jp: "アルミ完成品：デバイスツリーベース、ランプ、ケアワゴン、ベッド、収納庫。固定価格は直接注文、寸法品は見積。"
    },
    coverImage: "",
    accent: "amber",
    items: FURNITURE_ITEMS
  },
  {
    id: "samples",
    title: { cn: "样品购买", en: "Sample Packs", jp: "サンプル購入" },
    eyebrow: { cn: "See before you order", en: "See before you order", jp: "注文前に確認" },
    description: {
      cn: "色板、样段、样板。先寄样再签单，比事后扯色差便宜得多。",
      en: "Swatches, profile offcuts and plate samples. Ship first, sign later — cheaper than arguing about color.",
      jp: "色見本・端材・板サンプル。先に送ってから受注。色違いの揉め事より安い。"
    },
    coverImage: "",
    accent: "blue",
    items: SAMPLE_ITEMS
  }
];
const HIDDEN_STOREFRONT_SECTIONS = /* @__PURE__ */ new Set(["finished-furniture", "samples"]);
const STOREFRONT_SECTIONS = ALL_STOREFRONT_SECTIONS.filter(
  (section) => !HIDDEN_STOREFRONT_SECTIONS.has(section.id)
);
STOREFRONT_SECTIONS.flatMap((section) => section.items);
async function main() {
  const root = process.cwd();
  if (process.env.PROFILE_PRICING_SNAPSHOT) {
    const snapshot = JSON.parse(await readFile(process.env.PROFILE_PRICING_SNAPSHOT, "utf8"));
    setProfileMaterialPricing(snapshot.pricing || snapshot);
  }
  const css = await readFile(path.join(root, "components/PrintableCatalog.css"), "utf8");
  for (const language of ["cn"]) {
    let markup = renderToStaticMarkup(/* @__PURE__ */ jsx(PrintableCatalog, { language, user: { id: "preview", phone: "预览账号", membershipLevel: "vip" } }));
    const imageSources = [...new Set([...markup.matchAll(/(?:src|href)="(\/images\/[^\"]+)"/g)].map((m) => m[1]))];
    for (const src of imageSources) {
      const buffer = await readFile(path.join(root, "public", src));
      const extension = path.extname(src).slice(1).toLowerCase();
      const mime = extension === "svg" ? "image/svg+xml" : extension === "jpg" ? "image/jpeg" : `image/${extension}`;
      markup = markup.split(`"${src}"`).join(`"data:${mime};base64,${buffer.toString("base64")}"`);
    }
    markup = markup.replace(/<a href="\/catalog\/mengkaile-catalog-2026.html" download="">.*?<\/a>/, "");
    markup = markup.replace(/<button[^>]*data-catalog-download[^>]*>.*?<\/button>/, "");
    const html = `<!doctype html><html lang="${catalogLocale[language]}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${catalogText("萌开了家居", language)} · 2026</title><style>${css}</style></head><body style="margin:0">${markup}<script>
document.querySelector('[data-catalog-print]').addEventListener('click', async function () {
  this.disabled = true; this.textContent = ${JSON.stringify(catalogText("正在准备图片…", language))};
  try {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => undefined)));
    window.print();
  } finally { this.disabled = false; this.textContent = ${JSON.stringify(catalogText("打印 / 保存 PDF", language))}; }
});
<\/script></body></html>`;
    const directory = path.join(root, "public/catalog");
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `check-vip-${language === "cn" ? "" : "-" + language}.html`), html);
    await writeFile(path.join(root, ".catalog-export/prices.json"), JSON.stringify({
      ...getProfileCatalogPricingSnapshot(),
      accessories: ACCESSORY_DEFINITIONS,
      boards: boardPricing,
      // 网站自营三板块（洞洞板配件 / 成品家具 / 样品购买）。
      // 网店主数据（eshop）读这个键来把「网店有、网站缺」的缺口标成已补。
      storefrontSections: STOREFRONT_SECTIONS
    }, null, 2));
    console.log(`Catalog ${language} exported: ${imageSources.length} embedded images, ${Buffer.byteLength(html)} bytes.`);
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
export {
  INITIAL_PRODUCTS as I,
  ProductType as P,
  normalizeMembershipLevel as n
};
