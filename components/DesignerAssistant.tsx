import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Box, ChevronDown, ChevronUp, Drill, Layers, Sparkles, Undo2, X } from 'lucide-react';
import { planAutoDrillTap } from '../utils/designerDrillTap';
import { validateNumericDrafts } from './DraftNumberInput';
import type { Language } from '../types';
import { interferenceReport, planAssistantCommand, validateAssistantPlan, type AssistantContext, type AssistantPlan, type AssistantChoice } from '../utils/designerAssistant';

type Tab = 'ai' | 'library' | 'project' | 'closed';
type Props = {
  ctx: AssistantContext;
  language: Language;
  canUndo: boolean; canRedo: boolean;
  undo: () => void; redo: () => void;
  select: (ids: string[]) => void;
  apply: (items: AssistantContext['items'], ids: string[]) => void;
  tab: Tab; show: (tab: Tab) => void;
  imported: string[] | null; checked: () => void;
  externalCommand?: { id: number; query: string } | null;
};
type Response = { query?: string; message: string; error?: boolean };
type Pending = { plan: AssistantPlan; items: AssistantContext['items']; scope: string };
const visitorKey = 'mengkaile-ai-visitor';
const example = '生成2020框架 宽1000 深500 高800';
const single = '新增一根2020型材长800mm';

async function askDesigner(message: string, context: string) {
  const { ApiService } = await import('../services/apiService');
  let visitor = '';
  try { visitor = localStorage.getItem(visitorKey) || ''; } catch { /* private browsing */ }
  const request_id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const remember = (token?: string) => { if (token) try { localStorage.setItem(visitorKey,token); } catch { /* storage unavailable */ } };
  const send = (visitor_token: string) => ApiService.aiRequest('/designer', { message, context, visitor_token, request_id });
  try {
    const result = await send(visitor).catch((error: any) => {
      // Local developer databases use different signing secrets, just as in the sales chat.
      if (visitor && import.meta.env.DEV && ['127.0.0.1','localhost'].includes(window.location.hostname)
        && ['visitor_token_expired','visitor_token_invalid'].includes(error.payload?.reason)) return send('');
      throw error;
    });
    remember(result.visitor_token);
    return result;
  } catch (error: any) {
    remember(error?.payload?.visitor_token);
    throw error;
  }
}

export default function DesignerAssistant({ctx,language,select,apply,undo,redo,canUndo,canRedo,tab,show,imported,checked,externalCommand}: Props) {
  const {items, selectedIds} = ctx;
  const [open,setOpen] = useState(false);
  const [draft,setDraft] = useState('');
  const [log,setLog] = useState<Response[]>([]);
  const [pending,setPending] = useState<Pending | null>(null);
  const [busy,setBusy] = useState(false);
  const [shown,setShown] = useState(6);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const afterCommit = useRef<AssistantChoice[] | undefined>(undefined);
  const scope = JSON.stringify(selectedIds);
  const active = useRef({items, scope});
  const seq = useRef(0);
  useLayoutEffect(() => { active.current = {items, scope}; }, [items,scope]);
  const selected = items.filter(i => selectedIds.includes(i.id));
  const one = selected.length === 1 ? selected[0] : null;
  const zh = language === 'cn';
  const title = zh ? 'AI 设计助手' : language === 'jp' ? 'AI 設計' : 'AI Designer';
  const summary = one ? one.kind === 'profile' ? one.variantId + ' · ' + one.length + ' mm' : one.name : selected.length ? '已选 ' + selected.length + ' 件' : items.length ? '点选零件后编辑' : '从尺寸开始';
  const stale = !!pending && (items !== pending.items || pending.scope !== scope);
  const pendingPlan = stale ? undefined : pending?.plan;
  const report = (message: string, query?: string, error = false) => {
    setLog(l => [...l.slice(-24),{message,query,error}]);
    setShown(6);
    setPending(null);
  };
  const expand = () => { setOpen(true); show('ai'); };
  const perform = (plan: AssistantPlan, query?: string) => {
    if (plan.history) {
      const back = plan.history === 'undo';
      if (!(back ? canUndo : canRedo)) return report('没有可' + plan.message + '的操作。',query);
      (back ? undo : redo)();
      return report('已' + plan.message + '。',query);
    }
    if (plan.items && input.current && !validateNumericDrafts(input.current)) {
      const invalid = input.current.closest('.designer-shell')?.querySelector('input[data-numeric-dirty=true]:invalid');
      show(invalid?.closest('#diy-project-panel') ? 'project' : 'library');
      requestAnimationFrame(()=>{ if (invalid instanceof HTMLInputElement) { invalid.focus(); invalid.reportValidity(); } });
      return;
    }
    if (plan.items) {
      apply(plan.items,plan.selection ?? selectedIds);
      afterCommit.current = plan.review;
    }
    else if (plan.selection) select(plan.selection);
    if (plan.review?.length) return report('已应用修改，可一步撤销。点选下方 '+plan.review.length+' 处未处理的接点，在画布上查看。');
    report(plan.items ? (query ? plan.message : '已应用修改，可以一步撤销。') : plan.message,query);
  };
  const offer = (proposal: AssistantPlan, query?: string, remote = false) => {
    const plan = validateAssistantPlan(ctx,proposal);
    if (!plan.error && !plan.followUp && !plan.drillTap && !plan.choices?.length && !remote && (!plan.items || !plan.requiresConfirm)) return perform(plan,query);
    report(plan.message,query,!!plan.error);
    if (plan.items || plan.choices?.length || plan.history || plan.selection || plan.followUp || plan.drillTap) setPending({plan,items,scope});
  };
  const switchPattern = (mode: 'mixed'|'through') => {
    if (!pendingPlan?.drillTap || busy) return;
    try {
      offer(planAutoDrillTap(ctx,{...pendingPlan.drillTap,mode}),mode === 'through' ? '全部通孔' : '一沉一通');
    } catch { report('无法切换孔型，请检查已有加工。画布未改动。',undefined,true); }
  };
  const confirm = () => {
    if (!pending || stale) return;
    const p = pending.plan;
    try {
      const recheck = validateAssistantPlan({...ctx,estimate:undefined},p);
      if (recheck.error) return report(recheck.error,undefined,true);
      perform(p);
    } catch { report('复核失败，未改动画布。',undefined,true); }
  };
  useEffect(() => {
    if (stale) report('画布或选择已变化，原方案已失效。',undefined,true);
  }, [stale]);
  useLayoutEffect(() => {
    const choices = afterCommit.current;
    afterCommit.current = undefined;
    if (choices?.length) setPending({plan:{message:'待核对接点',choices},items,scope});
  }, [items,scope]);
  useEffect(() => {
    if (!imported) return;
    seq.current++;
    setBusy(false);
    setPending(null);
    const plan = interferenceReport(ctx,new Set(imported));
    if (plan) { expand(); offer(plan,'JSON 导入检查'); }
    checked();
  }, [imported]);
  useLayoutEffect(() => {
    const box = scroll.current;
    if (latest.current && box) box.scrollTop = latest.current.offsetTop;
  },[log,open,tab,busy,stale,pendingPlan?.choices]);
  useEffect(() => {
    const viewport = window.visualViewport;
    const shell = input.current?.closest<HTMLElement>('.designer-shell');
    if (!viewport || !shell) return;
    const resize = () => {
      if (viewport.scale !== 1) return;
      shell.style.setProperty('--designer-height', viewport.height + 'px');
      shell.style.setProperty('--designer-top', viewport.offsetTop + 'px');
    };
    resize();
    viewport.addEventListener('resize',resize);
    viewport.addEventListener('scroll',resize);
    return () => {
      viewport.removeEventListener('resize',resize);
      viewport.removeEventListener('scroll',resize);
    };
  },[]);
  const run = async (text: string, fromChoice = false) => {
    const query = text.trim();
    if (!query || busy) return;
    const ticket = ++seq.current;
    expand();
    setDraft('');
    input.current?.blur();
    if (/^(取消|算了|暂不调整|放弃)$/.test(query)) return report('已取消，画布未改动。',query);
    if (pendingPlan?.drillTap && /^(改成|换成|用)?(全部通孔|全通孔|都用通孔|双通孔|两个都(?:是|用)?通孔|一沉一通)$/.test(query)) {
      return switchPattern(query.endsWith('一沉一通') ? 'mixed' : 'through');
    }
    if (/^(确认|确定|确认应用|确认移动|确认修复|确认添加|确认删除|确认打孔攻丝)$/.test(query)) {
      if (pendingPlan && (pendingPlan.items || pendingPlan.history || pendingPlan.selection)) return confirm();
      return report('没有待确认的修改，请先选择方案。',query);
    }
    // Command chips use their label as the command. Resolve the choice only once.
    if (!fromChoice && pendingPlan?.choices?.length) {
      const num = /^第?(\d+)(?:个|项|种|格)?$/.exec(query);
      const label = /^(?:修复|解决|消除|还原)干涉|一键干涉还原|自动不干涉$/.test(query) ? '一键修复' : query;
      const match = num ? pendingPlan.choices[Number(num[1])-1] : pendingPlan.choices.find(c=>c.label===label);
      if (match) return choose(match);
      if (/^(?:就用|选|用)?(内嵌|全盖|左侧|右侧|背面)$/.test(query)) {
        const filtered = pendingPlan.choices.filter(c=>c.label.includes(query.slice(-2)));
        if (filtered.length === 1) return choose(filtered[0]);
        if (filtered.length) return offer({message:'请选择安装位置。', choices:filtered},query);
      }
    }
    setPending(null);
    let remote = false;
    try {
      const local = planAssistantCommand(ctx,query,pendingPlan?.followUp);
      if (local) return offer(local,query);
      remote = true;
      setBusy(true);
      const context = JSON.stringify({
        profiles:items.filter(i=>i.kind==='profile').length, parts:items.length, selectedCount:selected.length,
        selection:selected.slice(0,6).map(i => [i.kind,i.variantId,i.length,i.tappingLeft,i.tappingRight]),
        recent:log.slice(-2).map(l=>[l.query?.slice(0,100),l.message.slice(0,120)])
      });
      const result = await askDesigner(query,context.slice(0,2000));
      if (ticket !== seq.current) return;
      if (active.current.items !== items || active.current.scope !== scope) return report('画布或选择已改变，请重新发送。',query);
      const command = Array.isArray(result.commands) && result.commands.length === 1 && result.commands[0];
      // Model output is a suggestion only. It cannot supply scene data or execute a second model call.
      const plan = typeof command === 'string' && command.length <= 200 && planAssistantCommand(ctx,command);
      if (plan) offer({...plan,message:'建议操作「' + command + '」\n' + plan.message},query,true);
      else report(result.reply || '请换个说法或查看「操作清单」。',query);
    } catch (error: any) {
      if (ticket !== seq.current) return;
      if (!remote) return report('当前规格无法应用，请核对型号、尺寸和工艺。画布未改动。',query,true);
      const reason = error?.payload?.reason || '';
      const message = /trial_exhausted|balance|rate_limit/.test(reason) ? 'AI 咨询额度不足或请求频繁。'
        : error?.status === 503 ? '当前无法使用在线 AI 咨询。' : 'AI 咨询暂时无法处理这条消息。';
      offer({message:message + '画布未改动，可以继续使用本地指令。', choices:[{label:'操作清单',command:'操作清单'}]},query);
    } finally { if (ticket === seq.current) setBusy(false); }
  };
  const handledExternalId = useRef<number | null>(null);
  useEffect(() => {
    if (!externalCommand || handledExternalId.current === externalCommand.id) return;
    handledExternalId.current = externalCommand.id;
    void run(externalCommand.query);
  }, [externalCommand]);

  const choose = (choice: AssistantChoice) => {
    if (stale) return;
    try {
      if (choice.ids) {
        select(choice.ids);
        setPending(p=>p && {...p,scope:JSON.stringify(choice.ids)});
      } else if (choice.plan) offer(choice.plan(),choice.label);
      else if (choice.command) void run(choice.command,true);
    } catch { report('当前选择无法应用，请重新选择。',undefined,true); }
  };
  const shortcuts = !items.length ? [single,example,'操作清单'] :
    one?.kind === 'profile' ? ['两端攻丝','改成820mm','贴过去','右端拉长到贴合','删除选中','检查干涉'] :
    ['添加层板','添加侧板','检查干涉','选中全部型材','找出没贴紧的横梁','操作清单'];
  const chip = (text: string) => {
    if ([single,example,'改成820mm'].includes(text)) {
      expand(); setDraft(text); input.current?.focus();
    } else void run(text);
  };
  const choices = pendingPlan?.choices;
  const hasFrame = items.filter(i=>i.kind==='profile' && (i.variantId==='2020' || i.variantId==='3030')).length >= 2;
  const pattern = pendingPlan?.drillTap?.mode;
  return <>
    <nav className="designer-tabs" aria-label={zh ? '设计工具' : 'Designer tools'}>
      {([['ai',title,Sparkles],['library',zh?'零件库':'Parts',Box],['project',zh?'属性':'Properties',Layers]] as const).map(([key,label,Icon]) =>
        <button key={key} type="button" aria-pressed={key===tab} onClick={()=>show(key)}><Icon size={16}/>{label}</button>)}
      <button type="button" aria-label={tab==='closed'?'展开面板':'收起面板'} onClick={()=>show(tab==='closed'?'ai':'closed')}>{tab==='closed'?<ChevronUp/>:<ChevronDown/>}</button>
    </nav>
    <section className="designer-assistant" data-testid="designer-assistant" data-open={open} aria-label={title}>
      <div className="designer-ai-header">
        <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open}><Sparkles size={16}/>{title}{open?<ChevronDown size={16}/>:<ChevronUp size={16}/>}</button>
        {hasFrame && !pendingPlan?.items && !pattern ?
          <button className="designer-ai-drill" type="button" data-testid="designer-ai-drill" disabled={busy}
            onClick={()=>chip('自动打孔攻丝')} title="整架自动打孔攻丝"><Drill size={15}/>自动打孔攻丝</button> :
          <span>{summary}</span>}
        {canUndo && <button type="button" aria-label={zh?'撤销':'Undo'} onClick={()=>void run('撤销')} disabled={busy}><Undo2 size={16}/></button>}
      </div>
      <div ref={scroll} className="designer-ai-log" aria-live="polite">
        {!log.length && !busy && <div className="designer-ai-intro">
          <strong>{items.length ? '想调整哪一处？' : '先做一根型材，还是搭个框架？'}</strong>
          <p>{items.length ? '选中型材，说「两端攻丝」或「右端拉长到贴合」。' : '点下方示例修改尺寸，或直接告诉我型号和长度。'}</p>
          <small>常用操作本地执行，其他问题使用 AI 咨询额度。</small>
        </div>}
        {log.map((entry,i)=><div key={i} ref={i===log.length-1 && !busy ? latest : undefined} className="designer-ai-entry">
          {entry.query && <div className="designer-ai-question">{entry.query}</div>}
          <div className={entry.error ? 'designer-ai-error' : ''}>{entry.message}</div>
        </div>)}
        {busy && <div ref={latest}>正在理解需求… <button type="button" onClick={()=>{seq.current++;setBusy(false);}}>停止等待</button></div>}
        {!!pendingPlan?.review?.length && <details className="designer-ai-review">
          <summary>查看未处理接点（{pendingPlan.review.length}）</summary>
          {pendingPlan.review.map(c=><div key={c.label}>{c.label}</div>)}
        </details>}
        {choices?.slice(0,shown).map((choice,i)=><button type="button" key={i} className="designer-ai-choice" data-primary={choice.label==='一键修复'} aria-pressed={choice.ids ? JSON.stringify(choice.ids)===scope : undefined} onClick={()=>choose(choice)}>{choice.label}</button>)}
        {choices && choices.length>shown && <button type="button" className="designer-ai-choice" onClick={()=>setShown(shown+10)}>查看更多（余 {choices.length-shown} 项）</button>}
      </div>
      {pattern && <div className="designer-ai-pattern" role="group" aria-label="连接孔型">
        <span>连接孔型</span>
        <button type="button" aria-pressed={pattern==='mixed'} onClick={()=>switchPattern('mixed')}>一沉一通</button>
        <button type="button" aria-pressed={pattern==='through'} onClick={()=>switchPattern('through')}>全部通孔</button>
      </div>}
      {pendingPlan && (pendingPlan.items || pendingPlan.history || pendingPlan.selection) ?
        <div className="designer-ai-actions">
          <button type="button" onClick={()=>report('已取消，画布未改动。')}>取消</button>
          <button type="button" data-testid="designer-ai-confirm" onClick={confirm}>{pendingPlan.confirmLabel || '确认应用'}</button>
        </div> :
        <div className="designer-ai-chips">
          {hasFrame && selected.some(i=>i.kind==='profile') && <button type="button" disabled={busy} onClick={()=>chip('选中型材自动打孔攻丝')}>选中件打孔攻丝</button>}
          {shortcuts.map(t=><button type="button" disabled={busy} key={t} onClick={()=>chip(t)}>{t===single?'新建型材':t===example?'搭矩形框架':t==='改成820mm'?'改长度':t}</button>)}
        </div>}
      <form className="designer-ai-input" onSubmit={event=>{event.preventDefault();void run(draft);}}>
        <input ref={input} value={draft} onChange={e=>setDraft(e.target.value)} data-testid="designer-ai-input"
          onFocus={expand} maxLength={1000} aria-label={title} placeholder={zh?(items.length?'说说想怎么改…':'例如，做一根 800mm 的 2020 型材'):'Describe your design…'}
          onKeyDown={event=>{event.stopPropagation();if(event.nativeEvent.isComposing && event.key==='Enter') event.preventDefault();}}/>
        {draft && <button type="button" aria-label="清空输入" onClick={()=>setDraft('')}><X size={15}/></button>}
        <button type="submit" data-testid="designer-ai-send" disabled={!draft.trim() || busy} aria-label={zh?'发送':'Send'}><ArrowUp size={18}/></button>
      </form>
    </section>
  </>;
}
