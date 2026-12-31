// Run after npm run build with Playwright and Chromium available. All browser
// requests are fulfilled from dist or the in-memory shop below.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'http://127.0.0.1:3000';
const id = 'pdf-order-1';
const number = 'ORD20261229001';
const token = 'test-order-pdf';
const address = {
  id: 'address-1', recipient_name: '测试收件人', phone: '13900000001',
  province: '上海', detail: '上海市浦东新区测试路 1 号', isDefault: true,
};
const user = { id: 'pdf-customer', phone: address.phone, username: 'PDF 测试', addresses: [address] };
let cart = [{
  id: 'row-1', product_id: 'p2', product_type: 'PROFILE', product_name: '铝型材',
  quantity: 2, unit_price: 10, total_price: 20,
  config: {
    cartEntryId: 'row-1', variantId: '2020', length: 500, colorId: 'natural',
    holes: [], tapping: { left: [false], right: [false] },
  },
}];
const queued = { status: 'queued', progress: 0, with_price: false, without_price: false };
let job = queued;
let order;
let retries = 0;
const submissions = [];
const pdfRequests = [];
const downloads = [];
const errors = [];
const headers = {
  'access-control-allow-origin': origin,
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
};

async function intercept(route) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  const method = request.method();
  const reply = (json, status = 200) => route.fulfill({ status, json, headers });
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
  if (path.endsWith('/auth/me')) return reply({ user });
  // Exercise the supported JSON transport so the submitted options can be inspected.
  if (path.endsWith('/auth/public-key')) return reply({}, 404);
  if (path.endsWith('/cart')) return reply({ items: cart });
  if (path.endsWith('/cart/sync')) {
    cart = request.postDataJSON().items;
    return reply({ items: cart });
  }
  if (path.endsWith('/cart/clear')) {
    cart = [];
    return reply({ success: true });
  }
  if (path.endsWith('/payments/config')) return reply({ methods: {} });
  if (path.includes('/orders') && request.headers().authorization !== 'Bearer ' + token) {
    errors.push('Missing customer authorization for ' + path);
    return reply({}, 401);
  }
  if (path.endsWith('/orders') && method === 'POST') {
    const payload = request.postDataJSON();
    submissions.push(payload);
    cart = payload.remaining_cart_items ?? [];
    order = {
      ...payload, id, order_number: number, user_id: user.id, address,
      status: 'pending', created_at: '2026-12-29T09:00:00+08:00',
    };
    return reply({ order: { ...order, pdf_status: job } }, 201);
  }
  if (path.endsWith('/orders/' + id) && method === 'GET') return reply({ ...order, pdf_status: job });
  if (path.endsWith('/orders/' + id + '/pdf/status') && method === 'GET') {
    return job ? reply(job) : reply({}, 503);
  }
  if (path.endsWith('/orders/' + id + '/pdf/retry') && method === 'POST') {
    retries++;
    job = queued;
    return reply(job);
  }
  if (path.endsWith('/orders/' + id + '/pdf') && method === 'GET') {
    const withoutPrice = url.searchParams.get('without_price') === '1';
    pdfRequests.push(withoutPrice);
    if (!(withoutPrice ? job.without_price : job.with_price)) return reply({}, 404);
    return route.fulfill({
      contentType: 'application/pdf', headers,
      body: '%PDF-1.4\n% ' + (withoutPrice ? 'factory' : 'customer') + '\n%%EOF\n',
    });
  }
  if (path.includes('/orders/') && method !== 'GET') {
    errors.push('Unexpected order write ' + method + ' ' + path);
    return reply({}, 405);
  }
  const file = resolve(dist, '.' + (path === '/' ? '/index.html' : decodeURIComponent(path)));
  if (url.origin === origin && file.startsWith(resolve(dist) + sep) && (await stat(file).catch(() => null))?.isFile()) {
    return route.fulfill({ path: file });
  }
  return reply({}, 404);
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', acceptDownloads: true,
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'authToken', value: token }] }] },
  });
  page.setDefaultTimeout(12_000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => { errors.push(dialog.message()); void dialog.dismiss(); });
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await page.route('**/*', intercept);
  await page.goto(origin + '/#/cart');
  await page.getByText(address.recipient_name, { exact: false }).first().waitFor();
  await page.getByRole('button', { name: /去支付/ }).click();
  await page.waitForURL(origin + '/#/payment/' + id);

  // The job stays queued until the payment controls are usable. Checkout
  // cannot rely on a file being ready or the customer downloading anything.
  const pay = page.getByRole('button', { name: /前往支付宝支付/ });
  await pay.waitFor();
  assert.ok(await pay.isEnabled());
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].pdf_options.language, 'cn');
  assert.equal(submissions[0].items[0].quantity, 2);
  assert.ok(!JSON.stringify(submissions[0]).includes('pdf_base64'));
  assert.deepEqual(downloads, []);
  assert.deepEqual(pdfRequests, []);

  const panel = page.getByTestId('order-pdf-progress');
  const progress = value => panel.locator(`[role="progressbar"][aria-valuenow="${value}"]`).waitFor();
  const withPrice = panel.getByRole('button', { name: '下载含价版' });
  const withoutPrice = panel.getByRole('button', { name: '下载无价版' });
  await progress(0);
  assert.ok(await withPrice.isDisabled() && await withoutPrice.isDisabled());
  job = { ...queued, status: 'rendering', progress: 37 };
  await progress(37);
  job = null;
  await panel.getByText(/正在重连/).waitFor();
  assert.ok(await pay.isEnabled());
  job = { ...queued, status: 'failed', progress: 65, with_price: true };
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await progress(65);
  assert.ok(await withPrice.isEnabled() && await withoutPrice.isDisabled());
  await panel.getByRole('button', { name: '重试生成' }).click();
  await progress(0);
  assert.equal(retries, 1);
  job = { status: 'ready', progress: 100, with_price: true, without_price: true };
  await progress(100);
  assert.deepEqual(downloads, []);
  for (const [button, suffix] of [[withPrice, '.pdf'], [withoutPrice, '_no_price.pdf']]) {
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    assert.equal(download.suggestedFilename(), number + suffix);
    assert.equal(await download.failure(), null);
  }
  assert.deepEqual(pdfRequests, [false, true]);
  assert.equal(submissions.length, 1, 'Retrying a PDF must never place another order');
  assert.deepEqual(errors, []);
  console.log('PASS Checkout reaches payment while PDFs queue, recovers progress, retries once and downloads both editions without uploading.');

  // Print an archived order from before invoice fields existed. Exercise the
  // real admin dialog and built template, with all data served from memory.
  const board = {
    product_type: 'MARINE_BOARD', product_name: '海洋板', quantity: 1,
    product_id: 'panel', unit_price: 18, total_price: 18,
    config: { width: 600, height: 330, thickness: 18 },
  };
  const snapshot = {
    shipping_address: { ...address, address_detail: address.detail },
    shipping: { method: '到付', fee: 0, overlength_fee: 0 }, amounts: { total: 39.5 },
    items: [board, { ...board, config: { ...board.config, cabinetDoor: true, hingePositions: [90, 240] } }],
  };
  await page.route(origin + '/admin/index.html', route => route.fulfill({
    path: fileURLToPath(new URL('../alufactory-backend/admin/index.html', import.meta.url)),
  }));
  await page.route(origin + '/api/auth/me', route => route.fulfill({ json: { user: { ...user, is_admin: true } } }));
  await page.route(origin + '/api/admin/statistics', route => route.fulfill({ json: { total_revenue: 0 } }));
  await page.route(origin + '/api/admin/orders/' + id + '/json', route => route.fulfill({ json: {
    order_number: number, order_json: snapshot, print_date: '2026-12-29', print_options: {},
  } }));
  await page.goto(origin + '/admin/index.html');
  await page.evaluate(orderId => window.openLocalOrderFiles(orderId), id);
  const dialog = page.locator('dialog[open]');
  assert.equal(await dialog.getByText('外形图 DWG').count(), 1, 'A hinged door is not plain stock');
  const printouts = await dialog.evaluate(async el => {
    const win = el.querySelector('iframe').contentWindow;
    const output = [];
    win.print = () => output.push(win.document.querySelector('.factory-sheet').textContent);
    const [priced, unpriced] = el.querySelectorAll('.btn-primary');
    const first = priced.onclick();
    if (!unpriced.disabled) throw new Error('Both editions share the same print frame');
    await first;
    await unpriced.onclick();
    win.renderSheet = async () => false;
    await unpriced.onclick();
    return output;
  });
  assert.equal(printouts.length, 2, 'An unsafe work order must never be printed');
  assert.match(printouts[0], /39\.50/);
  assert.match(printouts[0], /订单与明细差额/);
  assert.doesNotMatch(printouts[1], /[¥￥]|39\.50|订单与明细差额/);
  for (const [name, signature] of [['PDF', '%PDF-'], ['DWG', 'AC1015']]) {
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByText('外形图 ' + name).click()]);
    const bytes = await readFile(await download.path());
    assert.equal(bytes.subarray(0, signature.length).toString(), signature);
  }
  assert.deepEqual(errors, []);
  console.log('PASS Legacy order prints, protected work orders, rectangular board PDF and DWG files.');
} finally {
  await browser.close();
}
