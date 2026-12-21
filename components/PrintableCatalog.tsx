import React, { useState } from 'react';
import { PROFILE_MACHINING_RATES } from '../data/profilePricing';
import { getProfilePricePerMeter, hasProfilePricingWeight } from '../utils/profileMaterialPricing';
import { useProfileMaterialPricing } from './useProfileMaterialPricing';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { CatalogSurfaceGuide, ProfilePriceLegend } from './CatalogSurfaceGuide';
import surfaceColorSeeds from '../alufactory-backend/app/profile_colors_seed.json';
import type { SurfaceColor } from '../data/profileColorProcesses';
import { getProfileMaterialPricing, PROFILE_PRICING_WEIGHTS, type ProfileMaterialPricing } from '../data/profileMaterialPricing';
import { INITIAL_PRODUCTS, PROFILE_VARIANTS } from '../constants';
import { CUSTOMER_ACCESSORY_DEFINITIONS, ACCESSORY_IMAGE, type AccessoryProfileSize } from '../data/accessoryCatalog';
import { PEGBOARD_PRICE_PER_SQM, ALUMINUM_PLATE_PRICE_PER_SQM, VIP_PLUS_PEGBOARD_PRICE_PER_SQM, VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM, MARINE_BOARD_THICKNESSES, MARINE_BOARD_SPEC_PRICE_PER_SQM, MARINE_BOARD_COLORED_SURCHARGE_PER_SQM, MARINE_PEGBOARD_SURCHARGE_PER_SQM, MIN_BOARD_CHARGE_AREA_SQM, DOOR_HINGE_UNIT_PRICE } from '../data/boardPricing';
import { ACCESSORY_BULK_THRESHOLD } from '../utils/accessoryPricing';
import './PrintableCatalog.css';
import catalogCss from './PrintableCatalog.css?inline';
import { catalogLocale, localizeCatalog } from '../utils/catalogLocalization';
import type { Language, User } from '../types';
import { normalizeMembershipLevel } from '../utils/membership';
import { catalogText } from '../utils/catalogLocalization';
import { downloadCatalogHtml } from '../utils/catalogDownload';

export const CATALOG_EDITION = '2026.11';
const money = (value: number) => `¥${Number(value.toFixed(2))}`;
const productImage = (id: string) => INITIAL_PRODUCTS.find(p => p.id === id)!.imageUrl;
const shop = (id: string) => `https://mengkaile.top/#/product/${id}`;

type MarineFurniture = { id: string; image: string; name: string; spec: string; material: string; color: string; retail: number | string; member: number | string; note?: string };
const marineImg = (n: number) => `/images/marine-furniture/Im${n}.png`;
// 海洋板家具（2026 上海摩登展样品）：以《2026上海摩登展海洋板样品.xlsx》为产品权威（含 30 张内嵌产品图）。
// ImN.png 的内容来自 Excel 第 (N+2) 行锚定图（即 N=1 ↔ Excel 第 3 行）。
// 无图行（e3/e4 三屉收纳盒、e6/e7 托盘、e25/e26 蚂蚁椅、e29 木牌400、e31 木牌345胡桃、e33/e34 样板）以同族/相邻图复用占位：e3-e5 共用收纳柜图，e6-e8 共用小托图，e25-e27 共用衣架图，e29-e28 共用 300 木牌图，e31-e30 共用 290 胡桃木牌图，e33-e34 共用 36 样板黑图（其与原木样板材质同）。
const MARINE_FURNITURE: MarineFurniture[] = [
  // 行 3 — 9#层凳 (440×320×450 / 进口俄罗斯桦木多层板 + 桦木实木腿 / 原木色)
  { id: 'e1', image: marineImg(1), name: '9#层凳', spec: '440×320×450', material: '进口俄罗斯桦木多层板 + 桦木实木腿', color: '原木色', retail: 398, member: 398 },
  // 行 4 — 9#层凳（承接行；不同材质/价：北美黑胡桃面 + 桦木实木腿 / 原木色）
  { id: 'e2', image: marineImg(2), name: '9#层凳', spec: '440×320×450', material: '北美黑胡桃面 + 桦木实木腿', color: '原木色', retail: 498, member: 498 },
  // 行 5 — 三屉收纳盒（俄罗斯桦木多层板）
  { id: 'e3', image: marineImg(3), name: '三屉收纳盒', spec: '—', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 358, member: 328 },
  // 行 6 — 三屉收纳盒（胡桃色 / 柚木色，各 1）
  { id: 'e4', image: marineImg(4), name: '三屉收纳盒', spec: '—', material: '进口俄罗斯桦木多层板', color: '胡桃色 / 柚木色', retail: 398, member: 358, note: '各 1 件' },
  // 行 7 — 小收纳柜
  { id: 'e5', image: marineImg(5), name: '小收纳柜', spec: '1200×400×400', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 1980, member: 1780 },
  // 行 8 — 托盘（彩色桦芯）
  { id: 'e6', image: marineImg(6), name: '托盘', spec: '250×175', material: '进口俄罗斯桦木多层板', color: '彩色桦芯', retail: 158, member: 138 },
  // 行 9 — 托盘（承接行；原木色）
  { id: 'e7', image: marineImg(7), name: '托盘', spec: '250×175', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 99, member: 89 },
  // 行 10 — 手机托
  { id: 'e8', image: marineImg(8), name: '手机托', spec: '140×80×18', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 19.9, member: 17.8, note: '可定做' },
  // 行 11 — 茶托
  { id: 'e9', image: marineImg(9), name: '茶托', spec: '95×95×18', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 19, member: 17.8, note: '可定做' },
  // 行 12 — 抽纸盒
  { id: 'e10', image: marineImg(10), name: '抽纸盒', spec: '225×125×70', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 89, member: 79, note: '可定做' },
  // 行 13 — 磁吸抽纸盒
  { id: 'e11', image: marineImg(11), name: '磁吸抽纸盒', spec: '170×130×95', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 89, member: 79, note: '可定做' },
  // 行 14 — 置物架
  { id: 'e12', image: marineImg(12), name: '置物架', spec: '200×400×650', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 3980, member: 3680 },
  // 行 15 — 马年画框
  { id: 'e13', image: marineImg(13), name: '马年画框', spec: '400×600', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 458, member: 458, note: '可定做' },
  // 行 16 — 马年A3画框
  { id: 'e14', image: marineImg(14), name: '马年A3画框', spec: '320×45×450', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 298, member: 298, note: '可定做' },
  // 行 17 — 10#边柜（+ 北美黑胡桃木）
  { id: 'e15', image: marineImg(15), name: '10#边柜', spec: '1200×400×800', material: '进口俄罗斯桦木多层板 + 北美黑胡桃木', color: '原木色', retail: 3980, member: 3680 },
  // 行 18 — 工艺展示木板（大）
  { id: 'e16', image: marineImg(16), name: '工艺展示木板（大）', spec: '200×100×100', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 79, member: 69 },
  // 行 19 — 工艺展示木板（小；承接）
  { id: 'e17', image: marineImg(17), name: '工艺展示木板（小）', spec: '100×100×100', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 59, member: 49 },
  // 行 20 — 方木表
  { id: 'e18', image: marineImg(18), name: '方木表', spec: '200×300', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 198, member: 180, note: '可定做' },
  // 行 21 — 圆木表
  { id: 'e19', image: marineImg(19), name: '圆木表', spec: '300×300', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 238, member: 198, note: '可定做' },
  // 行 22 — 圆木表（承接；¥398/¥380）
  { id: 'e20', image: marineImg(20), name: '圆木表', spec: '300×300', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 398, member: 380, note: '可定做' },
  // 行 23 — 长方木表
  { id: 'e21', image: marineImg(21), name: '长方木表', spec: '500×280', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 298, member: 268, note: '可定做' },
  // 行 24 — 小木盒
  { id: 'e22', image: marineImg(22), name: '小木盒', spec: '245×135×90', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 128, member: 110, note: '可定做' },
  // 行 25 — 大木盒
  { id: 'e23', image: marineImg(23), name: '大木盒', spec: '365×135×90', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 158, member: 138, note: '可定做' },
  // 行 26 — logo支架
  { id: 'e24', image: marineImg(24), name: 'logo支架', spec: '600×400', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 680, member: 630, note: '可定做' },
  // 行 27 — 蚂蚁椅（俄罗斯桦木多层板 + 不锈钢腿 / 原色）
  { id: 'e25', image: marineImg(25), name: '蚂蚁椅', spec: '320×320×790', material: '进口俄罗斯桦木多层板 + 不锈钢腿', color: '原色', retail: 598, member: 498 },
  // 行 28 — 蚂蚁椅（黑色）
  { id: 'e26', image: marineImg(26), name: '蚂蚁椅', spec: '320×320×790', material: '进口俄罗斯桦木多层板 + 不锈钢腿', color: '黑色', retail: 698, member: 598, note: '可定做' },
  // 行 29 — 5#衣架
  { id: 'e27', image: marineImg(27), name: '5#衣架', spec: '636×400×1500', material: '进口俄罗斯桦木多层板 + 桦木实木腿', color: '原木色', retail: 358, member: 328, note: '可定做' },
  // 行 30 — 木牌 300*300
  { id: 'e28', image: marineImg(28), name: '木牌', spec: '300×300', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 198, member: 178, note: '可定做' },
  // 行 31 — 木牌（承接；400*400）
  { id: 'e29', image: marineImg(29), name: '木牌', spec: '400×400', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 398, member: 368, note: '可定做' },
  // 行 32 — 木牌（北美黑胡桃木 / 清漆 / 290*265）
  { id: 'e30', image: marineImg(30), name: '木牌', spec: '290×265', material: '北美黑胡桃木', color: '清漆', retail: 458, member: 398, note: '可定做' },
  // 行 33 — 木牌（承接；345*180）
  { id: 'e31', image: marineImg(31), name: '木牌', spec: '345×180', material: '北美黑胡桃木', color: '清漆', retail: 298, member: 268, note: '可定做' },
  // 行 34 — 圆桌（俄罗斯桦木多层板 + 不锈钢腿 / 清漆）
  { id: 'e32', image: marineImg(32), name: '圆桌', spec: '600×600×600', material: '进口俄罗斯桦木多层板 + 不锈钢腿', color: '清漆', retail: 780, member: 690 },
  // 行 35 — 样板（原木）
  { id: 'e33', image: marineImg(33), name: '样板（原木）', spec: '300×200', material: '进口俄罗斯桦木多层板', color: '原木色', retail: 49, member: 49 },
  // 行 36 — 样板（胡桃 / 柚木 / 樱桃；各 1 块）
  { id: 'e34', image: marineImg(34), name: '样板（多色）', spec: '300×200', material: '进口俄罗斯桦木多层板', color: '胡桃色 / 柚木色 / 樱桃色', retail: 59, member: 59, note: '各 1 块' },
  // 行 37 — 样板（黑色 / 锯齿工艺）
  { id: 'e35', image: marineImg(35), name: '样板（黑色 / 锯齿）', spec: '240×320', material: '进口俄罗斯桦木多层板', color: '黑色', retail: 99, member: 89, note: '锯齿工艺' },
  // 行 38 — 8#长方凳
  { id: 'e36', image: marineImg(36), name: '8#长方凳', spec: '380×200×450', material: '全桦木腿 + 拼面', color: '清漆', retail: 298, member: 268 },
  // 行 39 — 咖啡托盘
  { id: 'e37', image: marineImg(37), name: '咖啡托盘', spec: '250×120', material: '进口俄罗斯桦木多层板', color: '清漆', retail: 158, member: 138, note: '可定做' },
  // 行 40 — 5#长条凳
  { id: 'e38', image: marineImg(38), name: '5#长条凳', spec: '1200×280×450', material: '进口俄罗斯桦木多层板 + 北美黑胡桃木拼条', color: '清漆', retail: 1680, member: 1580 },
  // 用户提供的 3 张图：拼色椅子 / 四瓣凳 / 三瓣椅（保留原 498 / 298 / 292 定价与原图占位 slug）
  { id: 'u-1', image: '/images/marine-furniture/chair-colorful-498.jpg', name: '拼色椅子', spec: '600×400（座面）', material: '海洋板拼色 + 桦木实木腿', color: '原木 + 拼色', retail: 498, member: 498, note: '2026 摩登展' },
  { id: 'u-2', image: '/images/marine-furniture/stool-four-petal-298.jpg', name: '四瓣凳', spec: '约 320×320×450', material: '海洋板 + 桦木实木腿', color: '原木 + 拼色', retail: 298, member: 298, note: '2026 摩登展' },
  { id: 'u-3', image: '/images/marine-furniture/chair-three-petal-292.jpg', name: '三瓣椅', spec: '约 350×350×780', material: '海洋板 + 桦木实木腿', color: '原木 + 绿松石拼色', retail: 292, member: 292, note: '2026 摩登展' },
];
// 有会员优惠的海洋板家具（零售价 ≠ 会员价）—— 会员价为 VIP+ 专属价，仅 VIP+ 页展示
const MARINE_FURNITURE_VIP = MARINE_FURNITURE.filter(item => Number(item.retail) !== Number(item.member));

// The offline export embeds its own images and must also print without JS.
const catalogImageProps = typeof window === 'undefined' ? {} : { loading: 'lazy', decoding: 'async' } as const;

export async function printCatalog() {
  document.querySelectorAll<HTMLImageElement>('.mkl-catalog img').forEach(img => { img.loading = 'eager'; });
  await document.fonts.ready;
  await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>('.mkl-catalog img')).map(img => img.decode().catch(() => undefined)));
  window.print();
}

function Page({ number, title, children, className = '', id }: { number: number | string; title: string; children: React.ReactNode; className?: string; id?: string }) {
  return <section className={`mkl-page mkl-page-${number} ${className}`} id={id} aria-label={title}>
    <header className="mkl-running"><span>萌开了家居 / ALUMEN</span><span>{title}</span></header>
    <div className="mkl-page-body">{children}</div>
    <footer className="mkl-folio"><span>mengkaile.top</span><span>产品与价格画册 · {CATALOG_EDITION}</span><b>{String(number).padStart(2, '0')}</b></footer>
  </section>;
}

function Heading({ index, title, text }: { index: string; title: string; text?: string }) {
  return <div className="mkl-heading"><div className="mkl-eyebrow">{index} / COLLECTION</div><h2>{title}</h2>{text ? <p>{text}</p> : null}</div>;
}

function ProfileTable({ start, end, membership = 'standard' }: { start: number; end: number; membership?: string }) {
  return <table className="mkl-table mkl-profile-table"><caption>{membership === 'standard' ? '标准零售价 · 人民币元 / 米' : `${membership === 'vip_plus' ? 'VIP+' : 'VIP'} · CNY / m`}</caption><thead><tr><th>型号</th><th>喷砂氧化银白</th><th>彩色截面本色</th><th>彩色截面同色</th><th>壁厚 mm</th><th>米重 kg/m</th></tr></thead><tbody>{PROFILE_VARIANTS.slice(start, end).map(p => <tr key={p.id}><th>{p.name}{!hasProfilePricingWeight(p.id) ? ' *' : ''}</th><td>{money(getProfilePricePerMeter(p.id, 'oxidized', membership))}</td><td>{money(getProfilePricePerMeter(p.id, 'electrophoretic', membership))}</td><td>{money(getProfilePricePerMeter(p.id, 'powder', membership))}</td><td>{p.wallThickness.toFixed(1)}</td><td>{PROFILE_PRICING_WEIGHTS[p.id] != null ? (Math.ceil(PROFILE_PRICING_WEIGHTS[p.id]! * 100 - 1e-10) / 100).toFixed(2) : '—'}</td></tr>)}</tbody></table>;
}

const accessoryRows = (['1515', '2020', '3030', '4040'] as AccessoryProfileSize[]).flatMap(size => CUSTOMER_ACCESSORY_DEFINITIONS.filter(a => a.prices[size]).map(a => ({ a, size, price: a.prices[size]! })));
const accessoryName = (a: typeof CUSTOMER_ACCESSORY_DEFINITIONS[number]) => a.name.cn.replace(' only', '（不含螺丝）').replace('10号螺丝 · ', '').replace('10号配件 · ', '');
function AccessoryTable({ start, end }: { start: number; end: number }) {
  return <table className="mkl-table mkl-consolidated-table"><thead><tr><th>配件</th><th>规格</th><th>本色</th><th>彩色</th><th>本色批量</th></tr></thead><tbody>{accessoryRows.slice(start, end).map(({a, size, price}) => <tr key={`${size}-${a.id}`}><th>{accessoryName(a)}{a.note && <small>{a.note}</small>}</th><td>{size}</td><td>{money(price.natural)}</td><td>{money(price.colored)}</td><td>{money(price.naturalBulk)}</td></tr>)}</tbody></table>;
}
function VipAccessoryTable() {
  const middle = Math.ceil(CUSTOMER_ACCESSORY_DEFINITIONS.length / 2);
  return <div className="mkl-vip-accessory-pair">{[CUSTOMER_ACCESSORY_DEFINITIONS.slice(0, middle), CUSTOMER_ACCESSORY_DEFINITIONS.slice(middle)].map((items, index) => <table key={index} className="mkl-table mkl-vip-accessories"><caption>VIP+ 彩色配件批量价 · 元 / 件 · 无起订量（本色配件同享无起订量批量价）</caption><thead><tr><th>配件</th>{['1515','2020','3030','4040'].map(size => <th key={size}>{size}</th>)}</tr></thead><tbody>{items.map(a => <tr key={a.id}><th>{accessoryName(a)}</th>{(['1515','2020','3030','4040'] as AccessoryProfileSize[]).map(size => <td key={size}>{a.prices[size] ? money(a.prices[size]!.coloredBulk) : '—'}</td>)}</tr>)}</tbody></table>)}</div>;
}

/* 海洋板家具两栏卡片网格：横版 A4 每页横向并排两张紧凑产品卡（图 + 名称/规格/材质色 + 价格），
 * 信息密度高，41 件压到约 2–3 页，取代旧版“每页一张 7 列竖表”带来的页底大片空白。
 * 每页卡片数由 MARINE_CARD_COUNTS 控制（第一页含大标题，故略少于纯卡续页）。 */
const MARINE_CARD_COUNTS = [20, 21]; // 3列后单页容量大增，先粗分两页再实测校准
function splitByCounts<T>(arr: T[], counts: number[]): T[][] {
  const out: T[][] = []; let p = 0;
  for (const c of counts) { out.push(arr.slice(p, p + c)); p += c; }
  if (p < arr.length) out.push(arr.slice(p));
  return out;
}
const MARINE_CARD_PAGES = splitByCounts(MARINE_FURNITURE, MARINE_CARD_COUNTS);

const MarineCard: React.FC<{ item: MarineFurniture; language: Language }> = ({ item, language }) => {
  const s = (t: string, i: number) => <CellText key={`s${i}`} value={t} language={language} />;
  const lineBits: React.ReactNode[] = [];
  let bi = 0;
  const push = (txt?: string) => { if (txt && txt !== '—') { if (lineBits.length) lineBits.push(<span key={`sep${bi}`} className="mkl-mc-sep"> · </span>); lineBits.push(s(txt, bi)); } bi++; };
  push(item.spec); push(item.material); push(item.color);
  return (
    <figure className="mkl-mc">
      <img {...catalogImageProps} src={item.image} alt={item.name} />
      <figcaption className="mkl-mc-txt">
        <span className="mkl-mc-top"><b><CellText value={item.name} language={language} /></b>{item.retail ? <em className="mkl-mc-price">¥{item.retail}</em> : null}</span>
        <span className="mkl-mc-line">{lineBits}{item.note ? <span className="mkl-mc-note">{lineBits.length ? <span className="mkl-mc-sep"> · </span> : null}<CellText value={item.note} language={language} /></span> : null}</span>
      </figcaption>
    </figure>
  );
}
function MarineCardGrid({ items, language }: { items: MarineFurniture[]; language: Language }) {
  return <div className="mkl-mcgrid">{items.map(it => <MarineCard key={it.id} item={it} language={language} />)}</div>;
}

/** Render a table cell with a soft-break hint at "+", "/", "，" so long
 *  Chinese/Japanese material strings wrap gracefully. The split is only
 *  applied in Chinese (and on the source language); English/Japanese go
 *  through the catalogText() lookup so the exact string stays addressable
 *  by catalogTranslations.json, then the browser wraps the localized text
 *  via column width + word-break rules. */
const CellText: React.FC<{ value: string; language: Language }> = ({ value, language }) => {
  if (!value) return null;
  if (language === 'cn') {
    const tokens = value.split(/(\s*\+\s*|\s*\/\s*|，)/g);
    return (
      <>
        {tokens.map((tok, i) =>
          /^\s*\+\s*$/.test(tok) || /^\s*\/\s*$/.test(tok) || tok === '，'
            ? <span key={i} className="mkl-wbr">{tok}</span>
            : <span key={i}>{tok}</span>
        )}
      </>
    );
  }
  const localized = catalogText(value, language);
  return <>{localized}</>;
}

function MemberProfileSummary({ language, membership }: { language: Language; membership: 'vip' | 'vip_plus' }) {
  return (        <div className="mkl-callout mkl-vip-common-profiles"><h3>铝型材专属价格</h3>
          <p>{language === 'cn' ? '价格根据铝价调整，税运另计。' : language === 'en' ? 'Prices adjust with aluminum prices. Tax and shipping are extra.' : '価格はアルミ相場に応じて調整されます。税・送料別。'}</p>
          <table className="mkl-table"><thead><tr><th>型号</th><th>喷砂氧化银白</th><th>彩色截面本色</th><th>彩色截面同色</th></tr></thead><tbody>{['1515', '2020', '2040', '3030', '4040', '6630R'].map(model => <tr key={model}><th>{model}</th>{(['oxidized', 'electrophoretic', 'powder'] as const).map(finish => <td key={finish}>{money(getProfilePricePerMeter(model, finish, membership))}</td>)}</tr>)}</tbody></table>
          <p>{language === 'cn' ? '人民币元 / 米 · 完整型材报价见前页。' : language === 'en' ? 'CNY / m · Full profile prices on the preceding page.' : '人民元 / m・全形材の価格は前ページへ。'}</p>
        </div>);
}

function ProfilePricePage({ language, membership = 'standard', user }: { language: Language; membership?: string; user?: User | null }) {
  const member = membership !== 'standard';
  const tier = membership === 'vip_plus' ? 'VIP+' : 'VIP';
  return (
    <Page number={member ? 19 : 4} title={member ? `${tier} · ${catalogText('铝型材规格与价格', language)}` : '铝型材规格与价格'} id={member ? 'catalog-member-profiles' : 'catalog-profiles'} className="mkl-profile-price-page">
      <Heading index="02" title={member ? `${tier} · ${catalogText('铝型材专属价格', language)}` : '从一根线条开始。'} text={member ? `${catalogText('账号手机号：', language)}${user?.phone || '—'} · ${language === 'cn' ? '对应第 04 页标准价，以下为您的专属材料米价，税运另计。' : language === 'en' ? 'Compare with page 04 retail prices. Member material rates; tax and shipping extra.' : '04ページの標準価格と比較。会員専用材料単価・税、送料別。'}` : "按长度定制，用于收纳、家具框架、展示与空间构造。以下为材料米价，税运另计。"} />
      <ProfilePriceLegend language={language} />
      <ProfileTable start={0} end={PROFILE_VARIANTS.length} membership={membership} />
      <p className="mkl-note">{language === 'cn' ? '价格根据铝价调整。计价米重不含包装，运费另按包装重量计算。' : language === 'en' ? 'Prices adjust with aluminum prices. Pricing weights exclude packaging; shipping uses packaged weights.' : '価格はアルミ価格に応じて調整されます。計価重量は梱包を含まず、送料は梱包後重量で算出。'}</p>
      <p className="mkl-note">{language === 'cn' ? '截面本色 = 切口露出银白铝色；截面同色 = 切口也着色。可选颜色、工艺及长度上限见第 05 页。' : language === 'en' ? 'Natural ends expose silver aluminum; colored ends match the surface. See page 05 for available colors, processes and lengths.' : '素地断面はアルミ銀白色、同色断面は表面と同じ色。選択可能な色・処理・最大長は05ページへ。'}</p>
      <p className="mkl-note">{language === 'cn' ? 'N1 / N2 / N3 / N4 表示一至四面封边；N2 对边为相对两面封边。' : language === 'en' ? 'N1 / N2 / N3 / N4 indicate one to four sealed faces; N2 opposite has two opposite sealed faces.' : 'N1 / N2 / N3 / N4 は1〜4面の閉鎖を示します。N2対向は向かい合う2面の閉鎖。'}</p>
    </Page>
  );
}

export function CatalogPages({ user, language = 'cn', profilePricing = getProfileMaterialPricing(), surfaceColors = surfaceColorSeeds as unknown as SurfaceColor[] }: { user?: User | null; language?: Language; profilePricing?: ProfileMaterialPricing; surfaceColors?: SurfaceColor[] } = {}) {
  const membership = normalizeMembershipLevel(user?.membershipLevel);
  const vipPlus = !!user && membership === 'vip_plus';
  const member = !!user && (membership === 'vip' || vipPlus);
  return localizeCatalog(<div className="mkl-pages" lang={catalogLocale[language]}>
    <section className="mkl-page mkl-original-cover" id="catalog-cover" aria-label="萌开了家居"><img fetchPriority="high" decoding="async" src="/images/catalog-editorial/cover-background.png" alt="" className="mkl-cover-background" /><div className="mkl-cover-copy"><b className="mkl-cover-brand">ALUMEN</b><h1>萌开了家居</h1><span className="mkl-cover-rule" /><p className="mkl-cover-tagline">探索金属的色彩美学</p><p className="mkl-cover-expertise">20多年经验 · 铝合金表面处理专家 · 为设计赋予色彩</p></div></section>
    <Page number={2} title="关于我们">
      <Heading index="00" title="从铝材，到家居成品。" text="铝合金全制程制造与家居应用" />
      <div className="mkl-company-intro"><p>拥有20多年经验，生产基地位于山东临沂，拥有 30,000 多平方米生产车间。公司以艺术品装裱用实木线条、铝合金线条为基础，延伸至极简铝合金家居的成品与半成品制造。</p><p>从熔铸、挤压到表面处理与精密加工，将材料、色彩和成品制造衔接在一起，为不同的设计需求提供铝应用方案。</p></div>
      <div className="mkl-company-grid"><img {...catalogImageProps} src="/images/catalog-editorial/factory.jpg" alt="公司画册中的数控加工设备" /><div><h3>材料与成形</h3><p>熔铸、挤压，形成不同用途的铝合金线条与型材。</p><h3>表面与色彩</h3><p>阳极氧化、电泳、喷涂、木纹转印、水性烤漆，以及喷砂、拉丝与抛光。</p><h3>加工与成品</h3><p>CNC 加工、钻孔、铣槽与攻牙，连接家居成品及半成品制造。</p></div></div>
      <div className="mkl-contents"><h3>画册导览</h3><div><span>工艺与色彩</span><b>03 / 05</b></div><div><span>铝型材规格与价格</span><b>04</b></div><div><span>板材与金属门</span><b>06—07</b></div><div><span>连接配件与阶梯价格</span><b>08</b></div><div><span>家居应用与选购联系</span><b>09—18</b></div></div>
    </Page>
    <Page number={3} title="工艺与色彩" id="catalog-colors">
      <Heading index="01" title="金属的线条，生活的色彩。" text="从画册中的阳极氧化与水性喷漆工艺，到可以按尺寸选购的型材和板材，让材质与空间一起表达。" />
      <div className="mkl-original-crafts"><figure><img {...catalogImageProps} src="/images/catalog-editorial/anodizing.jpg" alt="原画册阳极氧化彩色型材" /><figcaption><h3>{language === 'cn' ? '喷砂阳极氧化' : language === 'en' ? 'Sandblasted anodizing' : 'サンドブラストアルマイト'}</h3><p>保留金属质感，为型材与家居细节赋予色彩。</p></figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/painting.jpg" alt="原画册水性喷漆工艺" /><figcaption><h3>{language === 'cn' ? '喷砂高定水性漆' : language === 'en' ? 'Sandblasted custom water-based paint' : 'サンドブラスト特注水性塗装'}</h3><p>{language === 'cn' ? '色彩与细腻纹理兼顾。颜色、截面与工艺选项见第 05 页。' : language === 'en' ? 'Color with a fine surface texture. See page 05 for colors, cut ends and processes.' : '色彩と細かな質感を両立。色・断面・処理の選択肢は05ページへ。'}</p></figcaption></figure></div>
      <div className="mkl-palette-panel"><h3 className="mkl-section-label">{language === 'cn' ? '铝板实拍色卡' : language === 'en' ? 'Aluminum plate swatches' : 'アルミ板実物色見本'}</h3>
      <figure className="mkl-color-overview"><img {...catalogImageProps} src="/images/catalog-editorial/anodizing-matte-swatches.jpg" alt="阳极氧化铝板实拍色卡" /><figcaption>{language === 'cn' ? '阳极氧化 · 哑光' : language === 'en' ? 'Anodizing · matte' : 'アルマイト・マット'}</figcaption></figure>
      <figure className="mkl-color-overview"><img {...catalogImageProps} src="/images/profile-color-overview.jpg" alt="高定水性漆铝板实拍色卡" /><figcaption>{language === 'cn' ? '高定水性漆' : language === 'en' ? 'Custom water-based paint' : '特注水性塗装'}</figcaption></figure>
      </div>
    </Page>
    <ProfilePricePage language={language} />
    <Page number={5} title={language === 'cn' ? '颜色、工艺与截面选择' : language === 'en' ? 'Color, process and cut-end guide' : '色・表面処理・断面ガイド'} id="catalog-color-guide">
      <CatalogSurfaceGuide language={language} colors={surfaceColors} />
      <table className="mkl-table mkl-machining-prices"><thead><tr><th>{language === 'cn' ? '加工项目' : language === 'en' ? 'Machining' : '加工項目'}</th><th>{language === 'cn' ? '单价' : language === 'en' ? 'Unit price' : '単価'}</th></tr></thead><tbody>{[
        ['普通通孔', 'Through hole', '貫通穴', PROFILE_MACHINING_RATES.through_hole_count],
        ['沉头孔', 'Countersunk hole', '皿穴', PROFILE_MACHINING_RATES.countersunk_count],
        ['螺纹孔', 'Threaded hole', 'ねじ穴', PROFILE_MACHINING_RATES.threaded_hole_count],
        ['端面攻丝', 'End tapping', '端面タップ', PROFILE_MACHINING_RATES.end_tapping],
      ].map(([cn, en, jp, rate]) => <tr key={cn}><th>{language === 'cn' ? cn : language === 'en' ? en : jp}</th><td>{money(Number(rate))} / {language === 'cn' ? '孔' : language === 'en' ? 'hole' : '穴'}</td></tr>)}</tbody></table>
    </Page>
    <Page number={6} title="金属洞洞板、金属板与金属门" id="catalog-boards">
      <Heading index="03" title="一面墙，也可以有自己的秩序。" text="金属洞洞板用于收纳与展示；金属板适合桌面、层板及定制构件。铝、铁两种材质，按尺寸与厚度计价。" />
      <div className="mkl-color-plate-showcase">
        <figure><img {...catalogImageProps} src="/images/catalog-editorial/color-plates-gloss.jpg" alt="彩色铝板 · 阳极氧化亮光" /><figcaption>彩色铝板 · 阳极氧化亮光</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/catalog-editorial/color-plates-matte.jpg" alt="彩色铝板 · 阳极氧化哑光" /><figcaption>彩色铝板 · 阳极氧化哑光</figcaption></figure>
      </div>
      <div className="mkl-two-products"><figure><img {...catalogImageProps} src={productImage('p1')} alt="铝合金洞洞板" /><figcaption>金属洞洞板 · 铝 / 铁</figcaption></figure><figure><img {...catalogImageProps} src={productImage('p5')} alt="铝板" /><figcaption>金属板 · 铝 / 铁</figcaption></figure><figure><img {...catalogImageProps} src={productImage('p3')} alt="金属门" /><figcaption>金属门</figcaption></figure></div>
      <table className="mkl-table mkl-metal-board-prices"><caption>金属板材价格 · 人民币元 / ㎡</caption><thead><tr><th>材质 / 厚度</th><th>金属洞洞板</th><th>金属板</th></tr></thead><tbody>
        <tr><th>铁 · 1mm</th><td>{money(300)}<small>最低 0.3㎡</small></td><td>{money(250)}<small>最低 0.2㎡</small></td></tr>
        {[2, 5].map(t => <tr key={t}><th>铝 · {t}mm</th><td>{money(PEGBOARD_PRICE_PER_SQM[t])}<small>最低 0.2㎡</small></td><td>{money(ALUMINUM_PLATE_PRICE_PER_SQM[t])}<small>最低 0.2㎡</small></td></tr>)}
      </tbody></table>
      <div className="mkl-callout"><h3>材质、颜色与计费</h3><p>铁材质 Standard、VIP、VIP+ 同价；上表铝材为标准零售价。铝、铁共用喷漆颜色，铝另可选氧化，铁不支持氧化。</p><p>同品类、同材质、同厚度、同颜色累计面积计费：铁洞洞板最低0.3㎡，铁板与铝板材最低0.2㎡；购物车合并计算。</p><p>铁洞洞板最低 {money(90)}，铁板最低 {money(50)}。尺寸单位为 mm。</p></div>
      <p className="mkl-note">铁：1mm；铝：2mm、5mm。洞洞板最长边 ≤3000mm、最短边 ≤1500mm；具体尺寸范围以对应产品页面为准。</p>

<div className="mkl-door-description">      <div className="mkl-callout"><h3>金属门 / 平板门 · 洞洞板门</h3><p>铝板2/5mm、镀锌板1mm，复用上表对应板材价格与最低面积；同类门板累计计费。另加铰链 {money(DOOR_HINGE_UNIT_PRICE)} / 个。</p><p>门高 ≤1500 / ≤2000 / ≤2500 / ≤3000mm，分别配置 2 / 3 / 4 / 5 个铰链。最大单扇 1500 × 3000mm，默认 200mm 居中拉手。</p></div>
      <p className="mkl-note">计价示例：标准价 500 × 2000mm 金属门，面积 1㎡ + 3 个铰链，共 {money(ALUMINUM_PLATE_PRICE_PER_SQM[2] + 3 * DOOR_HINGE_UNIT_PRICE)} / 扇。</p>
</div>
    </Page>
    <Page number="6A" title="金属洞洞板与金属板 · 实景" id="catalog-iron-gallery">
      <Heading index="MATERIAL / IRON" title="把喜欢的日常，留在墙上。" text="1mm 铁洞洞板与铁板 · 彩色喷漆 · 展厅实拍" />
      <div className="mkl-iron-gallery">
        <figure className="mkl-iron-hero"><img {...catalogImageProps} src="/images/catalog-editorial/iron-board-1424.jpg" alt="多色铁洞洞板与铁板组成的展示墙" /><figcaption><b>一面墙，多种生活方式</b><span>洞洞板收纳与平板陈列，自由搭配。</span></figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/catalog-editorial/iron-board-1426.jpg" alt="铁洞洞板孔型与日常收纳细节" /><figcaption><b>金属洞洞板 · 铁</b><span>1mm · ¥300 / ㎡ · 最低计费 0.3㎡</span></figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/catalog-editorial/iron-board-1427.jpg" alt="彩色铁板上的磁吸纪念品陈列" /><figcaption><b>金属板 · 铁</b><span>1mm · ¥250 / ㎡ · 最低计费 0.2㎡</span></figcaption></figure>
      </div>
      <p className="mkl-iron-gallery-note">铝、铁共用喷漆颜色，铁材质不做阳极氧化。Standard / VIP / VIP+ 铁材质同价。图中挂件与陈列物仅作搭配展示，颜色以实物色卡为准。</p>
    </Page>
    <Page number={7} title="BBB 海洋板">
      <Heading index="03" title="木的温度，铝的轮廓。" text="俄罗斯全进口 BBB 海洋板，为框架补上温润的面。" />
      <div className="mkl-two-products"><figure><img {...catalogImageProps} src={productImage('p6')} alt="彩色高定水性漆海洋板" /><figcaption>彩色高定水性漆海洋板</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/marine-board-real.jpg" alt="海洋板与铝型材框架搭配实拍" /><figcaption>海洋板应用实拍</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/birch-marine-board.jpg" alt="俄罗斯进口桦木海洋板" /><figcaption>俄罗斯进口 B/BB 桦木海洋板</figcaption></figure></div>
      <table className="mkl-table"><caption>海洋板原色 · 人民币元 / ㎡</caption>
        <thead><tr><th>规格</th>{MARINE_BOARD_THICKNESSES.map(mm => <th key={mm}>{mm}mm</th>)}</tr></thead>
        <tbody>
          <tr><th>BBB 素板</th>{MARINE_BOARD_THICKNESSES.map(mm => <td key={mm}>{money(MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_plain[mm])}</td>)}</tr>
          <tr><th>BBB 两面 UV 清漆 + 覆膜</th>{MARINE_BOARD_THICKNESSES.map(mm => <td key={mm}>{money(MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film[mm])}</td>)}</tr>
        </tbody>
      </table>
      <p className="mkl-note">海洋板上色另加 {money(MARINE_BOARD_COLORED_SURCHARGE_PER_SQM)} / ㎡，洞洞板打孔另加 {money(MARINE_PEGBOARD_SURCHARGE_PER_SQM)} / ㎡。每块最低计费 {MIN_BOARD_CHARGE_AREA_SQM}㎡，最大尺寸 2440 × 1220mm。</p>
    </Page>
    <Page number={8} title="配件 / 全规格价格" id="catalog-accessories" className="mkl-all-accessories">
      <Heading index="05" title="连接，一页选齐。" text="1515 / 2020 / 3030 / 4040 适配规格 · 人民币元 / 件。本色批量价适用于同一配件明细达到 20 件，不同明细不合并计算。" />
      <div className="mkl-accessory-layout"><figure className="mkl-accessory-reference"><img {...catalogImageProps} src={ACCESSORY_IMAGE} alt="1至10号铝型材连接配件编号识别图" /><figcaption>1–10号配件识别图</figcaption></figure><div className="mkl-accessory-pair"><AccessoryTable start={0} end={Math.ceil(accessoryRows.length / 3)} /><AccessoryTable start={Math.ceil(accessoryRows.length / 3)} end={Math.ceil(accessoryRows.length * 2 / 3)} /><AccessoryTable start={Math.ceil(accessoryRows.length * 2 / 3)} end={accessoryRows.length} /></div></div>
      <p className="mkl-note">1号含配套螺丝，5号含顶丝，2号不含螺丝；其余配件与螺丝按明细选购。请核对配件与型材的适配规格。</p>
    </Page>
    <Page number={9} title="家居与应用" id="catalog-home">
      <Heading index="05" title="把想法，装进日常。" text="从工作室的一面收纳墙，到家中的柜体和展架。产品组合随尺寸、板材、颜色与配件变化。" />
      <img {...catalogImageProps} className="mkl-lifestyle"  src="/images/catalog-editorial/pegboard.jpg" alt="原画册中的洞洞板收纳应用" />
      <div className="mkl-home-products">{['p7', 'p8', 'p9', 'p4'].map(id => { const p = INITIAL_PRODUCTS.find(p => p.id === id)!; return <article key={id}><img {...catalogImageProps} src={p.imageUrl} alt={p.name.cn} /><h3>{p.name.cn}</h3><p>{id === 'p4' ? '尺寸与工艺确认后报价' : '按尺寸与材料配置报价'}</p><a href={shop(id)}>查看产品 ↗</a></article>; })}</div>
      <p className="mkl-note">家居照片为应用参考，不对应固定套装价。定制柜体、展架与相框请通过网站或微信确认完整配置后报价。</p>
    </Page>
    <Page number={10} title="彩色配件 / Color Profiles" className="mkl-story-page">
      <Heading index="06" title="彩色配件 · 一组识别。" text="多款彩色型材端盖、角件与连接件按 1515 / 2020 / 3030 / 4040 规格配套。" />
      <div className="mkl-accessories-gallery">
        <figure><img {...catalogImageProps} src="/images/accessories/color-aluminum-01.jpg" alt="彩色配件全家福 · 总览" /><figcaption>全家福 / 端盖 · 法兰 · 角件 · 盖板</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/color-aluminum-02.jpg" alt="彩色端盖和螺丝 · 多色一字铺" /><figcaption>端盖和螺丝 / 9 色可定制</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/color-aluminum-03.jpg" alt="L 形角件 · 多色一字铺" /><figcaption>彩色1号和5号角码</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/color-aluminum-04.jpg" alt="T 形角件 · 多色一字铺" /><figcaption>L型和T型，彩色7号角码</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/color-aluminum-05.jpg" alt="方盒连接件 · 含螺栓" /><figcaption>彩色9号三通 / 含配套螺栓</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/color-aluminum-06.jpg" alt="装饰边框 · 三色" /><figcaption>彩色2号挤压角码</figcaption></figure>
      </div>
      <p className="mkl-note">颜色以实际色样为准；本批次外另色需 50 件起订。详细规格与适配型材请见配件页或微信确认。</p>
    </Page>
    <Page number={11} title="User Stories" className="mkl-story-page">
      <Heading index="User Stories" title="真实生活，各有秩序。" text="洞洞板应用实景 / 从工作室到家中的一角。" />
      <div className="mkl-story-images"><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-08-05.jpg" alt="工作空间，原画册案例图片" /><figcaption>工作空间</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-08-02.jpg" alt="咖啡角，原画册案例图片" /><figcaption>咖啡角</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-08-03.jpg" alt="彩色洞洞板，原画册案例图片" /><figcaption>彩色洞洞板</figcaption></figure></div>
    </Page>
    <Page number={12} title="洞洞板配件 / Pegboard" className="mkl-story-page">
      <Heading index="07" title="洞洞板配件 · 让墙面也长出秩序。" text="挂钩 · 角件 · 面板盖，配宜家孔通用孔距，10种彩色按房间分区搭配。" />
      <div className="mkl-accessories-gallery-5">
        <figure><img {...catalogImageProps} src="/images/accessories/pegboard-01.jpg" alt="彩色圆头挂钩 · 多色一字铺" /><figcaption>彩色铝合金洞洞板挂杆<br />含配件 1个12元，100个800元</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/pegboard-02.jpg" alt="长方形面板螺丝堵盖 · 多色" /><figcaption>高颜值，高强度，易安装</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/pegboard-06.jpg" alt="挂杆配件和垫片" /><figcaption>专利自锁配件，后装超高强度</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/pegboard-04.jpg" alt="粗挂钩 · 彩色一字排" /><figcaption>短挂钩 2.5元</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/pegboard-05.jpg" alt="单钩细节 · 哑光白" /><figcaption>木板 25元 可定制长度</figcaption></figure>
        <figure><img {...catalogImageProps} src="/images/accessories/pegboard-03.jpg" alt="L 与 T 形角件 · 多色一字铺" /><figcaption>长挂钩 5元</figcaption></figure>
      </div>
      <p className="mkl-note">挂钩与角件按宜家孔通用孔距；颜色以实际色样为准。本批次外另色需 50 件起订。</p>
    </Page>
    <Page number={13} title="极简铝框 & 实木框" className="mkl-story-page mkl-frame-story">
      <Heading index="极简铝框 & 实木框" title="让作品，有自己的边界。" text="金属的利落与木材的温度，为照片、绘画与生活收藏留出位置。" />
      <div className="mkl-story-images"><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-09-03.jpg" alt="极简画框组合，原画册案例图片" /><figcaption>极简画框组合</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-09-01.jpg" alt="边角与材质细节，原画册案例图片" /><figcaption>边角与材质细节</figcaption></figure></div>
      <div className="mkl-frame-price"><b>相框定价 · ¥50 / 米</b><span>按周长计价：价格 = 2 ×（宽 + 高）÷ 1000 × ¥50，宽高单位为 mm。</span><span>例如 500 × 700mm：周长 2.4 米，价格 ¥120。</span></div>
    </Page>
    <Page number={14} title="Gallery View" className="mkl-story-page">
      <Heading index="Gallery View" title="把喜欢，认真装裱。" text="艺术空间陈列 / 从单幅作品到一整面收藏。" />
      <div className="mkl-story-images"><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-10-07.jpg" alt="金属框，原画册案例图片" /><figcaption>金属框</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-10-08.jpg" alt="铝合金包覆木皮框，原画册案例图片" /><figcaption>铝合金包覆木皮框</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-10-09.jpg" alt="实木框样，原画册案例图片" /><figcaption>实木框样</figcaption></figure></div>
    </Page>
    <Page number={15} title="Custom Details" className="mkl-story-page">
      <Heading index="Custom Details" title="细节，回应你的想法。" text="定制案例细节 / 从结构到色彩，让设计落在实处。" />
      <div className="mkl-story-images"><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-12-07.jpg" alt="每根单独包装，无铝屑，原画册案例图片" /><figcaption>每根单独包装，无铝屑</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/paint-sample.jpg" alt="高定水性漆样段" /><figcaption>高定水性漆样段</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/anodizing-sample.jpg" alt="阳极氧化样段" /><figcaption>阳极氧化样段</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-12-09.jpg" alt="打孔精准无毛刺，原画册案例图片" /><figcaption>打孔精准无毛刺</figcaption></figure></div>
    </Page>
    <Page number={16} title="Luxury Living" className="mkl-story-page">
      <Heading index="Luxury Living" title="让定制，融入日常。" text="全屋定制案例 / 收纳、展示与家务空间，按生活的尺度安排。" />
      <div className="mkl-story-images"><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-14-06.jpg" alt="移动收纳，原画册案例图片" /><figcaption>移动收纳</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-14-07.jpg" alt="开放展示架，原画册案例图片" /><figcaption>开放展示架</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-14-08.jpg" alt="家务空间柜体，原画册案例图片" /><figcaption>家务空间柜体</figcaption></figure></div>
    </Page>
    <Page number={17} title="他们都选择了我们" className="mkl-story-page">
      <Heading index="他们都选择了我们" title="不同的空间，同样的用心。" text="从商业空间到家居品牌，与设计师一起探索材料的更多可能。" />
      <div className="mkl-story-images"><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-17-02.jpg" alt="商业空间，原画册案例图片" /><figcaption>商业空间</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-17-03.jpg" alt="家居品牌，原画册案例图片" /><figcaption>家居品牌</figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/story-17-04.jpg" alt="设计师合作，原画册案例图片" /><figcaption>设计师合作</figcaption></figure></div>
    </Page>
    <Page number={18} title="选购与联系" id="catalog-contact">
      <Heading index="06" title="下一步，让它成为你的家。" text="在网站选好材料与尺寸，确认报价与图纸，再安排制作。" />
      <ol className="mkl-order-steps"><li><b>选择材料与颜色</b><p>核对型号、厚度、表面颜色与截面处理。</p></li><li><b>填写尺寸与加工</b><p>尺寸统一使用 mm；注明孔位、攻丝、斜切和数量。</p></li><li><b>核对订单与图纸</b><p>在网站查看完整报价，确认图纸后下单生产。</p></li></ol>
      <div className="mkl-contact"><div><div className="mkl-eyebrow">MENGKAILE HOME</div><h2>萌开了家居</h2><p>官方网站</p><a href="https://mengkaile.top">mengkaile.top</a><p>微信 / 19821200413</p></div></div>
      <div className="mkl-contact-channels"><figure><img {...catalogImageProps} src="/images/wechat-qr.jpg" alt="萌开了微信联系二维码" /><figcaption><b>微信咨询</b><span>扫码确认方案与图纸</span></figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/taobao-qr.jpg" alt="萌开了淘宝店二维码" /><figcaption><b>淘宝店</b><span>使用淘宝扫一扫</span></figcaption></figure><figure><img {...catalogImageProps} src="/images/catalog-editorial/xiaohongshu-qr.jpg" alt="萌开了家居小红书二维码" /><figcaption><b>小红书</b><span>发现更多家居灵感</span></figcaption></figure></div>
      <div className="mkl-price-notes"><h3>价格阅读说明</h3><p>本画册以人民币标价，按材料的米、平方米或件计价。除明确标注的配件批量价外，均为标准零售价。运输费用按实际订单计算。</p><p>画册版本 {CATALOG_EDITION}。HTML 画册和打印保存的 PDF 记录了下载时的价格。下单前请在网站确认当前价格、账户资格、可选规格和库存。</p><p>品牌与应用图片参考《萌开了家居画册2026》。定制项目以双方确认的尺寸、工艺、图纸和最终订单为准。</p></div>
    </Page>
    {member && <ProfilePricePage language={language} membership={membership} user={user} />}
    {member && !vipPlus && <Page number={20} title="VIP · 铝型材专属价格摘要" id="catalog-vip-summary">
      <Heading index="08" title="VIP · 铝型材专属价格" text="人民币元 / 米 · 常用型号价格摘要" />
      <div className="mkl-vip-account"><span>本页专属于 VIP 用户</span><h3>账号手机号：{user.phone || '—'}</h3></div>
      <MemberProfileSummary language={language} membership="vip" />
    </Page>}
    {vipPlus && <><Page number={20} title="VIP+ 专属权益" id="catalog-vip-plus">
      <Heading index="08" title="为你专属，更多选择。" text="VIP+ 用户专属权益 · 本页仅向已登录的 VIP+ 账户提供" />
      <div className="mkl-vip-account"><span>本页专属于 VIP+ 用户</span><h3>账号手机号：{user.phone || '—'}</h3><p>此为该账号的专属权益页，随画册浏览、下载及打印一同附在最后。</p></div>

      <table className="mkl-table mkl-compact"><caption>VIP+ 专享规格与价格 · 人民币元 / ㎡</caption><thead><tr><th>厚度</th>{[1, 2, 3, 4, 5].map(t => <th key={t}>{t}mm</th>)}</tr></thead><tbody><tr><th>铝合金洞洞板</th>{[1, 2, 3, 4, 5].map(t => <td key={t}>{money(VIP_PLUS_PEGBOARD_PRICE_PER_SQM[t])}</td>)}</tr><tr><th>铝板</th>{[1, 2, 3, 4, 5].map(t => <td key={t}>{money(VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM[t])}</td>)}</tr></tbody></table>
      <div className="mkl-callout"><h3>金属门专属价格</h3><p>铝门板按对应平板／洞洞板的VIP+价格；镀锌板所有会员同价，最低面积按对应板材规则，另加铰链 {money(DOOR_HINGE_UNIT_PRICE)} / 个。</p></div>
      <div className="mkl-vip-right">
        <VipAccessoryTable />
        <MemberProfileSummary language={language} membership="vip_plus" />
      </div>
      <p className="mkl-note">板材按块计费，每块最低 {MIN_BOARD_CHARGE_AREA_SQM}㎡。上述权益仅适用于本页所列 VIP+ 账号，下单时以该账号当前资格及网站报价为准。</p>
    </Page>
</>}
  </div>, language);
}

export default function PrintableCatalog({ user, language = 'cn' }: { user?: User | null; language?: Language } = {}) {
  const profilePricing = useProfileMaterialPricing();
  const { catalog: surfaceCatalog } = useColorProcessCatalog();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [printing, setPrinting] = useState(false);
  return localizeCatalog(<main className="mkl-catalog" lang={catalogLocale[language]}>
    <CatalogPages user={user} language={language} profilePricing={profilePricing} surfaceColors={surfaceCatalog.enabled ? surfaceCatalog.colors : surfaceColorSeeds as unknown as SurfaceColor[]} />
    <div className="mkl-toolbar"><div><a href="https://mengkaile.top">萌开了家居</a><span>产品与价格画册 · {CATALOG_EDITION}</span></div><button type="button" data-catalog-print disabled={printing} onClick={async () => { setPrinting(true); try { await printCatalog(); } finally { setPrinting(false); } }}>{printing ? '正在准备图片…' : '打印 / 保存 PDF'}</button></div>
    <div className="mkl-print-help">打印时选择 A4 横向、缩放 100%，关闭浏览器页眉页脚。目标打印机选择「另存为 PDF」。<button type="button" data-catalog-download disabled={downloading} onClick={async () => { setDownloading(true); setDownloadError(''); try { await downloadCatalogHtml(catalogCss, language); } catch { setDownloadError('下载失败，请检查网络后重试。'); } finally { setDownloading(false); } }}>{downloading ? '正在准备下载…' : '下载离线 HTML'}</button>{downloadError && <span role="alert">{downloadError}</span>}</div>

  </main>, language);
}
