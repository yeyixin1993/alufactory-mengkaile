"""Shared AI material rules for the experimental product surface selections."""
from app.ai_color_process import color_process_catalog, ALIASES, _matches, _processes, PROCESS_NOTES, normalize_process_id
from app.profile_surface_validation import PROCESS_KINDS, accessory_processes

PRODUCT_RULES_TEXT = '''铝板和铝制洞洞板仅支持阳极氧化、水性漆；阳极氧化宽、高都不能超过所选颜色的阳极上限，同时保留原板材尺寸限制。海洋板（含海洋板洞洞板）和木框保留原木本色、不增加涂装；彩色仅支持水性漆。铝框使用型材的颜色、工艺、截面和长度规则，宽、高均按当前填写尺寸核验，不虚构边框余量。铝木框暂不提供工艺选择，未来另设颜色。彩色配件中2号、3号、7号L/T所有系列及9号1515系列可选阳极氧化或水性漆；其他彩色配件仅水性漆；所有配件不支持砂纹，也不使用型材截面选项。混选可上色配件取可用工艺交集，部分不支持阳极时改用水性漆或拆分。仅供应原色的目录配件和未标涂装的安装硬件保持原色。铝框门本轮未新增工艺选择。新增工艺选择不产生未经确认的新加价，沿用已有品类价格。'''


def material_surface_kind(row):
    kind = row.get('product', 'profile')
    if kind == 'pegboard' and row.get('boardMaterial') == 'marine':
        return 'marine_board'
    if kind == 'frame':
        return {'wood': 'wood_frame', 'aluminum': 'aluminum_frame', 'alu_wood': 'veneered_frame'}.get(row.get('frame_type'))
    return kind


def normalize_material_surface_spec(row, catalog):
    iron = row.get('boardMaterial') == 'iron' and row.get('product') in ('pegboard', 'aluminum_plate')
    if iron and normalize_process_id(row.get('surfaceProcess')) not in (None, 'water_based'):
        return row, '镀锌板仅支持水性漆，请重新选择工艺。'
    live = color_process_catalog()
    if not live:
        return row, None
    row = dict(row)
    kind = material_surface_kind(row)
    explicit = row.get('surfaceProcess') is not None or row.get('surfaceCutEnd') is not None
    if kind not in PROCESS_KINDS or kind == 'veneered_frame':
        return row, '该商品本轮没有新增工艺选项，请清除工艺选择。' if explicit else None
    color_id = row.get('color')
    if kind in ('marine_board', 'wood_frame') and color_id in ('natural', 'wood_natural'):
        return row, '原木本色不增加涂装工艺，请清除工艺选择。' if explicit else None
    accessory = None
    if kind == 'accessory':
        accessory = next((a for a in catalog['accessories'] if a['key'] == row.get('accessory_key')), None)
        if accessory and accessory.get('naturalOnly'):
            if explicit or color_id not in (None, 'natural'):
                return row, '该配件仅供应原色，不能选择彩色或涂装工艺。'
            return row, None
        if color_id == 'natural':
            return row, '原色配件不增加涂装工艺，请清除工艺选择。' if explicit else None
    if color_id is None:
        return row, '请先指定涂装颜色。' if explicit else None
    for c in live['colors'] + live['pendingColors'] + live['retiredColors']:
        if color_id in [c['id'], *c['name'].values(), *ALIASES.get(c['id'], [])]:
            color_id = c['id']; break
    row['color'] = color_id
    color = next((c for c in live['colors'] if c['id'] == color_id), None)
    if not color:
        return row, '该颜色尚未确认可售或已停用，请选择当前可售颜色。'
    allowed = ('water_based',) if iron else PROCESS_KINDS[kind]
    if kind == 'accessory':
        if accessory is None:
            return row, '请明确配件目录型号和系列，再选择工艺。'
        allowed = accessory_processes(accessory)
    choices = [p for p in color['allowedProcesses'] if p in allowed]
    process_id = normalize_process_id(row.get('surfaceProcess'))
    if process_id is None:
        process_id = 'anodized' if 'anodized' in choices else 'water_based' if 'water_based' in choices else None
    process = next((p for p in live['processes'] if p['id'] == process_id), None)
    if not process or process_id not in choices:
        return row, '该商品与颜色不支持所选工艺，请选择可售组合。'
    row.update(surfaceProcess=process_id, surfaceProcessName='水性漆' if kind in ('marine_board', 'wood_frame') else process['name']['cn'], colorNames=color['name'],
               colorHex=color.get('hex'), colorImageUrl=color.get('imageUrl'))
    if kind == 'aluminum_frame':
        end = row.get('surfaceCutEnd', row.get('section'))
        ends = [e for e in color['allowedCutEndsByProcess'].get(process_id, []) if e in process['allowedCutEnds']]
        if end is None and len(ends) == 1:
            end = ends[0]
        if end not in ends:
            return row, '请从该颜色与工艺可售的截面本色或截面彩色中选择。'
        if row.get('section') is not None and row['section'] != end:
            return row, '截面选项不一致，请重新确认。'
        row.update(surfaceCutEnd=end, section=end)
    elif row.get('surfaceCutEnd') is not None:
        return row, '该商品不使用型材截面选项。'
    limit = color['maxLengthMmByProcess'].get(process_id)
    dims = [row.get('inner_width'), row.get('inner_height')] if kind == 'aluminum_frame' else [row.get('width'), row.get('height')]
    if kind == 'accessory':
        dims = [row.get('length'), row.get('width'), row.get('height')]
    if kind == 'aluminum_frame' or process_id == 'anodized':
        if any(type(v) is int and (not limit or v > limit) for v in dims):
            return row, f"该商品所选颜色与工艺的尺寸上限为{limit or 0}mm，请调整尺寸或工艺。"
    return row, None


def product_process_advice(message):
    live = color_process_catalog()
    if not live:
        return None
    import re
    text = message.strip()
    if re.search(r'改成|改为|换成|下单|加入购物车|取消|删除|增加|我要.*(?:张|个|块|套)', text):
        return None
    kind = ('cabinet_door' if re.search('铝框门|柜门', text) else
            'veneered_frame' if re.search('铝木框|贴木皮', text) else
            'wood_frame' if re.search('木框', text) else
            'aluminum_frame' if re.search('铝框', text) else
            'marine_board' if re.search('海洋板', text) else
            'pegboard' if re.search('洞洞板', text) else
            'aluminum_plate' if re.search('铝板', text) else
            'accessory' if re.search('配件|角码|连接件', text) else None)
    if not kind or not re.search(r'工艺|阳极|氧化|喷漆|水性漆|砂纹|颜色|涂装|上色|褪色|耐磨', text):
        return None
    # Existing exact unit-price replies stay authoritative; this route handles manufacturing knowledge.
    if re.search(r'多少钱|价格|单价|费用|元/', text) and not re.search(r'能不能|可以|支持|工艺|阳极|氧化|水性漆|砂纹', text):
        return None
    names = {'aluminum_plate':'铝板', 'pegboard':'洞洞板', 'marine_board':'海洋板', 'wood_frame':'木框', 'aluminum_frame':'铝框', 'veneered_frame':'铝木框', 'accessory':'配件', 'cabinet_door':'铝框门'}
    if kind in ('veneered_frame', 'cabinet_door'):
        answer = f'{names[kind]}本轮不提供新增工艺选项。' + ('铝木框将另设颜色选项。' if kind == 'veneered_frame' else '')
    elif kind == 'accessory':
        answer = '彩色配件中2号、3号、7号L/T所有系列，以及9号1515系列可选阳极氧化或水性漆；其余彩色配件仅水性漆。所有配件均不支持砂纹，不选择型材截面。混选时只提供所有已选可上色配件共同支持的工艺；不满足阳极规则时改用水性漆或拆分。目录仅原色配件保持原色。颜色还必须支持所选工艺。'
    else:
        allowed = PROCESS_KINDS[kind]
        intro = f"{names[kind]}可选" + '、'.join(p['name']['cn'] for p in live['processes'] if p['id'] in allowed) + '。'
        if kind in ('marine_board', 'wood_frame'):
            intro = f'{names[kind]}保留原木本色、不增加涂装；彩色仅支持水性漆。'
        if kind in ('aluminum_plate', 'pegboard'):
            intro += '阳极氧化的宽、高均不得超过所选颜色上限；板材长边不超过3000mm、短边不超过1500mm。'
        if kind == 'aluminum_frame':
            intro += '截面及宽、高上限按所选颜色与工艺对应规则。'
        colors = _matches(text, live['colors'])
        selected = _processes(text)
        lines = [intro]
        for color in colors:
            choices = [p for p in live['processes'] if p['id'] in allowed and p['id'] in color['allowedProcesses'] and (not selected or p['id'] in selected)]
            if not choices:
                lines.append(f"{color['name']['cn']}在该商品下没有所选工艺的可售组合。")
            for process in choices:
                label = '水性漆' if kind in ('marine_board', 'wood_frame') else process['name']['cn']
                line = f"{color['name']['cn']}：{label}"
                if kind == 'aluminum_frame':
                    ends = color['allowedCutEndsByProcess'][process['id']]
                    line += '，' + '或'.join('截面本色' if e == 'natural' else '截面彩色' for e in ends)
                if kind == 'aluminum_frame' or process['id'] == 'anodized':
                    line += f"，宽、高均不超过{color['maxLengthMmByProcess'][process['id']]}mm"
                lines.append(line+'。')
        pending = _matches(text, live['pendingColors'] + live['retiredColors'])
        lines += [f"{c['name']['cn']}尚未确认可售或已停用，不能指定其涂装工艺。" for c in pending]
        if re.search('优缺点|耐磨|褪色|色差|附着', text):
            lines.extend(('水性漆可选色丰富、批次颜色较稳定；这里不承诺木材使用喷砂工序。' if kind in ('marine_board', 'wood_frame') else PROCESS_NOTES[p]) for p in allowed if not selected or p in selected)
        answer = '\n'.join(lines)
    return {'id':'product-surface-processes', 'version':1, 'guidance':[], 'answer':answer}
