import React, { useEffect, useState, useRef } from 'react';
import type { InvoiceInfo, Language, User } from '../types';
import { ApiService } from '../services/apiService';

export default function InvoiceInfoForm({ user, language, onSaved }: { user: User; language: Language; onSaved: (user: User) => void }) {
  const [draft, setDraft] = useState<InvoiceInfo>(user.invoiceInfo || { title: '', tax_number: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const dirty = useRef(false);
  const accountId = useRef(user.id);
  useEffect(() => {
    if (accountId.current !== user.id || !dirty.current) {
      setDraft(user.invoiceInfo || { title: '', tax_number: '', email: '' });
      dirty.current = false;
      accountId.current = user.id;
    }
  }, [user.id, user.invoiceInfo?.title, user.invoiceInfo?.tax_number, user.invoiceInfo?.email]);
  const text = language === 'cn'
    ? { heading: '开票信息', title: '抬头', tax_number: '税号', email: '接收邮箱', hint: '信息可稍后补充，未填写也可以选择普票或增票。', save: '保存开票信息', saved: '开票信息已保存。' }
    : language === 'jp'
      ? { heading: '発票情報', title: '宛名', tax_number: '納税者番号', email: '受信メール', hint: '情報は後から追加できます。未入力でも発票を選択できます。', save: '情報を保存', saved: '保存しました。' }
      : { heading: 'Invoice details', title: 'Invoice title', tax_number: 'Tax number', email: 'Email', hint: 'You may add these later. An invoice can be selected without saved details.', save: 'Save invoice details', saved: 'Invoice details saved.' };
  return <form className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 space-y-4" onSubmit={async e => {
    e.preventDefault(); if (busy) return; setBusy(true); setMessage('');
    try { const updated = await ApiService.updateInvoiceInfo(user.id, draft); dirty.current = false; onSaved({ ...user, invoiceInfo: updated }); setMessage(text.saved); }
    catch (error) { setMessage(String((error as Error).message || error)); }
    finally { setBusy(false); }
  }}>
    <h3 className="text-xl font-black text-slate-800">{text.heading}</h3>
    {(['title', 'tax_number', 'email'] as const).map(field => <label key={field} className="block text-sm font-bold text-slate-600">
      {text[field]}<input aria-label={text[field]} type={field === 'email' ? 'email' : 'text'} maxLength={field === 'title' ? 200 : field === 'email' ? 254 : 80} value={draft[field]} onChange={e => { dirty.current = true; setDraft({ ...draft, [field]: e.target.value }); }} className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 font-normal text-slate-800" />
    </label>)}
    <p className="text-xs text-slate-500">{text.hint}</p>
    <button disabled={busy} className="bg-slate-900 text-white rounded-xl px-4 py-2 font-bold text-sm disabled:opacity-50">{busy ? '…' : text.save}</button>
    {message && <p role="status" className="text-sm text-slate-600">{message}</p>}
  </form>;
}
