"""Confirmed per-piece drawings live outside the cart and the order JSON snapshot."""
import base64
import binascii
import hashlib
import math
import uuid
from collections import defaultdict
from datetime import datetime

from sqlalchemy.dialects.mysql import LONGBLOB
from sqlalchemy.orm import deferred

from app.models.user import db
from app.order_utils import to_east8_isoformat
from app.profile_surface_validation import MARINE_BOARD_THICKNESSES, is_pegboard_door, pegboard_door_thickness

# Order POST may wrap base64 a second time during payload encryption (50 MiB HTTP limit).
MAX_DRAWING_BYTES = 25 * 1024 * 1024


class PegboardDrawing(db.Model):
    __tablename__ = 'order_pegboard_drawings'

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id = db.Column(db.String(36), db.ForeignKey('orders.id'), nullable=False, index=True)
    order = db.relationship('Order', backref=db.backref('pegboard_drawings', cascade='all, delete-orphan'))
    # One confirmed pair can serve several identical rows. Keep their real IDs
    # since the category snapshot is not ordered like the checkout payload.
    bindings = db.Column(db.JSON, nullable=False)
    spec = db.Column(db.JSON, nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    confirmed_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    dwg_sha256 = db.Column(db.String(64), nullable=False)
    pdf_sha256 = db.Column(db.String(64), nullable=False)
    dwg = deferred(db.Column(db.LargeBinary().with_variant(LONGBLOB(), 'mysql'), nullable=False))
    pdf = deferred(db.Column(db.LargeBinary().with_variant(LONGBLOB(), 'mysql'), nullable=False))


def _positive_int(value):
    return type(value) is int and 0 < value <= 2147483647


def _tenth(value):
    return type(value) in (int, float) and 0 < value <= 3000 and (value * 10) % 1 == 0


def expected_pegboard_spec(cfg, door=False):
    """Match the cart's pegboardPlan defaults, including legacy metal door depth."""
    material = cfg.get('boardMaterial') or 'aluminum'
    wood = material == 'marine'
    thickness = pegboard_door_thickness(cfg) if door else cfg.get('thickness')
    width, height = cfg.get('width'), cfg.get('height')
    if (not isinstance(material, str) or not _positive_int(thickness)
            or thickness not in {'marine': MARINE_BOARD_THICKNESSES, 'iron': (1,), 'aluminum': (2, 5)}.get(material, ())
            or not _positive_int(width) or not _positive_int(height)
            or max(width, height) > (2440 if wood else 3000)
            or min(width, height) > (1220 if wood else 1500) or (not wood and min(width, height) < 101)):
        raise ValueError('洞洞板材质、板厚或成品尺寸不符合加工要求。')
    pattern = cfg.get('pegHolePattern') or ('round' if wood else 'ikea')
    if pattern not in ('round', 'square', 'ikea'):
        raise ValueError('洞洞板孔型无效。')
    pitch = {'ikea': 40, 'square': 38}.get(pattern, cfg.get('pegHolePitch'))
    diameter = cfg.get('pegHoleDiameter')
    if pitch is None:
        pitch = 100 if wood else 25
    if diameter is None:
        diameter = 15 if wood else 6
    if not _tenth(pitch) or not _tenth(diameter) or (pattern == 'round' and diameter >= pitch):
        raise ValueError('洞洞板孔径或中心距无效。')
    hole_w, hole_h = {'ikea': (5, 15), 'square': (10, 10)}.get(pattern, (diameter, diameter))
    step = pitch / 2 if pattern == 'ikea' else pitch
    cols = math.floor((width - 40 - hole_w) / step + 1e-9) + 1
    rows = math.floor((height - 40 - hole_h) / step + 1e-9) + 1
    if min(cols, rows) < 1 or cols * rows > 20000:
        raise ValueError('洞洞板挂件孔无法排布，请重新确认尺寸及孔距。')
    default_offset = min(100, max(20, (height - 7) // 2))
    raw_mount = cfg.get('pegMount')
    if wood:
        mount = raw_mount if isinstance(raw_mount, dict) else {'type': 'panel'}
    elif door:
        mount = raw_mount if isinstance(raw_mount, dict) else {'type': 'none'}
    else:
        if not isinstance(raw_mount, dict) or raw_mount.get('type') in ('none', 'panel'):
            mount = {'type': 'through', 'offset': default_offset}
        else:
            mount = raw_mount
    kind = mount.get('type') if isinstance(mount, dict) else None
    allowed_kinds = ('panel',) if wood else ('none',) if door else ('through', 'side', 'keyhole')
    if kind not in allowed_kinds:
        raise ValueError('洞洞板安装方式与材质不符。')
    expected_mount = {'type': kind}
    if kind == 'through':
        offset = mount.get('offset')
        if not _tenth(offset) or offset < 20 or 2 * offset + 6 >= height:
            raise ValueError('洞洞板安装通孔端距无效。')
        expected_mount['offset'] = offset
    if (kind == 'side' and height < 167) or (kind == 'keyhole' and height < 180):
        raise ValueError('洞洞板高度不足以加工所选安装孔。')
    return dict(material=material, width=width, height=height, thickness=thickness,
                pattern=pattern, pitch=pitch, diameter=diameter, mount=expected_mount)


def _expected_rows(items):
    required = {}

    def visit(row, index, part_index=None, multiplier=1):
        product = row.get('product') if isinstance(row.get('product'), dict) else {}
        pid = str(row.get('product_id') or product.get('id') or '').lower()
        ptype = str(row.get('product_type') or product.get('type') or '').lower()
        cfg = row.get('config') if isinstance(row.get('config'), dict) else {}
        door = is_pegboard_door(cfg, ptype)
        quantity = row.get('quantity', 1)
        children = cfg.get('productionItems')
        if door or pid == 'p1' or ptype == 'pegboard':
            if not _positive_int(quantity) or not _positive_int(multiplier * quantity):
                raise ValueError('洞洞板数量无效。')
            required[index, part_index] = (expected_pegboard_spec(cfg, door), multiplier * quantity, cfg)
        if isinstance(children, list) and children:
            if part_index is not None or not _positive_int(quantity):
                raise ValueError('成品生产明细层级或数量无效。')
            for i, child in enumerate(children):
                if isinstance(child, dict):
                    visit(child, index, i, quantity)

    for index, item in enumerate(items):
        visit(item, index)
    return required


def _decode(value, extension, remaining):
    if not isinstance(value, str) or not value:
        raise ValueError(f'洞洞板缺少 {extension} 加工图。')
    if len(value) > 4 * ((remaining + 2) // 3):
        raise ValueError('洞洞板图纸合计超过 25 MB，请拆分订单。')
    try:
        data = base64.b64decode(value, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(f'洞洞板 {extension} 文件编码无效。') from exc
    if len(data) > remaining:
        raise ValueError('洞洞板图纸合计超过 25 MB，请拆分订单。')
    if extension == 'DWG':
        # AC1015 header followed by the section locator records and end sentinel.
        count = int.from_bytes(data[21:25], 'little')
        end = 25 + count * 9 + 2
        valid = (data.startswith(b'AC1015') and 1 <= count <= 32
                 and data[end:end+16] == bytes.fromhex('95a04e2899821ae55e41e05f9d3a4d00')
                 and len(data) > 1024)
    else:
        valid = data.startswith(b'%PDF-') and b'startxref' in data[-1024:] and data.rstrip().endswith(b'%%EOF')
    if not valid:
        raise ValueError(f'洞洞板 {extension} 加工图无效，请重新确认图纸。')
    return data


def replace_drawings(order, order_items, payload):
    """Validate all attachments and replace them in the same transaction as the items."""
    required = _expected_rows(payload['items'])
    manifest = payload.get('pegboard_drawings', [])
    if not isinstance(manifest, list) or len(manifest) != len(required):
        raise ValueError('请确认每项洞洞板的 DWG 和 PDF 加工图后再下单。')
    remaining = MAX_DRAWING_BYTES
    originals = {}
    for position, row in enumerate(manifest):
        if not isinstance(row, dict) or row.get('confirmed') is not True:
            raise ValueError('请先确认洞洞板加工图。')
        index, part = row.get('item_index'), row.get('production_index')
        if type(index) is not int or (part is not None and type(part) is not int) or (index, part) not in required:
            raise ValueError('洞洞板图纸未匹配到唯一的订单明细。')
        spec, quantity, cfg = required.pop((index, part))
        if row.get('spec') != spec or not _positive_int(row.get('quantity')) or row['quantity'] != quantity:
            raise ValueError('洞洞板图纸与订单规格或数量不一致，请重新确认。')
        binding = {'item_id': order_items[index].id, 'item_index': index, 'production_index': part}
        finish = tuple(cfg.get(k) for k in ('colorId', 'surfaceProcess', 'anodizedFinish', 'marineSpecId',
                                            'colorName', 'colorNames', 'surfaceProcessName', 'marineSpecName'))
        if 'drawing_index' in row:
            ref = row['drawing_index']
            if type(ref) is not int or ref not in originals or 'dwg_base64' in row or 'pdf_base64' in row:
                raise ValueError('洞洞板图纸引用无效。')
            pair, original_finish = originals[ref]
            if pair.spec != spec or pair.quantity != quantity or original_finish != finish:
                raise ValueError('不同规格、表面或数量的洞洞板不能共用加工图。')
            pair.bindings.append(binding)
            continue
        dwg = _decode(row.get('dwg_base64'), 'DWG', remaining)
        remaining -= len(dwg)
        pdf = _decode(row.get('pdf_base64'), 'PDF', remaining)
        remaining -= len(pdf)
        pair = PegboardDrawing(order_id=order.id, bindings=[binding], quantity=quantity, spec=spec,
                               dwg=dwg, pdf=pdf, dwg_sha256=hashlib.sha256(dwg).hexdigest(),
                               pdf_sha256=hashlib.sha256(pdf).hexdigest())
        originals[position] = (pair, finish)
    PegboardDrawing.query.filter_by(order_id=order.id).delete(synchronize_session=False)
    db.session.add_all([pair for pair, _ in originals.values()])


def attach_drawing_links(orders):
    """One metadata query for the page. Neither order listing selects file blobs."""
    if not orders:
        return
    lookup = defaultdict(list)
    for entry in orders:
        entry['pegboard_drawings'] = []
        lookup[entry.get('source_order_id') or entry['id'], entry.get('item_id')].append(entry)
    drawings = PegboardDrawing.query.filter(PegboardDrawing.order_id.in_({key[0] for key in lookup})).all()
    for drawing in drawings:
        for binding in drawing.bindings:
            row = dict(binding, id=drawing.id, spec=drawing.spec, quantity=drawing.quantity,
                       confirmed_at=to_east8_isoformat(drawing.confirmed_at))
            for item_id in (None, binding['item_id']):
                for entry in lookup.get((drawing.order_id, item_id), ()):
                    entry['pegboard_drawings'].append(row)
    for entry in orders:
        entry['pegboard_drawings'].sort(key=lambda d: (d['item_index'], d['production_index'] or 0))
