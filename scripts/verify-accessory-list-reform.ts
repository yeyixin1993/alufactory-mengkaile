import {
  ACCESSORY_COLOR_MODES,
  ACCESSORY_DEFINITIONS,
  ACCESSORY_ROWS,
  ACCESSORY_SERIES_ORDER,
  ACCESSORY_UNIVERSAL_SERIES,
  CUSTOMER_ACCESSORY_DEFINITIONS,
  CUSTOMER_ACCESSORY_ROWS,
  DEFAULT_ACCESSORY_COLOR_MODE,
  buildAccessoryRowKey,
  getAccessoryRowSeriesLabel,
  getAccessorySelectionSeriesLabel,
  getAccessorySeriesOf,
  migrateLegacyAccessoryQuantities,
} from '../data/accessoryCatalog';
import {
  buildAccessoryQuoteLines,
  isAccessoryColorMode,
  normalizeAccessoryColorMode,
  resolveAccessoryUnitPrice,
  setAccessoryQuantity,
  summarizeAccessoryQuote,
} from '../utils/accessoryQuote';
import { ACCESSORY_BULK_THRESHOLD } from '../utils/accessoryPricing';
import { accessoryProperName } from '../data/accessoryProperNames';
import { getAccessoryKit, getFastenerPairingMeta } from '../utils/accessoryKit';
import { STOOL_SUPPORT_FASTENER_SPEC } from '../utils/stoolAssemblyReview';
import CATALOG_TRANSLATIONS from '../data/catalogTranslations.json';

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

// 1. The list must contain EVERY accessory, never a size-filtered subset.
const rowsByDefId = new Map<string, string[]>();
ACCESSORY_ROWS.forEach((row) => {
  const seriesList = rowsByDefId.get(row.defId) || [];
  seriesList.push(row.series);
  rowsByDefId.set(row.defId, seriesList);
});
assert(
  rowsByDefId.size === ACCESSORY_DEFINITIONS.length,
  `every accessory definition must be listed, got ${rowsByDefId.size} of ${ACCESSORY_DEFINITIONS.length}`,
);
ACCESSORY_DEFINITIONS.forEach((def) => {
  const listed = rowsByDefId.get(def.id);
  assert(listed && listed.length > 0, `accessory ${def.id} is missing from the list`);
  if (def.naturalOnly) {
    assert(
      listed!.length === 1 && listed![0] === ACCESSORY_UNIVERSAL_SERIES,
      `universal accessory ${def.id} must appear exactly once, got ${JSON.stringify(listed)}`,
    );
    return;
  }
  const expected = getAccessorySeriesOf(def);
  assert(expected.length > 0, `accessory ${def.id} has no priced profile series`);
  assert(
    listed!.length === expected.length,
    `accessory ${def.id} must list all ${expected.length} series, got ${listed!.length}`,
  );
  assert(
    expected.every((series) => listed!.includes(series)),
    `accessory ${def.id} is missing a compatible series: ${JSON.stringify(listed)}`,
  );
});

// 2. Series is a description, so the order stays grouped and keys stay unique.
assert(
  new Set(ACCESSORY_ROWS.map((row) => row.key)).size === ACCESSORY_ROWS.length,
  'accessory row keys must be unique',
);
const seenDefOrder: string[] = [];
ACCESSORY_ROWS.forEach((row) => {
  if (seenDefOrder[seenDefOrder.length - 1] !== row.defId) seenDefOrder.push(row.defId);
});
assert(
  new Set(seenDefOrder).size === seenDefOrder.length,
  'rows for the same accessory must stay adjacent',
);
assert(
  ACCESSORY_ROWS.every((row) => row.price && row.name.cn && row.series),
  'every row must carry a price, a name and a series description',
);
assert(
  buildAccessoryRowKey('7L', '2020') === '7L::2020',
  'row keys must encode the profile series',
);
assert(getAccessoryRowSeriesLabel(ACCESSORY_ROWS[0], 'cn').length > 0, 'series label must render');

// 3. Colour choice is binary and defaults to 本色.
assert(
  ACCESSORY_COLOR_MODES.length === 2
  && ACCESSORY_COLOR_MODES[0] === 'natural'
  && ACCESSORY_COLOR_MODES[1] === 'colored',
  'only 本色 / 彩色 may be offered',
);
assert(DEFAULT_ACCESSORY_COLOR_MODE === 'natural', '本色 must stay the default colour');
assert(normalizeAccessoryColorMode(undefined) === 'natural', 'missing colour mode must fall back to 本色');
assert(normalizeAccessoryColorMode('FANCY') === 'natural', 'unknown colour mode must fall back to 本色');
assert(normalizeAccessoryColorMode('colored') === 'colored', 'colored must be preserved');
assert(isAccessoryColorMode('natural') && !isAccessoryColorMode('red'), 'colour-mode guard must be strict');

// 4. Quantities: empty by default, cleared keys are dropped.
assert(summarizeAccessoryQuote({}, 'natural', 'cn').total === 0, 'empty selection must cost nothing');
const qtyRow = ACCESSORY_ROWS.find((row) => !row.naturalOnly && !row.lengthPriced)!;
const cleared = setAccessoryQuantity({ a: 2 }, 'a', 0);
assert(!('a' in cleared), 'a zeroed quantity must be removed from the map');
const bumped = setAccessoryQuantity({}, qtyRow.key, 3.9);
assert(bumped[qtyRow.key] === 3, 'quantities must be floored to whole units');

// 5. Pricing tiers: natural vs colored, plus the bulk threshold.
const tierRow = ACCESSORY_ROWS.find((row) => (
  !row.naturalOnly
  && !row.lengthPriced
  && row.price.colored > row.price.natural
  && row.price.naturalBulk < row.price.natural
))!;
assert(
  resolveAccessoryUnitPrice(tierRow, 'natural', 1) === tierRow.price.natural,
  '本色 must use the natural tier',
);
assert(
  resolveAccessoryUnitPrice(tierRow, 'colored', 1) === tierRow.price.colored,
  '彩色 must use the coloured tier',
);
assert(
  resolveAccessoryUnitPrice(tierRow, 'natural', ACCESSORY_BULK_THRESHOLD) === tierRow.price.naturalBulk,
  'bulk quantity must use the bulk tier',
);
assert(
  resolveAccessoryUnitPrice(tierRow, 'natural', ACCESSORY_BULK_THRESHOLD - 1) === tierRow.price.natural,
  'below the threshold the retail tier must apply',
);
assert(
  resolveAccessoryUnitPrice(tierRow, 'natural', 1, 0, 'vip_plus') === tierRow.price.naturalBulk,
  'VIP+ members must get natural bulk pricing with no minimum quantity',
);
assert(
  resolveAccessoryUnitPrice(tierRow, 'colored', 1, 0, 'vip_plus') === tierRow.price.coloredBulk,
  'VIP+ members must get colored bulk pricing with no minimum quantity',
);
assert(
  resolveAccessoryUnitPrice(tierRow, 'natural', 1, 0, 'vip') === tierRow.price.natural,
  'regular VIP members below threshold must still use retail pricing',
);
const vipPlusSummary = summarizeAccessoryQuote({ [tierRow.key]: 1 }, 'colored', 'cn', 0, 'vip_plus');
assert(
  vipPlusSummary.lines[0].isBulk && vipPlusSummary.lines[0].unitPrice === tierRow.price.coloredBulk,
  'VIP+ accessory summary must mark bulk and use bulk unit price at qty 1',
);
const lengthRow = ACCESSORY_ROWS.find((row) => row.lengthPriced)!;
assert(
  resolveAccessoryUnitPrice(lengthRow, 'natural', 1, 500) === Math.round(lengthRow.price.natural * 0.5 * 100) / 100,
  'length-priced parts must scale with the entered length',
);

// 6. Totals and the "适配型号" description summary.
const pricedRows = ACCESSORY_ROWS.filter((row) => !row.naturalOnly).slice(0, 2);
const totals = summarizeAccessoryQuote(
  { [pricedRows[0].key]: 2, [pricedRows[1].key]: 1 },
  'natural',
  'cn',
);
assert(totals.totalQuantity === 3, 'total quantity must sum every row');
assert(totals.lines.length === 2, 'only rows with a quantity must produce lines');
assert(
  Math.abs(totals.total - (pricedRows[0].price.natural * 2 + pricedRows[1].price.natural)) < 0.05,
  `total must equal the sum of row subtotals, got ${totals.total}`,
);
assert(
  totals.seriesLabel.includes(pricedRows[0].series) || pricedRows[0].series === pricedRows[1].series,
  'series description must list the selected profile series',
);
assert(
  getAccessorySelectionSeriesLabel([], 'cn') === '-',
  'an empty selection must describe no series',
);
assert(
  getAccessorySelectionSeriesLabel(pricedRows, 'cn') ===
    Array.from(new Set(pricedRows.map((row) => row.series))).join(' / '),
  'series description must de-duplicate',
);
assert(
  buildAccessoryQuoteLines({}, 'natural').length === 0,
  'no lines may be produced without quantities',
);

// 7. Legacy cart migration: old per-cart single profile size still edits fine.
const legacyTarget = ACCESSORY_ROWS.find((row) => !row.naturalOnly && row.series === '2020')!;
const migrated = migrateLegacyAccessoryQuantities(
  { [legacyTarget.defId]: 4 },
  '2020',
);
assert(
  migrated[buildAccessoryRowKey(legacyTarget.defId, '2020')] === 4,
  'legacy quantities must move onto the matching series row',
);
assert(
  Object.keys(migrateLegacyAccessoryQuantities({ [legacyTarget.defId]: 0 }, '2020')).length === 0,
  'legacy zero quantities must be dropped',
);
const universalRow = ACCESSORY_ROWS.find((row) => row.naturalOnly)!;
assert(
  migrateLegacyAccessoryQuantities({ [universalRow.defId]: 1 }, '2020')[
    buildAccessoryRowKey(universalRow.defId, ACCESSORY_UNIVERSAL_SERIES)
  ] === 1,
  'universal parts must migrate onto the universal row',
);
assert(
  Object.keys(migrateLegacyAccessoryQuantities({ unknown_sku: 5 }, '2020')).length === 0,
  'unknown legacy ids must be ignored',
);

// 8. Series order used by the list stays the canonical 1515 → 4040 order.
assert(
  ACCESSORY_SERIES_ORDER.join(',') === '1515,2020,3030,4040',
  'profile series order must stay stable',
);

console.log(`OK: ${ACCESSORY_ROWS.length} accessory rows across ${ACCESSORY_DEFINITIONS.length} accessories`);
console.log(`   colour modes: ${ACCESSORY_COLOR_MODES.join(' / ')} (default ${DEFAULT_ACCESSORY_COLOR_MODE})`);
console.log(`   bulk threshold: ${ACCESSORY_BULK_THRESHOLD}`);

// No.3 is purchasable and temporarily follows all No.7 price tiers.
const no3 = ACCESSORY_DEFINITIONS.find((def) => def.id === '3');
const no7 = ACCESSORY_DEFINITIONS.find((def) => def.id === '7L')!;
assert(no3 && JSON.stringify(no3.prices) === JSON.stringify(no7.prices), 'No.3 must share No.7 pricing');
const shaftQuote = summarizeAccessoryQuote({ [lengthRow.key]: 2 }, 'natural', 'cn', 1000);
assert(shaftQuote.total === lengthRow.price.natural * 2, 'quick quote must include two metres of shaft in the total');

// ── Fastener naming must always state the model ─────────────────────────────
// A bare "M6 T型螺母" / "船型螺母" is ambiguous once a cart mixes 1515 / 2020 / 3030 nuts,
// so every customer-facing nut label has to carry its profile series and thread size.
const NUT_MODEL_BY_DEF_ID: Record<string, { series: string; thread: string }> = {
  '10_1515_m4_tnut': { series: '1515', thread: 'M4' },
  '10_2020_m5_tnut': { series: '2020', thread: 'M5' },
  '10_3030_m6_tnut': { series: '3030', thread: 'M6' },
};
Object.entries(NUT_MODEL_BY_DEF_ID).forEach(([defId, { series, thread }]) => {
  const def = ACCESSORY_DEFINITIONS.find((d) => d.id === defId);
  assert(def, `${defId} must stay in the catalog so historical orders keep resolving`);
  assert(def!.name.cn.includes(series) && def!.name.cn.includes(thread), `${defId} 中文名必须带型号 ${series}/${thread}，实际：${def!.name.cn}`);
  assert(def!.name.jp.includes(series) && def!.name.jp.includes(thread), `${defId} 日文名必须带型号 ${series}/${thread}，实际：${def!.name.jp}`);
  assert(def!.name.cn.includes('T型螺母'), `${defId} 必须保留「T型螺母」措辞，实际：${def!.name.cn}`);
  const proper = accessoryProperName(defId, 'cn');
  assert(proper.includes(series) && proper.includes(thread), `${defId} 报价单学名必须带型号 ${series}/${thread}，实际：${proper}`);
});
// Non-nut accessories keep their existing proper-name behaviour.
assert(accessoryProperName('2', 'cn') === '挤压角码', 'No.2 keeps its bracket proper name');
assert(accessoryProperName('10_3030_m6x16_cap', 'cn') === '', 'screws have no separate proper name');

// ── No.2 extruded bracket on 3030 ships M6×16, and M6×18 is retired ─────────
const no2Kit = getAccessoryKit('2', '3030');
assert(no2Kit, 'No.2 must still auto-pair a kit on 3030');
assert(no2Kit!.screw.defId === '10_3030_m6x16_cap', `No.2 / 3030 kit must pack the M6×16 cap screw, got ${no2Kit!.screw.defId}`);
assert(no2Kit!.screw.name.cn === 'M6×16 圆柱头内六角螺丝', `No.2 / 3030 kit screw must display as M6×16, got ${no2Kit!.screw.name.cn}`);
assert(no2Kit!.nut?.defId === '10_3030_m6_tnut', 'No.2 / 3030 kit must still pair the 3030 M6 T-nut');
assert(no2Kit!.nut?.name.cn.includes('3030'), `kit nut label must carry the series, got ${no2Kit!.nut?.name.cn}`);
const retired = ACCESSORY_DEFINITIONS.find((d) => d.id === '10_3030_m6x18_cap');
assert(retired?.designerInternalOnly === true, 'M6×18 must be flagged designerInternalOnly when retired');
const customerDefIds = new Set(CUSTOMER_ACCESSORY_DEFINITIONS.map((d) => d.id));
const customerRowIds = new Set(CUSTOMER_ACCESSORY_ROWS.map((r) => r.defId));
assert(!customerDefIds.has('10_3030_m6x18_cap'), 'retired M6×18 must not appear in the customer catalog');
assert(!customerRowIds.has('10_3030_m6x18_cap'), 'retired M6×18 must not appear in the customer row list');
// …but it must stay priceable, because saved designs and orders still reference it.
assert(
  ACCESSORY_ROWS.some((r) => r.defId === '10_3030_m6x18_cap' && r.series === '3030'),
  'retired M6×18 must remain resolvable in ACCESSORY_ROWS for historical rows',
);
assert(
  ACCESSORY_ROWS.some((r) => r.defId === '10_3030_m6x16_cap' && r.series === '3030'),
  'M6×16 must be priced on 3030',
);
// Retiring a SKU hides it from purchase lists; it must NOT break rendering of rows that
// already reference it, so the pairing metadata (and its nut recommendation) stays live.
const retiredPairing = getFastenerPairingMeta('10_3030_m6x18_cap', 'cn');
assert(retiredPairing?.recommendedNutRowKey, 'retired M6×18 must still resolve its nut for historical rows');
const livePairing = getFastenerPairingMeta('10_3030_m6x16_cap', 'cn');
assert(livePairing?.recommendedNutRowKey === retiredPairing?.recommendedNutRowKey, 'M6×16 must pair the same 3030 M6 nut as the screw it replaces');
assert(livePairing?.pairedLabel?.includes('2号'), 'M6×16 must still be described as the No.2 bracket screw');

console.log('OK: every T-nut label carries its series + thread; No.2/3030 packs M6×16; M6×18 retired but still priceable.');

// ── 船型螺母 / 梯形螺母 / T型螺母 must be one product to the AI ──────────────
// The backend rule matcher and the model both read the exported catalog, so the synonym list
// has to live on the rows (not only in the UI) and stay identical across the three series.
const NUT_SYNONYMS = ['船型螺母', '梯形螺母', 'T型螺母', '船型螺帽', '梯形螺帽', 'T型螺帽'];
const nutDefs = ACCESSORY_DEFINITIONS.filter((def) => def.id.endsWith('_tnut'));
assert(nutDefs.length === 3, '1515/2020/3030 三个螺母行都必须存在');
nutDefs.forEach((def) => {
  assert(Array.isArray(def.aliases) && def.aliases.length > 0, `${def.id} 必须带螺母同义词别名`);
  NUT_SYNONYMS.forEach((word) => assert(def.aliases!.includes(word), `${def.id} 别名必须包含「${word}」`));
  // 弹珠/弹性螺母 is the slot spring fastener — a different part, never a T-nut synonym.
  assert(!def.aliases!.some((alias) => alias.includes('弹珠') || alias.includes('弹性')), `${def.id} 不得把弹性扣件当成T型螺母别名`);
  assert(JSON.stringify(def.aliases) === JSON.stringify(nutDefs[0].aliases), `${def.id} 别名表必须与其余系列一致，避免漂移`);
});
// Rows carry them too, because the AI catalog exports rows rather than definitions.
nutDefs.forEach((def) => {
  const row = ACCESSORY_ROWS.find((r) => r.defId === def.id);
  assert(row?.aliases?.length === def.aliases!.length, `${def.id} 的别名必须传递到配件行`);
});
console.log(`OK: ${nutDefs.length} nut rows share one synonym list (${NUT_SYNONYMS.length} core wordings) and it reaches AccessoryRow.`);

// ── 3030 No.1 / No.3 ship M6×12 (the M6×14 label was wrong) ─────────────────
['1', '3'].forEach((defId) => {
  const kit = getAccessoryKit(defId, '3030');
  assert(kit, `${defId}号 / 3030 必须仍能自动配齐套件`);
  assert(kit!.screw.defId === '10_3030_m6x12_cap', `${defId}号 / 3030 应装 M6×12，实际 ${kit!.screw.defId}`);
  assert(kit!.screw.name.cn === 'M6×12 圆柱头内六角螺丝', `${defId}号 / 3030 螺丝名应为 M6×12，实际 ${kit!.screw.name.cn}`);
});
const retired14 = ACCESSORY_DEFINITIONS.find((def) => def.id === '10_3030_m6x14_cap');
assert(retired14?.designerInternalOnly === true, 'M6×14 必须标记为已停用（仅留历史计价）');
assert(!new Set(CUSTOMER_ACCESSORY_DEFINITIONS.map((d) => d.id)).has('10_3030_m6x14_cap'), '停用的 M6×14 不得出现在客户目录');
assert(ACCESSORY_ROWS.some((r) => r.defId === '10_3030_m6x14_cap' && r.series === '3030'), '停用的 M6×14 必须仍可被历史行解析');

// The stool assembly review derives its fastener spec from the No.3 / 3030 kit. If the two
// drift, the factory sheet and the accessory list quote different screws for one bracket.
const stoolKit = getAccessoryKit('3', '3030')!;
assert(STOOL_SUPPORT_FASTENER_SPEC.screwCatalogItemId === stoolKit.screw.defId,
  '凳子装配文档的螺丝必须与 3号/3030 kit 实际所装一致');
assert(STOOL_SUPPORT_FASTENER_SPEC.nutCatalogItemId === stoolKit.nut!.defId,
  '凳子装配文档的螺母必须与 kit 实际所配一致');
assert(STOOL_SUPPORT_FASTENER_SPEC.lengthMm === 12, '凳子固定支座螺丝长度应为 12 mm');
assert(STOOL_SUPPORT_FASTENER_SPEC.screwLabel === stoolKit.screw.name.cn,
  '凳子装配文档的螺丝名必须与目录商品名一致');

// No shipped string may still advertise the corrected-away length.
const stale = ACCESSORY_DEFINITIONS
  .filter((def) => !def.designerInternalOnly)
  .flatMap((def) => [def.name.cn, def.name.en, def.name.jp, def.note || ''])
  .filter((text) => text.includes('M6×14') || text.includes('M6*14'));
assert(stale.length === 0, `客户可见文案仍写着 M6×14：${stale.join(' | ')}`);
const staleCopy = Object.keys(CATALOG_TRANSLATIONS).filter((key) => key.includes('M6×14'));
assert(staleCopy.length === 0, `翻译表仍写着 M6×14：${staleCopy.join(' | ')}`);

console.log('OK: 3030 No.1/No.3 pack M6×12; M6×14 retired but priceable; stool sheet agrees with the kit; no stale M6×14 copy.');
