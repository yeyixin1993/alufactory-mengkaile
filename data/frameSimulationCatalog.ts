import reference from './frameProfiles.reference.json';

export type FrameMaterial = 'aluminum' | 'wood' | 'alu_wood';
export type FrameStyle = 'slim' | 'flat' | 'bevel';
// Visual rim widths are illustrative, never manufacturing measurements.
export const FRAME_STYLES = [
  { id: 'slim' as const, name: { cn: '极简窄边', en: 'Slim', jp: '細縁' }, previewRimMm: 8 },
  { id: 'flat' as const, name: { cn: '平面宽边', en: 'Wide flat', jp: '平縁' }, previewRimMm: 24 },
  { id: 'bevel' as const, name: { cn: '层次斜边', en: 'Beveled', jp: '斜面' }, previewRimMm: 32 },
];
export const FRAME_MATS = [
  { id: 'warm-white', name: { cn: '暖白', en: 'Warm white', jp: '暖白' }, hex: '#f5f2e9' },
  { id: 'white', name: { cn: '纯白', en: 'White', jp: '白' }, hex: '#ffffff' },
];
export const FRAME_MAT_REFERENCE = [...FRAME_MATS,
  { id: 'ivory', name: { cn: '象牙', en: 'Ivory', jp: 'アイボリー' }, hex: '#e8ddc8' },
  { id: 'gray', name: { cn: '浅灰', en: 'Light gray', jp: 'ライトグレー' }, hex: '#b9bcbc' },
  { id: 'black', name: { cn: '黑色', en: 'Black', jp: '黒' }, hex: '#252a2e' },
  { id: 'blue', name: { cn: '雾蓝', en: 'Muted blue', jp: 'ブルー' }, hex: '#8497a5' },
];
export const COMMON_CODES = ['350','ZA57','508','350722','400821'];
export const FRAME_PROFILE_OPTIONS = [
  ...COMMON_CODES.map(model=>reference.profiles.find(p=>p.model===model) ?? {
    model,id:'frame-'+model,classification:'common',source:{page:0},sectionImage:'',sourceCardImage:''
  }),
  ...reference.profiles.filter(p=>!COMMON_CODES.includes(p.model))
];
export const FRAME_WRAPS = [
  {id:'veneer-23',name:['23号木皮','Veneer 23','突板23番'],hex:'#cea779'},
  {id:'veneer-26',name:['26号木皮','Veneer 26','突板26番'],hex:'#ab7853'},
  {id:'veneer-28',name:['28号木皮','Veneer 28','突板28番'],hex:'#71503d'},
  {id:'film-white',name:['肤感膜 · 米白','Soft-touch ivory','マットフィルム・白'],hex:'#eee9df'},
  {id:'film-grey',name:['肤感膜 · 雾灰','Soft-touch grey','マットフィルム・灰'],hex:'#989b9c'},
  {id:'film-black',name:['肤感膜 · 炭黑','Soft-touch black','マットフィルム・黒'],hex:'#303134'},
];
export const CHAMFER_PHOTO: string | null = null;
export const WRAP_PHOTOS: Record<string,string|null> = Object.fromEntries(FRAME_WRAPS.map(w=>[w.id,null]));
// Replace null with an approved public asset URL. Never guess a physical texture.
export interface FramePhotography { frontTexture: string | null; corner: string | null; side: string | null; finished: string | null; }
export const FRAME_PHOTOGRAPHY: Record<string, FramePhotography> = Object.fromEntries([
  ...FRAME_PROFILE_OPTIONS.flatMap(p => [p.id,'wrap-'+p.id]), 'wood-3035', 'wood-slim', 'wood-flat', 'wood-bevel',
  'alu_wood-slim', 'alu_wood-flat', 'alu_wood-bevel', 'aluminum-generic',
].map(id => [id, { frontTexture: null, corner: null, side: null, finished: null }]));
export const FRAME_MAT_PHOTOGRAPHY: Record<string, string | null> = Object.fromEntries(FRAME_MATS.map(m => [m.id, null]));
// Example key: zhizhen-gd350/black/anodized/matte. Add only photographed combinations.
// Model-only reference photos must not become the texture for every color.
export const FRAME_FINISH_PHOTOGRAPHY: Record<string, FramePhotography> = {};
export const framePhotoKey = (model:string,color:string,process?:string,finish?:string) =>
  `${model}/${color || 'veneer'}/${process || 'none'}/${finish || 'default'}`;

// Screen-only approximations, consistent with the existing designer palette.
// Do not write these values to the physical product's colorHex snapshot.
const PREVIEW_COLORS: Record<string,string> = {
  natural:'#edf2f5',silver:'#aeb9c4',wood_natural:'#c99a63',red:'#c51f2f',cola_red:'#df4a36',
  sapphire_blue:'#1bb3cc',purple:'#a346a7',sky_blue:'#83c9c5',green:'#6f9145',willow_green:'#a8c85f',
  qingli_coffee:'#7b6b51',beige:'#e5e0c9',indigo_blue:'#354457',cool_green:'#205f49',ink_green:'#3f7049',
  apple_gold:'#c69a4b',olive_brown:'#665c3c',lime_gold:'#c3b95b',coffee:'#ad8267',black:'#252828',
  british_grey:'#777873',cream_white:'#f4efdf',orange:'#dc863a',anodized_coffee:'#74513b',textured_brown:'#6a5447',
};
export const framePreviewColor = (colorId:string, material:FrameMaterial, confirmedHex?:string) =>
  confirmedHex || PREVIEW_COLORS[colorId] || (material==='aluminum'?'#b7bdc2':'#a5825b');
