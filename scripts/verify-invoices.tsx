import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { calculateInvoice, normalizeInvoiceType } from '../utils/invoice';
import FactorySheet from '../components/FactorySheet';
import { ProductType, type CartItem, type Order } from '../types';

assert.deepEqual(calculateInvoice(128.5, 'none'), { invoiceRate: 0, invoiceFee: 0, total: 128.5 });
assert.deepEqual(calculateInvoice(128.5, 'ordinary'), { invoiceRate: 0.01, invoiceFee: 1.29, total: 129.79 });
assert.deepEqual(calculateInvoice(128.5, 'vat'), { invoiceRate: 0.1, invoiceFee: 12.85, total: 141.35 });
assert.equal(normalizeInvoiceType(undefined), 'none');
assert.equal(calculateInvoice(1.05, 'vat').invoiceFee, 0.11, 'half-cent rounds up');

const item: CartItem = { id: 'invoice-test', product: { id: 'p1', type: ProductType.PROFILE, name: { cn: '2020', en: '2020', jp: '2020' }, description: { cn: '', en: '', jp: '' }, imageUrl: '', basePrice: 100 }, quantity: 1, totalPrice: 100, config: { variantId: '2020', length: 1000, colorId: 'natural', holes: [] } };
const address = { id: 'addr', recipient_name: 'Test', phone: '13800000001', province: '浙江', detail: 'Test' };
const invoiceInfo = { title: '测试抬头', tax_number: '91330000000000000X', email: 'invoice@example.test' };
const props = { cart: [item], user: null, language: 'cn' as const, orderRef: 'TEST', dateStr: '2026-11-28', address, shippingFee: 28.5, invoiceType: 'ordinary' as const, invoiceInfo, invoiceFee: 1.29 };
const html = renderToStaticMarkup(<FactorySheet {...props} />);
for (const expected of ['普票', '129.79', '1.29', '测试抬头', 'invoice@example.test']) assert.ok(html.includes(expected), expected);
const withoutPrices = renderToStaticMarkup(<FactorySheet {...props} showPrice={false} />);
assert.ok(!withoutPrices.includes('129.79') && !withoutPrices.includes('invoice@example.test'), 'no-price factory copy omits invoice billing details');

// Exercise the real API mapping: subtract the fee exactly once before backend recalculation.
Object.assign(globalThis, { localStorage: { getItem: () => null, removeItem: () => {}, setItem: () => {} } });
const { ApiService } = await import('../services/apiService');
let payload: any;
(ApiService as any).request = async (_method: string, _path: string, data: any) => {
  payload = data;
  return { order: { id: 'order', created_at: '2026-11-28', total_amount: 129.79, shipping_fee: 28.5, invoice_type: 'ordinary', invoice_rate: .01, invoice_fee: 1.29, invoice_info: invoiceInfo } };
};
const order: Order = { id: 'order', date: '', items: [item], total: 129.79, shippingFee: 28.5, invoiceType: 'ordinary', invoiceFee: 1.29, invoiceInfo, userId: 'test', status: 'pending', address };
const result = await ApiService.createOrder(order);
assert.equal(payload.subtotal, 100);
assert.equal(payload.invoice_type, 'ordinary');
assert.deepEqual(payload.invoice_info, invoiceInfo);
assert.equal(result.total, 129.79);
assert.equal(result.invoiceFee, 1.29);
await ApiService.updatePendingOrder('order', order);
assert.equal(payload.subtotal, 100, 'editing must not compound the surcharge');
console.log('PASS invoice rates, cent rounding, PDF totals/privacy, and order API create/edit mapping.');
