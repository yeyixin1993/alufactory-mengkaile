import type { FrameMaterial, FrameStyle } from '../data/frameSimulationCatalog';

export interface FrameArtwork {
  dataUrl: string; filename: string; pixelWidth: number; pixelHeight: number;
}
export interface FrameMat { enabled: boolean; colorId: string; top: number; right: number; bottom: number; left: number; }
export interface FrameSimulation {
  dimensionBasis?: 'inner' | 'outer'; outerWidth?: number; outerHeight?: number;
  wrapId?: string; woodSection?: '30×35 mm'; chamferBeforeAnodizing?: boolean;
  version: 1; artwork?: FrameArtwork; artworkWidth: number; artworkHeight: number;
  ratioLocked: boolean; fit: 'contain' | 'cover'; positionX: number; positionY: number;
  material: FrameMaterial; styleId: FrameStyle; profileId: string; profileModel?: string;
  mat: FrameMat; previewRimMm: number; previewOnly: true;
}
export function photoRatio(width: number, height: number) {
  if (!(width > 0 && height > 0)) return '3:4';
  const common = [[1,1],[3,4],[4,3],[2,3],[3,2],[4,5],[5,4],[9,16],[16,9],[2,1],[1,2]];
  const pair = common.find(([a,b]) => Math.abs(width / height - a / b) / (a / b) < .001);
  if (pair) return pair.join(':');
  const gcd = (a:number,b:number):number => b ? gcd(b,a%b) : a;
  const divisor = gcd(Math.round(width),Math.round(height));
  return `${Math.round(width)/divisor}:${Math.round(height)/divisor}`;
}
export function sizeForPhoto(width: number, height: number, shortEdge = 300) {
  const ratio = width > 0 && height > 0 ? width / height : 3 / 4;
  return ratio >= 1 ? { width: Math.round(shortEdge * ratio), height: shortEdge }
    : { width: shortEdge, height: Math.round(shortEdge / ratio) };
}
export function frameInnerSize(sim: Pick<FrameSimulation,'artworkWidth'|'artworkHeight'|'mat'>) {
  return { width: sim.artworkWidth + (sim.mat.enabled ? sim.mat.left + sim.mat.right : 0),
    height: sim.artworkHeight + (sim.mat.enabled ? sim.mat.top + sim.mat.bottom : 0) };
}
export function frameOrderSize(sim: FrameSimulation) {
  return sim.dimensionBasis === 'outer' ? {width: sim.outerWidth ?? NaN, height: sim.outerHeight ?? NaN} : frameInnerSize(sim);
}
export function croppedAreaFraction(photoRatio: number, targetRatio: number) {
  return 1 - Math.min(photoRatio / targetRatio, targetRatio / photoRatio);
}
export function validateFrameSimulation(sim: FrameSimulation) {
  const sizes = [sim.artworkWidth,sim.artworkHeight];
  if (sizes.some(v => !Number.isInteger(v) || v < 150 || v > 10000)) return '作品宽、高均须为150–10000mm的整数。';
  if (sim.mat.enabled && [sim.mat.top,sim.mat.right,sim.mat.bottom,sim.mat.left].some(v => !Number.isInteger(v) || v < 0 || v > 300)) return '卡纸每边留白须为0–300mm的整数。';
  const inner = frameInnerSize(sim);
  if (inner.width > 10000 || inner.height > 10000) return '含卡纸后的框内宽、高不能超过10000mm。';
  if (sim.dimensionBasis === 'outer') {
    const outer = frameOrderSize(sim);
    if ([outer.width, outer.height].some(v => !Number.isInteger(v) || v < 150 || v > 10000)) return '请填写150–10000mm的外径宽、高。';
    if (outer.width <= inner.width || outer.height <= inner.height) return '外径宽、高须分别大于作品与卡纸的合计尺寸。';
  }
  return null;
}

export async function readFramePhoto(file: File): Promise<FrameArtwork> {
  if (file.size > 25 * 1024 * 1024) throw new Error('图片超过25MB，请先缩小后再上传。');
  if (!/\.(jpe?g|png|webp|avif)$/i.test(file.name)) throw new Error('请使用 JPG、PNG、WebP 或 AVIF。iPhone 的 HEIC 照片请先导出为 JPEG。');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('无法读取这张图片，请转换为 JPEG 或 PNG 后重试。'); });
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 100_000_000) throw new Error('图片尺寸过大，请将图片缩小后重试。');
    const factor = Math.min(1, 1200 / Math.max(bitmap.width,bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * factor); canvas.height = Math.round(bitmap.height * factor);
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('浏览器无法生成预览。');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    let dataUrl = canvas.toDataURL('image/jpeg', .82);
    if (dataUrl.length > 450000) dataUrl = canvas.toDataURL('image/jpeg', .55);
    return { dataUrl, filename:file.name, pixelWidth:bitmap.width, pixelHeight:bitmap.height };
  } finally { bitmap.close(); }
}
export async function rotateFramePhoto(photo: FrameArtwork): Promise<FrameArtwork> {
  const img = new Image(); img.src = photo.dataUrl; await img.decode();
  const canvas = document.createElement('canvas'); canvas.width = img.naturalHeight; canvas.height = img.naturalWidth;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('浏览器无法旋转预览。');
  ctx.translate(canvas.width,0); ctx.rotate(Math.PI / 2); ctx.drawImage(img,0,0);
  return { ...photo, dataUrl:canvas.toDataURL('image/jpeg',.85),pixelWidth:photo.pixelHeight,pixelHeight:photo.pixelWidth };
}

/**
 * Downscales an uploaded photo to a compact cart/order preview thumbnail (<=240px, <18 KB)
 * so storing multiple framed artworks never overflows browser localStorage or order_json.
 */
export async function compactFrameArtworkForCart(photo?: FrameArtwork): Promise<FrameArtwork | undefined> {
  if (!photo?.dataUrl) return photo;
  if (photo.dataUrl.length <= 24000 || typeof document === 'undefined') return photo;
  try {
    const img = new Image();
    img.src = photo.dataUrl;
    await img.decode();
    const maxEdge = 240;
    const scale = Math.min(1, maxEdge / Math.max(1, img.naturalWidth || photo.pixelWidth, img.naturalHeight || photo.pixelHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || photo.pixelWidth) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || photo.pixelHeight) * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return photo;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let compactUrl = canvas.toDataURL('image/webp', 0.65);
    if (!compactUrl.startsWith('data:image/webp') || compactUrl.length > 24000) {
      compactUrl = canvas.toDataURL('image/jpeg', 0.58);
    }
    return compactUrl.length < photo.dataUrl.length ? { ...photo, dataUrl: compactUrl } : photo;
  } catch {
    return photo;
  }
}
