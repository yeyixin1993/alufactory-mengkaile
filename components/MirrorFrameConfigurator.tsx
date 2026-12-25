import { useMemo, useState } from 'react';
import type { Language } from '../types';
import {
  calculateMirrorFrame,
  DEFAULT_MIRROR_PROFILE,
  MIRROR_PROFILE_LABELS,
  MIRROR_PROFILE_SPECS,
  MIRROR_PROFILE_UI_OPTIONS,
  MIRROR_THICKNESS_OPTIONS,
  type MirrorFrameInput,
  type MirrorProfileId,
  type MirrorThicknessMm,
} from '../utils/mirrorFrame';

const L = (cn: string, en: string, jp: string) => ({ cn, en, jp });

interface Props {
  language: Language;
  /** 受控模式：传入后输入完全由该值驱动（轻定制面板复用）。 */
  value?: MirrorFrameInput;
  onChange?: (next: MirrorFrameInput) => void;
  /** 隐藏页头（内嵌到轻定制面板时）。 */
  hideHeader?: boolean;
}

const numberFrom = (raw: string, fallback: number) => {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback;
};

/**
 * 型材配镜子（镜框）计算器：输入镜子尺寸 → 匹配型材下料、孔位、配件与估价。
 */
export default function MirrorFrameConfigurator({ language, value, onChange, hideHeader }: Props) {
  const [widthRaw, setWidthRaw] = useState('600');
  const [heightRaw, setHeightRaw] = useState('1650');
  const [thicknessMm, setThicknessMm] = useState<MirrorThicknessMm>(5);
  const [profileId, setProfileId] = useState<MirrorProfileId>(DEFAULT_MIRROR_PROFILE);
  const [colored, setColored] = useState(false);

  // 受控模式下，数值输入框直接显示外部值。
  const effWidth = value ? String(value.widthMm) : widthRaw;
  const effHeight = value ? String(value.heightMm) : heightRaw;
  const effThickness = value?.thicknessMm ?? thicknessMm;
  const effProfileId = value?.profileId ?? profileId;
  const effColored = value?.colored ?? colored;

  const update = (patch: Partial<MirrorFrameInput>) => {
    if (onChange && value) {
      onChange({ ...value, ...patch });
      return;
    }
    if (patch.thicknessMm !== undefined) setThicknessMm(patch.thicknessMm);
    if (patch.profileId !== undefined) setProfileId(patch.profileId);
    if (patch.colored !== undefined) setColored(patch.colored);
    if (patch.widthMm !== undefined) setWidthRaw(String(patch.widthMm));
    if (patch.heightMm !== undefined) setHeightRaw(String(patch.heightMm));
  };

  const t = (text: { cn: string; en: string; jp: string }) => text[language];

  const input: MirrorFrameInput = value ?? {
    widthMm: numberFrom(widthRaw, 600),
    heightMm: numberFrom(heightRaw, 1650),
    thicknessMm,
    profileId,
    colored,
  };

  const result = useMemo(() => calculateMirrorFrame(input), [input]);

  const shortSideLabel = t(L('短边（横向）', 'Short side (width)', '短辺（横）'));
  const longSideLabel = t(L('长边（纵向）', 'Long side (height)', '長辺（縦）'));
  const widthIsShorter = input.widthMm <= input.heightMm;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 text-[#2B2F28]">
      {!hideHeader && (
        <header className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A9282]">
            {t(L('铝型材镜框', 'Aluminum mirror frame', 'アルミミラーフレーム'))}
          </p>
          <h2 className="text-2xl font-bold">{t(L('给镜子配一个铝框', 'Frame your mirror with aluminum', '鏡にアルミフレームを'))}</h2>
          <p className="text-sm text-[#6B7263]">
            {t(L(
              '输入镜子尺寸，我们算好每根型材下料、孔位和配件。镜子直接卡进型材凹槽，不用打胶。',
              'Enter your mirror size and we work out every cut, hole and fitting. The mirror clicks into the frame grooves — no glue.',
              '鏡のサイズを入れると、切断寸法・穴位置・部品を計算します。鏡は溝にはめ込むだけ。',
            ))}
          </p>
        </header>
      )}

      {/* 输入区 */}
      <section className="space-y-4 rounded-2xl border border-[#ECEFEA] bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{t(L('镜子宽（短边）mm', 'Mirror width (short) mm', '鏡の幅（短辺）mm'))}</span>
            <input
              type="number" inputMode="numeric" min={100} max={3000} value={widthRaw}
              onChange={e => update({ widthMm: numberFrom(e.target.value, input.widthMm) })}
              className="w-full rounded-lg border border-[#D8DED1] px-3 py-2 text-sm outline-none focus:border-[#2F6F3E]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{t(L('镜子高（长边）mm', 'Mirror height (long) mm', '鏡の高さ（長辺）mm'))}</span>
            <input
              type="number" inputMode="numeric" min={100} max={3000} value={heightRaw}
              onChange={e => update({ heightMm: numberFrom(e.target.value, input.heightMm) })}
              className="w-full rounded-lg border border-[#D8DED1] px-3 py-2 text-sm outline-none focus:border-[#2F6F3E]"
            />
          </label>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium">{t(L('镜子厚度', 'Mirror thickness', '鏡の厚さ'))}</span>
          <div className="flex gap-2">
            {MIRROR_THICKNESS_OPTIONS.map(mm => (
              <button
                key={mm}
                type="button"
                onClick={() => update({ thicknessMm: mm })}
                className={`rounded-full px-4 py-1.5 text-sm ${thicknessMm === mm
                  ? 'bg-[#2F6F3E] text-white'
                  : 'border border-[#D8DED1] bg-white text-[#4B5344]'}`}
              >
                {mm}mm
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium">{t(L('边框款式', 'Frame style', 'フレームタイプ'))}</span>
          <div className="flex flex-wrap gap-2">
            {MIRROR_PROFILE_UI_OPTIONS.map(id => (
              <button
                key={id}
                type="button"
                onClick={() => update({ profileId: id })}
                title={MIRROR_PROFILE_LABELS[id].subLabel}
                className={`rounded-full px-4 py-1.5 text-sm ${profileId === id
                  ? 'bg-[#2F6F3E] text-white'
                  : 'border border-[#D8DED1] bg-white text-[#4B5344]'}`}
              >
                {t(MIRROR_PROFILE_LABELS[id].label)}
                <span className="ml-1.5 text-xs opacity-60">{MIRROR_PROFILE_LABELS[id].subLabel}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium">{t(L('颜色', 'Color', 'カラー'))}</span>
          <div className="flex gap-2">
            {[false, true].map(isColored => (
              <button
                key={String(isColored)}
                type="button"
                onClick={() => update({ colored: isColored })}
                className={`rounded-full px-4 py-1.5 text-sm ${colored === isColored
                  ? 'bg-[#2F6F3E] text-white'
                  : 'border border-[#D8DED1] bg-white text-[#4B5344]'}`}
              >
                {isColored
                  ? t(L('彩色（边框·角码·螺丝同色）', 'Colored (frame, brackets & screws matched)', 'カラー（同色）'))
                  : t(L('银白（阳极氧化）', 'Silver white (anodized)', 'シルバー（アルマイト）'))}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 计算结果 */}
      <section className="space-y-3 rounded-2xl border border-[#ECEFEA] bg-white p-4">
        <h3 className="text-base font-semibold">{t(L('型材下料', 'Profile cutting list', '切断リスト'))}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {[{
            label: widthIsShorter ? shortSideLabel : longSideLabel,
            length: widthIsShorter ? result.shortBarLengthMm : result.longBarLengthMm,
            formula: widthIsShorter ? result.shortFormulaText : result.longFormulaText,
            extra: widthIsShorter
              ? t(L(`两端沉头孔：距端面 ${MIRROR_PROFILE_SPECS[profileId].countersunkOffsetMm}mm 处各 2 颗`, `Countersunk holes: 2 per end, ${MIRROR_PROFILE_SPECS[profileId].countersunkOffsetMm} mm from the end`, `両端${MIRROR_PROFILE_SPECS[profileId].countersunkOffsetMm}mm位置に皿穴各2`))
              : t(L('两端攻丝（预留螺纹），不打孔', 'Both ends tapped (threaded), no holes', '両端タップ加工（穴なし）')),
          }, {
            label: widthIsShorter ? longSideLabel : shortSideLabel,
            length: widthIsShorter ? result.longBarLengthMm : result.shortBarLengthMm,
            formula: widthIsShorter ? result.longFormulaText : result.shortFormulaText,
            extra: widthIsShorter
              ? t(L('两端攻丝（预留螺纹），不打孔', 'Both ends tapped (threaded), no holes', '両端タップ加工（穴なし）'))
              : t(L(`两端沉头孔：距端面 ${MIRROR_PROFILE_SPECS[profileId].countersunkOffsetMm}mm 处各 2 颗`, `Countersunk holes: 2 per end, ${MIRROR_PROFILE_SPECS[profileId].countersunkOffsetMm} mm from the end`, `両端${MIRROR_PROFILE_SPECS[profileId].countersunkOffsetMm}mm位置に皿穴各2`)),
          }].map((bar, index) => (
            <div key={index} className="rounded-xl border border-[#ECEFEA] p-3">
              <p className="text-sm text-[#6B7263]">{bar.label} ×2</p>
              <p className="mt-1 text-xl font-bold">{bar.length}mm</p>
              <p className="mt-0.5 font-mono text-xs text-[#8A9282]">{bar.formula}</p>
              <p className="mt-1.5 text-xs text-[#4B5344]">{bar.extra}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-[#6B7263]">
          {t(L(
            `外框总尺寸 ${result.outerWidthMm} × ${result.outerHeightMm}mm（四根型材拼成闭合长方形，镜子四边各卡进凹槽）。每个短边配 2 个端盖（遮住露外的端面），四个角各 1 个 L 型角码，L 型件和螺丝可做同色。`,
            `Overall frame ${result.outerWidthMm} × ${result.outerHeightMm} mm — four bars form a closed rectangle and the mirror seats in all four grooves. 2 end caps per short bar, one L bracket per corner, color-matched on request.`,
            `外フレーム全体 ${result.outerWidthMm} × ${result.outerHeightMm}mm。4本で閉じた長方形を作り、鏡は四辺とも溝に収まります。端キャップ・L字ブラケット同色対応可。`,
          ))}
        </p>
      </section>

      {/* 提示 */}
      {(result.warnings.length > 0 || result.unpricedNotes.length > 0) && (
        <section className="space-y-2">
          {result.warnings.map((w, i) => (
            <p key={`w${i}`} className="rounded-xl bg-[#FFF7E6] px-3 py-2 text-sm text-[#8A6410]">⚠ {t(w)}</p>
          ))}
          {result.unpricedNotes.map((n, i) => (
            <p key={`n${i}`} className="rounded-xl bg-[#F1F5EF] px-3 py-2 text-sm text-[#4B5344]">{t(n)}</p>
          ))}
        </section>
      )}

      {/* 配件清单与估价 */}
      <section className="space-y-2 rounded-2xl border border-[#ECEFEA] bg-white p-4">
        <h3 className="text-base font-semibold">{t(L('配件与估价', 'Fittings & estimate', '部品と概算価格'))}</h3>
        <table className="w-full text-sm">
          <tbody>
            {result.bom.map(line => (
              <tr key={line.id} className="border-t border-[#ECEFEA]">
                <td className="py-2 pr-2">
                  {t(line.name)}
                  <span className="block text-xs text-[#8A9282]">{t(line.spec)}</span>
                </td>
                <td className="whitespace-nowrap py-2 text-right text-[#6B7263]">×{line.qty}</td>
                <td className="whitespace-nowrap py-2 text-right font-medium">
                  {line.unitPrice != null ? `¥${line.subtotal}` : t(L('按实报价', 'On request', '実費見積'))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-[#D8DED1]">
              <td colSpan={2} className="py-3 font-semibold">{t(L('估算合计', 'Estimated total', '概算合計'))}</td>
              <td className="py-3 text-right text-lg font-bold">¥{result.totalPriceCny}</td>
            </tr>
          </tfoot>
        </table>
        <p className="text-xs text-[#8A9282]">
          {t(L(
            '以上为材料与配件估算价，不含运费；镜片自备或下单时说明，我们按实报价。',
            'Estimate covers materials and fittings, excluding shipping. Bring your own mirror or tell us when ordering.',
            '材料・部品の概算価格（送料別）。鏡は持ち込み可、要相談。',
          ))}
        </p>
      </section>
    </div>
  );
}
