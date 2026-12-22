import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, FileText } from 'lucide-react';
import { ApiService } from '../services/apiService';
import type { Order } from '../types';
import { formatEast8Date } from '../utils/orderFormatting';
import { exportElementToPdf } from '../utils/pdfExport';
import { inferInclude304ScrewsByTotal } from '../utils/screwCalculator';
import FactorySheet from './FactorySheet';

type Source = { order: Order; revision: string };

const ProductionSheet = React.memo(({ order }: { order: Order }) => (
  <FactorySheet
    cart={order.items}
    user={null}
    language="cn"
    orderRef={order.orderNumber || order.id}
    dateStr={formatEast8Date(order.date)}
    showPrice={false}
    address={order.address}
    shippingMethod={order.shippingMethod}
    shippingFee={order.shippingFee}
    invoiceType={order.invoiceType}
    invoiceFee={order.invoiceFee}
    invoiceInfo={order.invoiceInfo}
    include304Screws={order.include304Screws ?? inferInclude304ScrewsByTotal(
      order.items, order.shippingFee || 0, order.total - (order.invoiceFee || 0) - (order.labelFee || 0),
    )}
    includeLabelService={!!order.includeLabelService}
    labelFee={order.labelFee}
    overlengthFee={order.overlengthFee}
  />
));

// Show the exact bytes that will be published, including the final page breaks.
function previewUrl(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
}

const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed';

export default function AdminWorkOrder({ orderId }: { orderId: string }) {
  // A new order must never reuse another order's preview or approval.
  return React.createElement(WorkOrderReview, { key: orderId, orderId });
}

function WorkOrderReview({ orderId }: { orderId: string }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [pdf, setPdf] = useState('');
  const [url, setUrl] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [stage, setStage] = useState<'loading' | 'ready' | 'generating' | 'publishing' | 'published'>('loading');
  const [error, setError] = useState('');
  const order = source?.order;
  const orderRef = order?.orderNumber || order?.id;

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('authToken');
    const checkSession = () => {
      if (localStorage.getItem('authToken') === token) return;
      active = false;
      setSource(null);
      setPdf('');
      window.location.replace('/admin/#orders_profile');
    };
    window.addEventListener('storage', checkSession);
    window.addEventListener('pageshow', checkSession);
    document.title = '无价工单审核 · 后台管理';
    ApiService.getWorkOrderSource(orderId).then(snapshot => {
      checkSession();
      if (!active) return;
      if (snapshot.order?.id !== orderId || !snapshot.order.items?.length || !snapshot.revision) {
        throw new Error('订单明细缺失或不匹配，无法生成工单。');
      }
      setSource(snapshot);
      setStage('ready');
    }).catch(err => {
      if (active) setError(err.message || '读取订单失败，请重新登录后台后重试。');
    });
    return () => {
      active = false;
      window.removeEventListener('storage', checkSession);
      window.removeEventListener('pageshow', checkSession);
    };
  }, [orderId]);

  useEffect(() => {
    if (!pdf) return;
    const next = previewUrl(pdf);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [pdf]);

  const generate = async () => {
    if (!sheet.current || stage !== 'ready') return;
    setError('');
    setStage('generating');
    try {
      const base64 = await exportElementToPdf(sheet.current, `工单-${orderRef}.pdf`, {
        returnBase64: true, skipSave: true,
      });
      if (!base64) throw new Error('未生成 PDF，请重试。');
      setPdf(base64);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成 PDF 失败，请重试。');
    } finally {
      setStage('ready');
    }
  };

  const publish = async () => {
    if (!source || !pdf || !confirmed || stage !== 'ready') return;
    setStage('publishing');
    setError('');
    try {
      await ApiService.publishWorkOrder(orderId, source.revision, pdf);
      setStage('published');
    } catch (err) {
      setConfirmed(false);
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403 || status === 409) {
        setSource(null);
        setPdf('');
      }
      setError(err instanceof Error ? err.message : '开放下载失败，请重试。');
      setStage('ready');
    }
  };

  return (
    <main lang="zh-CN" className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-10 border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <a href="/admin/#orders_profile" className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
            <ArrowLeft size={16} aria-hidden="true" />返回订单
          </a>
          <div className="grow">
            <h1 className="font-bold">无价工单审核 {orderRef && <span className="ml-2 text-sm text-slate-600">{orderRef}</span>}</h1>
            <p role="status" className="mt-1 text-sm text-slate-600">
              {stage === 'published' ? '已开放下载，员工可在订单发货页下载本工单。'
                : stage === 'publishing' ? '正在提交工单…'
                : stage === 'generating' ? '正在生成 PDF，请稍候…'
                : stage === 'loading' ? (!error && '正在读取订单…')
                : pdf ? '请逐页核对 PDF，尤其是图片、备注和分页。' : order && '请核对收货信息、规格、数量和加工要求。'}
            </p>
          </div>
          {order && !pdf && (
            <button type="button" className={primary} disabled={stage !== 'ready'} onClick={generate}>
              <FileText size={16} aria-hidden="true" />核对无误，生成 PDF 预览
            </button>
          )}
          {order && pdf && url && (
            <>
              <a href={url} download={`工单-${orderRef}.pdf`} className="text-sm text-blue-700 underline">下载 PDF 核对</a>
              {stage !== 'published' && (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="h-4 w-4" checked={confirmed} disabled={stage !== 'ready'}
                      onChange={event => setConfirmed(event.target.checked)} />
                    已核对完整 PDF，确认无价格
                  </label>
                  <button type="button" className={primary} disabled={!confirmed || stage !== 'ready'} onClick={publish}>
                    确认向员工开放下载
                  </button>
                </>
              )}
            </>
          )}
          {error && (
            <div role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
              {error} <button type="button" className="ml-2 underline" onClick={() => window.location.reload()}>重新读取订单</button>
            </div>
          )}
        </div>
      </header>
      {order && (pdf && url ? (
        <iframe title="待核对的无价工单 PDF" src={url} className="mx-auto block h-[82vh] w-full max-w-6xl border-0" />
      ) : (
        <div className="overflow-x-auto py-5" role="region" aria-label="无价生产单预览" tabIndex={0}>
          <div ref={sheet} className="mx-auto w-[210mm] bg-white shadow-sm">
            <ProductionSheet order={order} />
          </div>
        </div>
      ))}
    </main>
  );
}
