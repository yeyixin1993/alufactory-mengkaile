import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box, Download, Upload, X, LoaderCircle } from 'lucide-react';
import { profileSnapshotFinishLabel } from '../utils/profileSurfaceSnapshot';
import type { DrillHole, Language, ProfileSide } from '../types';
import type { DIYSceneItem } from './DIYDesigner';
import { getProfileVisualGrooveCount } from '../utils/profileMachining';
import { isBoard, reviewStepPart, stepBores, stepColors, stepItem, stepLength, type StepRow, type StepSolid } from '../utils/stepGeometry';
import { DesignerHoleEditor, holeOffset, holeTypeName } from './DesignerHoleEditor';
import { DraftNumberInput, NumericActionButton, validateNumericDrafts } from './DraftNumberInput';

type Props = {
  language: Language;
  items: DIYSceneItem[];
  onOpen: () => void;
  prepare: (item: DIYSceneItem) => DIYSceneItem;
  price: (item: DIYSceneItem) => number;
  id: () => string;
  solids: () => StepSolid[];
  apply: (items: DIYSceneItem[], fileName: string, warnings: number) => Promise<void>;
  failed: (message: string) => void;
};

const field = 'min-h-10 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800';
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-500 disabled:bg-slate-300';

type StepHole = Omit<DrillHole, 'id'>;

function StepHoleReview({ language, row, holes, update }: {
  language: Language;
  row: StepRow;
  holes: StepHole[];
  update: (patch: Partial<StepRow>) => void;
}) {
  const tr = (cn:string,en:string,jp:string) => language==='cn' ? cn : language==='jp' ? jp : en;
  const [editing, setEditing] = useState<number | null>(null);
  const { model, length, part } = row;
  const sealed = (['A','B','C','D'] as ProfileSide[]).filter(side=>!getProfileVisualGrooveCount(model,side));
  const measured = row.reviewedHoles ? stepBores({...row,reviewedHoles:undefined}) : holes;
  const write = (next: StepHole[]) => update({ reviewedHoles: next, useBores: !!next.length });
  const describe = (hole: StepHole, full = false) => {
    const offset = holeOffset({...hole,id:''}, model);
    const dimensions = [
      hole.side + tr('面',' face','面'),
      holeTypeName(hole.type,language) + (hole.threadSize ? ' ' + hole.threadSize : ''),
      tr('距左端 ','L ','左端 ') + hole.positionMm,
      full && tr('距右端 ','R ','右端 ') + Number((length - hole.positionMm).toFixed(6)),
      hole.diameterMm && 'Ø' + hole.diameterMm,
      hole.depthMm ? tr('深 ','Depth ','深さ ') + hole.depthMm : tr('贯穿','Through cut','貫通'),
      offset && tr('偏心 ','Offset ','偏心 ') + offset,
      hole.headDiameterMm && (hole.headType === 'flat' ? tr('平底','Flat','平底') : tr('锥形','Cone','皿')) +
        ' Ø' + hole.headDiameterMm + ' × ' + (hole.headDepthMm ?? '?'),
    ];
    return dimensions.filter(Boolean).join(' · ');
  };
  return <div className="mt-3 space-y-2 text-xs text-slate-700">
    {(!!part.sealedNormals?.length || !!sealed.length) && <p data-testid="step-sealed-faces" className="font-semibold text-blue-800">
      {!!part.sealedNormals?.length && tr('识别到 ' + part.sealedNormals.length + ' 面封','Detected sealed faces: ' + part.sealedNormals.length, '検出した閉鎖面数 ' + part.sealedNormals.length) + ' · '}
      {tr('当前型号封面','Selected sealed faces','選択型番の閉鎖面')} {sealed.join(' / ') || tr('无','None','なし')}
      {!!part.sealedNormals?.length && part.sealedNormals.length !== sealed.length && <span className="text-amber-800"> · {tr('数量不符，请核对型号','Check the model for a face count mismatch','面数が異なります。型番を確認してください')}</span>}
    </p>}
    {!!holes.length && <label className="flex min-h-7 items-center gap-2 font-bold">
      <input type="checkbox" className="size-4" data-testid="step-include-bores" checked={row.useBores} onChange={e=>{
        if (!e.target.checked) setEditing(null);
        update({useBores:e.target.checked});
      }}/>
      {tr('导入侧孔','Include side holes','側面穴の取込')} · {holes.length}
    </label>}
    <details data-testid="step-hole-review" className="rounded-lg bg-slate-50 p-2">
      <summary className="cursor-pointer break-words text-blue-800">
        <b>{holes.length ? tr('核对与编辑孔位','Review and edit holes','穴の確認・編集') : tr('补充侧孔','Add side holes','側面穴を追加')}</b>
        {!!holes.length && <span className="ml-2 font-semibold text-slate-600">
          {holes.slice(0,2).map(h=>describe(h)).join(' ／ ')}{holes.length>2 && ' …'} mm
        </span>}
      </summary>
      <p className="my-2 leading-relaxed text-amber-800">{tr('请核对进孔面、端距和孔深。无法仅凭圆孔判断螺纹，请按图纸选择螺纹规格。编辑后会勾选导入。','Check entry faces, distances and depths. A bore alone cannot confirm a thread. Select the thread from the drawing. Editing enables import.','入口面・端距離・深さを確認してください。円筒形状だけではねじは判別できません。図面に従って選択してください。編集した穴は取り込まれます。')}</p>
      {holes.map((hole,index)=><div key={index} className="mb-2 rounded-lg border border-slate-200 bg-white">
        <NumericActionButton type="button" className="flex min-h-10 w-full items-center justify-between gap-2 p-2 text-left hover:bg-blue-50"
          aria-expanded={editing===index} onClick={()=>setEditing(editing===index ? null : index)}>
          <span>{index+1}. {describe(hole,true)} mm</span>
          <span className="shrink-0 font-bold text-blue-700">{editing===index ? tr('收起','Close','閉じる') : tr('编辑','Edit','編集')}</span>
        </NumericActionButton>
        {editing===index && <div className="border-t border-slate-100 p-2">
          <DesignerHoleEditor language={language} variantId={model} length={length} hole={{...hole,id:String(index)}}
            onChange={({id:_,...next})=>write(holes.map((h,k)=>k===index ? next : h))}
            onDelete={()=>{ setEditing(null); write(holes.filter((_,k)=>k!==index)); }}/>
        </div>}
      </div>)}
      <div className="flex flex-wrap items-center gap-3 font-bold text-blue-700">
        <NumericActionButton type="button" className="min-h-10 px-2" onClick={()=>{
          setEditing(holes.length);
          write([...holes,{side:'A',positionMm:length/2,type:'custom',offsetMm:0,suppressAutoFastener:true}]);
        }}>+ {tr('添加自定义孔','Add custom hole','カスタム穴を追加')}</NumericActionButton>
        {row.reviewedHoles && <button type="button" className="min-h-10 px-2" onClick={()=>{
          setEditing(null);
          update({reviewedHoles:undefined,useBores:!!measured.length});
        }}>{tr('恢复识别孔位','Reset to detected holes','検出結果に戻す')}</button>}
      </div>
    </details>
    {part.bores.length>measured.length && <p className="text-amber-800">{tr('存在无法匹配的侧孔，请对照原图补加工。','Unmapped bores require manual review.','未対応の穴を確認してください。')}</p>}
  </div>;
}

export default function DesignerStepExchange({ language, items, onOpen, prepare, price, id, solids, apply, failed }: Props) {
  const tr = (cn:string,en:string,jp:string) => language==='cn' ? cn : language==='jp' ? jp : en;
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [opened,setOpened] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [format,setFormat] = useState('step');
  const [fileName,setFileName] = useState('');
  const [warnings,setWarnings] = useState<string[]>([]);
  const [rows,setRows] = useState<StepRow[]>([]);
  const [confirmed,setConfirmed] = useState(false);
  const [page,setPage] = useState(0);
  const limit = 12;
  useEffect(() => {
    if (opened) dialog.current?.showModal();
    return () => { request.current?.abort(); };
  }, [opened]);
  const close = () => {
    request.current?.abort();
    dialog.current?.close();
    setOpened(false);
    setBusy(false);
    setRows([]);
    setConfirmed(false);
    setError('');
    setPage(0);
  };
  const process = async (file?: File) => {
    const controller = new AbortController();
    request.current = controller;
    const {signal} = controller;
    setBusy(true);
    setError('');
    try {
      const { ApiService } = await import('../services/apiService');
      if (signal.aborted) return;
      if (file) {
        const result = await ApiService.importStep(file,signal);
        if (signal.aborted) return;
        if (!result.parts.length) throw new Error(tr('没有可识别的实体。','No solids found.','ソリッドがありません。'));
        setRows(result.parts.map(reviewStepPart));
        setFileName(file.name);
        setWarnings(result.warnings);
      } else {
        const blob = await ApiService.exportStep(solids(),signal);
        if (signal.aborted) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'mengkaile-assembly.' + format;
        link.click();
        window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        close();
      }
    } catch (e) {
      if (!signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };
  const update = (index:number, patch: Partial<StepRow>) => {
    setConfirmed(false);
    setRows(prev => prev.map((row,i)=> i===index ? {...row,...patch} : row));
  };
  const modelName = (model: string) => model==='marine_board' ? tr('海洋板','Marine board','マリン合板')
    : model==='plate' ? tr('铝板','Aluminum plate','アルミ板') : model;
  const reviewed = rows.map((row,index)=>{
    if (!row.model || row.model==='skip') return {};
    try {
      let sequence = 0;
      const item = prepare(stepItem(row,()=> 'preview-'+index+'-'+sequence++));
      const amount = price(item);
      if (!Number.isFinite(amount) || amount<=0) throw new Error(tr('此规格暂无价格','No price available','価格未設定'));
      return {item,amount};
    } catch (e) { return {error:e instanceof Error ? e.message : String(e)}; }
  });
  const accepted = reviewed.flatMap(r=>r.item ? [r.item] : []);
  const skipped = rows.filter(r=>r.model==='skip').length;
  const pending = rows.length-skipped-accepted.length;
  const unmatched = rows.filter(row=>!row.model && !row.models.length).length;
  const skipUnmatched = () => {
    setConfirmed(false);
    setRows(prev=>prev.map(row=>!row.model && !row.models.length ? {...row,model:'skip'} : row));
  };
  const total = reviewed.reduce((sum,r)=>sum+(r.amount||0),0);
  const submit = async () => {
    if (!confirmed || pending || !accepted.length) return;
    close();
    try {
      const incoming = accepted.map(item=>({
        ...item,id:id(),holes:item.holes?.map(hole=>({...hole,id:id()})),
      }));
      const notices = rows.reduce((sum,row)=>sum + row.part.warnings.length + Number(!!row.partialTapping)
        + Number(row.part.bores.length > (row.useBores ? stepBores(row).length : 0)),0);
      await apply(incoming,fileName,warnings.length+skipped+notices);
    }
    catch(e) { failed(e instanceof Error ? e.message : String(e)); }
  };
  return <>
    <button type="button" data-testid="diy-step-menu" className="diy-toolbar-button gap-2"
      onClick={e=>{ if (!validateNumericDrafts(e.currentTarget)) return; onOpen(); setFormat('step'); setOpened(true); }}>
      <Box size={16}/>STEP / STP
    </button>
    {opened && createPortal(<dialog ref={dialog} data-numeric-scope className={'m-auto max-h-[92dvh] max-w-[95vw] overflow-hidden rounded-3xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 '+(rows.length?'w-[1050px]':'w-[560px]')}
      aria-labelledby="step-heading" onCancel={e=>{e.preventDefault();close();}}>
      <div className="flex max-h-[92dvh] flex-col whitespace-normal text-left font-normal">
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0"><h2 id="step-heading" className="text-lg font-black">{rows.length ? tr('核对 STEP 零件','Review STEP parts','STEP 部品の確認') : 'STEP / STP'}</h2>
            {rows.length>0 && <div className="truncate text-xs text-slate-500">{fileName} · {rows.length} {tr('个实体','solids','ソリッド')} · mm</div>}</div>
          <button type="button" aria-label={tr('关闭','Close','閉じる')} className="rounded-full bg-slate-100 p-2" onClick={close}><X size={18}/></button>
        </header>
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5" key={page} onInput={()=>setConfirmed(false)}>
        {!rows.length ? <>
          <button type="button" data-testid="step-import" disabled={busy} onClick={()=>fileInput.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50 p-5 text-center text-blue-700 hover:border-blue-500">
            <Upload size={24}/><b>{tr('导入 STEP / STP 并估价','Import STEP / STP for a quote','STEP / STP を読み込んで見積り')}</b>
            <span className="text-xs">{tr('上传至服务器识别实体，核对后加入画布','Upload for solid recognition, then review before import','サーバーで解析し確認後に取り込み')} · ≤ 20 MB</span>
          </button>
          <input ref={fileInput} hidden type="file" accept=".step,.stp" onChange={e=>{const f=e.target.files?.[0]; e.target.value=''; if(f) void process(f);}}/>
          <h3 className="mb-2 mt-6 text-sm font-black">{tr('导出装配模型 · SU / CAD','Export assembly · SU / CAD','アセンブリ出力 · SU / CAD')}</h3>
          <div className="flex gap-2">
            <select aria-label={tr('导出格式','Format','形式')} data-testid="step-format" disabled={busy} value={format} className={field+' max-w-28'} onChange={e=>setFormat(e.target.value)}>
              <option value="step">.step</option><option value="stp">.stp</option>
            </select>
            <button type="button" data-testid="step-export" disabled={!items.length||busy} onClick={()=>process()} className={action+' flex-1'}>
              <Download size={16}/>{tr('导出装配','Export assembly','出力')} · {items.length}
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">{tr('SketchUp 需安装支持 STEP 的扩展，或先转换文件。两种后缀内容相同。','SketchUp requires a STEP importer or conversion. Both extensions use the same format.','SketchUp では STEP 対応の拡張機能または変換が必要です。')}</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">{tr('毫米制，Z 轴向上。每个画布零件导出一个实体。侧孔按已填尺寸切出，含盲孔和沉头。型材截面和五金为简化模型，螺纹不建牙形。请保留设计 JSON 以便复原加工与下单信息。','Millimetres, Z up. One solid per scene part. Measured blind and recessed holes are cut. Sections and hardware are simplified. Keep JSON for thread specifications, machining and orders.','単位 mm、Z 軸上向き。断面、下穴、金具は簡略形状です。加工・注文情報は設計 JSON を保存してください。')}</p>
          {busy && <div role="status" className="mt-4 flex items-center gap-2 text-sm text-blue-600"><LoaderCircle className="animate-spin" size={18}/>{tr('正在转换，可关闭窗口取消等待…','Converting…','変換中…')}</div>}
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        </> : <>
          <p className="mb-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            {tr('按外形推荐型号，型材长度取整至毫米。请核对封面、颜色、孔位和数量。仅识别明确标出的螺纹规格，螺距和公差请对照图纸核实。自定义孔按通孔计价。忽略项不会加入画布，未识别的加工及配件需另行添加。含联动螺丝的总价请在导入后查看。','Check suggested models, closed faces, rounded profile lengths, finish, holes and counts. Confirm threads from the drawing. Custom holes use through-hole pricing. Skipped parts and unrecognised machining are excluded.','推奨型番、閉鎖面、整数長さ、色、穴加工と数量を確認してください。ねじは図面で確認してください。カスタム穴は貫通穴と同じ価格です。未指定の加工と除外品は含まれません。')}
            {warnings.map((w,i)=><span key={i} className="block">{w}</span>)}
          </p>
          {unmatched>0 && <button type="button" data-testid="step-skip-unmatched" onClick={skipUnmatched}
            className="mb-3 min-h-10 rounded-xl border border-slate-200 px-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
            {tr('忽略所有无目录匹配的零件','Skip all parts without catalog matches','該当品のない部品をすべて除外')} · {unmatched}
          </button>}
          {rows.slice(page*limit,(page+1)*limit).map((row,j)=>{
            const i=page*limit+j, {part,model}=row;
            const [brand,type,sku] = part.name.split(':');
            const label = brand==='MKL' && sku
              ? type==='REF' ? tr('参考件','Reference','参考部品')+' · '+sku : modelName(sku)
              : part.name;
            const profile=!!model && !isBoard(model) && model!=='skip';
            const bores = stepBores(row);
            const colors = stepColors(model);
            const item = reviewed[i].item;
            return <section key={i} data-testid="step-review-row" className="mb-3 rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <b className="max-w-full truncate" title={part.name}>{i+1}. {label}</b>
                <span className="font-semibold text-slate-500">{part.size.map(n=>+n.toFixed(3)).join(' × ')} mm</span>
                <span className="text-blue-700">{row.named ? tr('名称与尺寸匹配','Name and size match','名称・寸法一致') : row.models.length ? tr('外形匹配 · 请核对','Geometry match · verify','形状一致・要確認') : tr('无目录匹配','Unmatched','該当なし')}</span>
                {reviewed[i].amount && <b className="ml-auto">¥{reviewed[i].amount!.toFixed(2)}</b>}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-5">
                <label>{tr('型号 / 材料','Model / material','型番 / 素材')}
                  <select className={field} value={model} data-testid="step-model" onChange={e=>{
                    const m = e.target.value;
                    const changed = {...row,model:m,named:false,color:m==='marine_board'?'wood_natural':'natural',length:stepLength(part,m),tapping:0,reviewedHoles:undefined};
                    update(i,{...changed,useBores:!!stepBores(changed).length});
                  }}>
                    <option value="">{tr('请选择','Select','選択')}</option>
                    {row.models.map(m=><option value={m} key={m}>{modelName(m)}</option>)}
                    <option value="skip">{tr('忽略此件','Skip part','除外')}</option>
                  </select>
                </label>
                {model && model!=='skip' && <>
                  {profile && <label>{tr('长度 mm','Length mm','長さ mm')}<DraftNumberInput key={model} className={field} min={21} max={3150} value={row.length||''} onChange={e=>update(i,{length:e.target.valueAsNumber,reviewedHoles:bores})}/></label>}
                  <label>{tr('颜色','Color','色')}<select className={field} data-testid="step-color" value={row.color} onChange={e=>update(i,{color:e.target.value})}>
                    {!colors.some(c=>c.id===row.color) && <option value={row.color} disabled>{row.color} · {tr('不可用','Unavailable','利用不可')}</option>}
                    {colors.map(c=><option key={c.id} value={c.id}>{c.name[language]}</option>)}</select></label>
                  <label>{tr('数量','Qty','数量')}<DraftNumberInput className={field} min={1} max={999} value={row.quantity||''} onChange={e=>update(i,{quantity:e.target.valueAsNumber})}/></label>
                  {profile && <label>{tr('端面攻丝','Tapping','タップ')}<select className={field} value={row.tapping} onChange={e=>update(i,{tapping:Number(e.target.value)})}>
                    {[tr('不攻丝','None','なし'),tr('左端','Left','左'),tr('右端','Right','右'),tr('两端','Both','両端')].map((text,k)=><option key={k} value={k}>{text}</option>)}</select></label>}
                </>}
              </div>
              {item?.surfaceProcess && <p className="mt-2 text-xs text-slate-500">
                {profile ? profileSnapshotFinishLabel(item,language) : item.surfaceProcessName}
                {item.anodizedFinish==='gloss' && tr(' · 亮面',' · Gloss',' · 光沢')}
              </p>}
              {profile && !!row.partialTapping && <p className="mt-2 text-xs text-amber-800">
                {tr('原件有部分端口攻丝，未自动勾选该端。这里选择攻丝会加工该端全部端口，请按原图核对。','A partially tapped end was left unchecked. Selecting it taps every port on that end. Check the drawing.','一部のみタップ加工された端は未選択です。選択するとその端の全ポートが対象になります。')}
              </p>}
              {profile && <div key={model}><StepHoleReview language={language} row={row} holes={bores} update={patch=>update(i,patch)}/></div>}
              {!profile && !!part.bores.length && <p className="mt-2 text-xs text-amber-800">{tr('此件的侧孔不会导入。','Side holes on this part will be omitted.','側面穴は取り込まれません。')}</p>}
              {part.warnings.map((w,k)=><p key={k} className="text-xs text-amber-700">{w}</p>)}
              {reviewed[i].error && <p className="mt-2 text-xs text-red-600">{reviewed[i].error}</p>}
            </section>;
          })}
        </>}
        </div>
        {rows.length>0 && <footer className="border-t border-slate-200 p-4 text-xs text-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{tr('待处理','Unresolved','要対応')} {pending} · {tr('已忽略','Skipped','除外')} {skipped} · {tr('零件估价','Parts estimate','部品概算')} <b className="text-lg">¥{total.toFixed(2)}</b></span>
            {rows.length>limit && <div><NumericActionButton className="p-2" disabled={!page} onClick={()=>setPage(page-1)}>←</NumericActionButton>{page+1}/{Math.ceil(rows.length/limit)}<NumericActionButton className="p-2" disabled={(page+1)*limit>=rows.length} onClick={()=>setPage(page+1)}>→</NumericActionButton></div>}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2"><input type="checkbox" data-testid="step-verified" disabled={!!pending||!accepted.length} className="size-4" checked={confirmed} onChange={e=>setConfirmed(e.target.checked && validateNumericDrafts(e.currentTarget))}/>
              {tr('已核对规格、加工及忽略项','Specifications, machining and exclusions verified','仕様・加工・除外品を確認しました')}</label>
            <NumericActionButton type="button" data-testid="step-apply" disabled={!confirmed || !!pending || !accepted.length} className={action} onClick={submit}>
              {tr('导入设计器','Import to designer','取り込む')} · {accepted.length}
            </NumericActionButton>
          </div>
        </footer>}
      </div>
    </dialog>,document.body)}
  </>;
}
