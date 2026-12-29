import hashlib
import json


def _number(value):
    try:
        return round(float(value or 0), 6)
    except (TypeError, ValueError):
        return 0


def _json_safe(value):
    try:
        return json.loads(json.dumps(value, ensure_ascii=False, sort_keys=True, default=str))
    except (TypeError, ValueError):
        return str(value or '')


def _sanitize_order_item_config(config):
    """Cap oversized inline preview dataUrls in order_json while keeping a stable SHA-256 digest."""
    safe = _json_safe(config)
    if not isinstance(safe, dict):
        return safe
    sim = safe.get('frameSimulation')
    if isinstance(sim, dict):
        artwork = sim.get('artwork')
        if isinstance(artwork, dict):
            data_url = artwork.get('dataUrl')
            if isinstance(data_url, str) and len(data_url) > 32768:
                artwork = dict(artwork)
                artwork['dataUrlSha256'] = hashlib.sha256(data_url.encode('utf-8')).hexdigest()
                artwork.pop('dataUrl', None)
                sim = dict(sim, artwork=artwork)
                safe = dict(safe, frameSimulation=sim)
    return safe


def build_order_json(order):
    """Build the stable order-content JSON used for admin review and duplicate checks."""
    from .source_attribution import designer_usage
    items = []
    for item in list(getattr(order, 'items', []) or []):
        items.append({
            'product_id': str(getattr(item, 'product_id', '') or ''),
            'product_name': str(getattr(item, 'product_name', '') or ''),
            'product_type': str(getattr(item, 'product_type', '') or ''),
            'quantity': int(getattr(item, 'quantity', 0) or 0),
            'unit_price': _number(getattr(item, 'unit_price', 0)),
            'total_price': _number(getattr(item, 'total_price', 0)),
            'config': _sanitize_order_item_config(getattr(item, 'config', None)),
        })

    # Sorting prevents harmless cart-line order changes from hiding a duplicate.
    items.sort(key=lambda item: json.dumps(item, ensure_ascii=False, sort_keys=True, separators=(',', ':')))
    return {
        'schema_version': 1,
        'designer_usage': designer_usage(item['config'] for item in items),
        'user_id': str(getattr(order, 'user_id', '') or ''),
        'shipping_address': {
            'recipient_name': str(getattr(order, 'recipient_name', '') or ''),
            'phone': str(getattr(order, 'phone', '') or ''),
            'province': str(getattr(order, 'province', '') or ''),
            'address_detail': str(getattr(order, 'address_detail', '') or ''),
        },
        'shipping': {
            'method': str(getattr(order, 'shipping_method', '') or ''),
            'fee': _number(getattr(order, 'shipping_fee', 0)),
            'overlength_fee': _number(getattr(order, 'overlength_fee', 0)),
        },
        'amounts': {
            'subtotal': _number(getattr(order, 'subtotal', 0)),
            'total': _number(getattr(order, 'total_amount', 0)),
        },
        'invoice': {
            'type': str(getattr(order, 'invoice_type', '') or 'none'),
            'rate': _number(getattr(order, 'invoice_rate', 0)),
            'fee': _number(getattr(order, 'invoice_fee', 0)),
            'info': _json_safe(getattr(order, 'invoice_info', None)),
        },
        'memo': str(getattr(order, 'memo', '') or ''),
        'items': items,
    }


def fingerprint_order_json(order_json):
    # Provenance belongs in the review/audit snapshot, but its export UUID and
    # timestamps must not make an otherwise identical repeat order appear new.
    fingerprint_payload = _json_safe(order_json)
    # A legacy order without invoice fields and an explicit "no invoice" order
    # have identical purchasing content. Preserve their duplicate fingerprints.
    if isinstance(fingerprint_payload, dict):
        fingerprint_payload.pop('designer_usage', None)
        invoice = fingerprint_payload.get('invoice')
        if isinstance(invoice, dict) and invoice.get('type', 'none') == 'none':
            fingerprint_payload.pop('invoice', None)
    for item in fingerprint_payload.get('items', []) if isinstance(fingerprint_payload, dict) else []:
        config = item.get('config') if isinstance(item, dict) else None
        if isinstance(config, dict):
            config.pop('designSource', None)
            config.pop('cartEntryId', None)
            config.pop('cartAddedAt', None)
    if isinstance(fingerprint_payload, dict) and isinstance(fingerprint_payload.get('items'), list):
        fingerprint_payload['items'].sort(key=lambda item: json.dumps(item, ensure_ascii=False, sort_keys=True, separators=(',', ':')))
    canonical = json.dumps(fingerprint_payload, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()


def refresh_order_json(order):
    snapshot = build_order_json(order)
    order.order_json = snapshot
    order.duplicate_fingerprint = fingerprint_order_json(snapshot)
    return snapshot
