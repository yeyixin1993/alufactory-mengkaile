import type { CartItem } from '../types';

interface BoardRow {
  product_type: string;
  product_name: string;
  config: CartItem['config'];
  quantity: number;
}

// The admin list and the exporter must agree on which stock has no machining.
export function canDrawPlainBoard(row: BoardRow) {
  const c = row.config;
  return !!c && ['MARINE_BOARD', 'ALUMINUM_PLATE'].includes(row.product_type)
    && [Number(c.width), Number(c.height), Number(c.thickness), row.quantity]
      .every(n => Number.isFinite(n) && n > 0 && n <= 100000)
    && Number.isInteger(row.quantity)
    && !(c.cabinetDoor || c.hingeCount || c.hingePositions?.length || c.hingePositionsMm?.length ||
      c.pegHolePattern || c.pegMount || c.boardCutouts?.length || c.cutouts?.length ||
      c.holes?.length || c.cornerRadius || c.folding || c.bends?.length);
}

export async function plainBoardDrawing(row: BoardRow, ref: string) {
  if (!canDrawPlainBoard(row)) throw new Error('非普通矩形板或尺寸不全，请核对加工要求');
  const [{ jsPDF }, { createPegboardDwg }] = await Promise.all([
    import('jspdf'), import('./pegboardDwg'),
    document.fonts.load('19px "Noto Sans SC Variable"', '平板外形尺寸图' + row.product_name),
  ]);
  const c = row.config;
  const w = Number(c.width), h = Number(c.height), t = Number(c.thickness);
  const marine = row.product_type === 'MARINE_BOARD';
  const material = marine ? 'marine' : c.boardMaterial === 'iron' ? 'iron' : 'aluminum';
  const dwg = createPegboardDwg({
    width:w, height:h, thickness:t, material, cutWidth:w, cutHeight:h,
    inset:0, depth:t, back:0, mount:{type:'none'}, pattern:'round',
    holeWidth:0,holeHeight:0,radius:0,pitch:0,diameter:0,holes:[],through:[],sideHoles:[],keyholes:[],
  });
  const canvas = document.createElement('canvas');
  canvas.width = 1680;
  canvas.height = 2376;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2,2);
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,840,1188);
  ctx.fillStyle = '#162e46';
  ctx.font = 'bold 28px "Noto Sans SC Variable", sans-serif';
  ctx.fillText('平板外形尺寸图    /    mm',60,90);
  ctx.font = '19px "Noto Sans SC Variable", sans-serif';
  ctx.fillText(ref,60,136,720);
  ctx.fillText([row.product_name, c.marineSpecName || (c.marineSpecId === 'marine_bbb_uv_film' ? 'BBB两面UV清漆+覆膜' : c.marineSpecId), c.colorNames?.cn || c.colorName].filter(Boolean).join('   ·   '),60,185,720);
  ctx.fillText(`宽 ${w}    ×    高 ${h}    ×    厚 ${t} mm        数量 ${row.quantity}`,60,225);
  const scale = Math.min(580/w,610/h);
  const x = 435-w*scale/2, y = 642-h*scale/2;
  ctx.strokeStyle = '#162e46';
  ctx.lineWidth = 2;
  ctx.strokeRect(x,y,w*scale,h*scale);
  ctx.textAlign = 'center';
  for (const [dx,dy,angle,length] of [[x,y,0,w],[x,y+h*scale,-Math.PI/2,h]]) {
    ctx.save();
    ctx.translate(dx,dy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0,-8);ctx.lineTo(0,-40);ctx.lineTo(length*scale,-40);ctx.lineTo(length*scale,-8);
    ctx.stroke();
    ctx.fillText(String(length),length*scale/2,-51);
    ctx.restore();
  }
  ctx.textAlign = 'left';
  ctx.fillText(String(c.remark || ''),60,1030,720);
  ctx.fillText('仅标注外形尺寸，其他加工要求以订单为准。DWG 外轮廓比例 1:1。',60,1100,720);
  const pdf = new jsPDF();
  pdf.addImage(canvas.toDataURL('image/jpeg',0.96),'JPEG',0,0,210,297);
  return {dwg, pdf:new Uint8Array(pdf.output('arraybuffer'))};
}
