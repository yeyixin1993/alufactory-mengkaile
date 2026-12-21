import React from 'react';
import { Link } from 'react-router-dom';
import { CartItem, Language, ProductType, User } from '../types';
import AccessoryQuoteEditor from './AccessoryQuoteEditor';
import FurnitureConfigurator from './FurnitureConfigurator';

export default function AIGuidanceCard({cards, language, user, onAdd}: {cards:any[]; language:Language; user:User|null; onAdd?:(items:CartItem[])=>void}) {
  const label=(cn:string,en:string,jp:string)=>language==='cn'?cn:language==='jp'?jp:en;
  return <div className="space-y-4 mt-4 whitespace-normal">{cards.map((card,index)=><div key={index} className="rounded-xl border border-slate-200 bg-white p-4">
    {card.kind==='accessory_numbers'&&<img src="/images/accessory/ai-number-guide.png" alt={label('配件编号对照图','Accessory number guide','パーツ番号一覧')} className="w-full max-w-md h-auto"/>}
    {card.kind==='equipment_tree_shop'&&card.url==='https://item.taobao.com/item.htm?ft=t&id=1075424169782'&&<a href={card.url} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white">{label('去淘宝选购设备树','Shop equipment trees on Taobao','淘宝で機材スタンドを選ぶ')}</a>}
    {card.kind==='sample_shop'&&<><a href="https://m.tb.cn/h.jtDqssoOtmO3FF6" target="_blank" rel="noopener noreferrer" className="inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white">{label('打开淘宝店铺 · 色卡 / 样品','Open Taobao · Swatches / Samples','淘宝ショップ · 色見本・サンプル')}</a><p className="mt-3 text-sm text-slate-600">{label('也可以在淘宝搜索「萌开了家居」','Or search Taobao for 萌开了家居','淘宝で「萌开了家居」を検索することもできます')}</p></>}
    {card.kind==='section'&&<><img src={`/images/profile_${/^[\w-]+$/.test(card.model)?card.model:'2020'}.png`} alt={label('型材截面图','Profile cross-section','断面図')} className="max-h-80 mx-auto object-contain"/><Link to="/product/p2" className="text-blue-600">{label('选择其他型材 / 查看截面','Select a profile / cross-section','型材・断面を選択')}</Link></>}
    {card.kind==='accessories'&&<AccessoryQuoteEditor language={language} user={user} product={{id:'accessory',type:ProductType.ACCESSORY,name:{cn:'配件',en:'Accessories',jp:'パーツ'},description:{cn:'',en:'',jp:''},basePrice:0,imageUrl:'/images/accessory/accessory_codes.jpg'}} returnCartPath="/cart" onAddToCart={item=>onAdd?.([item])} onAddBatchToCart={items=>onAdd?.(items)} onUpdateItem={()=>{}}/>}
    {card.kind==='calligraphy_cabinet'&&<Link to="/product/p7" className="inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white">{label('打开宜家舒法特柜子专区','Open IKEA TROFAST cabinet','IKEA TROFAST収納キャビネットを見る')}</Link>}
    {card.kind==='wardrobe'&&<FurnitureConfigurator language={language} type={ProductType.WARDROBE} initialAdvice={card.defaults}/>}
    {card.kind==='alternatives'&&<div className="flex gap-6"><Link to="/product/p3" className="text-blue-600">{label('铝框门','Aluminum frame doors','アルミフレームドア')}</Link><Link to="/product/p6" className="text-blue-600">{label('海洋板','Marine board','マリンボード')}</Link></div>}
    {card.kind==='contact'&&<div className="flex items-center gap-4"><img src="/images/wechat-qr.jpg" alt={label('添加微信二维码','WeChat contact QR','WeChat QRコード')} className="w-28 h-28 object-contain"/><div>{label('加微信，沟通设计与选型','Contact us for design and selection','設計・選定のご相談')}<br/><strong>WeChat: 19821200413</strong></div></div>}
  </div>)}</div>;
}
