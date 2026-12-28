import React, { useRef, useState } from 'react';
import { CartItem, Language, Product } from '../types';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import LegacyFrameQuoteEditor from './LegacyFrameQuoteEditor';
import ProductSurfaceSelector from './ProductSurfaceSelector';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { availableProductSurfaceColors, getProductSurfaceError, selectProductSurface, type ProductSurfaceKind, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';
import { COMMON_CODES, FRAME_WRAPS, WRAP_PHOTOS, CHAMFER_PHOTO, FRAME_MATS, FRAME_MAT_REFERENCE, FRAME_PROFILE_OPTIONS, FRAME_PHOTOGRAPHY, FRAME_FINISH_PHOTOGRAPHY, framePhotoKey, framePreviewColor, FRAME_MAT_PHOTOGRAPHY, type FrameMaterial } from '../data/frameSimulationCatalog';
import { calculateFrameUnitPrice } from '../utils/framePricing';
import { frameOrderSize, frameInnerSize, photoRatio, sizeForPhoto, croppedAreaFraction, validateFrameSimulation, readFramePhoto, rotateFramePhoto, compactFrameArtworkForCart, type FrameSimulation } from '../utils/frameSimulation';
import FrameSimulationPreview from './FrameSimulationPreview';
import './FrameSimulation.css';

type Props = { language: Language; product: Product; initialItem?: CartItem; onSave: (item:CartItem)=>void; saving?:boolean };
const kindFor = (kind:FrameMaterial):ProductSurfaceKind => kind==='aluminum'?'aluminum_frame':kind==='wood'?'wood_frame':'veneered_frame';
const defaults = ():FrameSimulation => ({ version:1,artworkWidth:300,artworkHeight:400,ratioLocked:true,fit:'contain',positionX:50,positionY:50,material:'aluminum',styleId:'slim',profileId:'frame-350',profileModel:'350',mat:{enabled:false,colorId:'warm-white',top:40,right:40,bottom:40,left:40},previewRimMm:8,previewOnly:true });

export default function FrameQuoteEditor(props:Props) {
  // Legacy outer-size orders must not be silently converted into artwork/inner sizes.
  if (props.initialItem && !(props.initialItem.config as any)?.frameSimulation) return <LegacyFrameQuoteEditor {...props}/>;
  return <FrameStudio {...props}/>;
}

function FrameStudio({language,product,initialItem,onSave,saving=false}:Props) {
  const c = (initialItem?.config || {}) as any;
  const [s,setS] = useState<FrameSimulation>(()=>c.frameSimulation || defaults());
  const [quantity,setQuantity] = useState(initialItem?.quantity || 1);
  const [step,setStep] = useState(0);
  const [busy,setBusy] = useState(false), [error,setError] = useState('');
  const uploadSequence = useRef(0), fileInput = useRef<HTMLInputElement>(null), preview = useRef<SVGSVGElement>(null);
  const {catalog} = useColorProcessCatalog();
  const [surface,setSurface] = useState<ProductSurfaceSelection>(()=>initialItem ? {
    colorId:c.colorId || 'natural',surfaceProcess:c.surfaceProcess,surfaceProcessName:c.surfaceProcessName,surfaceCutEnd:c.surfaceCutEnd,
    finish:c.finish,colorNames:c.colorNames,colorHex:c.colorHex,colorImageUrl:c.colorImageUrl,anodizedFinish:c.anodizedFinish,
  } : selectProductSurface('aluminum_frame','natural',undefined,undefined,catalog) || {colorId:'natural'});
  const label = (cn:string,en:string,jp:string) => language==='cn'?cn:language==='en'?en:jp;
  const patch = (next:Partial<FrameSimulation>)=>setS(old=>({...old,...next}));
  const profile = FRAME_PROFILE_OPTIONS.find(p=>p.id===s.profileId);
  const candidate = FRAME_PROFILE_OPTIONS.find(p=>p.model===({'350722':'FA-P350722','400821':'LT400821'} as Record<string,string>)[profile?.model || '']);
  const mat = FRAME_MAT_REFERENCE.find(m=>m.id===s.mat.colorId) || FRAME_MATS[0];
  const sourceRatio = s.artwork ? s.artwork.pixelWidth/s.artwork.pixelHeight : 3/4;
  const ratioName = s.artwork ? photoRatio(s.artwork.pixelWidth,s.artwork.pixelHeight) : '3:4';
  const inner = frameInnerSize(s), orderSize = frameOrderSize(s), outer = s.dimensionBasis === 'outer', unit = calculateFrameUnitPrice(orderSize.width,orderSize.height);
  const dimensionError = validateFrameSimulation(s);
  const surfaceError = getProductSurfaceError(kindFor(s.material),surface,orderSize,catalog);
  const valid = !dimensionError && !surfaceError && Number.isInteger(quantity) && quantity>=1 && quantity<=10000 && !busy;
  const colors = availableProductSurfaceColors(kindFor(s.material),catalog);
  const currentColor = colors.find(v=>v.id===surface.colorId);
  const wrapped = s.material==='alu_wood', wood = s.material==='wood';
  const wrap = FRAME_WRAPS.find(w=>w.id===s.wrapId) || FRAME_WRAPS[0];
  const wrapName = label(wrap.name[0],wrap.name[1],wrap.name[2]);
  const common = COMMON_CODES.includes(profile?.model || '');
  const chamfer = common && s.material==='aluminum' && surface.surfaceProcess==='anodized';
  const previewColor = wrapped ? wrap.hex : framePreviewColor(surface.colorId,s.material,surface.colorHex || currentColor?.hex);
  const assetKey = wood?'wood-3035':wrapped?'wrap-'+s.profileId:s.profileId;
  const finishPhotos = FRAME_FINISH_PHOTOGRAPHY[framePhotoKey(assetKey,wrapped?wrap.id:surface.colorId,surface.surfaceProcess,surface.anodizedFinish)];
  const photos = finishPhotos || FRAME_PHOTOGRAPHY[assetKey];
  const cropped = croppedAreaFraction(sourceRatio,s.artworkWidth/s.artworkHeight);
  const canReframe = !!s.artwork && s.fit==='cover' && cropped>.0001;
  const focusComposition = ()=>{preview.current?.scrollIntoView({behavior:'smooth',block:'center'});preview.current?.focus({preventScroll:true});};
  const setDimension = (axis:'width'|'height',value:number)=>setS(old=>({ ...old,
    ...(axis==='width'?{artworkWidth:value,...(old.ratioLocked?{artworkHeight:Math.round(value/sourceRatio)}:{})}:{artworkHeight:value,...(old.ratioLocked?{artworkWidth:Math.round(value*sourceRatio)}:{})}) }));
  const chooseSize = (short:number)=>{const size=sizeForPhoto(s.artwork?.pixelWidth || 3,s.artwork?.pixelHeight || 4,short);patch({artworkWidth:size.width,artworkHeight:size.height,ratioLocked:true,positionX:50,positionY:50});};
  const changeMaterial = (material:FrameMaterial)=>{
    const fallback=material==='wood'?'wood_natural':'natural';
    setSurface(selectProductSurface(kindFor(material),surface.colorId,undefined,undefined,catalog) || selectProductSurface(kindFor(material),fallback,undefined,undefined,catalog) || {colorId:''});
    patch({material,styleId:material==='wood'?'flat':'slim',previewRimMm:material==='wood'?30:8});
  };
  const upload = async(file?:File)=>{
    if(!file)return; const request=++uploadSequence.current;setBusy(true);setError('');
    try { const artwork=await readFramePhoto(file); if(request!==uploadSequence.current)return; const size=sizeForPhoto(artwork.pixelWidth,artwork.pixelHeight);patch({artwork,artworkWidth:size.width,artworkHeight:size.height,ratioLocked:true,positionX:50,positionY:50}); }
    catch(e){if(request===uploadSequence.current)setError((e as Error).message);}
    finally{if(request===uploadSequence.current)setBusy(false);}
  };
  const rotate = async()=>{
    setBusy(true);setError('');
    try {const artwork=s.artwork?await rotateFramePhoto(s.artwork):undefined;setS(old=>({...old,artwork,artworkWidth:old.artworkHeight,artworkHeight:old.artworkWidth,positionX:50,positionY:50}));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  const download = async()=>{
    if(!preview.current)return;setError('');
    try {
      const copy=preview.current.cloneNode(true) as SVGSVGElement;
      copy.querySelectorAll('[data-preview-interaction]').forEach(node=>node.remove());
      const box=preview.current.viewBox.baseVal;copy.setAttribute('width','1600');copy.setAttribute('height',String(Math.round(1600*box.height/box.width)));
      // Embed future same-origin photo assets so exported previews remain portable.
      for(const node of Array.from(copy.querySelectorAll('image'))){const href=node.getAttribute('href');if(href && !href.startsWith('data:')){const response=await fetch(href);if(!response.ok)throw new Error('参考图片暂时无法下载。');const blob=await response.blob();const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);});node.setAttribute('href',data);}}
      const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
      try {const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=Math.round(1600*box.height/box.width);const ctx=canvas.getContext('2d')!;ctx.fillStyle='#edf2f4';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download=`mengkaile-frame-${inner.width}x${inner.height}.png`;a.click();}finally{URL.revokeObjectURL(url);}
    }catch(e){setError(label('预览下载失败，请重试。','Preview download failed. Please retry.','ダウンロードに失敗しました。'));}
  };
  const save = async ()=>{
    if(!valid || saving)return;
    const compactArtwork = await compactFrameArtworkForCart(s.artwork);
    const simulation={...s,artwork:compactArtwork,profileModel:wood?undefined:profile?.model,wrapId:wrapped?wrap.id:undefined,woodSection:wood?'30×35 mm':undefined,chamferBeforeAnodizing:chamfer};
    onSave({id:initialItem?.id || crypto.randomUUID(),product,quantity,totalPrice:Number((Number.isFinite(unit)?(unit*quantity).toFixed(1):'—')),config:{
      ...c,...surface,frameType:s.material,dimensionBasis:outer?'outer':'inner',width:orderSize.width,height:orderSize.height,innerWidth:outer?undefined:inner.width,innerHeight:outer?undefined:inner.height,unitPrice:unit,
      frameProfileId:wood?undefined:s.profileId,frameProfileModel:simulation.profileModel,
      frameProfileSource:!wood && profile?.sectionImage?{document:'智真简图.pdf',page:profile.source.page,sectionImage:profile.sectionImage}:undefined,
      frameSimulation:simulation,framePricingVersion:'perimeter-50-mat-included-v1',
      // These are explicit order selections; rim/outer/cut sizes still require physical verification.
      frameProductionNote:'按作品展示尺寸与卡纸留白制作；型材用途、正面框宽、压边和实际开料尺寸需生产核对。图片为预览参考，不是冲印原文件。',
    } as any});
  };
  const steps=[label('照片与尺寸','Photo & size','写真・サイズ'),label('框材与颜色','Frame & color','フレーム・色'),label('卡纸装裱','Mat board','マット'),label('报价与下单','Quote & order','見積・注文')];
  return <div className="frame-studio" data-numeric-scope>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm tracking-widest font-bold text-brand-700 mb-2">{label('萌开了 · 装裱工作室','MENGKAILE · FRAME STUDIO','MENGKAILE · 額装スタジオ')}</p><h2>{label('让喜欢的画面，有一个好看的框。','A frame for your favorite moment.','お気に入りの一枚を、額装。')}</h2><p className="frame-note mt-2">{label('上传照片，自动匹配比例。试一试框型、颜色与留白，实时看到成品效果。','Upload a photo, match its ratio, and explore frames, colors and mat borders.','写真の比率に合わせて、フレーム・色・余白を選べます。')}</p></div></div>
    <div className="frame-step-tabs" role="tablist" aria-label={label('装裱步骤','Framing steps','額装手順')}>{steps.map((name,i)=><NumericActionButton key={name} role="tab" aria-selected={step===i} aria-controls={`frame-step-${i}`} id={`frame-tab-${i}`} onClick={()=>setStep(i)}>{name}</NumericActionButton>)}</div>
    <div className="frame-studio-grid">
      <div className="frame-preview-column">
        <div className="frame-preview-wall">{canReframe && <div className="frame-drag-guide"><span>{label('按住照片拖动，调整构图','Drag the photo to reframe','写真をドラッグして構図を調整')}</span><button type="button" onClick={()=>patch({positionX:50,positionY:50})}>{label('恢复居中','Center photo','中央に戻す')}</button></div>}<FrameSimulationPreview ref={preview} label={canReframe?label('装裱效果预览，拖动照片调整构图；方向键微调，Home恢复居中','Framing preview. Drag to reframe, arrow keys to adjust, Home to center.','額装プレビュー。ドラッグまたは方向キーで調整、Homeで中央に戻す。'):label('装裱效果预览','Framing preview','額装プレビュー')} simulation={s} color={previewColor} matColor={mat.hex} texture={finishPhotos?.frontTexture} onPosition={(x,y)=>patch({positionX:x,positionY:y})}/><div className="frame-preview-caption"><span>{label('作品','Artwork','作品')} {s.artworkWidth} × {s.artworkHeight} mm</span><strong>{label('框内','Inner frame','内寸')} {inner.width} × {inner.height} mm</strong></div></div>
        <div className="flex flex-wrap justify-between gap-2 my-3"><span className="frame-note">{label('效果示意 · 实物纹理待补充','Illustration · real textures coming later','イメージ図・実物写真準備中')}</span><button type="button" className="frame-secondary" onClick={download}>{label('下载效果图','Download preview','画像を保存')}</button></div>
        {canReframe && <p className="frame-note mb-3">{label('鼠标按住或用手指直接拖动照片；框和卡纸保持不动。','Drag with your mouse or finger; the frame and mat stay in place.','マウスや指で写真を動かせます。フレームとマットは固定です。')}</p>}
        <div className="frame-panel"><div className="flex justify-between items-center gap-3"><div><p className="frame-note">{label('单框价格 · 含卡纸 · 包邮','Per frame · mat & shipping included','1点・マット・送料込み')}</p><p className="frame-price">¥{Number.isFinite(unit)?unit.toFixed(0):'—'}</p></div><p className="frame-note text-right">{label('所有框型 ¥50 / 米','All frames ¥50 / m','全フレーム ¥50 / m')}<br/>{outer?label('按外径周长','Based on outer perimeter','外周で計算'):label('按含卡纸的框内周长','Based on inner perimeter with mat','マットを含む内周で計算')}</p></div></div>
        <details className="frame-panel"><summary className="cursor-pointer font-semibold">{label('实物参考图','Real product photos','実物参考写真')}</summary><div className="grid grid-cols-2 gap-3 mt-4">{(['corner','frontTexture','side','finished'] as const).map((key,i)=><div key={key}>{photos?.[key]?<img src={photos[key]!} alt={key} className="w-full h-28 object-contain"/>:<div className="frame-photo-slot">{[label('框角实拍待补充','Corner photo pending','角の写真準備中'),label('正面纹理待补充','Face texture pending','正面の写真準備中'),label('侧面实拍待补充','Side photo pending','側面の写真準備中'),label('成框实拍待补充','Framed photo pending','完成品写真準備中')][i]}</div>}</div>)}</div></details>
      </div>
      <div className="frame-controls">
        <section className="frame-panel" role="tabpanel" id={`frame-step-${step}`} aria-labelledby={`frame-tab-${step}`}>
          {step===0 && <><h3>{steps[0]}</h3><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" aria-label={label('上传照片','Upload photo','写真をアップロード')} onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/>
            <button type="button" className="w-full border-2 border-dashed border-slate-300 rounded-xl p-5 text-center bg-slate-50" disabled={busy} onClick={()=>fileInput.current?.click()}><span className="block text-2xl mb-2">＋</span><strong>{busy?label('正在处理图片…','Processing image…','画像処理中…'):s.artwork?label('换一张照片','Replace photo','写真を変更'):label('上传自己的照片','Upload your photo','写真をアップロード')}</strong><span className="block frame-note mt-2">JPG / PNG / WebP / AVIF · ≤25MB</span></button>
            <p className="frame-note mt-2">{label('原图在浏览器中处理。加入购物车时保存压缩预览与装裱参数；冲印原文件需另外提供。','Photos are processed in your browser. Adding to cart saves a reduced preview and framing details, not a print original.','画像はブラウザで処理し、カートに縮小プレビューと設定を保存します。印刷原稿は別途必要です。')}</p>
            {s.artwork?<div className="my-4 rounded-xl bg-brand-50 p-3"><strong>{label('识别到的照片比例','Detected photo ratio','写真の比率')} {ratioName}</strong><p className="frame-note break-all">{s.artwork.filename} · {s.artwork.pixelWidth} × {s.artwork.pixelHeight} px</p><div className="flex gap-2 mt-2"><button type="button" className="frame-secondary" disabled={busy} onClick={rotate}>{label('旋转90°','Rotate 90°','90°回転')}</button></div></div>:<p className="frame-note my-4">{label('当前使用3:4示例画面，可先试装裱。','Using a 3:4 sample. You can explore before uploading.','3:4のサンプルで試せます。')}</p>}
            <div className="flex justify-between items-center my-4"><strong>{label('作品尺寸（mm）','Artwork size (mm)','作品サイズ（mm）')}</strong><NumericActionButton className="frame-secondary" aria-pressed={s.ratioLocked} onClick={()=>{setS(old=>({...old,ratioLocked:!old.ratioLocked,...(!old.ratioLocked?{artworkHeight:Math.round(old.artworkWidth/sourceRatio)}:{})}));}}>{s.ratioLocked?label(`已锁定 ${ratioName} · 解锁` ,`Locked ${ratioName} · unlock`,`${ratioName} 固定・解除`):label('自由尺寸 · 锁定比例','Free size · lock ratio','自由サイズ・比率を固定')}</NumericActionButton></div>
            <div className="frame-size-grid"><label>{label('作品宽','Artwork width','作品の幅')}<DraftNumberInput aria-label="作品宽 mm" min="150" max="10000" value={s.artworkWidth} onChange={e=>setDimension('width',Number(e.target.value))}/></label><label>{label('作品高','Artwork height','作品の高さ')}<DraftNumberInput aria-label="作品高 mm" min="150" max="10000" value={s.artworkHeight} onChange={e=>setDimension('height',Number(e.target.value))}/></label></div>
            <p className="frame-note mt-3">{label('比例告诉我们形状，不能推算实物大小。先给您300mm短边的常用尺寸；已有照片或原作请按实测尺寸填写。宽高均至少150mm。','The ratio gives the shape, not physical size. We start with a 300mm short edge; measure existing artwork. Minimum 150mm per side.','比率から実寸は分かりません。短辺300mmを初期値にしています。実物がある場合は測定してください。各辺150mm以上。')}</p>
            <div className="mt-5 border-t pt-4"><strong>{label('框的尺寸依据','Frame dimension basis','寸法基準')}</strong><div className="grid grid-cols-2 gap-2 my-3">{(['inner','outer'] as const).map(basis=><button type="button" key={basis} className="frame-choice" aria-pressed={(s.dimensionBasis || 'inner')===basis} onClick={()=>patch({dimensionBasis:basis})}>{basis==='inner'?label('内径','Inner','内寸'):label('外径','Outer','外寸')}</button>)}</div>{outer?<><div className="frame-size-grid"><label>外宽（mm）<DraftNumberInput aria-label="外宽 mm" min="150" max="10000" publishInvalid value={s.outerWidth ?? ''} onChange={e=>patch({outerWidth:e.target.value?Number(e.target.value):undefined})}/></label><label>外高（mm）<DraftNumberInput aria-label="外高 mm" min="150" max="10000" publishInvalid value={s.outerHeight ?? ''} onChange={e=>patch({outerHeight:e.target.value?Number(e.target.value):undefined})}/></label></div><p className="frame-note mt-2">外径是成框最外沿尺寸。作品与卡纸尺寸单独保留；实际框宽确认后核对配合，不按示意框宽自动换算。</p></>:<p className="frame-note">内径 {inner.width} × {inner.height} mm · 随作品尺寸和卡纸留白自动计算。</p>}</div>
            <p className="font-semibold text-sm mt-4 mb-2">{label('这些尺寸都匹配您的照片比例','Sizes that match your photo','写真の比率に合うサイズ')}</p><div className="grid grid-cols-3 gap-2">{[200,300,400].map(short=>{const size=sizeForPhoto(s.artwork?.pixelWidth||3,s.artwork?.pixelHeight||4,short);return <NumericActionButton key={short} className="frame-choice" aria-pressed={s.artworkWidth===size.width&&s.artworkHeight===size.height} onClick={()=>chooseSize(short)}>{size.width}×{size.height}<span className="block text-xs">mm</span></NumericActionButton>;})}</div>
            {!s.ratioLocked && <div className="mt-4"><p className="font-semibold text-sm mb-2">{label('照片如何放入作品尺寸','Photo placement','写真の配置')}</p><div className="grid grid-cols-2 gap-2">{(['contain','cover'] as const).map(fit=><button key={fit} className="frame-choice" aria-pressed={s.fit===fit} onClick={()=>patch({fit,positionX:50,positionY:50})}>{fit==='contain'?label('完整显示 · 留白','Fit · keep entire photo','全体表示・余白'):label('铺满画面 · 裁切','Fill · crop photo','全面・トリミング')}</button>)}</div><p className="frame-note mt-2">{s.fit==='cover'?label(`预计裁去约 ${(cropped*100).toFixed(1)}% 的画面，不拉伸照片。`,`About ${(cropped*100).toFixed(1)}% cropped; no stretching.`,`約${(cropped*100).toFixed(1)}%をトリミングします。`):label('保留整张照片，比例不同的位置会留白。','Keep the entire photo, adding white space where needed.','全体を表示し、比率の違いは余白で調整します。')}</p>{s.fit==='cover' && <div className="frame-composition-control mt-3">{canReframe?<><p>{label('直接在预览照片上拖动，找到喜欢的构图。','Drag the photo in the preview to find your composition.','プレビューの写真をドラッグして構図を決めてください。')}</p><button type="button" className="frame-secondary mt-2" onClick={focusComposition}>{label('拖动照片调整构图','Adjust composition on photo','写真で構図を調整')}</button></>:<p>{s.artwork?label('照片比例与画面一致，无需移动裁切位置。','Photo and artwork ratios match; no crop adjustment is needed.','写真と作品の比率が同じため、位置調整は不要です。'):label('上传自己的照片后，可直接拖动调整构图。','Upload your photo to adjust its composition by dragging.','写真をアップロードすると、ドラッグで構図を調整できます。')}</p>}</div>}</div>}
          </>}
          {step===1 && <><h3>{steps[1]}</h3><div className="grid grid-cols-3 gap-2 mb-5">{(['aluminum','wood','alu_wood'] as FrameMaterial[]).map((material,i)=><button key={material} className="frame-choice" aria-pressed={s.material===material} onClick={()=>changeMaterial(material)}>{[label('铝合金','Aluminum','アルミ'),label('实木','Wood','木製'),label('铝合金包覆','Veneered','木皮')][i]}</button>)}</div>
            {!wood?<><label>{label('铝框型号','Aluminum profile','アルミ型番')}<select aria-label="铝框型号" value={s.profileId} onChange={e=>{const selected=FRAME_PROFILE_OPTIONS.find(p=>p.id===e.target.value)!;patch({profileId:selected.id,profileModel:selected.model});}}><optgroup label={label('常用框型','Popular profiles','定番')}>{FRAME_PROFILE_OPTIONS.slice(0,COMMON_CODES.length).map(p=><option key={p.id} value={p.id}>{p.model}</option>)}</optgroup>{['likely','possible'].map(group=><optgroup key={group} label={group==='likely'?label('相框截面','Frame sections','額縁断面'):label('扩展框型 · 用途待核','Additional sections · verify use','追加断面・用途確認')} >{FRAME_PROFILE_OPTIONS.slice(COMMON_CODES.length).filter(p=>p.classification===group).map(p=><option value={p.id} key={p.id}>{p.model}</option>)}</optgroup>)}</select></label>{profile?.sectionImage && <div className="mt-3 grid grid-cols-[110px_1fr] gap-3 items-center p-3 rounded-xl bg-slate-50"><a href={profile.sourceCardImage} target="_blank" rel="noreferrer" title={label('查看原始截面图','View original section','原図を表示')}><img src={profile.sectionImage} alt={`${profile.model} ${label('截面图','section','断面')}`} className="w-full h-28 object-contain bg-white"/></a><div><strong>{profile.model}</strong><p className="frame-note">{label('点击截面可查看原图。正面框宽与装配参数将结合实物核定；当前展示为效果示意。','Open the section to view its source. Face width and assembly details need physical verification; this is an illustrative preview.','原図をご確認いただけます。額縁幅と組立仕様は実物で確認します。')}</p></div></div>}{candidate && <a className="block mt-3 text-brand-800" href={candidate.sourceCardImage} target="_blank" rel="noreferrer"><img className="h-24 object-contain" src={candidate.sectionImage} alt={candidate.model}/>{candidate.model} · {label("候选截面，待核对","Possible match, unverified","候補・確認中")}</a>}
            {!candidate && !profile?.sectionImage && <p className="frame-note mt-2">{profile?.model} · {label('截面图待核对','Section pending verification','断面確認中')}</p>}
            {wrapped && <><h4 className="font-bold mt-5 mb-2">{label('包覆材料','Wrap material','表面材')}</h4>
            <div className="grid grid-cols-3 gap-2">{FRAME_WRAPS.map(w=><button key={w.id} className="frame-choice" aria-pressed={wrap.id===w.id} onClick={()=>patch({wrapId:w.id})}>
              <span className="frame-color-dot" style={{background:w.hex}}/>{label(w.name[0],w.name[1],w.name[2])}</button>)}</div>
            <p className="frame-note my-2">{label('色块为示意，肤感膜颜色待确认。','Illustrative swatches. Film colors pending confirmation.','色はイメージです。フィルム色は確認中。')}</p>
            {WRAP_PHOTOS[wrap.id]?<img src={WRAP_PHOTOS[wrap.id]!} alt={wrapName}/>:<div className="frame-photo-slot">{wrapName} · {label('纹理实拍待补充','Texture photo pending','写真準備中')}</div>}</>}
            {!wrapped && common && <aside className="rounded-xl bg-brand-50 p-4 mt-4 text-brand-900">
              <strong className="text-lg">{label('先磨角，再氧化上色','Smoothed corners before anodizing','角を磨いてからアルマイト処理')}</strong>
              <p className="my-2">{label('把框角的锐边细细磨去，再做阳极氧化。换画、挂框时，手碰到边角也更圆滑，不易割手。','Smoothing sharp edges before anodizing makes the corners gentler to handle when hanging or changing artwork.','鋭い角を磨き、掛け替え時にも手にやさしい仕上がりに。')}</p>
              <p className="font-bold mb-3">{chamfer?label('已含磨角 · 暂不加价','Included at no extra charge','面取り込み・追加料金なし'):label('选择阳极氧化即含磨角 · 暂不加价','Included with anodizing at no extra charge','アルマイト選択時は面取り無料')}</p>
              {CHAMFER_PHOTO?<img src={CHAMFER_PHOTO} alt="磨角氧化"/>:<div className="frame-photo-slot">{label('磨角氧化 · 框角近照待补充','Corner close-up coming soon','角の写真準備中')}</div>}
            </aside>}</>:<strong>{label('实木框截面','Wood section','木枠断面')} · 30 × 35 mm</strong>}
            {!wrapped && <div className="mt-4"><ProductSurfaceSelector kind={kindFor(s.material)} language={language} value={surface} onChange={setSurface}/></div>}
          </>}
          {step===2 && <><h3>{steps[2]}</h3><div className="grid grid-cols-2 gap-2 mb-5">{[false,true].map(enabled=><button key={String(enabled)} className="frame-choice" aria-pressed={s.mat.enabled===enabled} onClick={()=>patch({mat:{...s.mat,enabled}})}>{enabled?label('加卡纸 · 已包含','Add mat · included','マットあり・料金内'):label('不加卡纸','No mat','マットなし')}</button>)}</div>{s.mat.enabled?<><p className="font-semibold text-sm mb-3">{label('卡纸颜色','Mat color','マット色')}</p><div className="grid grid-cols-2 gap-2">{FRAME_MATS.map(m=><button key={m.id} className="frame-choice" aria-pressed={s.mat.colorId===m.id} onClick={()=>patch({mat:{...s.mat,colorId:m.id}})}><span className="frame-color-dot" style={{background:m.hex}}/>{m.name[language]}</button>)}</div><p className="font-semibold text-sm mt-5 mb-2">{label('作品四周留白（mm）','Borders around artwork (mm)','作品の周囲の余白（mm）')}</p><div className="flex gap-2 mb-4">{[20,40,60].map(v=><NumericActionButton key={v} className="frame-secondary" onClick={()=>patch({mat:{...s.mat,top:v,right:v,bottom:v,left:v}})}>{label('四边','All sides','四辺')} {v}</NumericActionButton>)}</div><div className="frame-size-grid">{(['top','bottom','left','right'] as const).map((edge,i)=><label key={edge}>{[label('上','Top','上'),label('下','Bottom','下'),label('左','Left','左'),label('右','Right','右')][i]}<DraftNumberInput aria-label={`卡纸${edge} mm`} min="0" max="300" value={s.mat[edge]} onChange={e=>patch({mat:{...s.mat,[edge]:Number(e.target.value)}})}/></label>)}</div><p className="frame-note mt-3">{label('这里设置画面周围看得见的留白；卡纸压边和开孔由工厂结合实物核对。','These are visible borders. Mat overlap and cutting are verified during production.','表示される余白です。かぶりと開口寸法は製作時に確認します。')}</p><div className="mt-4">{FRAME_MAT_PHOTOGRAPHY[mat.id]?<img src={FRAME_MAT_PHOTOGRAPHY[mat.id]!} alt={mat.name[language]} className="h-24"/>:<div className="frame-photo-slot">{label('卡纸色卡 / 纸面纹理实拍待补充','Mat swatch / paper texture photo pending','マット色見本・紙の写真準備中')}</div>}</div></>:<p className="frame-note">{label('照片直接与框内尺寸匹配。锁定照片比例可避免额外裁切或留白。','Your artwork matches the inner frame size. Lock its ratio to avoid extra crop or whitespace.','作品と額縁の内寸を合わせます。比率固定で余白やトリミングを防げます。')}</p>}</>}
          {step===3 && <><h3>{steps[3]}</h3><dl className="space-y-3 text-sm"><div className="flex justify-between"><dt>{label('作品展示尺寸','Artwork size','作品サイズ')}</dt><dd>{s.artworkWidth} × {s.artworkHeight} mm</dd></div><div className="flex justify-between"><dt>{outer?label('外径尺寸','Outer size','外寸'):label('框内尺寸（含卡纸）','Inner size (with mat)','内寸（マット込み）')}</dt><dd className="font-bold">{Number.isFinite(orderSize.width)?orderSize.width:'—'} × {Number.isFinite(orderSize.height)?orderSize.height:'—'} mm</dd></div><div className="flex justify-between gap-3"><dt>{label('框型','Frame','フレーム')}</dt><dd>{wood?'30 × 35 mm':profile?.model} · {wrapped?wrapName:currentColor?.name[language] || surface.colorId}{chamfer && label(' · 先磨角后氧化',' · Smoothed before anodizing',' · 面取り後アルマイト')}</dd></div><div className="flex justify-between"><dt>{label('卡纸','Mat','マット')}</dt><dd>{s.mat.enabled?`${mat.name[language]} · ${label('包含','Included','料金内')}`:label('无','None','なし')}</dd></div><div className="border-t pt-3"><p>{label('计价','Price','価格')}: 2 × ({orderSize.width || '—'} + {orderSize.height || '—'}) ÷ 1000 × ¥50 = <strong>¥{(Number.isFinite(unit)?unit.toFixed(1):'—')}</strong></p></div></dl><label className="mt-5">{label('数量','Quantity','数量')}<DraftNumberInput aria-label="相框数量" min="1" max="10000" value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></label><p className="frame-price mt-4">¥{(Number.isFinite(unit)?(unit*quantity).toFixed(1):'—')}</p><p className="frame-note">{label('含卡纸，包邮。下一步在购物车填写收货地址，使用现有付款与订单物流流程。','Mat and shipping included. Continue to the cart for your address, payment and order tracking.','マットと送料込み。カートで住所・支払い・配送を確認できます。')}</p><p className="frame-note mt-3">{label('上传图片用于效果与构图确认，不代表已包含照片冲印。型材实物、压边和开料参数由生产端核对。','The uploaded image confirms appearance and composition; photo printing is not included. Physical profiles and cutting details are verified for production.','写真は仕上がり確認用で、写真印刷は含みません。製作仕様は実物で確認します。')}</p></>}
          {(dimensionError || surfaceError) && <p className="frame-error mt-4" role="alert">{dimensionError || surfaceError}</p>}
          {error && <p className="frame-error mt-4" role="alert">{error}</p>}
          <button type="button" className="frame-secondary mt-4 block min-[901px]:hidden" onClick={()=>document.querySelector('.frame-preview-column')?.scrollIntoView({behavior:'smooth',block:'start'})}>{label('查看装裱效果','View framing preview','額装プレビュー')}</button>
          <div className="flex gap-3 mt-6">{step>0 && <button type="button" className="frame-secondary shrink-0" onClick={()=>setStep(step-1)}>{label('上一步','Back','戻る')}</button>}{step<3?<NumericActionButton className="frame-primary" disabled={busy || !!dimensionError} onClick={()=>setStep(step+1)}>{label('继续','Continue','次へ')}</NumericActionButton>:<NumericActionButton className="frame-primary" disabled={!valid || saving} onClick={save}>{saving?label('保存中…','Saving…','保存中…'):initialItem?label('保存修改并返回购物车','Save and return to cart','保存してカートへ'):label('加入购物车，继续下单','Add to cart & continue','カートに追加')}</NumericActionButton>}</div>
        </section>
      </div>
    </div>
  </div>;
}
