"""Explicit courier preferences override cheapest-carrier estimates."""
import re

NAMES = {'standard': '德邦快递', 'express': '普通快递', 'sf': '顺丰快递', 'anneng': '安能物流'}
ALIASES = {'德邦': 'standard', '德邦快递': 'standard', '普通快递': 'express',
           '顺丰': 'sf', '顺丰快递': 'sf', '安能': 'anneng', '安能物流': 'anneng',
           '自动': 'auto', '最便宜': 'auto', '最便宜的快递': 'auto'}


def normalize_shipping(value):
    if not isinstance(value, str):
        return value
    return ALIASES.get(value.strip(), value.strip())


def select_shipping(options, requested):
    requested = normalize_shipping(requested)
    if requested in (None, '', 'auto'):
        method = min(options, key=options.get) if options else None
    else:
        method = requested if isinstance(requested, str) else None
    return method, options.get(method)


def shipping_selection(message):
    text = re.sub(r'\s', '', message)
    matches = list(re.finditer('|'.join(map(re.escape, sorted(ALIASES, key=len, reverse=True))), text))
    if len(matches) != 1:
        return None
    remainder = text[:matches[0].start()] + text[matches[0].end():]
    if not re.fullmatch(r'(?:请|帮我|麻烦|发运|运输|物流|快递|配送|改成|改为|改用|换成|换为|选择|用|走|发|货|寄|送|按|的|吧|重新|报价|计算|运费|[，,。！!])*', remainder):
        return None
    return ALIASES[matches[0].group()]
