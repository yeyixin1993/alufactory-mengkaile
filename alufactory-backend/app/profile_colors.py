"""Experimental owner-maintained profile color/process registry.

Color IDs stay stable when names, associations or availability change. Retiring
a color never rewrites saved cart/order JSON or the legacy color catalog.
"""
import json
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError
from app.models.user import db
from app.routes.admin import admin_required


PROCESSES = [
    {'id': 'anodized', 'name': {'cn': '喷砂阳极氧化', 'en': 'Sandblasted anodizing', 'jp': 'サンドブラストアルマイト'},
     'description': {'cn': '先喷砂处理，再进行阳极氧化；支持截面本色或截面彩色。', 'en': 'Sandblasting before anodizing; natural or colored cut ends.', 'jp': 'サンドブラスト処理後にアルマイト。切断面は無着色または着色。'},
     'allowedCutEnds': ['natural', 'colored'], 'defaultCutEnd': 'natural', 'maxLengthMm': 3000},
    {'id': 'water_based', 'name': {'cn': '喷砂高定水性漆', 'en': 'Sandblasted custom water-based paint', 'jp': 'サンドブラスト特注水性塗装'},
     'description': {'cn': '先喷砂处理，再进行高定水性漆涂装；仅支持截面彩色。', 'en': 'Sandblasting before custom water-based painting; colored cut ends only.', 'jp': 'サンドブラスト処理後に特注水性塗装。切断面は着色のみ。'},
     'allowedCutEnds': ['colored'], 'defaultCutEnd': 'colored', 'maxLengthMm': 3000},
    {'id': 'textured', 'name': {'cn': '喷涂砂纹', 'en': 'Sprayed textured coating', 'jp': '砂目スプレー塗装'},
     'description': {'cn': '以喷涂形成砂纹表面；仅支持截面本色。', 'en': 'Spraying creates the textured surface; natural cut ends only.', 'jp': 'スプレーで砂目を形成。切断面は無着色のみ。'},
     'allowedCutEnds': ['natural'], 'defaultCutEnd': 'natural', 'maxLengthMm': 3000},
]
PROCESS_IDS = {process['id'] for process in PROCESSES}
PROCESS_BY_ID = {process['id']: process for process in PROCESSES}
COLOR_SEEDS = json.loads(Path(__file__).with_name('profile_colors_seed.json').read_text(encoding='utf-8'))
SEED_BY_ID = {color['id']: color for color in COLOR_SEEDS}
profile_colors_bp = Blueprint('profile_colors_experiment', __name__)


class ProfileColor(db.Model):
    __tablename__ = 'profile_colors'
    id = db.Column(db.String(50), primary_key=True)
    name = db.Column(db.JSON, nullable=False)
    hex = db.Column(db.String(7), nullable=True)
    image_url = db.Column(db.String(500), nullable=True)
    active = db.Column(db.Boolean, nullable=False, default=True)
    allowed_processes = db.Column(db.JSON, nullable=False, default=list)
    allowed_cut_ends = db.Column(db.JSON, nullable=True)
    max_length_mm_by_process = db.Column(db.JSON, nullable=True)
    anodized_finishes = db.Column(db.JSON, nullable=True)
    gloss_surcharge = db.Column(db.Float, nullable=True)
    owner_managed = db.Column(db.Boolean, nullable=True, default=False)
    mapping_status = db.Column(db.String(20), nullable=False, default='pending')
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        names = self.name or {}
        return {'id': self.id, 'name': {lang: names.get(lang) or names.get('cn', self.id) for lang in ('cn', 'en', 'jp')},
                'hex': self.hex, 'imageUrl': self.image_url, 'active': self.active,
                'allowedProcesses': self.allowed_processes or [], 'mappingStatus': self.mapping_status,
                'allowedCutEndsByProcess': self.allowed_cut_ends if self.allowed_cut_ends is not None else _default_ends(self.id, self.allowed_processes or []),
                'maxLengthMmByProcess': self.max_length_mm_by_process or _default_lengths(self.id, self.allowed_processes or []),
                'anodizedFinishes': self.anodized_finishes if self.anodized_finishes is not None else _default_finishes(self.id, self.allowed_processes or []),
                'glossSurcharge': self.gloss_surcharge if self.gloss_surcharge is not None else 0,
                'sortOrder': self.sort_order, 'maxLength': 3000,
                'updatedAt': self.updated_at.isoformat() + 'Z' if self.updated_at else None}


def ensure_profile_colors_schema():
    from sqlalchemy import inspect, text
    columns = {col['name'] for col in inspect(db.engine).get_columns('profile_colors')}
    for name, sql_type in [('allowed_cut_ends', 'TEXT'), ('max_length_mm_by_process', 'TEXT'), ('owner_managed', 'BOOLEAN'),
                           ('anodized_finishes', 'TEXT'), ('gloss_surcharge', 'FLOAT')]:
        if name not in columns:
            db.session.execute(text(f'ALTER TABLE profile_colors ADD COLUMN {name} {sql_type}'))
    db.session.commit()


def _default_ends(color_id, processes):
    seed = SEED_BY_ID.get(color_id, {}).get('allowedCutEndsByProcess', {})
    return {p: list(seed.get(p, ['natural'] if color_id == 'natural' or p == 'textured' else ['colored']))
            for p in processes if p in PROCESS_BY_ID}


def _default_lengths(color_id, processes):
    seed = SEED_BY_ID.get(color_id, {}).get('maxLengthMmByProcess', {})
    return {p: seed.get(p, 1500 if p == 'anodized' else 3000) for p in processes if p in PROCESS_BY_ID}


def _default_finishes(color_id, processes):
    """Anodized colors default to matte; only the owner-confirmed swatches add gloss."""
    seed = SEED_BY_ID.get(color_id, {}).get('anodizedFinishes', ['matte'])
    if 'anodized' not in processes:
        return None
    return list(seed)


def _seed_name_matches(row, seed):
    if row.name == seed['name']:
        return True
    return row.id == 'apple_gold' and any(row.name == {**seed['name'], 'cn': name}
                                          for name in ('苹果金', '金色/苹果金'))


def seed_profile_colors():
    source = COLOR_SEEDS
    existing = {row.id: row for row in ProfileColor.query.all()}
    for index, color in enumerate(source):
        if color['id'] in existing:
            row = existing[color['id']]
            confirmed = color['allowedProcesses']
            if row.owner_managed is None:
                # The old experiment had no edit provenance. Treat a row as an
                # untouched seed only when both its contents and timestamps match.
                untouched_time = row.created_at and row.updated_at and abs((row.updated_at - row.created_at).total_seconds()) < .001
                row.owner_managed = not (untouched_time and _seed_name_matches(row, color) and row.sort_order == index and row.active and not row.hex and not row.image_url)
            if not row.owner_managed and _seed_name_matches(row, color):
                row.name = color['name']
            # Upgrade only untouched pending seeds to newly owner-confirmed mappings.
            if confirmed and not row.owner_managed and row.mapping_status == 'pending' and not row.allowed_processes and row.active and _seed_name_matches(row, color) and not row.hex and not row.image_url:
                row.allowed_processes = confirmed
                row.mapping_status = 'confirmed'
            # Apply the owner-confirmed sales policy to seeds only; never reset
            # an administrator's saved association settings on restart.
            if row.allowed_cut_ends is None or not row.owner_managed:
                row.allowed_cut_ends = _default_ends(row.id, row.allowed_processes or [])
            if row.max_length_mm_by_process is None:
                row.max_length_mm_by_process = _default_lengths(row.id, row.allowed_processes or [])
            if row.anodized_finishes is None and 'anodized' in (row.allowed_processes or []):
                row.anodized_finishes = _default_finishes(row.id, row.allowed_processes or [])
            elif not row.owner_managed and 'anodized' in (row.allowed_processes or []):
                # Keep the owner-confirmed finish set in sync with the seed (e.g. when
                # a seed color later gains a gloss swatch). Never touch owner-managed rows.
                row.anodized_finishes = _default_finishes(row.id, row.allowed_processes or [])
            if row.gloss_surcharge is None:
                row.gloss_surcharge = color.get('glossSurcharge', 0)
            continue
        associations = color['allowedProcesses']
        db.session.add(ProfileColor(id=color['id'], name=color['name'], hex=color.get('hex'),
                                   image_url=color.get('imageUrl'), sort_order=index,
                                   allowed_processes=associations, allowed_cut_ends=_default_ends(color['id'], associations),
                                   max_length_mm_by_process=_default_lengths(color['id'], associations),
                                   anodized_finishes=_default_finishes(color['id'], associations),
                                   gloss_surcharge=color.get('glossSurcharge', 0),
                                   owner_managed=False,
                                   mapping_status='confirmed' if associations else 'pending'))
    db.session.commit()


def _payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValueError('提交内容必须为 JSON 对象。')
    return data


def _text(value, field, limit, required=False):
    if value is None and not required:
        return ''
    if not isinstance(value, str):
        raise ValueError(f'{field}必须为文字。')
    value = value.strip()
    if (required and not value) or len(value) > limit:
        raise ValueError(f'{field}不能为空且最多 {limit} 字。' if required else f'{field}最多 {limit} 字。')
    return value


def _validate(data, existing=None):
    allowed = {'id', 'name', 'hex', 'imageUrl', 'active', 'allowedProcesses', 'allowedCutEndsByProcess', 'maxLengthMmByProcess', 'anodizedFinishes', 'glossSurcharge', 'mappingStatus', 'sortOrder'}
    if set(data) - allowed:
        raise ValueError('存在不支持的字段。')
    base = existing.to_dict() if existing else {
        'id': '', 'name': {}, 'hex': None, 'imageUrl': None, 'active': True,
        'allowedProcesses': [], 'mappingStatus': 'pending', 'sortOrder': 0,
    }
    values = {**base, **data}
    color_id = _text(values['id'], '颜色 ID', 50, True)
    if not re.fullmatch(r'[a-z][a-z0-9_]{0,49}', color_id):
        raise ValueError('颜色 ID 只能使用小写字母、数字、下划线，并以字母开头。')
    if existing and color_id != existing.id:
        raise ValueError('颜色 ID 创建后不可更改，请停用旧颜色并新增。')
    names = values['name']
    if not isinstance(names, dict) or set(names) - {'cn', 'en', 'jp'}:
        raise ValueError('颜色名称仅支持 cn、en、jp。')
    cn = _text(names.get('cn'), '中文名称', 100, True)
    names = {lang: _text(names.get(lang), '颜色名称', 100) or cn for lang in ('en', 'jp')}
    names['cn'] = cn
    swatch = _text(values['hex'], '色值', 7)
    if swatch and not re.fullmatch(r'#[0-9a-fA-F]{6}', swatch):
        raise ValueError('色值格式应为 #RRGGBB。')
    image = _text(values['imageUrl'], '图片地址', 500)
    if image:
        parsed = urlsplit(image)
        local = image.startswith('/images/') and not parsed.netloc and '..' not in image and '\\' not in image
        remote = parsed.scheme == 'https' and bool(parsed.hostname) and not parsed.username and not parsed.password
        if not local and not remote:
            raise ValueError('图片地址须为 /images/ 下的本地图片或 HTTPS 图片地址。')
    if type(values['active']) is not bool:
        raise ValueError('启用状态必须为 true 或 false。')
    processes = values['allowedProcesses']
    if not isinstance(processes, list) or any(not isinstance(p, str) or p not in PROCESS_IDS for p in processes):
        raise ValueError('允许工艺必须从喷砂阳极氧化、喷砂高定水性漆、喷涂砂纹中选择。')
    if len(processes) != len(set(processes)):
        raise ValueError('允许工艺不能重复。')
    prior_ends = base.get('allowedCutEndsByProcess') or {}
    cut_ends = data.get('allowedCutEndsByProcess', {p: prior_ends.get(p, _default_ends(color_id, [p])[p]) for p in processes})
    if not isinstance(cut_ends, dict) or set(cut_ends) != set(processes):
        raise ValueError('请为每个允许工艺配置销售截面选项。')
    for process, ends in cut_ends.items():
        if not isinstance(ends, list) or not ends or any(end not in PROCESS_BY_ID[process]['allowedCutEnds'] for end in ends) or len(set(ends)) != len(ends):
            raise ValueError('销售截面选项须为所选工艺支持的本色或彩色，且不能为空或重复。')
    if color_id == 'natural' and processes != ['anodized']:
        raise ValueError('银白本色保持喷砂阳极氧化。')
    if color_id == 'natural' and cut_ends != {'anodized': ['natural']}:
        raise ValueError('银白本色保持截面本色。')
    prior_lengths = base.get('maxLengthMmByProcess') or {}
    lengths = data.get('maxLengthMmByProcess', {p: prior_lengths.get(p, _default_lengths(color_id, [p])[p]) for p in processes})
    if not isinstance(lengths, dict) or set(lengths) != set(processes):
        raise ValueError('请为每个允许工艺配置最大长度（毫米）。')
    for process, length in lengths.items():
        if type(length) is not int or not 21 <= length <= PROCESS_BY_ID[process]['maxLengthMm']:
            raise ValueError(f"{PROCESS_BY_ID[process]['name']['cn']}最大长度须为 21 至 {PROCESS_BY_ID[process]['maxLengthMm']} 毫米的整数。")
    finishes = data.get('anodizedFinishes', base.get('anodizedFinishes'))
    if 'anodized' not in processes:
        # Removing anodizing clears any finish effect; ignore stale values.
        finishes = None
    if finishes is not None:
        if not isinstance(finishes, list) or any(finish not in ('matte', 'gloss') for finish in finishes) or len(set(finishes)) != len(finishes):
            raise ValueError('阳极氧化表面效果只能从哑光、亮光中选择，且不能重复。')
        if 'anodized' in processes and not finishes:
            raise ValueError('喷砂阳极氧化至少保留一种表面效果（哑光）。')
    surcharge = data.get('glossSurcharge', base.get('glossSurcharge'))
    if surcharge is not None and (not isinstance(surcharge, (int, float)) or isinstance(surcharge, bool) or surcharge < 0):
        raise ValueError('亮光加价须为不小于 0 的数字。')
    status = values['mappingStatus']
    if status not in ('pending', 'confirmed'):
        raise ValueError('工艺对应关系状态无效。')
    if status == 'confirmed' and not processes:
        raise ValueError('确认工艺对应关系前，请至少选择一种工艺。')
    position = values['sortOrder']
    if type(position) is not int or position < 0 or position > 10000:
        raise ValueError('排序须为 0 至 10000 的整数。')
    return {'id': color_id, 'name': names, 'hex': swatch.upper() or None, 'image_url': image or None,
            'active': values['active'], 'allowed_processes': processes, 'allowed_cut_ends': cut_ends,
            'max_length_mm_by_process': lengths,
            'anodized_finishes': finishes if finishes is not None else (['matte'] if 'anodized' in processes else None),
            'gloss_surcharge': surcharge if surcharge is not None else 0,
            'mapping_status': status, 'sort_order': position}


def registry_payload(admin=False):
    rows = [row.to_dict() for row in ProfileColor.query.order_by(ProfileColor.sort_order, ProfileColor.id).all()]
    result = {'version': 1, 'enabled': True, 'processes': PROCESSES,
              'colors': rows if admin else [row for row in rows if row['active'] and row['mappingStatus'] == 'confirmed'],
              'updatedAt': max((row['updatedAt'] for row in rows if row['updatedAt']), default=None)}
    if not admin:
        result['legacyColors'] = [row for row in rows if row['active'] and row['mappingStatus'] == 'pending']
        result['retiredColors'] = [row for row in rows if not row['active']]
    return result


@profile_colors_bp.get('/api/profiles/colors')
@profile_colors_bp.get('/api/profiles/color-processes')
def public_colors():
    return jsonify(registry_payload())


@profile_colors_bp.get('/api/admin/profile-colors')
@admin_required
def list_colors():
    return jsonify(registry_payload(admin=True))


@profile_colors_bp.post('/api/admin/profile-colors')
@admin_required
def add_color():
    try:
        values = _validate(_payload())
        if db.session.get(ProfileColor, values['id']):
            return jsonify({'error': '颜色 ID 已存在（包含已停用颜色）。请编辑或重新启用原颜色。'}), 409
        color = ProfileColor(**values, owner_managed=True)
        db.session.add(color)
        db.session.commit()
        return jsonify({'color': color.to_dict()}), 201
    except ValueError as error:
        db.session.rollback()
        return jsonify({'error': str(error)}), 400
    except IntegrityError:
        db.session.rollback()
        return jsonify({'error': '颜色 ID 已存在。'}), 409


@profile_colors_bp.put('/api/admin/profile-colors/<color_id>')
@admin_required
def update_color(color_id):
    color = db.session.get(ProfileColor, color_id)
    if color is None:
        return jsonify({'error': '颜色不存在。'}), 404
    try:
        values = _validate(_payload(), color)
        for key, value in values.items():
            setattr(color, key, value)
        color.owner_managed = True
        db.session.commit()
        return jsonify({'color': color.to_dict()})
    except ValueError as error:
        db.session.rollback()
        return jsonify({'error': str(error)}), 400


@profile_colors_bp.delete('/api/admin/profile-colors/<color_id>')
@admin_required
def retire_color(color_id):
    color = db.session.get(ProfileColor, color_id)
    if color is None:
        return jsonify({'error': '颜色不存在。'}), 404
    color.active = False
    color.owner_managed = True
    db.session.commit()
    return jsonify({'color': color.to_dict(), 'message': '颜色已停用，历史订单及颜色 ID 保留。'})
