// Run against the local designer with VITE_API_URL=/api and STEP backend.
// Uses an isolated guest context. No remote services or persistent orders.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://127.0.0.1:3000';
const draft = {
  format: 'mengkaile-diy-draft', schemaVersion: 1,
  items: ['2020','3030'].map((variantId,i)=>({
    id:'rail'+i,kind:'profile',name:variantId,variantId,length:600+i*200,quantity:i+1,
    position:[0,350+i*140,0],rotation:[0,0,0],colorId:'natural',holes:[],tappingLeft:true,tappingRight:true,
  })).concat([{id:'board',kind:'marine_board',name:'marine_board',quantity:1,
    width:400,height:900,thickness:12,position:[0,550,200],rotation:[0,0,0],colorId:'wood_natural'}]),
};
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args:['--enable-unsafe-swiftshader'] });
const errors=[];
let file;
// Intercept the actual storefront order request and replay only in a temporary,
// in-memory Flask test app. The browser cannot forward the order to a server.
async function checkOrder(page,cart,total){
  await page.route(origin+'/api/orders', async route=>{
    const body=execFileSync(process.env.STEP_PYTHON || 'python3',['-B','-c',`
from tempfile import TemporaryDirectory
import json,sys
from app import create_app
with TemporaryDirectory() as directory:
    app=create_app('testing',instance_path=directory)
    assert app.config['SQLALCHEMY_DATABASE_URI']=='sqlite:///:memory:'
    client=app.test_client()
    login=client.post('/api/auth/register',json=dict(username='step-test',phone='13900000001',password='test-password'))
    token=login.get_json()['access_token']
    response=client.post('/api/orders',json=json.load(sys.stdin),headers={'Authorization':'Bearer '+token})
    assert response.status_code==201,response.get_json()
    order=response.get_json()['order']
    assert order['source_attribution']['channel']=='step_assembly'
    assert len(order['items'])==3
    print(json.dumps(response.get_json()))
`],{cwd:'alufactory-backend',input:route.request().postData(),encoding:'utf8'}).trim().split('\n').at(-1);
    await route.fulfill({status:201,contentType:'application/json',body});
  });
  const result=await page.evaluate(async({cart,total})=>{
    const {ApiService}=await import('/services/apiService.ts');
    return ApiService.createOrder({items:cart,subtotal:total,total,shippingFee:0,
      address:{recipient_name:'STEP 测试',phone:'13900000001',province:'上海',detail:'测试地址'}});
  },{cart,total});
  assert.equal(result.total,total);
  assert.ok(result.orderNumber);
}
async function test(mobile){
  const page=await browser.newPage({
    viewport:{width:mobile?390:1440,height:900},isMobile:mobile,hasTouch:mobile,
    storageState:{cookies:[],origins:[{origin,localStorage:mobile?[]:[{name:'mengkaile:diy-draft:v1:guest',value:JSON.stringify(draft)}]}]},
  });
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const {origin:host,pathname}=new URL(r.request().url());
    if(host===origin && (!pathname.startsWith('/api/') || pathname.startsWith('/api/designer/step/'))) return r.continue();
    return r.fulfill({status:404,json:{}});
  });
  const loc=id=>page.getByTestId(id);
  async function open(){
    const more=page.locator('.designer-more');
    await loc('diy-step-menu').waitFor({state:'attached'});
    if(!await loc('diy-step-menu').isVisible())await more.click();
    const toolbar=page.locator('.designer-toolbar');
    assert.equal(await loc('diy-step-menu').count(),1);
    assert.equal(await toolbar.locator('.designer-json + [data-testid="diy-step-menu"] + [data-testid="diy-load-maycad"]').count(),1);
    assert.equal(await toolbar.locator('input[accept*=".xlsx"], [data-testid="diy-excel-menu"], [data-testid="diy-load-excel"]').count(),0);
    assert.doesNotMatch(await toolbar.innerText(),/Excel/i);
    await loc('diy-json-menu').click();
    assert.equal(await toolbar.locator('.designer-json button').count(),4);
    await loc('diy-step-menu').click();
    assert.equal(await loc('diy-json-menu').getAttribute('aria-expanded'),'false');
    await loc('step-format').waitFor();
    assert.equal(await loc('step-format').inputValue(),'step');
    assert.deepEqual(await loc('step-format').locator('option').allTextContents(),['.step','.stp']);
    assert.doesNotMatch(await page.locator('body').innerText(),/\.dae|collada/i);
  }
  async function download(id,ext){
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:40000}),loc(id).click()]);
    assert.ok(d.suggestedFilename().endsWith('.'+ext));
    const bytes=await readFile(await d.path());
    assert.ok(bytes.toString('ascii',0,13)==='ISO-10303-21;');
    return bytes;
  }
  try {
    await page.goto(origin+'/#/diy-designer',{waitUntil:'domcontentloaded'});
    await open();
    const total=page.locator('.designer-total');
    const old=await total.innerText();
    if(!mobile){
      file=await download('step-export','step');
      console.log('STEP export',file.length,old);
      await open();
    }
    async function load(){
      await page.locator('input[accept*=".step"]').setInputFiles({name:'renamed.stp',mimeType:'model/step',buffer:file});
      await loc('step-review-row').first().waitFor();
      assert.equal(await loc('step-review-row').count(),draft.items.length);
      assert.deepEqual(await loc('step-model').evaluateAll(nodes=>nodes.map(n=>n.value).sort()),['2020','3030','marine_board']);
      assert.equal(await loc('step-apply').isEnabled(),false);
      assert.equal(await page.locator('dialog').evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
      if (!mobile) {
        const color = loc('step-color').first();
        await loc('step-verified').check();
        await color.selectOption('orange');
        assert.equal(await loc('step-verified').isChecked(),false);
        assert.equal(await loc('step-apply').isEnabled(),false);
        await color.selectOption('natural');
      }
      await loc('step-verified').check();
      await loc('step-apply').click();
    }
    await load();
    if(!mobile){
      await loc('diy-import-cancel').click();
      assert.equal(await total.innerText(),old);
      await open();
      await load();
      await loc('diy-import-replace').click();
    }
    await total.getByText(/3 个零件/).waitFor({state:'attached'});
    console.log(mobile?'mobile':'desktop',await total.innerText());
    if(!mobile)assert.equal(await total.innerText(),old);
    await page.getByRole('button',{name:/加入购物车/}).first().click();
    await loc('clear-cart').waitFor();
    const cart=await page.evaluate(async()=>{
      const {decodeCachedArray}=await import('/utils/cartCache.ts');
      return decodeCachedArray(localStorage.getItem('mengkaile_cart_cache_v1:guest'));
    });
    assert.deepEqual(cart.map(row=>row.quantity).sort(),[1,1,2]);
    assert.equal(cart.reduce((sum,row)=>sum+row.totalPrice,0),111);
    assert.ok(JSON.stringify(cart).includes('step_assembly'));
    console.log('cart',cart.map(i=>[i.quantity,i.totalPrice]));
    if(!mobile){
      await checkOrder(page,cart,111);
      await page.getByRole('button',{name:/在设计器里查看/}).first().click();
      await page.locator('.designer-total').getByText(/111\.00/).waitFor();
      await page.goto(origin+'/#/pegboard-cad');
      await loc('peg-step-format').waitFor();
      assert.equal(await loc('peg-step-format').inputValue(),'step');
      assert.doesNotMatch(await page.locator('body').innerText(),/\.dae|collada/i);
      await loc('peg-step-format').selectOption('stp');
      console.log('pegboard STP bytes',(await download('peg-step-export','stp')).length);
    }
  }catch(e){
    console.log(errors,(await page.locator('body').innerText()).slice(-300),(await page.locator('dialog').allInnerTexts()).join(' ').slice(-255));
    throw e;
  }finally{await page.close();}
}
try {
  await test(false);
  await test(true);
  assert.deepEqual(errors,[]);
  console.log('PASS STEP browser exchange, review, pricing, guest cart and pegboard');
}finally{await browser.close();}
