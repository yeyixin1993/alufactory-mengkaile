"""Offline checks for contradictions, not street-level delivery verification."""
import json
from pathlib import Path
import re


# Keys are the existing tariff names (notably 内蒙). Each row starts with the
# full province name, then city names. Keep in sync with utils/shippingAddress.ts.
REGIONS = json.loads(Path(__file__).with_name('shipping_regions.json').read_text(encoding='utf-8'))
_PLACES = {}
_PREFIXES = {**{name: name for name in REGIONS}, '内蒙古': '内蒙'}
for province, names in REGIONS.items():
    for name in names:
        _PLACES[name] = province
        if name.endswith('市'):
            city = name[:-1]
            _PREFIXES[city] = province
            if city != province:
                _PLACES[province + city] = province  # 辽宁大连
                if province == '内蒙':
                    _PLACES['内蒙古' + city] = province

_SEPARATORS = re.compile(r'[\s\u200b-\u200d\ufeff,，、。·:：/／\-]+')
_EXPLICIT = re.compile('|'.join(sorted(_PLACES, key=len, reverse=True)))
# Short names alone can be streets or companies. Require another administrative
# level immediately after the prefix, e.g. 大连旅顺口区 or 新疆伊犁州.
_SHORT_REGION = re.compile(
    r'^(' + '|'.join(sorted(_PREFIXES, key=len, reverse=True)) + r')'
    r'[^省市区县旗路街巷弄道号村镇]{0,6}[^省市区县旗路街巷弄道号村镇小社园][区县旗市州](?!场)'
)


def shipping_address_error(province, detail):
    if not isinstance(province, str) or province not in REGIONS:
        return '请选择运费列表中的收货省份。'
    text = _SEPARATORS.sub('', detail) if isinstance(detail, str) else ''
    if not text:
        return '请填写详细收货地址。'

    def mismatch(destination):
        return f'您选择了“{province}”，但详细地址显示收货地在“{destination}”。请核对省份和详细地址，运费会按所选省份重新计算。'

    for match in _EXPLICIT.finditer(text):
        place = match.group()
        if place.endswith('市') and text.startswith(('场', '政工程', '政公司'), match.end()):
            continue  # 中山市场、北京市政工程公司
        if _PLACES[place] != province:
            return mismatch(_PLACES[place])
    rest = text.removeprefix(REGIONS[province][0])
    if not _EXPLICIT.match(rest):  # e.g. 青海省海南藏族自治州, not 海南省
        short = _SHORT_REGION.match(rest)
        if short and _PREFIXES[short[1]] != province:
            return mismatch(_PREFIXES[short[1]])
    return None
