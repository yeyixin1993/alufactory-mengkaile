import type { InvoiceType, Language } from '../types';

export const INVOICE_RATES: Record<InvoiceType, number> = { none: 0, ordinary: 0.01, vat: 0.1 };
export const normalizeInvoiceType = (value: unknown): InvoiceType => value === 'ordinary' || value === 'vat' ? value : 'none';
export const invoiceLabel = (type: InvoiceType, language: Language = 'cn') => ({
  cn: { none: '不开票', ordinary: '普票（加收 1%）', vat: '增票（加收 10%）' },
  en: { none: 'No invoice', ordinary: 'Ordinary invoice (+1%)', vat: 'VAT special invoice (+10%)' },
  jp: { none: '請求書なし', ordinary: '普通発票（+1%）', vat: '増値税専用発票（+10%）' },
}[language][type]);

/** Owner rule: all goods/services and prepaid freight, rounded to RMB cents. */
export function calculateInvoice(baseAmount: number, type: InvoiceType) {
  const baseCents = Math.round((Math.max(0, baseAmount) + Number.EPSILON) * 100);
  const rate = INVOICE_RATES[type];
  const feeCents = Math.round(baseCents * rate);
  return { invoiceRate: rate, invoiceFee: feeCents / 100, total: (baseCents + feeCents) / 100 };
}
