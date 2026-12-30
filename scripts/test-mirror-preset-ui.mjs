// Run after npm run build. Exercise transitions on the same mounted React panel.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'http://127.0.0.1:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      const path = resolve(dist, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
      if (url.origin === origin && path.startsWith(resolve(dist) + sep) && (await stat(path).catch(() => null))?.isFile()) {
        return route.fulfill({ path });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    const errors = [];
    context.on('page', page => page.on('pageerror', error => {
      errors.push(error.message);
      console.error(error.message);
    }));
    const page = await context.newPage();
    const panelFor = p => p.getByTestId('diy-light-custom-panel').filter({ visible: true }).first();
    const checkMirror = async panel => {
      await panel.getByTestId('mirror-accessory-color-section').waitFor({ timeout: 10000 });
      assert.match(await panel.getByTestId('diy-light-landed-price').innerText(), /[1-9]/);
      await panel.getByTestId('mirror-acc-color-natural').click();
      await panel.getByTestId('mirror-acc-color-follow').click();
    };
    await page.goto(origin + '/#/diy-designer?mode=light&preset=open-rack');
    const panel = panelFor(page);
    for (const rack of ['wardrobe-closet', 'printer-rack', 'open-rack']) {
      await panel.getByTestId('diy-light-preset-mirror').click();
      await checkMirror(panel);
      await panel.getByTestId('diy-light-preset-' + rack).click();
      await panel.getByTestId('mirror-accessory-color-section').waitFor({ state: 'detached' });
      assert.equal(await panel.count(), 1);
    }
    const direct = await context.newPage();
    await direct.goto(origin + '/#/diy-designer?mode=light&preset=mirror');
    await checkMirror(panelFor(direct));
    const home = await context.newPage();
    await home.goto(origin + '/#/');
    const mirrorCard = home.locator('div.group').filter({ has: home.getByAltText('铝型材镜框', { exact: true }) });
    const [opened] = await Promise.all([
      context.waitForEvent('page'),
      mirrorCard.getByRole('button', { name: '调尺寸与配色' }).click(),
    ]);
    await checkMirror(panelFor(opened));
    assert.deepEqual(errors, []);
    console.log('PASS mirror switching, direct link and home card at ' + width + 'px');
    await context.close();
  }
} finally {
  await browser.close();
}
