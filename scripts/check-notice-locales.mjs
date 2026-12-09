import ts from 'typescript';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const source = fs.readFileSync('utils/notices.ts', 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022 } }).outputText;
const { NOTICE_MESSAGES, notice } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
for (const [key, translations] of Object.entries(NOTICE_MESSAGES)) {
  for (const language of ['cn', 'en', 'jp']) {
    assert.ok(translations[language]?.trim(), key + ': missing ' + language);
    assert.equal(notice(language, key), translations[language]);
  }
}
assert.match(notice('cn', 'selectAddress'), /收货地址/);
assert.match(notice('jp', 'selectAddress'), /配送先/);
console.log('All customer notice translations passed.');
