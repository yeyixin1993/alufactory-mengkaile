// After npm run build, run with Playwright and Chromium available. All requests
// are intercepted, including the simulated signed-in account's cart writes.
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'http://127.0.0.1:3000';
const draftKey = 'mengkaile:diy-draft:v1:guest';
const cartKey = 'mengkaile_cart_cache_v1:guest';
const draft = {
  format: 'mengkaile-diy-draft', schemaVersion: 1,
  items: [500, 800].map((length, i) => ({
    id: 'rail' + i, kind: 'profile', name: '2020', variantId: '2020', quantity: 1, length,
    position: [0, 500 + i * 80, 0], rotation: [0, 0, 0], colorId: 'natural',
    holes: [], tappingLeft: true, tappingRight: false,
  })),
  provenance: { channel: 'parametric_template', documentId: 'test' },
  finishedFurniture: { category: 'finished_furniture', productId: 'p9', source: 'display_rack_3_0', pricingModel: 'display_rack_3_0', totalPriceCny: 9988 },
  manufacturingAcknowledgement: { signature: 'fixture' },
};
const cart = [2, 3].map((quantity, i) => ({
  id: 'row' + i, quantity, totalPrice: quantity * 10,
  product: { id: 'p2', type: 'PROFILE', name: { cn: '铝型材' }, basePrice: 10 },
  config: {
    variantId: '2020', length: 500, colorId: 'natural', cartEntryId: 'row' + i,
    // One incomplete preview must not prevent clearing the cart.
    ...(i ? { holes: [], tapping: { left: [false], right: [false] } } : {}),
  },
}));

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function open(width, storage, api = () => null) {
  const page = await browser.newPage({
    viewport: { width, height: 844 }, isMobile: width < 700, hasTouch: width < 700,
    storageState: { cookies: [], origins: [{ origin, localStorage: Object.entries(storage).map(([name, value]) => ({ name, value })) }] },
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const reply = api(url.pathname, request);
    if (reply) return route.fulfill(reply);
    const path = resolve(dist, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (url.origin === origin && path.startsWith(dist) && (await stat(path).catch(() => null))?.isFile()) {
      return route.fulfill({ path });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  return page;
}

const read = (page, key) => page.evaluate(k => localStorage.getItem(k), key);
const accept = page => page.getByRole('alertdialog').getByRole('button', { name: '确认清空' }).click();

async function checkClear(width) {
  const page = await open(width, { [draftKey]: JSON.stringify(draft), [cartKey]: JSON.stringify(cart) });
  const dialog = page.getByRole('alertdialog');
  const clear = page.getByTestId('diy-clear-design');
  const total = page.locator('.designer-total');
  await page.goto(origin + '/#/diy-designer');
  await total.getByText(/9988\.00/).waitFor();
  await page.getByTestId('diy-save').click();
  await page.getByTestId('project-login').waitFor();
  await page.keyboard.press('Escape');
  const before = JSON.parse(await read(page, draftKey));
  const beforeCart = await read(page, cartKey);
  await clear.click();
  assert.match(await dialog.innerText(), /全部 2 个零件/);
  assert.equal(await page.locator(':focus').innerText(), '取消');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await clear.isEnabled());
  await clear.click();
  await accept(page);
  await total.getByText('0 个零件').waitFor();
  assert.equal(await read(page, draftKey), null);
  assert.equal(await read(page, cartKey), beforeCart);
  await page.locator('.designer-toolbar [aria-label="撤销"]').click();
  await total.getByText(/9988\.00/).waitFor();
  await page.getByTestId('diy-save').click();
  await page.getByTestId('project-login').waitFor();
  await page.keyboard.press('Escape');
  const after = JSON.parse(await read(page, draftKey));
  for (const key of ['items', 'finishedFurniture', 'provenance', 'manufacturingAcknowledgement']) {
    assert.deepEqual(after[key], before[key]);
  }
  await page.locator('.designer-toolbar [aria-label="重做"]').click();
  await total.getByText('0 个零件').waitFor();
  if (width >= 700) {
    // The empty canvas has no selection. Shortcuts and buttons share its history.
    for (const [undo, redo] of [['Control+z', 'Control+Shift+z'], ['Meta+z', 'Meta+Shift+z'], ['Control+z', 'Control+y']]) {
      await page.keyboard.press(undo);
      await total.getByText(/9988\.00/).waitFor();
      await page.keyboard.press(redo);
      await total.getByText('0 个零件').waitFor();
    }
    await page.getByTestId('diy-toolbar-drill').click();
    const drillOptions = page.getByRole('dialog').locator('select').first().locator('option');
    assert.deepEqual(await drillOptions.evaluateAll(options => options.map(option => option.value)),
      ['through', 'countersunk', 'threaded'], '3D drilling offers standard holes only');
    await page.keyboard.press('Control+z');
    await page.getByRole('dialog').getByRole('button', { name: '取消' }).click();
    assert.ok(await clear.isDisabled(), 'A modal blocks canvas shortcuts');
    await page.getByTestId('diy-language-switcher').focus();
    await page.keyboard.press('Control+z');
    assert.ok(await clear.isDisabled(), 'Form controls keep native undo');
    await page.getByTestId('designer-ai-input').focus();
    await page.keyboard.press('Meta+z');
    assert.ok(await clear.isDisabled(), 'Typing in the assistant must not change the canvas');
  }
  await page.reload();
  await clear.waitFor();
  assert.ok(await clear.isDisabled());
  await page.getByTestId('designer-ai-input').fill('新增一根2020型材长800mm');
  await page.getByTestId('designer-ai-send').click();
  await page.getByTestId('designer-ai-confirm').click();
  await page.waitForFunction(key => !!localStorage.getItem(key), draftKey);
  const fresh = JSON.parse(await read(page, draftKey));
  assert.equal(fresh.provenance.channel, 'manual_designer');
  assert.equal(fresh.finishedFurniture, null);
  assert.equal(fresh.manufacturingAcknowledgement, null);

  await page.goto(origin + '/#/cart');
  const clearCart = page.getByTestId('clear-cart');
  await clearCart.click();
  const saved = await read(page, draftKey);
  assert.match(await dialog.innerText(), /2 项商品，共 5 件/);
  await dialog.getByRole('button', { name: '取消' }).click();
  await clearCart.click();
  await accept(page);
  const empty = page.getByRole('heading', { name: '购物车为空' });
  await empty.waitFor();
  await page.reload();
  await empty.waitFor();
  assert.equal(await read(page, draftKey), saved);
  await page.close();
}

async function checkCloudRetry() {
  let failRead = true, failWrite = true;
  let rows = cart.map(({ id, quantity, config }) => ({ id, quantity, config, product_id: 'p2', product_type: 'PROFILE', unit_price: 10 }));
  const page = await open(390, { authToken: 'fixture', 'mengkaile_cart_cache_v1:demo': JSON.stringify(cart) }, (url, request) => {
    if (url.endsWith('/auth/me')) return { json: { user: { id: 'demo', username: 'Demo', addresses: [] } } };
    if (url.endsWith('/cart')) return failRead ? { status: 503, json: {} } : { json: { items: rows } };
    if (url.endsWith('/cart/sync')) {
      const { items } = request.postDataJSON();
      if (!items.length && failWrite) return { status: 500, json: {} };
      rows = items;
      return { json: { items } };
    }
  });
  await page.goto(origin + '/#/cart');
  const retry = page.getByRole('button', { name: '重试同步' });
  await retry.waitFor();
  assert.ok(await page.getByTestId('clear-cart').isDisabled());
  failRead = false;
  await retry.click();
  await page.getByTestId('clear-cart').click();
  await accept(page);
  await retry.waitFor();
  assert.equal(rows.length, 2);
  failWrite = false;
  const sent = page.waitForResponse(r => r.url().endsWith('/cart/sync') && r.ok());
  await retry.click();
  await sent;
  assert.deepEqual(rows, []);
  await page.close();
}

try {
  await checkClear(390);
  await checkClear(1440);
  await checkCloudRetry();
  assert.deepEqual(errors, []);
  console.log('PASS: design and cart clearing, keyboard undo/redo, focus guards, draft isolation, reload and account sync retry.');
} finally {
  await browser.close();
}
