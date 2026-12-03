import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,channel:'chrome'});
for (const tier of ['vip']) {
const p=await browser.newPage();
await p.goto(`http://127.0.0.1:3000/catalog/${tier==='standard'?'mengkaile-catalog-2026.html':`check-${tier}-.html`}`);
await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))});
await p.emulateMedia({media:'print'});
console.log(tier,await p.locator('.mkl-page').evaluateAll(es=>es.map((e,i)=>({page:i+1,id:e.id,height:e.clientHeight,scroll:e.scrollHeight,bodyBottom:e.querySelector('.mkl-page-body')?.getBoundingClientRect().bottom,footer:e.querySelector('.mkl-folio')?.getBoundingClientRect().top}))));
await p.pdf({path:`output/pdf/catalog-${tier}-check.pdf`,preferCSSPageSize:true,printBackground:true});
await p.locator('#catalog-color-guide').screenshot({path:`tmp/pdfs/${tier}-p5.png`});
await p.close();}
await browser.close();
