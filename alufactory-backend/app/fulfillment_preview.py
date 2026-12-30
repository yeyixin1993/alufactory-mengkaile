"""Geometry-only projection for the dispatch console.

A designer snapshot contains pricing, production notes, project identities and
sometimes entire cart rows. Never pass through a snapshot or a nested config.
"""
import base64
import json
import math
import re
import zlib


_MAX_BYTES = 128 * 1024 * 1024  # Same uncompressed ceiling as the designer preview.
_KINDS = {
    'profile', 'plate', 'marine_board', 'pegboard', 'cabinet_door', 'connector',
    'extruded_connector', 'l_connector', 't_connector', 'hidden_connector',
    'tee_connector', 'shelf_support', 'screw', 'foot', 'caster', 'end_cap', 'imported_component',
}
_FLAT_TYPES = {'PROFILE', 'ALUMINUM_PLATE', 'MARINE_BOARD', 'PEGBOARD', 'CABINET_DOOR'}
_DIMENSIONS = ('length', 'width', 'height', 'thickness', 'shaftDiameterMm',
               'pegHolePitch', 'pegHoleDiameter', 'cornerMountHoleDiaMm')
_CODES = ('variantId', 'colorId', 'anodizedFinish', 'accessoryProfileSize', 'accessoryThreadSize',
          'attachedEnd', 'shelfSupportType', 'screwHead', 'doorMaterial', 'doorOverlay',
          'doorLeafMode', 'doorPairSide', 'openingSide', 'pegHolePattern', 'boardMaterial')
_HOLE_DIMENSIONS = ('positionMm', 'grooveIndex', 'physicalGrooveIndex', 'diameterMm',
                    'offsetMm', 'depthMm', 'headDiameterMm', 'headDepthMm')


def _number(value):
    return type(value) in (int, float) and math.isfinite(value)


def _vector(value, length=3):
    return isinstance(value, list) and len(value) == length and all(map(_number, value))


def _numbers(obj, fields):
    return {key: obj[key] for key in fields if _number(obj.get(key))}


def _codes(obj, fields):
    return {key: obj[key] for key in fields
            if isinstance(obj.get(key), str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,64}', obj[key])}


def _shape(obj):
    shape = {**_numbers(obj, _DIMENSIONS), **_codes(obj, _CODES)}
    if isinstance(obj.get('colorHex'), str) and re.fullmatch(r'#[a-fA-F0-9]{6}', obj['colorHex']):
        shape['colorHex'] = obj['colorHex']
    if obj.get('hasBrake') is True:
        shape['hasBrake'] = True
    if isinstance(obj.get('holes'), list):
        shape['holes'] = [
            dict(_numbers(hole, _HOLE_DIMENSIONS), id=str(i),
                 **_codes(hole, ('side', 'type', 'threadSize', 'headType')))
            for i, hole in enumerate(obj['holes']) if isinstance(hole, dict)
        ]
    if isinstance(obj.get('aPillarMilling'), dict):
        shape['aPillarMilling'] = _codes(obj['aPillarMilling'], ('specId', 'face'))
    if isinstance(obj.get('boardCutouts'), list):
        shape['boardCutouts'] = [_numbers(cut, ('xMm', 'yMm', 'widthMm', 'heightMm'))
                                 for cut in obj['boardCutouts'] if isinstance(cut, dict)]
    return shape


def _mesh(geometry):
    # Keep the renderer's numeric mesh data and material colours only. Source
    # paths, customer material names, text, images and texture URLs stay private.
    bounds = geometry['boundsMm']
    if not all(_vector(bounds[side]) for side in ('min', 'max')):
        raise ValueError('invalid bounds')
    for key in ('positionsMm', 'indices'):
        if not isinstance(geometry[key], list) or not all(map(_number, geometry[key])):
            raise ValueError('invalid geometry')
    return {
        'schemaVersion': 1, 'coordinateSystem': 'local-mm-y-up', 'reviewStatus': 'source_geometry_only',
        'positionsMm': geometry['positionsMm'], 'indices': geometry['indices'],
        'boundsMm': {'min': bounds['min'], 'max': bounds['max']},
        'materials': [{'name': str(i), 'rgba': m['rgba']} for i, m in enumerate(geometry['materials'])
                      if _vector(m.get('rgba'), 4)],
        'groups': [_numbers(group, ('start', 'count', 'materialIndex')) for group in geometry['groups']],
    }


def decode_designer_snapshot(snapshot):
    """Read a bounded designer document. Never return its raw contents to staff."""
    inflater = zlib.decompressobj(16 + zlib.MAX_WBITS)
    raw = inflater.decompress(base64.b64decode(snapshot, validate=True), _MAX_BYTES + 1)
    if not inflater.eof or len(raw) > _MAX_BYTES:
        return None
    doc = json.loads(raw)
    if not isinstance(doc, dict) or doc.get('format') != 'mengkaile-diy' or not isinstance(doc.get('items'), list):
        return None
    return doc


def _design(snapshot):
    doc = decode_designer_snapshot(snapshot)
    if not doc:
        return None
    items, meshes, shared = [], [], {}
    for i, part in enumerate(doc['items']):
        if not isinstance(part, dict) or part.get('kind') not in _KINDS:
            continue
        if (part.get('hiddenInScene') or part.get('importedBomOnly') or part.get('catalogPreviewOnly')
                or not _vector(part.get('position')) or not _vector(part.get('rotation'))):
            continue
        kind = part['kind']
        item = dict(_shape(part), id=str(i), kind=kind, name=kind, quantity=1,
                    position=part['position'], rotation=part['rotation'])
        item.setdefault('colorId', 'natural')
        if kind == 'imported_component' and item.get('variantId') != 'catalog-no3':
            mesh = part['sourceMesh']
            source = mesh['source']
            if source.get('visible') is False:
                continue
            # Preserve shared geometry without returning the source document.
            ref = mesh.get('geometryRef')
            if ref is None:
                item['meshIndex'] = len(meshes)
                meshes.append(_mesh(mesh))
            else:
                if ref not in shared:
                    shared[ref] = len(meshes)
                    meshes.append(_mesh(doc['sourceGeometries'][ref]))
                item['meshIndex'] = shared[ref]
            if not re.fullmatch(r'[0-9a-fA-F]{64}', source['fileSha256']):
                raise ValueError('invalid mesh source')
            item['meshSource'] = {'fileSha256': source['fileSha256'], 'instancePath': str(i)}
        items.append(item)
    params = (doc.get('finishedFurniture') or {}).get('parameters') or {}
    return {'items': items, 'meshes': meshes,
            'lookFromLeft': params.get('layout') == 'corner' and params.get('returnSide') == 'right'} if items else None


def _flat_parts(product_type, product_id, config):
    # Reuse the same flat layout as the admin viewer on pre-snapshot orders.
    if isinstance(config.get('productionItems'), list):
        for row in config['productionItems']:
            if isinstance(row, dict) and isinstance(row.get('product'), dict) and isinstance(row.get('config'), dict):
                product = row['product']
                yield from _flat_parts(product.get('type'), product.get('id'), row['config'])
        return
    kind = 'CABINET_DOOR' if config.get('cabinetDoor') else str(product_type).upper()
    if kind not in _FLAT_TYPES:
        return
    specs = config.get('items')
    for spec in specs if kind != 'PROFILE' and isinstance(specs, list) else [{}]:
        if not isinstance(spec, dict):
            continue
        shape = _shape({**config, **spec})
        if kind == 'PROFILE' and 'variantId' not in shape and re.fullmatch(r'\d{4,5}', str(product_id)):
            shape['variantId'] = str(product_id)
        required = ('length',) if kind == 'PROFILE' else ('width', 'height')
        if all(shape.get(field, 0) > 0 for field in required):
            yield {'type': kind, 'shape': shape}


def order_design_preview(rows):
    groups, designs, parts = {}, [], []
    for row in rows:
        config = row.config if isinstance(row.config, dict) else {}
        project, snapshot = config.get('designerProjectId'), config.get('designerSnapshot')
        key = (('project', project) if isinstance(project, str) and project else
               ('snapshot', snapshot) if isinstance(snapshot, str) and snapshot else None)
        groups.setdefault(key, []).append((row, config))
    for key, group in groups.items():
        if key:
            snapshot = next((c['designerSnapshot'] for _, c in group if isinstance(c.get('designerSnapshot'), str)
                             and c['designerSnapshot']), None)
            try:
                design = _design(snapshot) if snapshot else None
            except (ValueError, TypeError, KeyError, AttributeError, OverflowError, RecursionError, zlib.error):
                design = None
            if design:
                designs.append(design)
                continue
        for row, config in group:
            parts.extend(_flat_parts(row.product_type, row.product_id, config))
    return {'designs': designs, 'parts': parts}
