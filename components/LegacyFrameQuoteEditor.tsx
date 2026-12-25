import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import React, { useState } from 'react';
import { CartItem, Language, Product } from '../types';
import { PROFILE_COLORS, TRANSLATIONS } from '../constants';
import { calculateFrameUnitPrice } from '../utils/framePricing';
import ProductSurfaceSelector from './ProductSurfaceSelector';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { getProductSurfaceError, selectProductSurface, type ProductSurfaceKind, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';

const surfaceKindForFrame = (kind: string): ProductSurfaceKind => kind === 'aluminum' ? 'aluminum_frame' : kind === 'alu_wood' ? 'veneered_frame' : 'wood_frame';

export default function LegacyFrameQuoteEditor({ language, product, initialItem, onSave, saving = false }: {
  language: Language; product: Product; initialItem?: CartItem; onSave: (item: CartItem) => void; saving?: boolean;
}) {
  const c = (initialItem?.config || {}) as any, t = TRANSLATIONS[language];
  const [width, setWidth] = useState(c.width || c.innerWidth || 0);
  const [height, setHeight] = useState(c.height || c.innerHeight || 0);
  const [quantity, setQuantity] = useState(initialItem?.quantity || 1);
  const [kind, setKind] = useState(c.frameType || 'wood');
  const [dimensionBasis, setDimensionBasis] = useState(c.dimensionBasis || 'inner');
  const [surface, setSurface] = useState<ProductSurfaceSelection>(() => ({
    colorId: c.frameType === 'alu_wood' ? '' : c.colorId || 'natural',
    ...(c.frameType !== 'alu_wood' ? {
      surfaceProcess: c.surfaceProcess, surfaceProcessName: c.surfaceProcessName,
      surfaceCutEnd: c.frameType === 'aluminum' ? c.surfaceCutEnd : undefined,
      finish: c.frameType === 'aluminum' ? c.finish : undefined,
      colorNames: c.colorNames, colorHex: c.colorHex, colorImageUrl: c.colorImageUrl,
      anodizedFinish: c.anodizedFinish,
    } : {}),
  }));
  const { catalog } = useColorProcessCatalog();
  const surfaceKind = surfaceKindForFrame(kind);
  const useSurfaceSelector = catalog.enabled || !!surface.surfaceProcess || kind === 'alu_wood';
  const label = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'en' ? en : jp;
  const unit = calculateFrameUnitPrice(width, height);
  const surfaceError = useSurfaceSelector ? getProductSurfaceError(surfaceKind, surface, { width, height }, catalog) : null;
  const valid = [width, height, quantity].every(n => Number.isInteger(n) && n > 0 && n <= 10000) && width >= 150 && height >= 150 && !surfaceError;
  const changeKind = (next: string) => {
    setKind(next);
    const nextSurfaceKind = surfaceKindForFrame(next);
    // A material change starts a fresh process choice; veneer has no coating.
    setSurface(next === 'alu_wood' ? { colorId: '' }
      : catalog.enabled ? selectProductSurface(nextSurfaceKind, surface.colorId || (next === 'wood' ? 'wood_natural' : 'natural'), undefined, undefined, catalog) || { colorId: surface.colorId }
      : { colorId: surface.colorId });
  };
  const save = () => {
    if (!valid || saving) return;
    onSave({
      id: initialItem?.id || crypto.randomUUID(), product, quantity, totalPrice: Number((unit * quantity).toFixed(1)),
      config: {
        ...c, frameType: kind, dimensionBasis,
        innerWidth: dimensionBasis === 'inner' ? width : undefined,
        innerHeight: dimensionBasis === 'inner' ? height : undefined,
        width, height, colorId: surface.colorId, unitPrice: unit,
        surfaceProcess: kind === 'alu_wood' ? undefined : surface.surfaceProcess,
        surfaceProcessName: kind === 'alu_wood' ? undefined : surface.surfaceProcessName,
        surfaceCutEnd: kind === 'aluminum' ? surface.surfaceCutEnd : undefined,
        finish: kind === 'aluminum' ? surface.finish : undefined,
        colorNames: kind === 'alu_wood' ? undefined : surface.colorNames,
        colorHex: kind === 'alu_wood' ? undefined : surface.colorHex,
        colorImageUrl: kind === 'alu_wood' ? undefined : surface.colorImageUrl,
        anodizedFinish: kind === 'alu_wood' ? undefined : surface.anodizedFinish,
      } as any,
    });
  };
  return <div data-numeric-scope className="p-4 sm:p-8 space-y-5 bg-white rounded-2xl">
    <h3 className="text-xl font-bold">{label('相框配置', 'Frame configuration', '額縁の設定')}</h3>
    <label className="block">{t.qq_frameType}<select className="block w-full border rounded-xl p-3" value={kind} onChange={e => changeKind(e.target.value)}><option value="wood">{t.qq_woodFrame}</option><option value="aluminum">{t.qq_aluFrame}</option><option value="alu_wood">{t.qq_aluWoodFrame}</option></select></label>
    <label className="block">{label('尺寸依据', 'Dimension basis', '寸法基準')}<select className="block w-full border rounded-xl p-3" value={dimensionBasis} onChange={e => setDimensionBasis(e.target.value)}><option value="inner">{label('内径尺寸', 'Inner dimensions', '内寸')}</option><option value="outer">{label('外径尺寸', 'Outer dimensions', '外寸')}</option></select></label>
    <div className="grid grid-cols-2 gap-3">{[
      [dimensionBasis === 'outer' ? label('外宽 (mm)', 'Outer width (mm)', '外幅 (mm)') : label('内宽 (mm)', 'Inner width (mm)', '内幅 (mm)'), width, setWidth],
      [dimensionBasis === 'outer' ? label('外高 (mm)', 'Outer height (mm)', '外高 (mm)') : label('内高 (mm)', 'Inner height (mm)', '内高 (mm)'), height, setHeight],
    ].map(([name, value, set]: any) => <label key={name}>{name}<DraftNumberInput aria-label={name} type="number" min="150" publishInvalid max="10000" step="1" className="block w-full border rounded-xl p-3" value={value} onChange={e => set(Number(e.target.value))} /></label>)}</div>
    <label className="block">{label('数量', 'Quantity', '数量')}<DraftNumberInput aria-label={label('相框数量', 'Frame quantity', '額縁の数量')} className="block w-full border rounded-xl p-3" type="number" min="1" max="10000" step="1" value={quantity} onChange={e => setQuantity(Number(e.target.value))} /></label>
    {useSurfaceSelector ? <ProductSurfaceSelector kind={surfaceKind} language={language} value={surface} onChange={setSurface} />
      : <label className="block">{label('颜色', 'Color', '色')}<select aria-label={label('相框颜色', 'Frame color', '額縁の色')} className="block w-full border rounded-xl p-3" value={surface.colorId} onChange={e => setSurface({ colorId: e.target.value })}>{PROFILE_COLORS.map(color => <option key={color.id} value={color.id}>{color.name[language]}</option>)}</select></label>}
    {surfaceError && <p role="alert" className="text-sm text-red-600">{surfaceError}</p>}
    <svg viewBox="0 0 360 210" className="w-full h-44 bg-slate-50 rounded-xl" role="img" aria-label={label('相框尺寸预览', 'Frame dimensions', '額縁の寸法')}><rect x="50" y="30" width="260" height="145" fill="white" stroke="#94a3b8" strokeWidth="12" /><text x="180" y="202" textAnchor="middle" fontSize="13">{width} × {height} mm</text></svg>
    <p className={width < 150 || height < 150 ? 'text-sm text-red-600' : 'text-sm text-slate-500'}>{label('相框宽、高均须至少15cm（150mm），内径和外径尺寸均适用。', 'Both frame dimensions must be at least 15cm (150mm), for inner or outer dimensions.', '内寸・外寸ともに幅と高さは15cm（150mm）以上必要です。')}</p>
    <p>{label('小计', 'Subtotal', '小計')} ¥{(unit * quantity).toFixed(1)} · {label('包邮', 'Shipping included', '送料無料')}</p>
    <NumericActionButton disabled={!valid || saving} className="w-full bg-blue-600 text-white p-3 rounded-xl disabled:opacity-40" onClick={save}>{saving ? label('保存中…', 'Saving…', '保存中…') : label('保存并确认此项配置', 'Save and confirm this item', '保存してこの項目を確認')}</NumericActionButton>
  </div>;
}
