import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import PrintableCatalog from '../components/PrintableCatalog';
import { PROFILE_VARIANTS } from '../constants';
import { ACCESSORY_DEFINITIONS } from '../data/accessoryCatalog';
import type { Language } from '../types';
import { catalogLocale, catalogText } from '../utils/catalogLocalization';
import * as boardPricing from '../data/boardPricing';
import { STOREFRONT_SECTIONS } from '../data/storefrontSections';
import { A_PILLAR_MILLING_SPECS } from '../data/aPillarMilling';
import { getProfileCatalogPricingSnapshot } from '../utils/profileMaterialPricing';
import { setProfileMaterialPricing } from '../data/profileMaterialPricing';

// One self-contained HTML snapshot, rendered from the same component/data as #/catalog.
// Run via npm run catalog:html before a deployment so the downloadable snapshot is current.
async function main() {
const root = process.cwd();
// Optional explicit input makes a downloaded server tariff reproducible offline.
// Without it, build snapshots use the documented owner-supplied seed, not a live quote.
if (process.env.PROFILE_PRICING_SNAPSHOT) {
  const snapshot = JSON.parse(await readFile(process.env.PROFILE_PRICING_SNAPSHOT, 'utf8'));
  setProfileMaterialPricing(snapshot.pricing || snapshot);
}
const css = await readFile(path.join(root, 'components/PrintableCatalog.css'), 'utf8');
for (const language of ['cn', 'en', 'jp'] as Language[]) {
let markup = renderToStaticMarkup(<PrintableCatalog language={language} />);
const imageSources = [...new Set([...markup.matchAll(/(?:src|href)="(\/images\/[^\"]+)"/g)].map(m => m[1]))];
for (const src of imageSources) {
  const buffer = await readFile(path.join(root, 'public', src));
  const extension = path.extname(src).slice(1).toLowerCase();
  const mime = extension === 'svg' ? 'image/svg+xml' : extension === 'jpg' ? 'image/jpeg' : `image/${extension}`;
  markup = markup.split(`"${src}"`).join(`"data:${mime};base64,${buffer.toString('base64')}"`);
}
// Offline snapshot cannot download itself from a website-relative URL.
markup = markup.replace(/<a href="\/catalog\/mengkaile-catalog-2026.html" download="">.*?<\/a>/, '');
markup = markup.replace(/<button[^>]*data-catalog-download[^>]*>.*?<\/button>/, '');
const html = `<!doctype html><html lang="${catalogLocale[language]}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${catalogText('萌开了家居', language)} · 2026</title><style>${css}</style></head><body style="margin:0">${markup}<script>
document.querySelector('[data-catalog-print]').addEventListener('click', async function () {
  this.disabled = true; this.textContent = ${JSON.stringify(catalogText('正在准备图片…', language))};
  try {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => undefined)));
    window.print();
  } finally { this.disabled = false; this.textContent = ${JSON.stringify(catalogText('打印 / 保存 PDF', language))}; }
});
</script></body></html>`;
const directory = path.join(root, 'public/catalog');
await mkdir(directory, { recursive: true });
await writeFile(path.join(directory, `mengkaile-catalog-2026${language === 'cn' ? '' : '-' + language}.html`), html);
await writeFile(path.join(root, '.catalog-export/prices.json'), JSON.stringify({
  ...getProfileCatalogPricingSnapshot(),
  accessories: ACCESSORY_DEFINITIONS,
  boards: boardPricing,
  aPillarMilling: A_PILLAR_MILLING_SPECS,
  // 网站自营三板块（洞洞板配件 / 成品家具 / 样品购买）。
  // 网店主数据（eshop）读这个键来把「网店有、网站缺」的缺口标成已补。
  storefrontSections: STOREFRONT_SECTIONS,
}, null, 2));
console.log(`Catalog ${language} exported: ${imageSources.length} embedded images, ${Buffer.byteLength(html)} bytes.`);
}

}
main().catch(error => { console.error(error); process.exitCode = 1; });
