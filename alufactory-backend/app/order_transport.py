"""Expand checkout-only snapshot references before validating any cart rows."""
from flask import current_app


def restore_order_payload(data):
    packed = data.get('items')
    if not isinstance(packed, dict) or packed.get('format') != 'shared-snapshots-v1':
        return data
    snapshots, rows = packed.get('snapshots'), packed.get('rows')
    remaining = data.get('remaining_cart_items', [])
    if (not isinstance(rows, list) or not isinstance(remaining, list)
            or not isinstance(snapshots, list) or not snapshots
            or not all(isinstance(s, str) and s for s in snapshots)):
        raise ValueError('Invalid shared designer snapshots')

    # Bound expansion independently of HTTP body size. Count once per use, even
    # though each reference points to the same immutable Python string.
    budget = current_app.config.get('MAX_CONTENT_LENGTH') or 50 * 1024 * 1024
    sizes = [len(s.encode('utf-8')) for s in snapshots]
    for group in (rows, remaining):
        for row in group:
            config = row.get('config') if isinstance(row, dict) else None
            if not isinstance(config, dict) or 'designerSnapshot' not in config:
                continue
            ref = config['designerSnapshot']
            if ref is None or ref == '':
                continue
            index = ref.get('cacheSnapshotIndex') if isinstance(ref, dict) else None
            if type(index) is not int or not 0 <= index < len(snapshots):
                raise ValueError('Invalid designer snapshot reference')
            budget -= sizes[index]
            if budget < 0:
                from werkzeug.exceptions import RequestEntityTooLarge
                raise RequestEntityTooLarge()
            config['designerSnapshot'] = snapshots[index]
    data['items'] = rows
    return data
