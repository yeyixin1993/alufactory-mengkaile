import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderOpen, Pencil, Trash2, X } from 'lucide-react';
import type { DesignerProject } from '../services/apiService';
import type { Language } from '../types';

export type ProjectLink = { localId: string; id?: string; name?: string; revision?: number };
type Screen = 'list' | 'login' | 'save' | 'copy' | 'rename' | 'delete' | 'unsaved' | 'error';
type Destination = { id?: string; name?: string; handoff?: () => void };
const api = async () => (await import('../services/apiService')).ApiService.designerProjects;
const primary = 'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

export function useDesignerProjects(props: {
  language: Language; loggedIn: boolean; dirty: boolean; link: ProjectLink;
  document: () => object; open: (project?: DesignerProject, doc?: unknown) => void;
  saved: (project: DesignerProject, copy: boolean) => void;
  rename: (project: DesignerProject) => void; detach: () => void;
  login: () => void; cancelHandoff: () => void;
}) {
  const { language, loggedIn, dirty, link } = props;
  const tr = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const untitled = tr('未命名项目','Untitled','無題');
  const [screen, setScreen] = useState<Screen | null>(null);
  const [projects, setProjects] = useState<DesignerProject[]>([]);
  const [limit, setLimit] = useState(50);
  const [name, setName] = useState('');
  const [target, setTarget] = useState<DesignerProject>();
  const [pending, setPending] = useState<Destination>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (screen && !dialog.current?.open) dialog.current?.showModal();
  }, [screen]);
  const close = () => { setScreen(null); setPending(undefined); setError(''); };
  const dismiss = () => {
    if (pending?.handoff) props.cancelHandoff();
    close();
  };
  const run = async (operation: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError('');
    try { await operation(); }
    catch (e: any) {
      const conflict = ['revision_conflict', 'project_not_found'].includes(e.payload?.code);
      setError(conflict
        ? tr('项目已在别处更新或删除。画布已保留，请另存为，或重新打开最新版本。','The project changed elsewhere. Save a copy or reopen the latest version.','別の場所で変更されました。別名で保存するか、最新版を開いてください。')
        : e.message || tr('操作失败，请重试。','Please retry.','もう一度お試しください。'));
      if (screen === 'list' && !conflict) return;
      setScreen('error');
    } finally { lock.current = false; setBusy(false); }
  };
  const reload = async () => {
    const data = await (await api()).list();
    setProjects(data.projects); setLimit(data.limit);
  };
  const list = () => {
    setPending(undefined);
    if (!loggedIn) { setScreen('login'); return; }
    setScreen('list'); void run(reload);
  };
  const startCopy = () => {
    setError(''); setPending(undefined); setName(link.name ? link.name.slice(0, 74) + tr(' 副本',' copy',' コピー') : '');
    setScreen('copy');
  };
  const go = async (to: Destination) => {
    if (to.handoff) to.handoff();
    else if (to.id) {
      const data = await (await api()).open(to.id);
      props.open(data.project, data.document);
    } else props.open();
    close();
  };
  const switchTo = (to: Destination) => {
    if (dirty) { setPending(to); setScreen('unsaved'); return; }
    void run(() => go(to));
  };
  const save = (as?: string) => {
    if (!loggedIn) { setScreen('login'); return; }
    if (!link.id && !as) { setName(link.name || ''); setScreen('save'); return; }
    void run(async () => {
      const document = props.document();
      const service = await api();
      const { project } = as
        ? await service.create(as, document)
        : await service.update(link.id!, link.revision!, { document });
      props.saved(project, screen === 'copy');
      if (pending) await go(pending);
      else close();
    });
  };
  const changeDetails = () => void run(async () => {
    if (!target) return;
    const service = await api();
    if (screen === 'delete') {
      await service.remove(target.id, target.revision);
      if (target.id === link.id) props.detach();
    } else {
      const { project } = await service.update(target.id, target.revision, { name: name.trim() });
      // A rename must not grant a stale local scene permission to overwrite newer edits.
      if (target.id === link.id && target.revision === link.revision) props.rename(project);
    }
    setScreen('list');
    await reload();
  });

  const heading = {
    list: tr('我的项目','My projects','マイプロジェクト'),
    login: tr('登录后保存项目','Sign in to save projects','ログインして保存'),
    save: tr('保存项目','Save project','保存'),
    copy: tr('另存为','Save as','別名で保存'),
    rename: tr('重命名','Rename','名前を変更'),
    delete: tr('删除项目','Delete project','削除'),
    unsaved: tr('要保存当前改动吗？','Save your changes?','変更を保存しますか？'),
    error: tr('项目操作未完成','Project action failed','操作に失敗しました'),
  };
  const cancel = <button type="button" className={secondary} onClick={dismiss}>{tr('取消','Cancel','キャンセル')}</button>;
  const copy = <button type="button" className={secondary} data-testid="project-copy" onClick={startCopy}>{heading.copy}</button>;
  const nameLabel = tr('项目名称','Project name','プロジェクト名');
  const actions = 'mt-5 flex flex-wrap justify-end gap-2';
  const state = !loggedIn ? tr('本机缓存','Local','端末のみ') : dirty ? tr('未保存','Unsaved','未保存')
    : link.id ? tr('已保存','Saved','保存済み') : tr('新项目','New','新規');
  return { save: () => save(), list, busy, switchTo, title: link.name || untitled, state,
    icon: <FolderOpen className="h-4 w-4 shrink-0" />,
    dialog: screen && createPortal(
      <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!busy) dismiss(); }}
        className="m-auto w-[min(94vw,540px)] max-h-[88dvh] rounded-3xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40"
        aria-labelledby="projects-heading" data-testid="projects-dialog">
        <fieldset disabled={busy} className="min-w-0 p-5 sm:p-6">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-black" id="projects-heading">{heading[screen]}</h2>
            <button type="button" aria-label={tr('关闭','Close','閉じる')} onClick={dismiss} className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button>
          </header>
          {error && <p className="my-3 break-words text-sm text-red-700" role="alert">{error}</p>}
          {busy && <p role="status" className="text-sm text-blue-600">{tr('正在处理…','Working…','処理中…')}</p>}
          {screen === 'login' && <>
            <p className="mt-3 text-sm leading-6 text-slate-600">{tr('当前设计仅缓存在这个浏览器。注册或登录后，点「保存」即可存入账号，每个账号最多保存 50 个项目。','This draft stays in this browser. Sign in or register to save up to 50 projects.','下書きはこのブラウザにのみ残ります。ログインすると最大50件保存できます。')}</p>
            <div className={actions}>{cancel}<button type="button" data-testid="project-login" onClick={props.login} className={primary}>{tr('注册 / 登录','Sign in / Register','登録 / ログイン')}</button></div>
          </>}
          {screen === 'list' && <>
            <div className="mb-3 mt-2 flex flex-wrap items-center gap-2">
              <span className="mr-auto text-sm tabular-nums text-slate-500">{projects.length} / {limit}</span>
              {copy}
              <button className={primary} data-testid="project-new" onClick={() => switchTo({})}>{tr('新建项目','New project','新規作成')}</button>
            </div>
            {!busy && projects.length >= limit && <p className="mb-3 text-sm text-amber-700">{tr('已达上限，仍可更新已有项目。请删除一个项目后再保存新项目。','Limit reached. Update an existing project or delete one to make room.','上限です。既存の更新や削除ができます。')}</p>}
            {!busy && !projects.length && !error && <p className="py-8 text-center text-sm text-slate-500">{tr('暂无项目，点「保存」为当前设计命名。','Save your first design to see it here.','保存したプロジェクトがここに表示されます。')}</p>}
            <ul className="max-h-[48dvh] divide-y overflow-y-auto">
              {projects.map(project => <li key={project.id} className="flex items-center gap-1 py-2">
                <button data-testid="project-open" className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-blue-50" onClick={() => switchTo(project)}>
                  <span className="block truncate font-bold">{project.id === link.id && <span className="mr-2 text-sm text-blue-600">{tr('当前','Current','現在')}</span>}{project.name}</span>
                  <span className="text-xs text-slate-500">{project.itemCount} {tr('个零件','parts','部品')} · {new Date(project.updatedAt).toLocaleString()}</span>
                </button>
                <button data-testid="project-rename" aria-label={heading.rename + ' ' + project.name} className="rounded-xl p-3 hover:bg-slate-100" onClick={() => {setTarget(project); setName(project.name); setScreen('rename');}}><Pencil size={16}/></button>
                <button data-testid="project-delete" aria-label={heading.delete + ' ' + project.name} className="rounded-xl p-3 text-rose-700 hover:bg-rose-50" onClick={() => {setTarget(project);setScreen('delete');}}><Trash2 size={16}/></button>
              </li>)}
            </ul>
          </>}
          {['copy','save','rename'].includes(screen) && <form onSubmit={event => {
            event.preventDefault();
            if (name.trim()) screen === 'rename' ? changeDetails() : save(name.trim());
          }}>
            <label className="mt-4 block text-sm font-bold">{nameLabel}
              <input autoFocus required maxLength={80} value={name} onChange={event => setName(event.target.value)} data-testid="project-name"
                className="mt-2 w-full rounded-xl border px-3 py-3 font-normal focus:ring-2 focus:ring-blue-500" />
            </label>
            <div className={actions}>{cancel}<button className={primary} data-testid="project-submit" disabled={!name.trim()}>{heading[screen]}</button></div>
          </form>}
          {screen === 'delete' && <>
            <p className="mt-4 break-words text-sm">{tr('确认删除','Delete','削除しますか')}「{target?.name}」？{tr('无法撤销。购物车和历史订单保留。',' This cannot be undone. Cart and orders are kept.','カートや注文は残ります。元に戻せません。')}</p>
            <div className={actions}>{cancel}<button className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white" data-testid="project-confirm-delete" onClick={changeDetails}>{heading.delete}</button></div>
          </>}
          {screen === 'unsaved' && pending && <>
            <p className="mt-4 break-words text-sm">{tr('离开','Leave','終了')}「{link.name || untitled}」 → {pending.name || heading.list + ' · ' + untitled}</p>
            <div className={actions}>{cancel}<button className={secondary} data-testid="project-discard" onClick={() => void run(() => go(pending))}>{tr('放弃改动','Discard','破棄')}</button>
              <button className={primary} data-testid="project-save-switch" onClick={() => save()}>{tr('保存并继续','Save and continue','保存して続行')}</button></div>
          </>}
          {screen === 'error' && <div className={actions}><button className={secondary} onClick={list}>{heading.list}</button>{copy}</div>}
        </fieldset>
      </dialog>, document.body),
  };
}
