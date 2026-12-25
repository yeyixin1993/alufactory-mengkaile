import React, { forwardRef, useId, useRef, useState } from 'react';
import { FrameSimulation, frameInnerSize, croppedAreaFraction } from '../utils/frameSimulation';

export default forwardRef<SVGSVGElement, { simulation: FrameSimulation; color: string; matColor: string; texture?: string | null; onPosition?: (x:number,y:number)=>void; label?:string }>(function FrameSimulationPreview({ simulation:s, color, matColor, texture, onPosition, label='装裱效果预览' }, ref) {
  const id = useId().replace(/:/g,'');
  const drag = useRef<{pointerId:number;x:number;y:number;px:number;py:number;scale:number}|null>(null);
  const [dragging,setDragging] = useState(false);
  const inner = frameInnerSize(s), rim = s.previewRimMm;
  const w = Math.max(1,inner.width + rim * 2), h = Math.max(1,inner.height + rim * 2);
  const padding = Math.max(w,h) * .08;
  const ax = rim + (s.mat.enabled ? s.mat.left : 0), ay = rim + (s.mat.enabled ? s.mat.top : 0);
  const aw = Math.max(1,s.artworkWidth), ah = Math.max(1,s.artworkHeight);
  const sourceRatio = s.artwork ? s.artwork.pixelWidth / s.artwork.pixelHeight : 3/4;
  const scaleToWidth = s.fit === 'cover' ? sourceRatio < aw/ah : sourceRatio > aw/ah;
  const iw = scaleToWidth ? aw : ah * sourceRatio, ih = scaleToWidth ? aw / sourceRatio : ah;
  const ix = ax + (aw-iw) * s.positionX/100, iy = ay + (ah-ih) * s.positionY/100;
  const frameFill = texture ? `url(#${id}-texture)` : color;
  const canDrag = !!onPosition && !!s.artwork && s.fit==='cover' && croppedAreaFraction(sourceRatio,aw/ah)>.0001;
  const clamp = (value:number)=>Math.max(0,Math.min(100,value));
  const stopDrag = ()=>{drag.current=null;setDragging(false);};
  return <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`${-padding} ${-padding} ${w+padding*2} ${h+padding*2}`} role={canDrag?'group':'img'} aria-label={label} className="frame-simulation-svg"
    tabIndex={canDrag?0:undefined}
    style={{touchAction:canDrag?'none':'auto',userSelect:canDrag?'none':undefined}}
    onKeyDown={e=>{
      if(!canDrag || !onPosition)return;
      const step=e.shiftKey?10:2;
      const delta:Record<string,[number,number]>={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]};
      if(e.key==='Home'){e.preventDefault();onPosition(50,50);}
      else if(delta[e.key]){e.preventDefault();const [dx,dy]=delta[e.key];onPosition(iw>aw?clamp(s.positionX+dx):50,ih>ah?clamp(s.positionY+dy):50);}
    }}>
    <defs>
      <clipPath id={`${id}-art`}><rect x={ax} y={ay} width={aw} height={ah}/></clipPath>
      <linearGradient id={`${id}-light`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" stopOpacity=".45"/><stop offset=".5" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".3"/></linearGradient>
      <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy={Math.max(w,h)*.014} stdDeviation={Math.max(w,h)*.015} floodOpacity=".22"/></filter>
      {texture && <pattern id={`${id}-texture`} width="100" height="100" patternUnits="userSpaceOnUse"><image href={texture} width="100" height="100" preserveAspectRatio="xMidYMid slice"/></pattern>}
    </defs>
    <g filter={`url(#${id}-shadow)`}>
      <rect width={w} height={h} fill={frameFill}/>
      <rect x={rim} y={rim} width={inner.width} height={inner.height} fill={s.mat.enabled?matColor:'#fff'}/>
      <rect x={ax} y={ay} width={aw} height={ah} fill="#fff"/>
      <g clipPath={`url(#${id}-art)`}>
        {s.artwork ? <image href={s.artwork.dataUrl} x={ix} y={iy} width={iw} height={ih} preserveAspectRatio="none"/>
          : <svg x={ix} y={iy} width={iw} height={ih} viewBox="0 0 300 400" preserveAspectRatio="none"><rect width="300" height="400" fill="#e6e5df"/><circle cx="205" cy="116" r="57" fill="#ba674b"/><path d="M0 250 L130 115 L300 310 V400 H0Z" fill="#315e66"/><path d="M0 330 Q100 230 300 290 V400 H0Z" fill="#a6b8aa"/><path d="M0 370 Q180 290 300 350 V400 H0Z" fill="#d2bfa0"/></svg>}
      </g>
      {s.mat.enabled && <rect x={ax} y={ay} width={aw} height={ah} fill="none" stroke="#000" strokeOpacity=".14" strokeWidth="1.2"/>}
      <path d={`M0 0H${w}L${w-rim} ${rim}H${rim}Z M${w} 0V${h}L${w-rim} ${h-rim}V${rim}Z M${w} ${h}H0L${rim} ${h-rim}H${w-rim}Z M0 ${h}V0L${rim} ${rim}V${h-rim}Z`} fill={`url(#${id}-light)`}/>
      <path d={`M0 0L${rim} ${rim} M${w} 0L${w-rim} ${rim} M0 ${h}L${rim} ${h-rim} M${w} ${h}L${w-rim} ${h-rim}`} stroke="#000" strokeOpacity=".15" strokeWidth=".6"/>
      {s.styleId === 'bevel' && <rect x={rim*.45} y={rim*.45} width={w-rim*.9} height={h-rim*.9} fill="none" stroke="#000" strokeOpacity=".18" strokeWidth={rim*.12}/>}
      <rect x={rim} y={rim} width={inner.width} height={inner.height} fill="none" stroke="#000" strokeOpacity=".22" strokeWidth="1"/>
    </g>
    {canDrag && <rect data-preview-interaction="drag-surface" x={ax} y={ay} width={aw} height={ah} fill="transparent"
      style={{touchAction:'none',cursor:dragging?'grabbing':'grab'}}
      onPointerDown={e=>{
        if(!e.isPrimary || (e.pointerType==='mouse' && e.button!==0))return;
        const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
        const scale=Math.hypot(matrix.a,matrix.b);if(!scale)return;
        e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={pointerId:e.pointerId,x:e.clientX,y:e.clientY,px:s.positionX,py:s.positionY,scale};setDragging(true);
      }}
      onPointerMove={e=>{const d=drag.current;if(!d || d.pointerId!==e.pointerId || !onPosition)return;
        onPosition(iw>aw?clamp(d.px-(e.clientX-d.x)/d.scale/(iw-aw)*100):50,ih>ah?clamp(d.py-(e.clientY-d.y)/d.scale/(ih-ah)*100):50);
      }}
      onPointerUp={e=>{if(drag.current?.pointerId!==e.pointerId)return;stopDrag();if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
      onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}/>}
  </svg>;
});
