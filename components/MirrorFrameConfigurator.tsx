import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Language } from '../types';
import {
  calculateMirrorFrame,
  DEFAULT_MIRROR_PROFILE,
  MIRROR_MAX_THICKNESS_MM,
  MIRROR_PROFILE_LABELS,
  MIRROR_PROFILE_SPECS,
  MIRROR_FASTENER_RULES,
  MIRROR_PROFILE_UI_OPTIONS,
  type MirrorFrameInput,
  type MirrorProfileId,
} from '../utils/mirrorFrame';
import { DraftNumberInput } from './DraftNumberInput';

const L = (cn: string, en: string, jp: string) => ({ cn, en, jp });

interface Props {
  language: Language;
  /** 受控模式：传入后输入完全由该值驱动（轻定制面板复用）。 */
  value?: MirrorFrameInput;
  onChange?: (next: MirrorFrameInput) => void;
  /** 隐藏页头（内嵌到轻定制面板时）。 */
  hideHeader?: boolean;
  /** 外部注入的颜色选择区（面板色板），传入后替换内置的银白/彩色两键。 */
  colorSection?: ReactNode;
}

const numberFrom = (raw: string, fallback: number) => {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback;
};

/**
 * 型材配镜子（镜框）计算器：输入镜子尺寸 → 匹配型材下料、孔位、配件与估价。
 * 排版与轻定制面板其余预设（开放架 / 电视柜等）保持一致。
 */
export default function MirrorFrameConfigurator({ language, value, onChange, hideHeader, colorSection }: Props) {
  const [widthRaw, setWidthRaw] = useState('600');
  const [heightRaw, setHeightRaw] = useState('1650');
  const [profileId, setProfileId] = useState<MirrorProfileId>(DEFAULT_MIRROR_PROFILE);
  const [colored, setColored] = useState(false);
  const [accessoryColorId, setAccessoryColorId] = useState<string>('follow_profile');

  const effWidth = value ? String(value.widthMm) : widthRaw;
  const effHeight = value ? String(value.heightMm) : heightRaw;
  const effProfileId = value?.profileId ?? profileId;
  const effColored = value ? (value.colorId ? value.colorId !== 'natural' : value.colored) : colored;
  const effAccessoryColorId = value?.accessoryColorId ?? accessoryColorId;
  // 镜子厚度不再让客户选：按边框型号取「最大可装镜厚」参与计算与渲染。
  const effThickness = MIRROR_MAX_THICKNESS_MM[effProfileId];

  const update = (patch: Partial<MirrorFrameInput>) => {
    if (onChange && value) {
      onChange({ ...value, thicknessMm: effThickness, ...patch });
      return;
    }
    if (patch.profileId !== undefined) setProfileId(patch.profileId);
    if (patch.colored !== undefined) setColored(patch.colored);
    if (patch.accessoryColorId !== undefined) setAccessoryColorId(patch.accessoryColorId);
    if (patch.widthMm !== undefined) setWidthRaw(String(patch.widthMm));
    if (patch.heightMm !== undefined) setHeightRaw(String(patch.heightMm));
  };

  const t = (text: { cn: string; en: string; jp: string }) => text[language];

  const input: MirrorFrameInput = {
    ...(value ?? {
      widthMm: numberFrom(widthRaw, 600),
      heightMm: numberFrom(heightRaw, 1650),
      thicknessMm: effThickness,
      profileId,
      colored,
      colorId: colored ? 'black' : 'natural',
      accessoryColorId,
    }),
    thicknessMm: effThickness,
  };
  const result = calculateMirrorFrame(input);
  const spec = MIRROR_PROFILE_SPECS[effProfileId];

  const sectionHeader = (title: string, hint?: string) => (
    <div className="flex items-center justify-between text-xs">
      <span className="font-black text-[#14211D]">{title}</span>
      {hint && <span className="font-bold text-[#828F89]">{hint}</span>}
    </div>
  );

  const dimensionRow = (label: string, raw: string, onCommit: (v: number) => void, fallback: number) => (
    <div className="flex items-center gap-2.5">
      <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">{label}</span>
      <input
        type="range"
        aria-label={label}
        min={100}
        max={3000}
        step={10}
        value={numberFrom(raw, fallback)}
        onChange={(e) => onCommit(Number(e.target.value) || fallback)}
        className="h-1.5 flex-1 cursor-pointer accent-brand-600"
      />
      <div className="flex w-24 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5">
        <DraftNumberInput
          type="number"
          min={100}
          max={3000}
          value={raw}
          onChange={(e) => onCommit(numberFrom(e.target.value, fallback))}
          className="w-full bg-transparent text-right text-xs font-black text-[#14211D] outline-none"
        />
        <span className="ml-1 text-[11px] font-bold text-[#7D8A84]">mm</span>
      </div>
    </div>
  );

  const optionButton = (active: boolean) =>
    `rounded-xl border px-3 py-2 text-xs font-black transition ${
      active
        ? 'border-brand-600 bg-brand-50 text-brand-600'
        : 'border-[#DCE1D9] bg-white text-[#52605A]'
    }`;

  return (
    <div className="space-y-3 text-[#14211D]">
      {!hideHeader && (
        <div className="space-y-1">
          <h2 className="text-xl font-black tracking-tight text-[#14211D]">
            {t(L('铝型材镜框', 'Aluminum Mirror Frame', 'アルミミラーフレーム'))}
          </h2>
          <p className="text-xs font-bold text-[#6A7771]">
            {t(L(
              '输入镜子尺寸，自动匹配型材下料、孔位和配件，镜子直接卡进凹槽，不用打胶。',
              'Enter your mirror size — cuts, holes and fittings are matched automatically. The mirror clicks into the grooves, no glue.',
              '鏡のサイズを入れると、切断寸法・穴位置・部品を自動計算。溝にはめ込むだけです。',
            ))}
          </p>
        </div>
      )}

      {/* 1. 镜子尺寸 */}
      <section className="space-y-2.5">
        {sectionHeader(t(L('镜子尺寸', 'Mirror size', '鏡の寸法')), t(L('毫米 mm', 'mm', 'ミリ mm')))}
        {dimensionRow(t(L('宽度', 'Width', '幅')), effWidth, (v) => update({ widthMm: v }), 600)}
        {dimensionRow(t(L('高度', 'Height', '高さ')), effHeight, (v) => update({ heightMm: v }), 1650)}
      </section>

      {/* 2. 边框款式 */}
      <section className="space-y-2 border-t border-[#ECEFEA] pt-3">
        {sectionHeader(t(L('边框款式', 'Frame style', 'フレームタイプ')))}
        <div className="grid grid-cols-2 gap-2">
          {MIRROR_PROFILE_UI_OPTIONS.map((id) => (
            <button
              key={id}
              type="button"
              title={MIRROR_PROFILE_LABELS[id].subLabel}
              onClick={() => update({ profileId: id })}
              className={optionButton(effProfileId === id)}
            >
              {t(MIRROR_PROFILE_LABELS[id].label)}
              <span className="ml-1 text-[11px] font-bold opacity-60">{MIRROR_PROFILE_LABELS[id].subLabel}</span>
            </button>
          ))}
        </div>
        <div className="rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] px-3.5 py-2.5 text-xs font-bold text-[#52605A]">
          {t(L(
            `镜子直接卡进型材凹槽：${MIRROR_PROFILE_LABELS[effProfileId].subLabel} 最大可装 ${MIRROR_MAX_THICKNESS_MM[effProfileId]}mm 厚镜子（槽宽 ${spec.grooveWidthMm}mm × 槽深 ${spec.grooveDepthMm}mm）`,
            `The mirror seats in the profile groove: ${MIRROR_PROFILE_LABELS[effProfileId].subLabel} takes mirrors up to ${MIRROR_MAX_THICKNESS_MM[effProfileId]} mm thick (slot ${spec.grooveWidthMm} × ${spec.grooveDepthMm} mm)`,
            `鏡は溝に直接はめ込み：${MIRROR_PROFILE_LABELS[effProfileId].subLabel} は最大 ${MIRROR_MAX_THICKNESS_MM[effProfileId]}mm 厚まで対応（溝 ${spec.grooveWidthMm}×${spec.grooveDepthMm}mm）`,
          ))}
        </div>
      </section>

      {/* 3. 颜色 */}
      <section className="space-y-2 border-t border-[#ECEFEA] pt-3">
        {colorSection ? (
          colorSection
        ) : (
          <>
            {sectionHeader(t(L('边框颜色', 'Frame Color', 'フレーム色')))}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => update({ colored: false, colorId: 'natural' })} className={optionButton(!effColored)}>
                {t(L('银白（阳极氧化）', 'Silver white', 'シルバー'))}
              </button>
              <button type="button" onClick={() => update({ colored: true, colorId: 'black' })} className={optionButton(effColored)}>
                {t(L('彩色边框', 'Colored frame', 'カラーフレーム'))}
              </button>
            </div>
            {sectionHeader(t(L('L型角码与端盖颜色', 'L-Bracket & Cap Color', 'L字金具・端キャップ色')))}
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => update({ accessoryColorId: 'follow_profile' })} className={optionButton(effAccessoryColorId === 'follow_profile')}>
                {t(L('跟随边框', 'Match frame', 'フレーム同色'))}
              </button>
              <button type="button" onClick={() => update({ accessoryColorId: 'natural' })} className={optionButton(effAccessoryColorId === 'natural')}>
                {t(L('银白角码', 'Silver brackets', 'シルバー金具'))}
              </button>
              <button type="button" onClick={() => update({ accessoryColorId: 'black' })} className={optionButton(effAccessoryColorId !== 'follow_profile' && effAccessoryColorId !== 'natural')}>
                {t(L('彩色角码', 'Colored brackets', 'カラー金具'))}
              </button>
            </div>
          </>
        )}
      </section>

      {/* 4. 下料与加工 */}
      <section className="space-y-2 border-t border-[#ECEFEA] pt-3">
        {sectionHeader(
          t(L('型材下料与加工', 'Cuts & machining', '切断・加工')),
          t(L(`外框 ${result.outerWidthMm} × ${result.outerHeightMm}mm`, `Frame ${result.outerWidthMm} × ${result.outerHeightMm} mm`, `外形 ${result.outerWidthMm} × ${result.outerHeightMm}mm`)),
        )}
        <div className="space-y-2">
          {[
            {
              label: t(L('短边 ×2（横）', 'Short ×2 (top/bottom)', '短辺×2（横）')),
              length: result.shortBarLengthMm,
              formula: result.shortFormulaText,
              extra: t(L(`两端攻丝；端面 ${spec.countersunkOffsetMm}mm 处各 1 个沉头孔（配 ${MIRROR_FASTENER_RULES[effProfileId].holeScrewLabel} ×1），两端各配 1 个端盖`, `Tapped both ends; 1 countersunk hole per end (${spec.countersunkOffsetMm} mm in) with ${MIRROR_FASTENER_RULES[effProfileId].holeScrewLabel} ×1, plus an end cap`, `両端タップ、端面${spec.countersunkOffsetMm}mmに皿穴各1（${MIRROR_FASTENER_RULES[effProfileId].holeScrewLabel}×1）、端キャップ各1`)),
            },
            {
              label: t(L('长边 ×2（竖）', 'Long ×2 (left/right)', '長辺×2（縦）')),
              length: result.longBarLengthMm,
              formula: result.longFormulaText,
              extra: t(L(`两端攻丝，不打孔；四角 7号 L 型片各配 ${MIRROR_FASTENER_RULES[effProfileId].plateScrewsPerBracket}×${MIRROR_FASTENER_RULES[effProfileId].plateScrewLabel} + ${MIRROR_FASTENER_RULES[effProfileId].nutsPerBracket}×${MIRROR_FASTENER_RULES[effProfileId].nutLabel}，角码可同色或撞色`, `Tapped both ends, no holes; each No.7 L plate takes ${MIRROR_FASTENER_RULES[effProfileId].plateScrewsPerBracket}× ${MIRROR_FASTENER_RULES[effProfileId].plateScrewLabel} + ${MIRROR_FASTENER_RULES[effProfileId].nutsPerBracket}× ${MIRROR_FASTENER_RULES[effProfileId].nutLabel}, matched or contrasting color`, `両端タップ・穴なし。L字金物1枚に${MIRROR_FASTENER_RULES[effProfileId].plateScrewLabel}×${MIRROR_FASTENER_RULES[effProfileId].plateScrewsPerBracket}＋${MIRROR_FASTENER_RULES[effProfileId].nutLabel}×${MIRROR_FASTENER_RULES[effProfileId].nutsPerBracket}（同色・別色可）`)),
            },
          ].map((bar) => (
            <div key={bar.label} className="rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-bold text-[#52605A]">{bar.label}</span>
                <span className="text-sm font-black text-[#14211D]">{bar.length} mm</span>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-[#828F89]">{bar.formula}</p>
              <p className="mt-1 text-[11px] font-bold text-[#52605A]">{bar.extra}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 提示 */}
      {result.warnings.map((w, i) => (
        <p key={`w${i}`} className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-700">
          ⚠ {t(w)}
        </p>
      ))}
      {result.unpricedNotes.map((n, i) => (
        <p key={`n${i}`} className="rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] px-3.5 py-2.5 text-xs font-bold text-[#52605A]">
          {t(n)}
        </p>
      ))}

      {/* 5. 配件与估价 */}
      <section className="space-y-2 border-t border-[#ECEFEA] pt-3">
        {sectionHeader(t(L('配件与估价', 'Fittings & estimate', '部品と概算')))}
        <div className="space-y-1.5 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3.5">
          {result.bom.map((line) => (
            <div key={line.id} className="flex items-start justify-between gap-3 text-xs">
              <span className="font-bold text-[#37453F]">
                {t(line.name)} ×{line.qty}
                <span className="block text-[11px] font-medium text-[#828F89]">{t(line.spec)}</span>
              </span>
              <span className="shrink-0 font-black text-[#14211D]">
                {line.unitPrice != null ? `¥${line.subtotal}` : t(L('按实报价', 'On request', '実費見積'))}
              </span>
            </div>
          ))}
          <div className="flex items-baseline justify-between border-t border-[#E4E7E0] pt-2 text-xs">
            <span className="font-black text-[#14211D]">{t(L('估算合计', 'Estimated total', '概算合計'))}</span>
            <span className="text-base font-black text-brand-600">¥{result.totalPriceCny}</span>
          </div>
        </div>
        <p className="text-[11px] font-bold text-[#828F89]">
          {t(L(
            '以上为型材与配件估算价，不含运费；镜片自备或下单时说明。',
            'Estimate covers profiles and fittings, excluding shipping; mirror supplied separately.',
            'フレームと部品の概算（送料別）。鏡は別途ご用意またはご相談。',
          ))}
        </p>
      </section>
    </div>
  );
}
