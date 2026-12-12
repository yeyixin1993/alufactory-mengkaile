import React from 'react';
import type { Language } from '../types';
import type { FrameSimulation } from '../utils/frameSimulation';
import { FRAME_WRAPS, FRAME_MAT_REFERENCE, FRAME_STYLES, framePreviewColor } from '../data/frameSimulationCatalog';
import FrameSimulationPreview from './FrameSimulationPreview';

export default function FrameSimulationDetails({ config, language, production = false }: { config:any; language:Language; production?:boolean }) {
  const s:FrameSimulation | undefined = config?.frameSimulation;
  if (!s || s.version!==1) return null;
  const label=(cn:string,en:string,jp:string)=>language==='cn'?cn:language==='en'?en:jp;
  const mat=FRAME_MAT_REFERENCE.find(m=>m.id===s.mat.colorId);
  const wrap=FRAME_WRAPS.find(w=>w.id===s.wrapId);
  const style=FRAME_STYLES.find(f=>f.id===s.styleId);
  return <div className="my-3 rounded-xl border border-slate-200 bg-white p-3" data-testid="frame-simulation-details">
    <div className="flex flex-wrap gap-4 items-center">
      {(!production || s.artwork) && <div className="w-32 h-36 shrink-0 overflow-hidden [&_svg]:!h-full"><FrameSimulationPreview simulation={s} color={wrap?.hex || framePreviewColor(config.colorId,s.material,config.colorHex)} matColor={mat?.hex || '#fff'}/></div>}
      <div className="space-y-1 text-sm">
        <p><strong>{label('框型','Frame','型番')}:</strong> {s.woodSection || (s.material==='aluminum'||wrap?config.frameProfileModel || s.profileModel || s.profileId:style?.name[language] || s.styleId)}</p>
        {wrap && <p>{label('铝合金包覆','Wrap','表面材')} · {label(wrap.name[0],wrap.name[1],wrap.name[2])}</p>}
        {s.chamferBeforeAnodizing && <p>{label('先磨角，再阳极氧化上色','Smooth corners before anodizing','面取り後アルマイト')}</p>}
        <p>{label('作品展示尺寸','Artwork size','作品サイズ')}: {s.artworkWidth} × {s.artworkHeight} mm</p>
        <p>{label('卡纸','Mat','マット')}: {s.mat.enabled?`${mat?.name[language] || s.mat.colorId} · ${label('上/右/下/左','Top/right/bottom/left','上/右/下/左')} ${s.mat.top}/${s.mat.right}/${s.mat.bottom}/${s.mat.left} mm`:label('无','None','なし')}</p>
        <p>{label('构图','Placement','配置')}: {s.fit==='cover'?label('裁切铺满','Crop to fill','トリミング'):label('完整显示','Fit entire photo','全体表示')}{s.fit==='cover'?` · X ${s.positionX.toFixed(0)}% / Y ${s.positionY.toFixed(0)}%`:''}</p>
        <p className="break-all">{label('参考图片','Reference image','参考写真')}: {s.artwork?.filename || label('示例画面，无客户原图','Sample, no customer photo','サンプル・原稿なし')}</p>
      </div>
    </div>
    {production && <p className="mt-2 text-xs font-bold text-amber-800">{label('卡纸已含价。以上为客户展示尺寸/留白；型材实物、压边及开料尺寸待生产核对。图片仅为预览参考，不作为冲印原稿。','Mat included. Verify the profile, overlap and cut dimensions before production. The image is a preview, not a print original.','マット料金込み。実物・かぶり・切断寸法を製作前に確認。画像は印刷原稿ではありません。')}</p>}
  </div>;
}
