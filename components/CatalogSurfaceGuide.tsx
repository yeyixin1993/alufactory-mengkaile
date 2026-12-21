import React from 'react';
import { catalogText } from '../utils/catalogLocalization';
import type { Language } from '../types';
import { SURFACE_PROCESSES, type SurfaceColor, type SurfaceProcess, type CutEnd } from '../data/profileColorProcesses';

type CatalogColor = SurfaceColor & { allowedCutEndsByProcess?: Partial<Record<SurfaceProcess, CutEnd[]>> };
const words = {
  cn: { title: '颜色 × 工艺 × 截面', lead: '先选颜色与工艺，再对应前页的米价。表内为当前开放选项与单根长度上限。', color: '颜色', natural: '本色', colored: '同色', both: '本色 / 同色', limit: '最长', metal: '截面本色', painted: '截面同色', metalNote: '表面有颜色，切口露出银白铝色。', paintedNote: '表面与切口均为所选颜色。', advantage: '优点', tradeoff: '需留意', sandblast: '喷砂，是表面质感的一部分。', sandblastNote: '阳极氧化与高定水性漆均先做喷砂处理，形成细腻纹理；涂装前的喷砂有助于增强附着。', foot: '“同色”即截面彩色。— 表示未开放。金色与苹果金为同一颜色；咖啡（氧化）与摩卡咖（水性漆）为不同选项。颜色以实物色样为准。', sale: '彩色截面本色：黑、金、灰、亮银默认喷砂阳极氧化，最长 3 米；砂纹另按表选。其他非砂纹彩色仅开放截面同色。' },
  en: { title: 'Color × process × cut ends', lead: 'Choose a color and process, then use the preceding price table. Cells show offered cut ends and maximum piece length.', color: 'Color', natural: 'Natural', colored: 'Colored', both: 'Natural / colored', limit: 'Max.', metal: 'Natural cut ends', painted: 'Colored cut ends', metalNote: 'Colored surfaces with exposed silver aluminum at the cuts.', paintedNote: 'The surface and cut ends share the chosen color.', advantage: 'Strengths', tradeoff: 'Considerations', sandblast: 'Sandblasting shapes the surface.', sandblastNote: 'Anodizing and custom water-based painting both start with sandblasting for a fine texture. Blasting before painting helps adhesion.', foot: '— Not offered. Gold / Apple Gold is one color. Anodized Coffee differs from water-based Mocha. Refer to physical samples for color.', sale: 'Natural cut ends: black, gold, gray and bright silver default to sandblasted anodizing, up to 3 m. Textured options are listed separately. Other non-textured colors offer colored ends only.' },
  jp: { title: '色 × 表面処理 × 切断面', lead: '色と処理を選び、前ページのメートル単価をご確認ください。各欄は購入可能な断面処理と単材の最大長です。', color: '色', natural: '素地', colored: '同色', both: '素地 / 同色', limit: '最大', metal: '切断面は素地', painted: '切断面も同色', metalNote: '表面はカラー、切り口はアルミの銀白色。', paintedNote: '表面と切り口を選択した色に仕上げます。', advantage: '長所', tradeoff: '留意点', sandblast: 'サンドブラストが生む質感。', sandblastNote: 'アルマイトと特注水性塗装はいずれも前処理にサンドブラストを採用。細かな質感を生み、塗装前の処理は密着性を高めます。', foot: '— は取扱なし。ゴールドとアップルゴールドは同一色。アルマイトのコーヒー色と水性塗装のモカは別色です。実物の色見本をご確認ください。', sale: 'カラーの素地断面：黒・金・グレー・ブライトシルバーは標準でサンドブラストアルマイト、最大3m。砂目は表を参照。その他のカラーは同色断面のみ。' },
};
const processCopy = {
  anodized: {
    cn: ['自然金属光泽，耐磨性较好；可搭配拉丝等效果。', '不同批次可能有色差，部分颜色的耐光性有限；长度按颜色区分。'],
    en: ['Natural metallic luster and good wear resistance; compatible with brushed effects.', 'Shade may vary between batches; some colors have limited lightfastness. Length depends on color.'],
    jp: ['自然な金属光沢と耐摩耗性。ヘアライン等の表現も可能。', 'ロット間の色差や、一部の色の耐光性に留意。最大長は色によります。'],
  },
  water_based: {
    cn: ['色彩表现稳定，批次间色差较小；可搭配不同材质配件。', '耐磨性通常略逊于氧化；采用喷砂预处理增强附着，仍需避免硬物刮碰。'],
    en: ['Consistent color with smaller batch variations; can coordinate with accessories of other materials.', 'Usually less wear-resistant than anodizing. Sandblasting improves adhesion; avoid sharp impacts and scratches.'],
    jp: ['色が安定し、ロット間の差が比較的小さい。異素材の部品とも色を合わせやすい。', '耐摩耗性は通常アルマイトにやや劣ります。ブラストで密着性を高めますが、強い擦傷は避けてください。'],
  },
  textured: {
    cn: ['价格经济，砂纹触感，耐磨。', '仅截面本色；涂层会增加厚度，部分紧配合配件需先确认适配。'],
    en: ['Economical, with a textured feel and good wear resistance.', 'Natural cut ends only. Added coating thickness may affect tight-fitting accessories; check fit first.'],
    jp: ['経済的で、砂目の手触りと耐摩耗性が特長。', '断面は素地のみ。塗膜の厚みで一部の嵌合部品が入らない場合があるため、適合確認が必要です。'],
  },
};

function CutEndDrawing({ colored }: { colored: boolean }) {
  return <svg viewBox="0 0 136 48" aria-hidden="true"><path d="M6 19 101 5 130 19 35 34Z" fill="#67928b"/><path d="M6 19 35 34 35 47 6 32Z" fill={colored ? '#3f726b' : '#ced5d5'}/><path d="M35 34 130 19 130 32 35 47Z" fill="#24534c"/><path d="m13 24 15 8v6l-15-8Z" fill={colored ? '#1c5149' : '#899a98'}/></svg>;
}

export function CatalogSurfaceGuide({ language, colors }: { language: Language; colors: CatalogColor[] }) {
  const t = words[language];
  const groups = new Map<string, CatalogColor[]>();
  colors.filter(c => c.active && c.mappingStatus === 'confirmed').forEach(color => {
    const key = JSON.stringify(SURFACE_PROCESSES.map(p => color.allowedProcesses.includes(p.id) ? [color.allowedCutEndsByProcess?.[p.id], color.maxLengthMmByProcess?.[p.id]] : null));
    groups.set(key, [...(groups.get(key) || []), color]);
  });
  return <>
    <div className="mkl-surface-heading"><span>COLOR & FINISH GUIDE</span><h2>{t.title}</h2><p>{t.lead}</p></div>
    <div className="mkl-surface-swatches">
      <figure><img loading={typeof window === 'undefined' ? undefined : 'lazy'} decoding="async" src="/images/catalog-editorial/water-based-swatches.jpg" alt="高定水性漆实物色样" /><figcaption>{language === 'cn' ? '高定水性漆 · 实物色样' : language === 'en' ? 'Custom water-based paint · physical swatches' : '特注水性塗装・実物色見本'}</figcaption></figure>
      <figure><img loading={typeof window === 'undefined' ? undefined : 'lazy'} decoding="async" src="/images/catalog-editorial/anodizing-swatches.jpg" alt="阳极氧化实物色样" /><figcaption>{language === 'cn' ? '喷砂阳极氧化 · 实物色样' : language === 'en' ? 'Sandblasted anodizing · physical swatches' : 'サンドブラストアルマイト・実物色見本'}</figcaption></figure>
    </div>
    <div className="mkl-surface-layout">
      <div className="mkl-surface-options">
        <div className="mkl-cut-legend">{[false, true].map(colored => <div key={String(colored)}><CutEndDrawing colored={colored}/><section><b>{colored ? t.painted : t.metal}</b><p>{colored ? t.paintedNote : t.metalNote}</p></section></div>)}</div>
        <table className="mkl-surface-matrix"><thead><tr><th>{t.color}</th>{SURFACE_PROCESSES.map(p => <th key={p.id}>{p.name[language]}</th>)}</tr></thead><tbody>
          {[...groups.values()].map(group => <tr key={group[0].id}><th>{group.map(c => catalogText(c.name[language] || c.name.cn, language)).join(language === 'en' ? ', ' : '、')}</th>{SURFACE_PROCESSES.map(p => {
            const color = group[0];
            if (!color.allowedProcesses.includes(p.id)) return <td key={p.id} className="unavailable">—</td>;
            const ends = color.allowedCutEndsByProcess?.[p.id] || p.allowedCutEnds;
            const label = ends.length > 1 ? t.both : ends[0] === 'natural' ? t.natural : t.colored;
            return <td key={p.id}><b>{label}</b><small>≤ {(color.maxLengthMmByProcess?.[p.id] || 3150) / 1000} m</small></td>;
          })}</tr>)}
        </tbody></table>
        <p className="mkl-surface-sale">{t.sale}</p>
        <p className="mkl-surface-footnote">{t.foot}</p>
      </div>
      <aside className="mkl-surface-benefits">
        <div className="mkl-sandblast-note"><h3>{t.sandblast}</h3><p>{t.sandblastNote}</p></div>
        {SURFACE_PROCESSES.map((p, index) => <article key={p.id}><div className="mkl-process-title"><span>0{index + 1}</span><h3>{p.name[language]}</h3></div><p><b>{t.advantage}</b>{processCopy[p.id][language][0]}</p><p><b>{t.tradeoff}</b>{processCopy[p.id][language][1]}</p></article>)}
        <article className="mkl-product-surface-note"><h3>{language === 'cn' ? '其他产品的工艺范围' : language === 'en' ? 'Other product finishes' : '他の製品の表面処理'}</h3><p>{language === 'cn' ? '铝板、洞洞板：氧化／水性漆，氧化任意一边按颜色限长。海洋板、木框：本色不上色，彩色仅水性漆。铝框同型材；包木皮无上色选项。' : language === 'en' ? 'Aluminum plates / pegboards: anodizing or water-based paint; anodizing limits both dimensions. Marine boards / wood frames: unpainted or water-based paint. Aluminum frames follow profiles; veneer has no coating option.' : 'アルミ板・ペグボード：アルマイト／水性塗装。アルマイトは各辺に色別上限。マリン板・木枠：無着色／水性塗装。アルミ枠は形材と同じ。木皮は着色なし。'}</p><p>{language === 'cn' ? '配件不做砂纹。2、3、7号及1515的9号：氧化／水性漆；其他彩色配件仅水性漆。所有选择仍须符合该颜色支持的工艺。' : language === 'en' ? 'No textured coating on accessories. Nos. 2, 3, 7 and No. 9 in 1515: anodizing or water-based paint; other colored parts: water-based only. Color availability still applies.' : '部品は砂目不可。2・3・7号と1515の9号はアルマイト／水性塗装。他のカラー部品は水性のみ。色ごとの対応処理に従います。'}</p></article>
      </aside>
    </div>
  </>;
}

export function ProfilePriceLegend({ language }: { language: Language }) {
  const entries = language === 'cn' ? [
    ['银白', '喷砂阳极氧化 · 最长 3 米'],
    ['彩色截面本色', '黑 / 金 / 灰 / 亮银：默认氧化；砂纹另选'],
    ['彩色截面同色', '按颜色选氧化 / 水性漆；长度见第 05 页'],
  ] : language === 'en' ? [
    ['Silver white', 'Sandblasted anodizing · up to 3 m'], ['Colored / natural ends', 'Black, gold, gray, bright silver: anodizing by default; textured options separate'], ['Colored / colored ends', 'Anodizing or water-based paint; lengths on page 05'],
  ] : [
    ['銀白', 'サンドブラストアルマイト・最大3m'], ['カラー・素地断面', '黒・金・灰・亮銀は標準でアルマイト。砂目は別選択'], ['カラー・同色断面', '色ごとにアルマイト／水性塗装。最大長は05ページへ'],
  ];
  return <div className="mkl-price-legend">{entries.map(([title, detail], i) => <div key={title}><span>{String.fromCharCode(65 + i)}</span><section><b>{title}</b><small>{detail}</small></section></div>)}</div>;
}
