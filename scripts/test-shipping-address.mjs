// Run with node scripts/test-shipping-address.mjs. The Flask tests use the same cases.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const cases = JSON.parse(readFileSync('alufactory-backend/tests/shipping_address_cases.json', 'utf8'));
const bundle = await build({
  entryPoints: ['utils/shippingAddress.ts'], bundle: true, write: false, format: 'esm',
});
const { shippingAddressError } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

for (const language of ['cn', 'en', 'jp']) {
  for (const [province, detail, destination] of cases.conflicts) {
    const message = shippingAddressError({ province, detail }, language);
    assert.ok(message.includes(province) && message.includes(destination), detail);
  }
  for (const [province, detail] of cases.accepted) {
    assert.equal(shippingAddressError({ province, detail }, language), '', detail);
  }
  assert.ok(shippingAddressError({ province: '未知', detail: '示例街' }, language));
  assert.ok(shippingAddressError({ province: '山东', detail: '   ' }, language));
}
console.log('Shipping province checks passed in all three languages.');
