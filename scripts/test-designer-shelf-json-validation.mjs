import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const validator = fileURLToPath(new URL('./validate-mengkaile-diy-json.mjs', import.meta.url));
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'designer-shelf-validation-'));
const key = 'PANEL:AUTO-SHELF:inset:test-frame';
const base = { position: [0, 0, 0], rotation: [0, 0, 0], quantity: 1 };
const profile = { ...base, id: 'rail', kind: 'profile', name: '2020', variantId: '2020', length: 500, colorId: 'natural', holes: [] };
const board = { ...base, id: 'board', kind: 'marine_board', width: 400, height: 300, attachmentKey: `${key}:BOARD`, attachedProfileIds: ['rail'] };
const hardware = { ...base, id: 'support', kind: 'shelf_support', attachmentKey: `${key}:front:0`, attachedProfileIds: ['board', 'rail'] };
let checked = 0;
function check(label, items, valid, errorPattern) {
  const filename = path.join(tempDir, `case-${checked++}.json`);
  fs.writeFileSync(filename, JSON.stringify({ format: 'mengkaile-diy', schemaVersion: 2, coordinateUnit: 'mm', items }));
  const result = spawnSync(process.execPath, [validator, filename], { encoding: 'utf8' });
  assert.equal(result.status, valid ? 0 : 1, `${label}: ${result.stdout}\n${result.stderr}`);
  if (errorPattern) assert.match(result.stderr, errorPattern, label);
}
try {
  check('inset board support', [profile, board, hardware], true);
  check('full-overlay No.3 bracket', [profile,
    { ...board, attachmentKey: `${key.replace(':inset:', ':full:')}:BOARD` },
    { ...hardware, kind: 'imported_component', variantId: 'catalog-no3', attachmentKey: `${key.replace(':inset:', ':full:')}:back:1` }], true);
  const sideKey = 'PANEL:AUTO-SHELF:full:side-left:test-frame';
  check('large side panel fourth bracket on one rail', [{ ...profile, length: 3150 },
    { ...board, attachmentKey: `${sideKey}:BOARD` },
    { ...hardware, kind: 'imported_component', variantId: 'catalog-no3', attachmentKey: `${sideKey}:right:3` }], true);
  check('profile exceeds current catalog limit', [{ ...profile, length: 3151 }], false, /3150mm/);
  check('missing board', [profile, hardware], false, /matching automatic-shelf marine_board/);
  check('board reference points to profile', [profile, { ...hardware, attachedProfileIds: ['rail', 'rail'] }], false, /matching automatic-shelf marine_board/);
  check('wrong board kind', [profile, { ...board, kind: 'plate' }, hardware], false, /matching automatic-shelf marine_board/);
  check('ordinary board is not auto-shelf board', [profile, { ...board, attachmentKey: undefined }, hardware], false, /matching automatic-shelf marine_board/);
  check('different shelf assembly', [profile, { ...board, attachmentKey: 'PANEL:AUTO-SHELF:inset:other:BOARD' }, hardware], false, /matching automatic-shelf marine_board/);
  check('missing rail record', [board, hardware], false, /missing profile "rail"/);
  check('missing rail slot', [profile, board, { ...hardware, attachedProfileIds: ['board'] }], false, /must contain \[boardId, railId\]/);
  check('board in rail slot', [profile, board, { ...hardware, attachedProfileIds: ['board', 'board'] }], false, /missing profile "board"/);
  check('wrong rail assembly', [profile, { ...profile, id: 'other-rail' }, board,
    { ...hardware, attachedProfileIds: ['board', 'other-rail'] }], false, /rail outside/);
  check('extra attachment', [profile, board, { ...hardware, attachedProfileIds: ['board', 'rail', 'rail'] }], false, /must contain \[boardId, railId\]/);
  check('ordinary angle bracket must reference profiles', [profile, board, { ...hardware, kind: 'connector' }], false, /missing profile "board"/);
  check('non-No.3 imported component is not exempt', [profile, board, { ...hardware, kind: 'imported_component', variantId: 'catalog-no1' }], false, /missing profile "board"/);
  check('support without automatic shelf key is not exempt', [profile, board, { ...hardware, attachmentKey: 'PANEL:OTHER' }], false, /missing profile "board"/);
  check('No.3 without automatic shelf key is not exempt', [profile, board,
    { ...hardware, kind: 'imported_component', variantId: 'catalog-no3', attachmentKey: 'PANEL:OTHER' }], false, /missing profile "board"/);
  check('existing profile-only accessory still valid', [profile, { ...hardware, kind: 'connector', attachmentKey: 'ordinary-joint', attachedProfileIds: ['rail'] }], true);
  console.log(`PASS: ${checked} automatic-shelf JSON reference validation cases.`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
