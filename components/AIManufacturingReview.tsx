import { aiProfileSurfaceMetadata } from '../utils/aiProfileSurface';
import { profileSnapshotColorLabel, profileSnapshotFinishLabel } from '../utils/profileSurfaceSnapshot';
import {useAIText} from '../utils/aiLocale';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import ProfileEditor from './ProfileEditor';
import { Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CartItem, ProfileConfig, ProfileSide, User } from '../types';
import { INITIAL_PRODUCTS } from '../constants';
import ProfileVisualizer from './ProfileVisualizer';
import { ApiService } from '../services/apiService';
const AIProfile3D = React.lazy(() => import('./AIProfile3D'));
export function configuration(row:any, accessories:string):ProfileConfig {
  return {...aiProfileSurfaceMetadata(row.spec),length:row.spec.length,variantId:row.spec.model,colorId:row.spec.color,
    finish:row.spec.color==='natural'?'oxidized':row.spec.section==='colored'?'powder':'electrophoretic',
    holes:row.holes,tapping:row.spec.tapping_ports || {left:[['left','both'].includes(row.spec.tapping)],right:[['right','both'].includes(row.spec.tapping)]},
    miterCut:row.miter_cut||undefined,unitPrice:row.unit_price,
    remark:row.spec.remark || (accessories==='self_purchase'?'AI加工已确认；配件由客户自行购买。':accessories==='later'?'AI加工已确认；本单仅型材，配件稍后另配。':'AI加工已确认；本单仅包含型材。')};
}
export default function AIManufacturingReview({review,requestId,visitorToken,onAdd,onEdited,user,active=true}:{user?:User|null;onEdited?:(result:any)=>void;active?:boolean;review:any;requestId:string;visitorToken:string;cart?:CartItem[];onAdd?:(items:CartItem[],mode?:'append'|'replace')=>void;onReply?:(text:string)=>void}) {
  const {language,tr}=useAIText();
  const [index,setIndex]=useState(0), [side,setSide]=useState<ProfileSide>('A');
  const [checked,setChecked]=useState<number[]>([]), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const navigate=useNavigate();
  const [editing,setEditing]=useState(false);
  const [editorDrafts,setEditorDrafts]=useState<CartItem[]>([]);
  const [editError,setEditError]=useState('');
  const [saving,setSaving]=useState(false);
  const configs=useMemo(()=>review.items.map((row:any)=>configuration(row,review.accessories)),[review]);
  if(!configs.length)return null;
  const config=configs[index]||configs[0];
  const allChecked=checked.length===configs.length;
  const add=async()=>{
    setBusy(true);setError('');
    try{
      const fresh=await ApiService.aiRequest('/quote',{request_id:requestId,visitor_token:visitorToken,for_cart:true,confirmed:true,profile_only:true});
      const rows=fresh.quote.items||[fresh.quote];
      if(rows.length!==review.items.length||rows.some((r:any,i:number)=>r.unit_price!==review.items[i].unit_price))throw new Error(tr("价格已更新，请在聊天中重新确认报价。"));
      const product=INITIAL_PRODUCTS.find(p=>p.id==='p2');if(!product||!onAdd)throw new Error(tr("购物车暂不可用"));
      // 购物车支持部分加入，AI 清单固定追加到原有商品之后，不再弹覆盖询问。
      onAdd(rows.map((r:any,i:number)=>({id:`ai-confirmed-${requestId}-${i}`,product,quantity:r.spec.quantity,totalPrice:r.subtotal,config:configuration(fresh.review.items[i],fresh.review.accessories)})),'append');
      navigate('/cart');
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  };
  return <div className="ai-machining-review">
    <div className="ai-review-visual-header"><label>{tr("型材")}<select aria-label={tr("查看清单项")} value={index} onChange={e=>{setIndex(Number(e.target.value));setSide('A');}}>{review.items.map((r:any,i:number)=><option key={i} value={i}>{i+1}. {r.spec.model} / {r.spec.length}mm × {r.spec.quantity}</option>)}</select></label><span>{checked.length}/{configs.length} {tr("已核对")}</span></div>
    {config.surfaceProcess && <p className="mb-3 text-sm font-bold text-slate-700">{profileSnapshotColorLabel(config, language)} · {profileSnapshotFinishLabel(config, language)}</p>}
    <React.Suspense fallback={<p>{tr("加载立体图…")}</p>}><AIProfile3D config={config}/></React.Suspense>
    {active&&<div className="flex justify-end mb-2"><button type="button" disabled={busy} className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-600" onClick={()=>{setEditError('');setEditing(true);}}><Pencil size={15}/>{tr("编辑加工")}</button></div>}
    {editing&&createPortal(<div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={tr("编辑型材加工")}>
      <div className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl bg-white p-2 sm:p-4">
        <p className="px-4 py-2 text-sm text-slate-500">{language==='cn'?`第 ${index+1} 项 · 本项 ${review.items[index].spec.quantity} 根同步修改；保存后重新计算报价。`:language==='en'?`Item ${index+1} · Changes apply to all ${review.items[index].spec.quantity} pieces. Saving recalculates the quote.`:`項目 ${index+1}・${review.items[index].spec.quantity} 本すべてに反映し、保存後に再見積りします。`}</p>
        {editError&&<p role="alert" className="px-4 py-2 text-red-600">{editError}</p>}
        <ProfileEditor language={language} product={INITIAL_PRODUCTS.find(p=>p.id==='p2')!} user={user} initialItem={{id:'ai-editor',product:INITIAL_PRODUCTS.find(p=>p.id==='p2')!,config,quantity:review.items[index].spec.quantity,totalPrice:review.items[index].subtotal}} draftProfiles={editorDrafts} setDraftProfiles={setEditorDrafts} onAddBatchToCart={()=>{}} onUpdateItem={()=>{}} saving={saving} onCancelConfiguration={()=>{if(!saving)setEditing(false);}} onSaveConfiguration={async item=>{
          setSaving(true);setEditError('');
          try{const result=await ApiService.aiRequest('/edit-profile',{request_id:requestId,visitor_token:visitorToken,source_index:review.items[index].source_index??index,revision:review.revision||0,config:item.config});onEdited?.(result);setChecked([]);setEditing(false);}
          catch(e:any){setEditError(e.message||tr("保存失败，请重试。"));}finally{setSaving(false);}
        }}/>
      </div>
    </div>,document.body)}
    <ProfileVisualizer config={config} selectedSide={side} onSideChange={setSide} tapLabel={tr("端面攻丝")} showSideSelector/>
    <details className="ai-machining-details"><summary>{tr("加工标注")}</summary>
      <p>{tr("左端攻丝")}{config.tapping.left.filter(Boolean).length} · {tr("右端攻丝")} {config.tapping.right.filter(Boolean).length}</p>
      {config.holes.map(h=><p key={h.id}>{h.side} · {language==='cn'?'距左端':language==='en'?'from left end':'左端から'} {h.positionMm}mm · {{through:tr("通孔"),countersunk:tr("沉头孔"),threaded:tr("螺纹孔")}[h.type]} {h.threadSize||''}</p>)}
      {config.miterCut&&<p>{tr("45°斜切")}: {(['left','right'] as const).filter(end=>config.miterCut?.[end].enabled).map(end=>`${end==='left'?tr("左端"):tr("右端")} ${config.miterCut![end].side} 面 ${config.miterCut![end].direction==='up'?tr("向上"):tr("向下")}`).join('；')}</p>}
      {!review.can_confirm&&!review.ready&&<p>{tr("未明确的孔位或斜切未画出，请在对话中补充。")}</p>}
    </details>
    {active?<div className="ai-review-confirmation">
      <label className="ai-quote-ack"><input type="checkbox" disabled={busy} checked={checked.includes(index)} onChange={e=>setChecked(prev=>e.target.checked?Array.from(new Set([...prev,index])):prev.filter(i=>i!==index))}/>{tr("确认本项配置")}</label>
      <label className="ai-quote-ack"><input type="checkbox" disabled={busy} checked={allChecked} onChange={e=>setChecked(e.target.checked?configs.map((_:any,i:number)=>i):[])}/>{tr("一键确认全部型材")}</label>
      <button className="ai-add-config" disabled={busy||!allChecked} onClick={()=>void add()}>{busy?tr("正在核对…"):tr("加入购物车")}</button>
      <small>{tr("本次仅加入型材，配件可自行购买或稍后另配。")}</small>
     </div>:<p className="ai-review-old">{tr("历史方案，请在最新回复中确认。")}</p>}
    {error&&<p role="alert" className="ai-confirm-error">{error}</p>}
  </div>;
}
