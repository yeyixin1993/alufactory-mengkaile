import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Language } from '../types';
import ProfileSurfaceSelector, { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { validateSurfaceSelection, type SurfaceSelection } from '../data/profileColorProcesses';
import { getProfilePricePerMeter } from '../utils/profileMaterialPricing';

export default function ColorProcessPreview({ language }: { language: Language }) {
  const { catalog } = useColorProcessCatalog();
  const [selection, setSelection] = useState<SurfaceSelection>({ surfaceProcess: 'anodized', colorId: 'natural', finish: 'oxidized' });
  return <main className="mx-auto max-w-4xl p-6 space-y-6">
    <h1 className="text-2xl font-black">颜色与表面工艺 · 试验预览</h1>
    <p className="text-slate-600">先选颜色，再选择该颜色可用的上色工艺与截面。下面的选项与型材编辑器、快速报价、设计器共用同一份后台目录。</p>
    <ProfileSurfaceSelector language={language} value={selection} onChange={setSelection} />
    {validateSurfaceSelection(selection, false, catalog) && <p className="font-bold">2020 材料普通价：¥{getProfilePricePerMeter('2020', selection.finish).toFixed(1)} / 米</p>}
    <div className="flex flex-wrap gap-4">
      <Link className="rounded-xl bg-blue-600 text-white px-4 py-3" to="/product/p2">型材编辑器</Link>
      <Link className="rounded-xl bg-blue-600 text-white px-4 py-3" to="/quick-quote">快速报价</Link>
      <Link className="rounded-xl bg-blue-600 text-white px-4 py-3" to="/diy-designer">3D设计器</Link>
    </div>
    <p className="text-sm text-slate-500">工艺管理位于后台；仅已启用并确认的颜色可用于新工艺配置。旧配置继续保留已有颜色与截面。</p>
  </main>;
}
