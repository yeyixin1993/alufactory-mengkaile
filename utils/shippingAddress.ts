import type { Address, Language } from '../types';
import regions from '../alufactory-backend/app/shipping_regions.json';

// Use the same tariff keys and evidence as app/shipping_address.py. A road
// like 青岛市辽宁路 must not be interpreted as a second destination.
const places = new Map<string, string>();
const prefixes = new Map<string, string>([['内蒙古', '内蒙']]);
for (const [province, names] of Object.entries(regions)) {
  prefixes.set(province, province);
  for (const name of names) {
    places.set(name, province);
    if (!name.endsWith('市')) continue;
    const city = name.slice(0, -1);
    prefixes.set(city, province);
    if (city !== province) {
      places.set(province + city, province);
      if (province === '内蒙') places.set('内蒙古' + city, province);
    }
  }
}

const alternatives = (keys: Iterable<string>) => [...keys].sort((a, b) => b.length - a.length).join('|');
const explicitPlace = new RegExp(alternatives(places.keys()), 'g');
const explicitPrefix = new RegExp(`^(?:${explicitPlace.source})`);
const shortRegion = new RegExp(`^(${alternatives(prefixes.keys())})[^省市区县旗路街巷弄道号村镇]{0,6}[^省市区县旗路街巷弄道号村镇小社园][区县旗市州](?!场)`);

export function shippingAddressError(
  { province, detail }: Pick<Address, 'province' | 'detail'>,
  language: Language,
): string {
  if (!Object.prototype.hasOwnProperty.call(regions, province)) {
    return { cn: '请选择运费列表中的收货省份。', en: 'Please select a shipping province.', jp: '配送先の省を選択してください。' }[language];
  }
  const text = (detail || '').replace(/[\s\u200b-\u200d\ufeff,，、。·:：/／-]+/g, '');
  if (!text) {
    return { cn: '请填写详细收货地址。', en: 'Please enter the full address.', jp: '詳しい住所を入力してください。' }[language];
  }
  const mismatch = (destination: string) => ({
    cn: `您选择了“${province}”，但详细地址显示收货地在“${destination}”。请核对省份和详细地址，运费会按所选省份重新计算。`,
    en: `You selected ${province}, but the address appears to be in ${destination}. Check the address and province to recalculate shipping.`,
    jp: `選択した省は「${province}」ですが、住所は「${destination}」のようです。省と住所を確認してください。送料は配送先の省に応じて再計算されます。`,
  })[language];

  for (const match of text.matchAll(explicitPlace)) {
    const place = match[0];
    if (place.endsWith('市') && /^(场|政工程|政公司)/.test(text.slice(match.index! + place.length))) continue;
    const destination = places.get(place)!;
    if (destination !== province) return mismatch(destination);
  }
  const fullProvince = regions[province as keyof typeof regions][0];
  const rest = text.startsWith(fullProvince) ? text.slice(fullProvince.length) : text;
  if (!explicitPrefix.test(rest)) {
    const prefix = shortRegion.exec(rest)?.[1];
    if (prefix && prefixes.get(prefix) !== province) return mismatch(prefixes.get(prefix)!);
  }
  return '';
}
