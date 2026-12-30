"""Narrow exception for acknowledged, uncatalogued designer source parts."""
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
import zlib

from app.fulfillment_preview import decode_designer_snapshot


def _pending_source(part, geometries):
    """Match the pending branch of designerComponentPricing and importedSourcePartLineId."""
    if (not isinstance(part, dict) or part.get('kind') != 'imported_component'
            or part.get('partCatalogRef') or part.get('catalogPreviewOnly')
            or part.get('variantId') == 'catalog-no3' or not part.get('sourceMesh')):
        return None
    mesh = part['sourceMesh']
    source = mesh['source']
    if not re.fullmatch(r'[0-9a-fA-F]{64}', source['fileSha256']) or not source['instancePath']:
        return None
    semantic = str(source.get('semanticType') or '').lower().strip()
    name = str(source.get('componentName') or part.get('name') or '').lower().strip()
    if (semantic in ('caster', 'handle', 'decorative_profile', 'shaft', 'linear_shaft',
                     'shaft_support', 'fixed_support') or semantic.startswith('stool_accessory:')
            or any(token in name for token in ('光轴', '支座', '支撑', 'support', '拉手', '8080'))
            or name.startswith('shaft') or re.search(r'\sshaft(\s|$)', name)):
        return None

    geometry = geometries[mesh['geometryRef']] if 'geometryRef' in mesh else mesh
    bounds = geometry['boundsMm']
    longest = max(float(bounds['max'][i]) - float(bounds['min'][i]) for i in range(3))
    if not longest > 0:
        return None
    # JS Number(longest.toFixed(2)) rounds halves up and strips trailing zeroes.
    size = Decimal.from_float(longest).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    size_text = format(size, 'f').rstrip('0').rstrip('.')
    label = part.get('name') or source.get('componentName')
    labels = [label] if label else ['源模型部件', 'Imported source component', '取込元の部品']
    return {(f"diy-source-part::{'_'.join(text.split())}::{size_text}::piece::0", text)
            for text in labels}


def _acknowledged_parts(snapshot):
    doc = decode_designer_snapshot(snapshot)
    if not doc:
        return set()
    release = doc.get('productionRelease') or {}
    notes = release.get('advisories')
    accepted = release.get('acknowledgedAdvisories')
    if (release.get('status') != 'acknowledged' or release.get('valid') is not True
            or release.get('blocking') != [] or 'source_mesh_draft' not in release.get('scopes', [])
            or not isinstance(notes, list) or not isinstance(accepted, list)
            or not set(notes).issubset(accepted)):
        return set()
    datetime.fromisoformat(release['acknowledgedAt'].replace('Z', '+00:00'))
    # Match the warning actually shown by inspectDesignerManufacturingPrecheck,
    # which lists only the first three names even for a larger design.
    names, keys = [], set()
    for part in doc['items']:
        matches = _pending_source(part, doc.get('sourceGeometries'))
        if matches:
            names.append(part.get('name') or part['id'])
            keys.update(matches)
    prefix = (f'{len(names)}个源模型部件未关联编号配件、价格待确认：' + '、'.join(names[:3])
              + (' 等' if len(names) > 3 else '') + '；这些部件暂按 ¥0 计入购物车和订单')
    return keys if any(note.startswith(prefix) for note in notes) else set()


def is_acknowledged_source_part(item, quantity, cache):
    cfg = item.get('config')
    if (item.get('product_id') != 'accessory' or str(item.get('product_type')).lower() != 'accessory'
            or not isinstance(cfg, dict) or cfg.get('type') != 'profile_accessory'
            or cfg.get('importedSourcePart') is not True or cfg.get('priceStatus') != 'pending'
            or cfg.get('priceBasis') != 'piece' or cfg.get('catalogItemId') or cfg.get('accessoryRowKey')
            or cfg.get('productionItems') or cfg.get('totalQuantity') != quantity):
        return False
    lines = cfg.get('lines')
    snapshot = cfg.get('designerSnapshot')
    if not isinstance(lines, list) or len(lines) != 1 or not isinstance(snapshot, str) or not snapshot:
        return False
    line = lines[0]
    if (not isinstance(line, dict) or not isinstance(line.get('id'), str)
            or not isinstance(line.get('name'), str) or line.get('catalogKey') or line.get('kitRole')
            or any(v != 0 or isinstance(v, bool) for v in
                   (line.get('code'), line.get('unitPrice'), line.get('subtotal'), cfg.get('unitTotal')))
            or line.get('quantity') != quantity or cfg.get('quantities') != {line['id']: quantity}):
        return False
    # Request-local cache stores only eligible line keys, not decompressed meshes.
    if snapshot not in cache:
        try:
            cache[snapshot] = _acknowledged_parts(snapshot)
        except (ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError,
                OverflowError, InvalidOperation, zlib.error):
            return False
    return (line['id'], line['name']) in cache[snapshot]
