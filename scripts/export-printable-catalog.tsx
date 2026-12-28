import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { execFileSync } from 'node:child_process';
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

const RASTER_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const PILLOW_BATCH_WEBP_SCRIPT = `
import base64, io, json, pathlib, sys
from PIL import Image, ImageOps

payload = json.loads(sys.stdin.read())
max_dim = int(payload.get("maxDim", 1200))
quality = int(payload.get("quality", 80))
results = {}

for src, abs_path in payload["files"].items():
    raw = pathlib.Path(abs_path).read_bytes()
    with Image.open(io.BytesIO(raw)) as img:
        img = ImageOps.exif_transpose(img)
        has_alpha = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
        img = img.convert("RGBA" if has_alpha else "RGB")
        if img.width > max_dim or img.height > max_dim:
            img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        img.save(out, format="WEBP", quality=quality, method=4)
        webp_bytes = out.getvalue()
    if len(webp_bytes) < len(raw):
        results[src] = "data:image/webp;base64," + base64.b64encode(webp_bytes).decode("ascii")

sys.stdout.write(json.dumps(results))
`;

async function buildEmbeddedImageDataUris(root: string, sources: string[]): Promise<Map<string, string>> {
  const dataUriMap = new Map<string, string>();
  const rasterFiles: Record<string, string> = {};

  for (const src of sources) {
    const ext = path.extname(src).slice(1).toLowerCase();
    const absPath = path.join(root, 'public', src);
    if (RASTER_EXTENSIONS.has(ext)) {
      rasterFiles[src] = absPath;
    } else {
      const buffer = await readFile(absPath);
      const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      dataUriMap.set(src, `data:${mime};base64,${buffer.toString('base64')}`);
    }
  }

  if (Object.keys(rasterFiles).length > 0) {
    try {
      const stdout = execFileSync('python3', ['-c', PILLOW_BATCH_WEBP_SCRIPT], {
        input: JSON.stringify({ files: rasterFiles, maxDim: 1200, quality: 80 }),
        encoding: 'utf8',
        maxBuffer: 128 * 1024 * 1024,
      });
      const compressed = JSON.parse(stdout) as Record<string, string>;
      for (const [src, uri] of Object.entries(compressed)) {
        dataUriMap.set(src, uri);
      }
    } catch (err) {
      console.warn('Pillow WebP compression unavailable; falling back to original image bytes:', (err as Error).message);
    }

    for (const [src, absPath] of Object.entries(rasterFiles)) {
      if (dataUriMap.has(src)) continue;
      const buffer = await readFile(absPath);
      const ext = path.extname(src).slice(1).toLowerCase();
      const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      dataUriMap.set(src, `data:${mime};base64,${buffer.toString('base64')}`);
    }
  }

  return dataUriMap;
}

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
const languages: Language[] = ['cn', 'en', 'jp'];
const markupsByLang = new Map<Language, string>();
const allImageSources = new Set<string>();

for (const language of languages) {
  // React 19 hoists `<link rel="preload" as="image" href="/images/...">` tags before the markup.
  // Stripping them before base64 substitution prevents embedding every image twice in the offline HTML.
  const rawMarkup = renderToStaticMarkup(<PrintableCatalog language={language} />);
  const markup = rawMarkup.replace(/<link rel="preload" as="image" href="\/images\/[^"]+"[^>]*\/>/g, '');
  markupsByLang.set(language, markup);
  for (const match of markup.matchAll(/(?:src|href)="(\/images\/[^\"]+)"/g)) {
    allImageSources.add(match[1]);
  }
}

const dataUriBySrc = await buildEmbeddedImageDataUris(root, [...allImageSources]);

for (const language of languages) {
let markup = markupsByLang.get(language)!;
for (const [src, dataUri] of dataUriBySrc.entries()) {
  if (markup.includes(`"${src}"`)) {
    markup = markup.split(`"${src}"`).join(`"${dataUri}"`);
  }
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
console.log(`Catalog ${language} exported: ${dataUriBySrc.size} embedded images, ${Buffer.byteLength(html)} bytes.`);
}

}
main().catch(error => { console.error(error); process.exitCode = 1; });
