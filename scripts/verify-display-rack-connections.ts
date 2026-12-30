import assert from 'node:assert/strict';
import {
  DISPLAY_RACK_3_BASELINE,
  DISPLAY_RACK_3_LIMITS,
  buildDisplayRack3Template,
  calculateDisplayRack3Price,
  type DisplayRack3Parameters,
} from '../utils/parametricDisplayRack';
import {
  buildProductionData,
  completeDisplayRackConnectionSystem,
  completeParametricFurnitureTemplate,
  inspectDisplayRackConnectionCandidates,
  materializeLightCustomScene,
  normalizeDesignItems,
  validateDisplayRackConnectionSystem,
} from '../components/DIYDesigner';
import { boardCutoutContours, inspectBoardCutoutDependencies } from '../utils/boardCutouts';
import { inspectInterference } from '../utils/designerInterference';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { DISPLAY_RACK_COMPONENT_CATALOG } from '../data/displayRackComponentCatalog';
import { selectProfileSurface } from '../data/profileColorProcesses';

const expectedSlidePrices = [
  [700, 42], [650, 40], [600, 38], [550, 36], [500, 34],
  [450, 32], [400, 30], [350, 28], [300, 26], [250, 24],
];
const actualSlidePrices = DISPLAY_RACK_COMPONENT_CATALOG.DRAWER_SLIDE_PAIR.lengthOptions
  .map((option) => [option.lengthMm, option.unitPriceCny]);
if (JSON.stringify(actualSlidePrices) !== JSON.stringify(expectedSlidePrices)) {
  throw new Error(`抽屉滑轨价格表不匹配：${JSON.stringify(actualSlidePrices)}`);
}

const assertRackPrice = (overrides: Partial<DisplayRack3Parameters>, expected: number, label: string) => {
  const actual = calculateDisplayRack3Price({ ...DISPLAY_RACK_3_BASELINE, ...overrides }).totalPriceCny;
  if (actual !== expected) throw new Error(`${label}价格应为¥${expected}，实际为¥${actual}`);
};
assertRackPrice({}, 4500, '标准本色展架');
assertRackPrice({ profileColorId: 'black' }, 5000, '彩色型材展架');
assertRackPrice({ marineBoardColorId: 'marine_black' }, 4900, '彩色海洋板展架');
assertRackPrice({ profileColorId: 'black', marineBoardColorId: 'marine_black' }, 5400, '全彩色展架');
assertRackPrice({ widthMm: DISPLAY_RACK_3_BASELINE.widthMm + 1 }, 4580, '1mm尺寸定制');
assertRackPrice({ widthMm: DISPLAY_RACK_3_BASELINE.widthMm + 100 }, 4580, '100mm尺寸定制');
assertRackPrice({ widthMm: DISPLAY_RACK_3_BASELINE.widthMm + 101 }, 4660, '101mm尺寸定制');
assertRackPrice({ baseCabinetHeightMm: DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm + 1 }, 4580, '地柜高度1mm定制');
assertRackPrice({ baseCabinetHeightMm: DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm + 101 }, 4660, '地柜高度101mm定制');
assertRackPrice({
  widthMm: DISPLAY_RACK_3_BASELINE.widthMm + 100,
  heightMm: DISPLAY_RACK_3_BASELINE.heightMm - 100,
  depthMm: DISPLAY_RACK_3_BASELINE.depthMm + 100,
  baseCabinetHeightMm: DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm - 100,
}, 4580, '多维度100mm范围定制');
assertRackPrice({ upperLevels: 4 }, 4600, '增加展示层板');
assertRackPrice({ upperLevels: 2 }, 4400, '减少展示层板');
assertRackPrice({ lowerLevels: 6 }, 4700, '增加抽屉');
assertRackPrice({ lowerLevels: 4 }, 4300, '减少抽屉');
assertRackPrice({ upperLevels: 0 }, 4200, '标准下柜不收自动缩短定制费');
assertRackPrice({ upperLevels: 0, heightMm: 824 }, 4200, '下柜有效高度报价');
assertRackPrice({ upperLevels: 0, widthMm: 900 }, 4280, '下柜宽度定制');
assertRackPrice({ upperLevels: 0, depthMm: 551 }, 4360, '下柜深度定制');
assertRackPrice({ upperLevels: 0, baseCabinetHeightMm: 825 }, 4280, '下柜高度主动定制');
assertRackPrice({ upperLevels: 0, profileColorId: 'black' }, 4700, '下柜彩色型材');

const naturalSurface = selectProfileSurface('natural', 'anodized');
const coloredPayload = buildDisplayRack3Template({
  ...DISPLAY_RACK_3_BASELINE,
  ...selectProfileSurface('black', 'anodized'),
  profileColorId: 'black',
  marineBoardColorId: 'marine_black',
});
if (coloredPayload.finishedFurniture.totalPriceCny !== 5400
    || coloredPayload.items.some((item) => item.kind === 'profile' && item.colorId !== 'black')
    || coloredPayload.items.some((item) => item.kind === 'marine_board' && item.colorId !== 'marine_black')) {
  throw new Error('展架颜色选择或成品家具报价没有正确写入参数化模板');
}

const normalizedLegacyMeasurements = normalizeDesignItems([
  {
    id: 'legacy-profile',
    kind: 'profile',
    name: '3030',
    variantId: '3030',
    length: 2000,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    colorId: 'natural',
    quantity: 1,
    holes: [{
      id: 'legacy-hole',
      side: 'A',
      positionMm: 1287.37,
      type: 'through',
      grooveIndex: 0,
      physicalGrooveIndex: 0,
    }],
  },
  {
    id: 'legacy-board',
    kind: 'marine_board',
    name: 'Marine board',
    width: 600.5,
    height: 400.49,
    thickness: 18,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    colorId: 'wood_natural',
    quantity: 1,
  },
] as never);
if (normalizedLegacyMeasurements[0].holes?.[0]?.positionMm !== 1287
    || normalizedLegacyMeasurements[1].width !== 601
    || normalizedLegacyMeasurements[1].height !== 400) {
  throw new Error('Legacy manufacturing measurements were not rounded to whole millimetres');
}

const cabinetOnlyParameters = { ...DISPLAY_RACK_3_BASELINE, upperLevels: 0, trackLayoutMode: 'custom' as const, trackHeightsMm: [1100, 1450, 1680] };
const cabinetOnly = buildDisplayRack3Template({ ...cabinetOnlyParameters, ...naturalSurface });
if (cabinetOnly.summary.heightMm !== 824 || cabinetOnly.summary.upperLevels !== 0
    || cabinetOnly.summary.profileCount !== 23 || cabinetOnly.summary.totalCount !== 54) {
  throw new Error('Cabinet-only dimensions/counts must reflect the shortened assembly');
}
const cabinetProfiles = cabinetOnly.items.filter(item => item.kind === 'profile');
const posts = cabinetProfiles.filter(item => item.remark?.includes('立柱'));
if (posts.length !== 4 || posts.some(item => item.length !== 806)
    || cabinetProfiles.some(item => item.remark?.includes('顶部后横梁'))
    || cabinetOnly.items.some(item => item.shelfSupportType === 'linear_shaft' || item.shelfSupportType?.startsWith('shaft_support_'))
    || cabinetProfiles.some(item => item.holes?.length)) {
  throw new Error('Cabinet-only mode must remove upper rails, shaft fittings and shaft passages, and shorten all posts below the 18mm top');
}
const fullRack = buildDisplayRack3Template({ ...DISPLAY_RACK_3_BASELINE, ...naturalSurface });
for (const drawer of cabinetOnly.items.filter(item => item.name.includes('抽屉'))) {
  const original = fullRack.items.find(item => item.name === drawer.name)!;
  if (JSON.stringify([drawer.position, drawer.width, drawer.height, drawer.thickness]) !== JSON.stringify([original.position, original.width, original.height, original.thickness])) {
    throw new Error('Removing upper shelves must not alter existing drawers');
  }
}
if (cabinetOnly.finishedFurniture.totalPriceCny !== 4200 || cabinetOnly.summary.totalPriceCny !== 4200
    || cabinetOnly.finishedFurniture.totalPriceCny !== calculateDisplayRack3Price({ ...cabinetOnlyParameters, heightMm: 824 }).totalPriceCny) {
  throw new Error('Cabinet-only price must use actual dimensions consistently');
}

const cases = [
  cabinetOnlyParameters,
  { ...DISPLAY_RACK_3_BASELINE, upperLevels: 0, baseCabinetHeightMm: 1400, lowerLevels: 7 },
  { ...DISPLAY_RACK_3_BASELINE, widthMm: 400, heightMm: 1500, depthMm: 350, baseCabinetHeightMm: 600, upperLevels: 1, lowerLevels: 3 },
  DISPLAY_RACK_3_BASELINE,
  {
    ...DISPLAY_RACK_3_BASELINE,
    widthMm: DISPLAY_RACK_3_LIMITS.widthMm.min,
    heightMm: DISPLAY_RACK_3_LIMITS.heightMm.min,
    depthMm: DISPLAY_RACK_3_LIMITS.depthMm.min,
    baseCabinetHeightMm: DISPLAY_RACK_3_LIMITS.baseCabinetHeightMm.min,
    upperLevels: DISPLAY_RACK_3_LIMITS.upperLevels.min,
    lowerLevels: DISPLAY_RACK_3_LIMITS.lowerLevels.min,
  },
  {
    ...DISPLAY_RACK_3_BASELINE,
    widthMm: DISPLAY_RACK_3_LIMITS.widthMm.max,
    heightMm: DISPLAY_RACK_3_LIMITS.heightMm.max,
    depthMm: DISPLAY_RACK_3_LIMITS.depthMm.max,
    baseCabinetHeightMm: DISPLAY_RACK_3_BASELINE.baseCabinetHeightMm,
    upperLevels: DISPLAY_RACK_3_LIMITS.upperLevels.max,
    lowerLevels: DISPLAY_RACK_3_LIMITS.lowerLevels.max,
  },
  {
    ...DISPLAY_RACK_3_BASELINE,
    heightMm: 2000,
    baseCabinetHeightMm: 850,
    upperLevels: 3,
    lowerLevels: 5,
  },
  {
    ...DISPLAY_RACK_3_BASELINE,
    widthMm: 801,
    depthMm: 451,
    trackLayoutMode: 'custom' as const,
    trackHeightsMm: [905, 1240, 1645],
  },
];

// The dedicated product route and light customization use different entry
// points. Inspect the final manufacturing geometry from each, after trimming.
function checkRackAssembly({ items, check }: ReturnType<typeof completeParametricFurnitureTemplate>) {
  assert.ok(check.valid, check.issues.join('\n'));
  assert.deepEqual(validateDisplayRackConnectionSystem(items).issues, []);
  const { parts, holes } = buildProductionData(items, 'cn');
  const tabletop = items.find(item => item.name === '上下模块分界台面')!;
  const shafts = items.filter(item => item.shelfSupportType === 'linear_shaft');
  const topPart = parts.find(part => part.id === tabletop.id)!;
  if (shafts.length) {
    assert.deepEqual(inspectBoardCutoutDependencies(tabletop, items).issues, []);
    assert.deepEqual(topPart.boardCutouts?.map(c => [c.xMm, c.yMm, c.widthMm, c.heightMm]), [
      [0, 0, 30, 30], [topPart.widthMm! - 30, 0, 30, 30],
    ]);
    const contour = boardCutoutContours(topPart.widthMm!, topPart.heightMm!, topPart.boardCutouts);
    assert.equal(contour?.outline.length, 8, 'Both rear notches must reach the tabletop edges');
    for (const cut of topPart.boardCutouts!) {
      const post = parts.find(part => part.id === cut.sourceId)!;
      const passages = holes.filter(hole => hole.partId === post.id && hole.suppressAutoFastener);
      assert.deepEqual(passages.map(h => post.positionMm[1] - post.lengthMm! / 2 + h.leftDistanceMm),
        shafts.map(shaft => Math.round(shaft.position[1])), 'Cut allowances must preserve shaft bore heights');
    }
  } else {
    assert.equal(topPart.boardCutouts, undefined, 'Short posts stop below the cabinet top');
  }
  const caps = parts.filter(part => part.type === 'end_cap');
  assert.equal(caps.length, 4 + 2 * shafts.length, 'Four post feet and two exposed rail ends per tier');
  for (const cap of caps) {
    const member = parts.find(part => part.id === cap.attachedProfileIds?.[0])!;
    assert.match(member.remark, /立柱|上部第\d+层深向梁/);
    assert.equal(cap.attachedEnd, 'left');
    assert.equal(member.leftTappingPorts, 1);
    assert.deepEqual(cap.installationKitLines.map(line => line.kitRole), ['end_cap_screw']);
    if (member.remark.includes('深向梁')) {
      assert.equal(member.lengthMm, 86, 'A capped arm must still fit the original 90 mm span');
      const drill = holes.find(hole => hole.partId === member.id && hole.jointKey?.endsWith(':DRILL-TAP'))!;
      assert.equal(drill.leftDistanceMm, 11, 'The 15 mm front rail station includes a 4 mm cap');
      assert.equal(drill.rightDistanceMm, 75);
    }
  }
  const guarded = new Set([tabletop.id, ...caps.map(cap => cap.id)]);
  assert.deepEqual(inspectInterference(items).filter(hit => guarded.has(hit.a) || guarded.has(hit.b)), []);
}

cases.forEach((parameters, index) => {
  const caseName = `case ${index + 1}`;
  const payload = buildDisplayRack3Template({ ...parameters, ...naturalSurface });
  const fractionalHolePositions = payload.items
    .filter((item) => item.kind === 'profile')
    .flatMap((item) => item.holes || [])
    .filter((hole) => !Number.isInteger(hole.positionMm));
  const fractionalPanelDimensions = payload.items
    .filter((item) => item.kind === 'marine_board')
    .filter((item) => !Number.isInteger(item.width) || !Number.isInteger(item.height));
  if (fractionalHolePositions.length || fractionalPanelDimensions.length) {
    throw new Error(`${caseName}: manufacturing dimensions must be whole millimetres`);
  }
  const expectedSlide = DISPLAY_RACK_COMPONENT_CATALOG.DRAWER_SLIDE_PAIR.lengthOptions
    .find((option) => option.lengthMm <= parameters.depthMm - 50)
    || DISPLAY_RACK_COMPONENT_CATALOG.DRAWER_SLIDE_PAIR.lengthOptions.at(-1)!;
  const pricingIssues: string[] = [];
  payload.items.forEach((item) => {
    if (item.shelfSupportType === 'linear_shaft') {
      const expectedPrice = Number(((item.length || 0) / 1000 * 10).toFixed(2));
      if (item.accessoryPrice !== expectedPrice) pricingIssues.push(`${item.name}: expected ¥${expectedPrice}, got ¥${item.accessoryPrice}`);
    }
    if (item.shelfSupportType === 'shaft_support_sk8' && item.accessoryPrice !== 2) {
      pricingIssues.push(`${item.name}: expected ¥2, got ¥${item.accessoryPrice}`);
    }
    if (item.shelfSupportType === 'shaft_support_shf8' && item.accessoryPrice !== 2) {
      pricingIssues.push(`${item.name}: expected ¥2, got ¥${item.accessoryPrice}`);
    }
    if (item.shelfSupportType === 'drawer_slide_pair'
      && (item.length !== expectedSlide.lengthMm || item.accessoryPrice !== expectedSlide.unitPriceCny)) {
      pricingIssues.push(`${item.name}: expected ${expectedSlide.lengthMm}mm/¥${expectedSlide.unitPriceCny}, got ${item.length}mm/¥${item.accessoryPrice}`);
    }
  });
  const normalized = normalizeDesignItems(payload.items as never);
  const { items, check } = completeDisplayRackConnectionSystem(normalized);
  const connectorCount = items.filter((item) => item.kind === 'connector' && item.autoGenerated).length;
  const directHoleCount = items.reduce((count, item) => (
    count + (item.holes || []).filter((hole) => hole.jointKey?.endsWith(':DRILL-TAP')).length
  ), 0);
  console.log(JSON.stringify({ case: index + 1, valid: check.valid, connectorCount, directHoleCount, pricingIssues, issues: check.issues }));
  if (!check.valid) {
    const missingKeys = new Set(check.issues.filter((issue) => issue.includes('当前为0个直锁＋0个角码')).map((issue) => issue.split('应且只能')[0]));
    console.log(JSON.stringify(inspectDisplayRackConnectionCandidates(normalized).filter((row) => missingKeys.has(row.jointKey))));
    const missingIds = new Set(Array.from(missingKeys).flatMap((key) => key.split(':JOINT:')));
    console.log(JSON.stringify(normalized.filter((item) => missingIds.has(item.id)).map((item) => ({
      id: item.id,
      name: item.name,
      position: item.position,
      rotation: item.rotation,
      length: item.length,
    }))));
  }
  if (!check.valid || pricingIssues.length > 0) process.exitCode = 1;
  checkRackAssembly(completeParametricFurnitureTemplate(payload));
});

const lightRack = getLightCustomPreset('display-rack-3').defaults;
checkRackAssembly(materializeLightCustomScene(lightRack));
checkRackAssembly(materializeLightCustomScene({ ...lightRack, sidePanels: { left: true, right: true } }));
