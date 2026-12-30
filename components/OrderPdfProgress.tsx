import React, { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { ApiService, type OrderPdfStatus } from '../services/apiService';
import type { Language } from '../types';
import { buildOrderPdfFilename } from '../utils/orderFormatting';

type Props = {
  orderId: string;
  orderNumber: string;
  language: Language;
  initialStatus?: OrderPdfStatus;
  payable: boolean;
};
type Edition = 'with_price' | 'without_price';

export default function OrderPdfProgress(props: Props) {
  // A route change must never display another order's download controls.
  return React.createElement(OrderPdfJob, { ...props, key: props.orderId });
}

function OrderPdfJob({ orderId, orderNumber, language, initialStatus, payable }: Props) {
  const t = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const [job, setJob] = useState<OrderPdfStatus | undefined>(initialStatus);
  const [disconnected, setDisconnected] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [downloading, setDownloading] = useState<Edition>();
  const [downloadFailed, setDownloadFailed] = useState(false);
  const polling = !job || job.status === 'queued' || job.status === 'rendering' || disconnected;

  useEffect(() => {
    if (!polling || !orderId) return;
    let stopped = false;
    let inFlight = false;
    let timer: number | undefined;
    let failures = 0;

    const check = async () => {
      if (stopped || inFlight || document.hidden) return;
      window.clearTimeout(timer);
      inFlight = true;
      try {
        const next = await ApiService.getOrderPdfStatus(orderId);
        if (stopped) return;
        setJob(next);
        setDisconnected(false);
        failures = 0;
        if (next.status !== 'queued' && next.status !== 'rendering') return;
      } catch {
        if (stopped) return;
        setDisconnected(true);
        failures++;
      } finally {
        inFlight = false;
      }
      timer = window.setTimeout(check, Math.min(15_000, 2_000 * 2 ** failures));
    };

    void check();
    window.addEventListener('online', check);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener('online', check);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [orderId, polling]);

  const retry = async () => {
    setRetrying(true);
    try {
      setJob(await ApiService.retryOrderPdf(orderId));
    } catch {
      // The server may have accepted the retry. Check status before another POST.
      setDisconnected(true);
    } finally {
      setRetrying(false);
    }
  };

  const download = async (edition: Edition) => {
    setDownloading(edition);
    setDownloadFailed(false);
    try {
      const filename = buildOrderPdfFilename({ orderRef: (orderNumber || orderId) + (edition === 'without_price' ? '_no_price' : '') });
      await ApiService.downloadOrderPdf(orderId, edition === 'without_price', filename);
    } catch {
      setDownloadFailed(true);
    } finally {
      setDownloading(undefined);
    }
  };

  if (job?.status === 'legacy' || (!job && !disconnected)) return null;
  const failed = job?.status === 'failed';
  const progress = job && Math.max(0, Math.min(100, Math.round(job.progress)));
  const heading = t('生产单 PDF', 'Order PDFs', '製作指示書 PDF');
  const statusText = disconnected ? t('暂时无法获取进度，正在重连', 'Reconnecting to check progress', '進捗を確認するため再接続中')
    : retrying ? t('正在重试', 'Retrying', '再試行中')
    : failed ? t('生成失败', 'Generation failed', '作成に失敗しました')
    : job?.status === 'ready' ? t('可下载', 'Ready', 'ダウンロード可能')
    : job?.status === 'queued' ? t('排队中', 'Queued', '順番待ち')
    : t('生成中', 'Generating', '作成中');
  const editions: [Edition, string][] = [
    ['with_price', t('下载含价版', 'With prices', '価格あり')],
    ['without_price', t('下载无价版', 'Without prices', '価格なし')],
  ];

  return (
    <section aria-label={heading} data-testid="order-pdf-progress"
      className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
      <div className="min-w-0 flex-[1_1_18rem] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-bold">
          <h3 className="text-slate-900">{heading}</h3>
          <span role="status" className={failed || disconnected ? 'text-amber-800' : 'text-brand-700'}>
            {statusText}{progress !== undefined && <span className="ml-2 tabular-nums">{progress}%</span>}
          </span>
        </div>
        {progress !== undefined && (
          <div role="progressbar" aria-label={heading} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}
            className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div style={{ width: `${progress}%` }}
              className={`h-full rounded-full motion-safe:transition-[width] ${failed ? 'bg-amber-500' : 'bg-brand-600'}`} />
          </div>
        )}
        {(polling || failed) && (
          <p className="text-xs leading-relaxed text-slate-600">
            {!payable
              ? (failed && !disconnected
                ? t('重试只会重新生成 PDF，不会影响订单。', 'Retrying only regenerates the PDFs.', '再試行では PDF のみを再作成します。')
                : t('离开此页后，后台会继续生成 PDF。', 'Generation continues after you leave this page.', 'ページを閉じても PDF の作成は続きます。'))
              : failed && !disconnected
              ? t('订单已保存，可继续付款。重试只会重新生成 PDF。', 'Your order is saved. You can pay now. Retrying only regenerates the PDFs.', '注文は保存済みです。お支払いできます。再試行では PDF のみを再作成します。')
              : t('订单已保存，可直接付款。离开此页后，后台会继续生成 PDF。', 'Your order is saved. You can pay now or leave this page while the PDFs are prepared.', '注文は保存済みです。すぐにお支払いできます。ページを閉じても PDF の作成は続きます。')}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {failed && !disconnected && (
          <button type="button" onClick={retry} disabled={retrying || !!downloading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-3 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-50">
            <RefreshCw aria-hidden="true" size={15} />
            {t('重试生成', 'Retry generation', '再作成')}
          </button>
        )}
        {editions.map(([edition, label]) => (
          <button key={edition} type="button" onClick={() => download(edition)} aria-busy={downloading === edition}
            disabled={!job?.[edition] || !!downloading || retrying}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-brand-200 px-3 text-xs font-bold text-brand-700 enabled:hover:bg-brand-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400">
            <Download aria-hidden="true" size={15} />
            {downloading === edition ? t('下载中…', 'Downloading…', 'ダウンロード中…') : label}
          </button>
        ))}
      </div>
      {downloadFailed && (
        <p role="alert" className="w-full text-xs font-bold text-red-700">
          {t('下载失败，请再次点击下载。', 'Download failed. Please try downloading again.', 'ダウンロードに失敗しました。もう一度お試しください。')}
        </p>
      )}
    </section>
  );
}
