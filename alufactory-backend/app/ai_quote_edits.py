"""Conservative, deterministic edits to the latest quoted manufacturing state."""
import copy
import json
import re

from app.ai_material_quote import product_kind

_OPERATION = r'加工|打孔|钻孔|通孔|沉头孔|螺纹孔|攻丝|攻牙|斜切|斜割'
_NEGATIVE = r'不(?:再|用|要|需要|做|含|包括)?|无需|无|取消|去掉|去除|删除|移除|省去'
_REMOVAL = re.compile(
    rf'(?:{_NEGATIVE})(?:再)?(?:做|进行)?(?:任何|全部|所有|额外)?(?:{_OPERATION})(?:费|费用)?'
    rf'(?:(?:和|与|及|、|并|也|都)*(?:(?:{_NEGATIVE}))?(?:{_OPERATION})(?:费|费用)?)*')
_HOLE_FIELDS = {'through': 'through_hole_count', 'countersunk': 'countersunk_count',
                'threaded': 'threaded_hole_count'}


def _text(message):
    return re.sub(r'[\s\u200b-\u200f\ufeff]', '', message)


def is_machining_removal(message):
    """Such requests must not be answered by a machining unit-price FAQ."""
    text = _text(message)
    return bool(_REMOVAL.search(text) or re.search(
        rf'(?:{_OPERATION})(?:费|费用)?(?:都|全部|全都)?(?:不做|不要|不需要|去掉|取消)', text))


def latest_quote_spec(history):
    """Natural-language assistant suggestions are never manufacturing state."""
    for entry in reversed(history or []):
        if entry.get('role') != 'assistant':
            continue
        try:
            value = json.loads(entry.get('content', ''))
        except (TypeError, ValueError):
            continue
        if isinstance(value, dict) and value.get('intent') != 'answer' and (
            'items' in value or 'model' in value or 'product' in value
        ):
            return copy.deepcopy(value)
    return None


def _profile_machining_kinds(spec):
    kinds = set()
    for item in spec.get('items', [spec]):
        row = {**{key: spec.get(key) for key in ('product', 'tapping')}, **item}
        if product_kind(row) != 'profile':
            continue
        ports = row.get('tapping_ports')
        if row.get('tapping') in ('left', 'right', 'both') or (
            isinstance(ports, dict) and any(isinstance(v, list) and any(v) for v in ports.values())
        ):
            kinds.add('攻丝')
        if row.get('holes') or any(row.get(field) for field in _HOLE_FIELDS.values()):
            kinds.add('打孔')
        miter = row.get('miter_cut')
        if row.get('miter45_count') or (isinstance(miter, dict) and any(
            isinstance(v, dict) and v.get('enabled') for v in miter.values()
        )):
            kinds.add('斜切')
    return kinds


def machining_removal_reply(history, updated):
    previous = latest_quote_spec(history)
    before, after = _profile_machining_kinds(previous), _profile_machining_kinds(updated)
    # Compare each row as well: other rows may still retain the same operation.
    removed = set()
    for old, new in zip(previous.get('items', [previous]), updated.get('items', [updated])):
        old = {**{k: previous.get(k) for k in ('product', 'tapping')}, **old}
        new = {**{k: updated.get(k) for k in ('product', 'tapping')}, **new}
        removed |= _profile_machining_kinds(old) - _profile_machining_kinds(new)
        if '打孔' in _profile_machining_kinds(old) and (
            (old.get('holes') or []) != (new.get('holes') or []) or any(
                (old.get(k) or 0) != (new.get(k) or 0) for k in _HOLE_FIELDS.values()
            )
        ):
            removed.add('打孔')
    if removed:
        return '已取消清单中的' + '、'.join(k for k in ('打孔', '攻丝', '斜切') if k in removed) + '，按原清单重新报价。'
    if not before & {'打孔', '攻丝'}:
        return '这已经是不打孔、不攻丝的价格，清单中没有计入打孔或攻丝费用。' + ('原有斜切仍保留。' if '斜切' in after else '')
    if '攻丝' not in before:
        return '这已经是不攻丝的价格，未计入攻丝费用；原有打孔仍保留。'
    if '打孔' not in before:
        return '这已经是不打孔的价格，未计入打孔费用；原有攻丝仍保留。'
    return '当前清单已不含你提出的这项加工费用，其余配置保持不变。'


def quote_machining_removal(history, message):
    """Only handle unambiguous whole-list edits; leave scoped/compound text to AI."""
    text = _text(message)
    matches = list(_REMOVAL.finditer(text))
    if not matches:
        return None
    remainder = _REMOVAL.sub('', text)
    remainder = re.sub(r'[，,。.!！?？、；;：:]', '', remainder)
    # A full whitelist rejects line selectors, dimensions, new addresses, positive
    # operations, comparisons and hypothetical/design questions instead of losing them.
    if not re.fullmatch(
        r'(?:请|帮我|麻烦|给我|清单|这份|这批|这些|全部|所有|全都|都|型材|铝型材|'
        r'的|价格|价钱|报价|多少钱|总价|合计|费用|重新|再|计算|算|报|一下|多少|是|呢|吧)*',
        remainder,
    ):
        return None
    operations = set(re.findall(_OPERATION, ''.join(m.group() for m in matches)))
    all_machining = '加工' in operations
    tapping = all_machining or bool(operations & {'攻丝', '攻牙'})
    drilling = all_machining or bool(operations & {'打孔', '钻孔'})
    hole_types = set(_HOLE_FIELDS) if drilling else {
        kind for kind, word in [('through', '通孔'), ('countersunk', '沉头孔'), ('threaded', '螺纹孔')]
        if word in operations
    }
    miter = all_machining or bool(operations & {'斜切', '斜割'})
    spec = latest_quote_spec(history)
    if spec is None:
        return None
    rows = spec.get('items') if 'items' in spec else [spec]
    if not isinstance(rows, list) or not rows or any(not isinstance(r, dict) for r in rows):
        return None
    profiles = [r for r in rows if product_kind({**spec, **r}) == 'profile']
    if not profiles:
        return None
    # Questions combining machining with another product/field need interpretation.
    questions = spec.get('clarifications', [])
    if not isinstance(questions, list):
        return None
    words = (['攻丝', '攻牙'] if tapping else []) + (['斜切', '斜割'] if miter else [])
    if hole_types == set(_HOLE_FIELDS):
        words += ['孔', '打孔', '钻孔']
    else:
        words += [word for kind, word in [('through', '通孔'), ('countersunk', '沉头孔'), ('threaded', '螺纹孔')] if kind in hole_types]
    if all_machining:
        words += ['加工']
    fields = ({'tapping', 'tapping_ports'} if tapping else set())
    fields |= {'miter_cut', 'miter45_count'} if miter else set()
    fields |= {_HOLE_FIELDS[kind] for kind in hole_types}
    if hole_types == set(_HOLE_FIELDS):
        fields.add('holes')
    if all_machining:
        fields |= {'machining', 'machining_confirmed'}
    remaining_operations = ([] if tapping else ['攻丝', '攻牙']) + ([] if miter else ['斜切', '斜割'])
    remaining_operations += [word for kind, word in [('through', '通孔'), ('countersunk', '沉头孔'), ('threaded', '螺纹孔')] if kind not in hole_types]
    if hole_types != set(_HOLE_FIELDS):
        remaining_operations += ['打孔', '钻孔']
    retained = []
    for question in questions:
        if not isinstance(question, dict):
            retained.append(question)
            continue
        wording = str(question.get('question') or '')
        if question.get('field') in fields or any(word in wording for word in words):
            if (len(profiles) != len(rows) or re.search(r'颜色|截面|型号|封槽|省|地址|运费|配件|螺丝', wording)
                    or any(word in wording for word in remaining_operations)):
                return None
            continue
        retained.append(question)
    spec['clarifications'] = retained
    for row in profiles:
        if tapping:
            row['tapping'] = 'none'
            row.pop('tapping_ports', None)
        if hole_types:
            holes = row.get('holes', [])
            if not isinstance(holes, list):
                if hole_types != set(_HOLE_FIELDS):
                    return None
                holes = []
            row['holes'] = [h for h in holes if isinstance(h, dict) and h.get('type') not in hole_types] if hole_types != set(_HOLE_FIELDS) else []
            for kind in hole_types:
                row[_HOLE_FIELDS[kind]] = 0
        if miter:
            row['miter45_count'] = 0
            row.pop('miter_cut', None)
        if all_machining:
            row['machining_confirmed'] = True
        # Keep original non-machining annotations, but make superseded machining
        # text unambiguous to both the customer and the next extraction turn.
        update = '最新要求：' + '、'.join(m.group() for m in matches) + '（覆盖原备注中的相关加工要求）'
        for field in ('source_notes', 'remark'):
            notes = row.get(field)
            if isinstance(notes, str) and re.search(_OPERATION, notes) and update not in notes:
                row[field] = notes + '；' + update
    # Superseded root defaults must not restore machining in later extractions.
    if 'items' in spec:
        for field in fields - {'machining'}:
            if field in spec:
                if field in profiles[0]:
                    spec[field] = copy.deepcopy(profiles[0][field])
                else:
                    spec.pop(field, None)
    return spec
