// Run after npm run build with Playwright and Chromium installed. Every request
// (including auth, customer projects and the cart) is intercepted in memory.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'http://127.0.0.1:3000';
const guestKey = 'mengkaile:diy-draft:v1:guest';
const user = { id: 'projects-ui', username: '项目测试', phone: '13900000001', addresses: [] };
const rail = n => ({
  id: 'rail-' + n, kind: 'profile', variantId: '2020', name: '2020', colorId: 'natural',
  length: 400 + n * 100, quantity: 1, position: [0, 300 + n * 80, 0], rotation: [0, 0, 0],
  holes: [], tappingLeft: true, tappingRight: false,
});
const guest = { format: 'mengkaile-diy-draft', schemaVersion: 1, items: [rail(1), rail(2)] };
const errors = [];

async function mockStore(page) {
  const projects = new Map();
  const store = { projects, cart: [{
    id: 'catalog', product_id: 'p2', product_name: '铝型材', product_type: 'PROFILE', quantity: 2, unit_price: 10,
    config: { cartEntryId: 'catalog', variantId: '2020', length: 400, colorId: 'natural', holes: [], tapping: {left:[false],right:[false]} },
  }] };
  let nextId = 0;
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const reply = (json, status = 200) => route.fulfill({ json, status });
    const path = url.pathname;
    if (path.endsWith('/auth/login') && method === 'POST') return reply({ user, access_token: 'mock-token' });
    const project = path.match(/\/designer\/projects(?:\/([^/]+))?$/);
    if (project || /\/(auth\/me|cart|cart\/sync)$/.test(path)) {
      if (req.headers().authorization !== 'Bearer mock-token') {
        errors.push('Missing authentication on ' + path);
        return reply({}, 401);
      }
      if (path.endsWith('/auth/me')) return reply({ user });
      if (path.endsWith('/cart/sync') && method === 'PUT') {
        store.cart = req.postDataJSON().items;
        return reply({ items: store.cart });
      }
      if (path.endsWith('/cart')) return reply({ items: store.cart });
      const id = project?.[1];
      if (!id && method === 'GET') return reply({ projects: [...projects.values()].map(v => v.project), limit: 50 });
      const now = new Date().toISOString();
      if (!id && method === 'POST') {
        const { name, document } = req.postDataJSON();
        const project = { id: 'id-' + ++nextId, name, revision: 1, itemCount: document.items.length, createdAt: now, updatedAt: now };
        projects.set(project.id, { project, document });
        return reply({ project }, 201);
      }
      const saved = projects.get(id);
      if (!saved) return reply({ code: 'project_not_found', error: '找不到项目' }, 404);
      if (method === 'GET') return reply(saved);
      const body = req.postDataJSON();
      if (body.revision !== saved.project.revision) return reply({ code: 'revision_conflict', error: '版本已更新' }, 409);
      if (method === 'DELETE') {
        projects.delete(id);
        return reply({ success: true });
      }
      if (method === 'PUT') {
        if (body.document) saved.document = body.document;
        if (body.name) saved.project.name = body.name;
        saved.project.itemCount = saved.document.items.length;
        saved.project.revision++;
        saved.project.updatedAt = now;
        return reply({ project: saved.project });
      }
    }
    const file = resolve(dist, '.' + (path === '/' ? '/index.html' : decodeURIComponent(path)));
    if (url.origin === origin && file.startsWith(dist) && (await stat(file).catch(() => null))?.isFile()) {
      return route.fulfill({ path: file });
    }
    return reply({}, 404);
  });
  return store;
}

async function check(browser, width) {
  const mobile = width < 700;
  const page = await browser.newPage({
    viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: guestKey, value: JSON.stringify(guest) }] }] },
  });
  page.on('pageerror', error => errors.push(error.message));
  const store = await mockStore(page);
  const id = name => page.getByTestId(name);
  const projects = id('diy-projects');
  const dialog = id('projects-dialog');
  const closed = () => dialog.waitFor({ state: 'hidden' });
  const parts = n => page.locator('.designer-total').getByText(n + ' 个零件', { exact: true }).waitFor({ state: 'attached' });
  const saved = name => projects.filter({hasText:name}).getByText('已保存', { exact:true }).waitFor();
  const undo = page.locator('.designer-toolbar [aria-label="撤销"]');
  const open = async name => {
    await projects.click();
    await id('project-open').filter({hasText:name}).click();
  };
  const submit = async name => {
    await id('project-name').fill(name);
    await id('project-submit').click();
  };
  const append = async n => {
    const doc = { format:'mengkaile-diy', schemaVersion:2, coordinateUnit:'mm', items:[rail(n)] };
    await page.locator('input[type=file][accept*=".json"]').setInputFiles({
      name:'extra.json', mimeType:'application/json', buffer: Buffer.from(JSON.stringify(doc)),
    });
    await id('diy-import-append').click();
    await id('json-keep-tapping').click();
    await projects.getByText('未保存', {exact:true}).waitFor();
  };
  const toCart = async (name, expectedCount, update=false) => {
    if (mobile) await page.locator('.designer-tabs').getByText('属性').click();
    const synced = page.waitForResponse(response => response.url().endsWith('/cart/sync') && response.ok()
      && response.request().postDataJSON().items.filter(i=>i.config.designerProjectName===name).length===expectedCount);
    await page.getByRole('button',{name:update ? /更新购物车中的项目/ : /加入购物车/}).first().click();
    await id('cart-project').filter({hasText:name}).waitFor();
    await synced;
  };
  const named = name => id('cart-project').filter({hasText:name});
  const lengths = key => store.projects.get(key).document.items.map(item=>item.length).sort();
  const cartLengths = key => store.cart.filter(i=>i.config.designerCloudProjectId===key).map(i=>i.config.length).sort();
  const a = '储物架', b = '移动柜';
  try {
    await page.goto(origin + '/#/diy-designer');
    await parts(2);
    await id('diy-save').click();
    await id('project-login').click();
    if (mobile) {
      // The incoming guest design must not silently clobber an existing account draft.
      await page.evaluate(({accountKey, draft}) => localStorage.setItem(accountKey,JSON.stringify(draft)),
        {accountKey:'mengkaile:diy-draft:v1:user:'+user.id, draft:{...guest, dirty:true,items:[rail(8)]}});
    }
    const login = page.locator('form').filter({has:page.locator('input[type=password]')});
    await login.locator('input[type=text]').fill(user.phone);
    await login.locator('input[type=password]').fill('mock-password');
    await login.locator('button[type=submit]').click();
    if (mobile) {
      await parts(1);
      await id('project-discard').click();
    }
    await submit(a);
    await saved(a);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),guestKey),null);
    assert.deepEqual(lengths('id-1'),[500,600]);
    assert.equal(store.projects.get('id-1').document.format,'mengkaile-diy');
    await append(3);
    await id('diy-save').click();
    await saved(a);
    assert.equal(store.projects.size,1);
    assert.equal(store.projects.get('id-1').project.revision,2);
    assert.deepEqual(lengths('id-1'),[500,600,700]);
    await page.reload();
    await saved(a);
    await parts(3);

    await projects.click();
    await id('project-copy').click();
    await submit('另一个设计');
    await saved('另一个设计');
    await projects.click();
    await dialog.getByRole('button',{ name:'重命名 另一个设计' }).click();
    await submit(b);
    await id('project-open').filter({ hasText:b }).waitFor();
    assert.equal(store.projects.size,2);
    await page.keyboard.press('Escape');
    await closed();
    await saved(b);
    await append(4);
    await projects.click();
    await id('project-new').click();
    await dialog.getByRole('button',{name:'取消'}).click();
    await closed();
    await parts(4);
    assert.deepEqual(lengths('id-2'),[500,600,700]);
    await open(a);
    await id('project-save-switch').click();
    await closed();
    await saved(a);
    assert.deepEqual(lengths('id-2'),[500,600,700,800]);
    assert.deepEqual(lengths('id-1'),[500,600,700]);
    assert(await undo.isDisabled(), 'Switching projects must reset undo history');
    await projects.click();
    await id('project-new').click();
    await closed();
    await parts(0);
    assert(await undo.isDisabled());
    await open(b);
    await closed();
    await parts(4);
    await id('diy-clear-design').click();
    await page.getByRole('alertdialog').getByRole('button',{name:'确认清空'}).click();
    await parts(0);
    await page.reload();
    await projects.filter({hasText:b}).getByText('未保存',{exact:true}).waitFor();
    await parts(0);
    await open(a);
    await id('project-discard').click();
    await closed();
    await parts(3);
    assert.equal(store.projects.get('id-2').project.itemCount,4);
    assert(await undo.isDisabled());

    await toCart(a,3);
    await named(a).getByRole('button',{name:/再次设计/}).click();
    await open(b);
    await id('project-discard').click();
    await closed();
    await parts(4);
    await toCart(b,4);
    await named(a).getByRole('button',{name:/再次设计/}).click();
    await parts(3);
    await append(5);
    await toCart(a,4,true);
    assert.equal(await id('cart-project').count(),2);
    assert.deepEqual(cartLengths('id-1'),[500,600,700,900]);
    assert.deepEqual(cartLengths('id-2'),[500,600,700,800]);
    assert.equal(store.cart.find(i=>i.config.cartEntryId==='catalog')?.quantity,2);
    assert.deepEqual(lengths('id-1'),[500,600,700], 'Cart updates must not change saved projects');

    await named(a).getByRole('button',{name:/再次设计/}).click();
    await parts(4);
    await projects.click();
    await dialog.getByRole('button',{name:'删除项目 '+b}).click();
    await id('project-confirm-delete').click();
    await dialog.getByText('1 / 50').waitFor();
    assert(!store.projects.has('id-2'));
    assert.deepEqual(cartLengths('id-2'),[500,600,700,800]);
    await page.keyboard.press('Escape');
    await closed();
    // Simulate a newer save in another tab. Recovery as a copy preserves both scenes.
    store.projects.get('id-1').project.revision++;
    await id('diy-save').click();
    await dialog.getByRole('alert').filter({hasText:'已在别处更新'}).waitFor();
    await id('project-copy').click();
    await submit('备份');
    await saved('备份');
    assert.deepEqual(lengths('id-1'),[500,600,700]);
    assert.deepEqual(lengths('id-3'),[500,600,700,900]);
    assert.deepEqual(errors,[]);
    console.log('PASS: project lifecycle, draft return, dirty guards, cart isolation and conflicts at', width);
  } catch (error) {
    console.error('Failed at',width,page.url(),errors,(await page.locator('body').innerText()).slice(-540));
    throw error;
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
try {
  await check(browser,1440);
  await check(browser,390);
} finally {
  await browser.close();
}
