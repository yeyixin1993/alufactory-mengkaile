"""Check the prepaid freight floor against the cart's production list and tariffs."""
import math

from app.models.user import normalize_membership_level
from app.profile_pricing import CATALOG
from app.profile_surface_validation import PRODUCT_KINDS


# App.tsx resolves "auto" before sending the localized SHIPPING_METHOD_NAMES label.
_METHODS = {
    label: key
    for key, labels in {
        'express': ('普通快递', 'Standard Express', '通常配送'),
        'standard': ('德邦快递', 'Deppon Express', '德邦速配'),
        'sf': ('顺丰快递', 'SF Express'),
        'anneng': ('安能物流', 'ANE Logistics', 'ANE物流'),
        'sf_collect': ('到付', 'Freight Collect', '着払い'),
    }.items()
    for label in (key, *labels)
}
_MARINE_KG = {6: 4, 9: 6, 15: 10}  # Historical P6 stock in utils/cartBoards.ts.
_MARINE_KG.update({int(k): v for k, v in CATALOG['quickQuote']['MARINE_BOARD_WEIGHT_PER_SQM'].items()})


def _number(value):
    if value is None or value == '':
        return 0  # No inferred dimensions for legacy rows.
    try:
        n = float(value)
    except (ValueError, TypeError, OverflowError):
        n = math.nan
    if isinstance(value, bool) or not math.isfinite(n) or n < 0:
        raise ValueError('运费计算数据无效，请返回购物车核对。')
    return n


def _production_rows(items):
    for item in items:
        quantity = _number(item.get('quantity', 1))
        yield item, quantity
        # Finished furniture has no separate shipping weight on its parent row.
        cfg = item.get('config')
        children = cfg.get('productionItems') if isinstance(cfg, dict) else None
        if isinstance(children, list):
            for part in children[:20_000]:
                if isinstance(part, dict):
                    yield part, quantity * max(1, _number(part.get('quantity')))


def _parcel(items, membership_level):
    weight = 0
    overlength = has_accessory = False
    for row, quantity in _production_rows(items):
        product = row.get('product') if isinstance(row.get('product'), dict) else {}
        pid = str(row.get('product_id') or product.get('id') or '').lower()
        kind = PRODUCT_KINDS.get(pid) or str(row.get('product_type') or product.get('type') or '').lower()
        cfg = row.get('config') if isinstance(row.get('config'), dict) else {}
        material = cfg.get('boardMaterial')
        if kind == 'profile':
            length = _number(cfg.get('length'))
            overlength |= length > 1500
            weight += CATALOG['weights'].get(str(cfg.get('variantId')), 0.6) * (length / 1000) * quantity
        elif kind == 'accessory':
            has_accessory = True
        else:
            if kind == 'marine_board' or (kind == 'pegboard' and material == 'marine'):
                kg_per_sqm = _MARINE_KG.get(_number(cfg.get('thickness')), 0)
            elif kind in ('pegboard', 'aluminum_plate', 'cabinet_door') and material == 'iron':
                kg_per_sqm = CATALOG['quickQuote']['IRON_BOARD_WEIGHT_PER_SQM']
            else:
                continue
            # Use physical dimensions over a client-supplied area when available.
            area = _number(cfg.get('width')) * _number(cfg.get('height')) / 1_000_000
            weight += kg_per_sqm * (area or _number(cfg.get('areaSqm'))) * quantity

    if has_accessory and normalize_membership_level(membership_level) != 'vip_plus':
        if sum(_number(item.get('total_price')) for item in items) < 30:
            weight += 1
    if not math.isfinite(weight):
        raise ValueError('订单重量无效，请返回购物车核对。')
    return math.ceil(round(weight, 9)), overlength


def validate_order_freight(items, province, method, shipping_fee, membership_level):
    """Validate normalized order rows without changing the customer's quoted prices."""
    kg, overlength = _parcel(items, membership_level)
    courier = _METHODS.get(str(method or '').strip())
    if not kg or courier == 'sf_collect':
        return
    if not courier:
        raise ValueError('请选择有效的配送方式，返回购物车重新计算运费。')
    rate = CATALOG['shipping'][courier].get(str(province))
    if rate is None:
        raise ValueError('收货省份没有对应的运费标准，请重新选择。')
    first_kg = 15 if courier == 'anneng' else 1
    expected = rate['first'] + max(0, kg - first_kg) * rate['next']
    if overlength and courier != 'anneng':
        expected += 20
    if _number(shipping_fee) + 1e-7 < expected:
        raise ValueError(f'发往{province}的运费应为 {expected:.2f} 元，请返回购物车重新计算。')
