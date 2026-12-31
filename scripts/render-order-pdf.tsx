// This page is opened offline by the worker. Never read a cart, login or URL
// parameter here. Both variants come from the same committed order snapshot.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '@fontsource-variable/noto-sans-sc';
import '../index.css';
import FactorySheet from '../components/FactorySheet';
import { FACTORY_PRINT_CSS } from '../utils/factoryPrintCss';
import { canDrawPlainBoard, plainBoardDrawing } from '../utils/plainBoardDrawing';
import { mentionsMoney } from '../utils/pdfExport';
import { ProductType, type CartItem, type InvoiceType, type InvoiceInfo, type Language } from '../types';

interface PrintJob {
  orderNumber: string;
  date: string;
  language: Language;
  include304Screws: boolean;
  labelFee: number;
  snapshot: {
    amounts?: { total: number };
    items: Array<{
      product_id: string; product_name: string; product_type: string; unit_price: number;
      total_price: number; quantity: number; config: CartItem['config'];
    }>;
    shipping_address: { recipient_name: string; phone: string; province: string; address_detail: string };
    shipping: { method: string; fee: number; overlength_fee: number };
    invoice?: { type: InvoiceType; fee: number; info?: InvoiceInfo };
  };
}

const root = createRoot(document.getElementById('root')!);
const renderSheet = async (job: PrintJob, showPrice: boolean) => {
  const { snapshot, language, orderNumber } = job;
  const { shipping_address: addr, shipping, invoice } = snapshot;
  document.documentElement.lang = language === 'jp' ? 'ja' : language === 'en' ? 'en' : 'zh-CN';
  if (language === 'jp') await import('@fontsource-variable/noto-sans-jp');
  document.title = orderNumber;
  const cart: CartItem[] = snapshot.items.map((item, index) => ({
    id: String(index),
    product: {
      id: item.product_id, type: item.product_type.toUpperCase() as ProductType,
      name: { cn: item.product_name, en: item.product_name, jp: item.product_name },
      basePrice: item.unit_price, description: { cn: '', en: '', jp: '' }, imageUrl: '',
    },
    quantity: item.quantity, totalPrice: item.total_price, config: item.config || {},
  }));
  flushSync(() => root.render(<>
    <style>{FACTORY_PRINT_CSS}</style>
    <FactorySheet cart={cart} user={null} language={language} orderRef={orderNumber} dateStr={job.date}
      showPrice={showPrice} recordedTotal={snapshot.amounts?.total} address={{ ...addr, id: '', detail: addr.address_detail }}
      shippingMethod={shipping.method} shippingFee={shipping.fee} overlengthFee={shipping.overlength_fee}
      invoiceType={invoice?.type ?? 'none'} invoiceFee={invoice?.fee ?? 0} invoiceInfo={invoice?.info}
      include304Screws={job.include304Screws} labelFee={job.labelFee} />
  </>));
  const sheet = document.querySelector<HTMLElement>('.factory-sheet');
  if (!sheet || !cart.length || !sheet.textContent?.includes(orderNumber)
      || sheet.dataset.workOrder !== (showPrice ? undefined : orderNumber)) {
    throw new Error('Incomplete order sheet');
  }
  await Promise.all(Array.from(sheet.querySelectorAll('img'), image => image.decode().catch(() => undefined)));
  await document.fonts.ready;
  return !showPrice && !mentionsMoney.test(sheet.textContent || '');
};
Object.assign(window, { renderSheet, canDrawPlainBoard, plainBoardFiles: plainBoardDrawing });
