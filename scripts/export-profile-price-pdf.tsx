import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { PROFILE_VARIANTS } from '../constants';
import { PROFILE_PRICING_WEIGHTS } from '../data/profileMaterialPricing';
import { getProfilePricePerMeter, hasProfilePricingWeight } from '../utils/profileMaterialPricing';
import type { CanonicalMembershipLevel } from '../utils/membership';

const money = (value: number) => `¥${Number(value.toFixed(2))}`;

const TIER_LABEL: Record<CanonicalMembershipLevel, string> = {
  standard: '标准零售价',
  vip: 'VIP 会员价',
  vip_plus: 'VIP+ 会员价',
};

// 与 catalog 第四页完全一致的版式：横版 A4、mkl-page 结构、6 列型材价格表，一页放完。
function PricePage({ tier }: { tier: CanonicalMembershipLevel }) {
  return createElement('section', { className: 'mkl-page', id: 'catalog-profiles' },
    createElement('header', { className: 'mkl-running' },
      createElement('span', null, '萌开了家居 / ALUMEN'),
      createElement('span', null, '铝型材规格与价格'),
    ),
    createElement('div', { className: 'mkl-page-body' },
      createElement('div', { className: 'mkl-heading' },
        createElement('div', { className: 'mkl-eyebrow' }, '02 / COLLECTION'),
        createElement('h2', null, '从一根线条开始。'),
        createElement('p', null, '按长度定制，用于收纳、家具框架、展示与空间构造。以下为材料米价，加工另计。'),
      ),
      createElement('table', { className: 'mkl-table mkl-profile-table' },
        createElement('caption', null, `${TIER_LABEL[tier]} · 人民币元 / 米`),
        createElement('thead', null, createElement('tr', null,
          createElement('th', null, '型号'),
          createElement('th', null, '喷砂氧化银白'),
          createElement('th', null, '彩色截面本色'),
          createElement('th', null, '彩色截面同色'),
          createElement('th', null, '壁厚 mm'),
          createElement('th', null, '米重 kg/m'),
        )),
        createElement('tbody', null,
          PROFILE_VARIANTS.map((p) => createElement('tr', { key: p.id },
            createElement('th', null, p.name + (!hasProfilePricingWeight(p.id) ? ' *' : '')),
            createElement('td', null, money(getProfilePricePerMeter(p.id, 'oxidized', tier))),
            createElement('td', null, money(getProfilePricePerMeter(p.id, 'electrophoretic', tier))),
            createElement('td', null, money(getProfilePricePerMeter(p.id, 'powder', tier))),
            createElement('td', null, p.wallThickness.toFixed(1)),
            createElement('td', null, PROFILE_PRICING_WEIGHTS[p.id]?.toFixed(3) ?? '—'),
          )),
        ),
      ),
    ),
    createElement('footer', { className: 'mkl-folio' },
      createElement('span', null, 'mengkaile.top'),
      createElement('span', null, '产品与价格画册 · 2026.11'),
      createElement('b', null, '04'),
    ),
  );
}

// 复刻 catalog 第四页的样式（横版 A4 landscape，品牌色），单页自包含。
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

const html = (tier: CanonicalMembershipLevel) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>萌开了家居 · 铝型材价格 · ${TIER_LABEL[tier]}</title><style>${CSS}</style></head>
<body>${renderToStaticMarkup(createElement(PricePage, { tier }))}</body></html>`;

const tiers: CanonicalMembershipLevel[] = ['standard', 'vip', 'vip_plus'];
const outDir = 'outputs/profile-price-pdf';
for (const tier of tiers) {
  writeFileSync(`${outDir}/profile-price-${tier}.html`, html(tier));
}
console.log(`生成 3 份 HTML：${tiers.map(t => `profile-price-${t}.html`).join(' / ')}`);
