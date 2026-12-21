"""Experimental sales knowledge built from the same editable color registry as checkout."""
import re
from flask import current_app, has_app_context

ANODIZED_INSULATION = '阳极氧化形成的完整氧化膜具有电绝缘性，但铝材本身仍导电，切口、孔位或划伤处露出的铝也会导电。'
PAINT_CONDUCTIVITY = '喷漆（水性漆）型材也可能导电，漆膜本身是否导电取决于配方和涂层状况。两种工艺都不能替代电气安全绝缘。'

PROCESS_NOTES = {
    'anodized': '喷砂阳极氧化保留金属质感，耐磨性较好；不同批次可能有色差，部分颜色在光照下可能褪色。' + ANODIZED_INSULATION,
    'water_based': '喷砂高定水性漆可选色丰富，批次颜色较稳定；喷砂有助于涂层附着和表面质感，耐磨性通常低于阳极氧化。喷漆后铝材仍导电，漆膜本身是否导电取决于配方和涂层状况。',
    'textured': '喷涂砂纹较经济、耐磨，但涂层较厚，可能影响部分配件配合；只销售截面本色。',
}
TEXTURED_CUT_END_RULE = '喷涂砂纹只支持截面本色，不能做截面彩色；黑色截面也属于截面彩色。喷砂是表面预处理，不能据此判断为喷涂砂纹。'
BLACK_CUT_END_RULE = '黑色型材需要黑色截面时，可选喷砂阳极氧化或喷砂高定水性漆，不能选喷涂砂纹。'
PAINT_ALIAS_RULE = '客户说“喷漆”或“喷砂喷漆”就是水性漆，型材对应喷砂高定水性漆（water_based）；这是明确工艺选择，不得改成阳极氧化或喷涂砂纹。'


def correct_surface_process_answer(answer):
    """Replace conflicting free-text process claims with confirmed catalog facts.

    Structured quote selections are separately validated by normalize_surface_spec.
    Never rewrite customer input or silently switch their selected process.
    """
    sentences = re.split(r'(?<=[。！？!?\n])', answer)
    approved = set(re.split(r'(?<=。)', TEXTURED_CUT_END_RULE + BLACK_CUT_END_RULE))
    for index, sentence in enumerate(sentences):
        if sentence.strip() in approved:
            continue
        if (re.search(r'[砂沙]纹', sentence) and
                re.search(r'(?:截面|切口|端面)(?:为|是|要|做成|做|颜色为)?[：:\s]*(?:彩色|同色|黑色)|(?:彩色|黑色|同色)(?:截面|切口|端面)', sentence)):
            sentences[index] = TEXTURED_CUT_END_RULE + (BLACK_CUT_END_RULE if '黑色' in sentence else '') + ('\n' if sentence.endswith('\n') else '')
    return ''.join(sentences)
ALIASES = {
    'natural': ['银白色', '银白', '银色', '本色', '原色'],
    'silver': ['亮银色', '亮银'], 'black': ['黑色'],
    'apple_gold': ['苹果金', '金色'], 'british_grey': ['深空灰', '灰色'],
    'sapphire_blue': ['宝石蓝'], 'red': ['中国红', '红色'], 'cola_red': ['可乐红'],
    'pink': ['丁香粉', '粉色'], 'beige': ['米白'], 'cream_white': ['奶白'], 'sky_blue': ['浅青蓝', '天蓝色', '天蓝'],
}


def enabled():
    return has_app_context() and bool(current_app.config.get('PROFILE_COLOR_PROCESSES_ENABLED'))


def color_process_catalog():
    if not enabled():
        return None
    from app.profile_colors import registry_payload
    registry = registry_payload()
    return {
        'processes': [{key: process[key] for key in ('id', 'name', 'allowedCutEnds')}
                      | {'customerNotes': PROCESS_NOTES[process['id']]} for process in registry['processes']],
        'colors': [{key: color.get(key) for key in ('id', 'name', 'hex', 'imageUrl', 'allowedProcesses', 'allowedCutEndsByProcess', 'maxLengthMmByProcess')}
                   for color in registry['colors']],
        'pendingColors': [{'id': c['id'], 'name': c['name']} for c in registry.get('legacyColors', [])],
        'retiredColors': [{'id': c['id'], 'name': c['name']} for c in registry.get('retiredColors', [])],
        'rules': [
            '实际可售组合以每种颜色的 allowedCutEndsByProcess 和 maxLengthMmByProcess 为准，不能仅看工艺技术能力。',
            '金色和苹果金是同一种颜色；不可替客户编造未确认颜色的工艺或长度。',
            TEXTURED_CUT_END_RULE,
            BLACK_CUT_END_RULE,
            PAINT_ALIAS_RULE,
            '工艺咨询不改已有清单。不要承诺所有颜色永久不褪色、绝对环保或只用原生铝。',
        ],
    }


def process_knowledge_text():
    catalog = color_process_catalog()
    if not catalog:
        return None
    from app.ai_product_surface import PRODUCT_RULES_TEXT
    return '\n'.join([*PROCESS_NOTES.values(), *_summary_lines(catalog, catalog['processes']), *catalog['rules'], PRODUCT_RULES_TEXT])


def _matches(text, colors):
    candidates = []
    for color in colors:
        names = color.get('name') or {}
        aliases = [color['id'], *names.values(), *ALIASES.get(color['id'], [])]
        aliases += [part for name in names.values() for part in re.split(r'[/／]', name)]
        for alias in set(aliases):
            if not alias or len(alias) == 1:
                continue
            for match in re.finditer(re.escape(alias), text, re.I):
                # Avoid `silver` inside `bright silver` and 本色 inside 截面本色.
                if color['id'] == 'natural' and text[max(0, match.start()-2):match.start()] in ('截面', '切口', '端面'):
                    continue
                candidates.append((match.start(), match.end(), color))
    ids = {color['id'] for start, end, color in candidates
           if not any(a <= start and b >= end and b-a > end-start for a, b, _ in candidates)}
    return [color for color in colors if color['id'] in ids]


def _processes(text):
    return [key for key, pattern in (
        ('anodized', r'阳极|氧化|anodiz'), ('water_based', r'喷漆|水性漆|高定漆|water.based'),
        ('textured', r'砂纹|textured')) if re.search(pattern, text, re.I)]


def is_surface_selection(message):
    """A process selection in an active BOM is not a request for the process menu."""
    return bool(_processes(message) and not re.search(
        r'[?？]|吗|么|是否|能否|可以|能不能|支持|哪些|什么|怎么|如何|区别|导电|绝缘|优点|好处|优缺点|耐磨|褪色|色差|多少|最长|多长|几米|限长|价格|单价|费用|每米|一米', message))


def normalize_process_id(value):
    return 'water_based' if value in ('喷漆', '喷砂喷漆', '水性漆', '喷砂高定水性漆') else value


def _choices(color, processes):
    for process in processes:
        process_id = process['id']
        if process_id not in color['allowedProcesses']:
            continue
        ends = [end for end in (color.get('allowedCutEndsByProcess') or {}).get(process_id, [])
                if end in process['allowedCutEnds']]
        maximum = (color.get('maxLengthMmByProcess') or {}).get(process_id)
        if not ends or not maximum:
            continue  # Missing registry facts must not become fabricated sale options.
        yield process, ends, maximum


def _summary_lines(catalog, processes):
    groups = {}
    for color in catalog['colors']:
        for process, ends, maximum in _choices(color, processes):
            key = (process['name']['cn'], tuple(ends), maximum)
            groups.setdefault(key, []).append(color['name']['cn'])
    return [f"{'、'.join(names)}：{process}，{'或'.join('截面本色' if end == 'natural' else '截面彩色' for end in ends)}，最长{maximum / 1000:g}米。"
            for (process, ends, maximum), names in groups.items()]


def normalize_surface_spec(spec, catalog=None):
    """Resolve current sellable selection; preserve explicit invalid data for correction."""
    catalog = catalog if catalog is not None else color_process_catalog()
    if not catalog:
        return spec, None
    result = dict(spec)
    color_id = result.get('color')
    all_colors = catalog['colors'] + catalog['pendingColors'] + catalog['retiredColors']
    if isinstance(color_id, str):
        for candidate in all_colors:
            if color_id in [candidate['id'], *candidate['name'].values(), *ALIASES.get(candidate['id'], [])]:
                color_id = candidate['id']
                break
    result['color'] = color_id
    color = next((c for c in catalog['colors'] if c['id'] == color_id), None)
    if not color:
        if any(c['id'] == color_id for c in catalog['retiredColors']):
            return result, '该颜色已停用，请选择当前可售颜色。'
        if any(c['id'] == color_id for c in catalog['pendingColors']):
            return result, '该颜色的工艺关系尚未确认，请选择已确认的可售颜色。'
        return result, None
    process_id = normalize_process_id(result.get('surfaceProcess'))
    if process_id is None:
        choices = color['allowedProcesses']
        process_id = 'anodized' if 'anodized' in choices else choices[0] if len(choices) == 1 else None
    process = next((p for p in catalog['processes'] if p['id'] == process_id), None)
    if not process or process_id not in color['allowedProcesses']:
        return result, f"{color['name']['cn']}不支持所选工艺，请从当前可售工艺中选择。"
    result.update(surfaceProcess=process_id, surfaceProcessName=process['name']['cn'],
                  colorNames=color['name'], colorHex=color.get('hex'), colorImageUrl=color.get('imageUrl'))
    choices = list(_choices(color, [process]))
    if not choices:
        return result, '该颜色与工艺尚无完整可售规则，请重新选择。'
    _, ends, maximum = choices[0]
    section, explicit_end = result.get('section'), result.get('surfaceCutEnd')
    if section is not None and explicit_end is not None and section != explicit_end:
        return result, '截面选项不一致，请确认要截面本色还是截面彩色。'
    end = explicit_end if explicit_end is not None else section
    if end is None and len(ends) == 1:
        end = ends[0]
    if end is not None:
        result.update(section=end, surfaceCutEnd=end)
        if end not in ends:
            if process_id == 'textured' and end == 'colored':
                return result, '喷涂砂纹只支持截面本色，不能做截面彩色。请确认保留喷涂砂纹并改为截面本色，还是选择支持截面彩色的工艺。'
            return result, f"{color['name']['cn']} · {process['name']['cn']}不销售该截面方式。"
    length = result.get('length')
    if type(length) is int and length > maximum:
        return result, f"{color['name']['cn']} · {process['name']['cn']}最长为{maximum}mm，请调整长度或工艺。"
    return result, None


def color_process_advice(message, membership='standard'):
    catalog = color_process_catalog()
    if not catalog:
        return None
    text = message.strip()
    if re.search(r'海洋板|木板|铝板|洞洞板|铝框门|柜门|画框|相框|设备树|来料|改成|改为|换成|下单|加入购物车|取消|删除|增加|总价|合计|总共|一共|我要.*(?:根|套)', text):
        return None
    colors = _matches(text, catalog['colors'])
    pending = _matches(text, catalog['pendingColors'])
    retired = _matches(text, catalog['retiredColors'])
    selected_processes = _processes(text)
    process_question = bool(re.search(r'表面.*(?:工艺|处理)|工艺|优缺点|耐磨|褪色|色差|附着|配件.*配合', text) or selected_processes)
    color_question = bool(re.search(r'颜色|色号|几种色|有哪些色|什么色|长度|多长|最长|截面|切口', text))
    price_question = bool(re.search(r'价格|多少钱|单价|每米|一米|per\s*m', text, re.I))
    if re.search(r'(?:\d+|[一二两三四五六七八九十百]+)\s*根', text) and not re.search(r'每米|一米|单价', text):
        return None
    if re.search(r'攻丝|打孔|钻孔|斜切|切割费|加工费', text) and not re.search(r'每米|一米|型材.*(?:价格|单价)', text):
        return None
    if not (process_question or color_question or ((colors or pending or retired) and price_question)):
        return None
    if price_question and not (colors or pending or retired or selected_processes):
        return None
    if not (process_question or colors or pending or retired) and not re.search(r'型材|铝材|颜色|色号|有哪些色', text):
        return None
    processes = [p for p in catalog['processes'] if not selected_processes or p['id'] in selected_processes]
    wanted_end = 'natural' if re.search(r'(?:截面|切口|端面)本色', text) else 'colored' if re.search(r'(?:截面|切口|端面)(?:彩色|同色|黑色)|(?:彩色|同色|黑色)(?:截面|切口|端面)', text) else None
    lengths = re.findall(r'(\d+(?:\.\d+)?)\s*(mm|毫米|米|m)(?![a-z])', text, re.I)
    requested_length = max((float(value) * (1 if unit.lower() in ('mm', '毫米') else 1000) for value, unit in lengths), default=0)
    lines = []
    if pending:
        lines += [f"{color['name']['cn']}的工艺对应关系尚未确认，目前不能给出可售工艺或长度。" for color in pending]
    if retired:
        lines += [f"{color['name']['cn']}已停用，当前不能选择此颜色下单。" for color in retired]
    show_colors = bool(colors or pending or retired) or bool(re.search(r'颜色|有哪些色|几种色|色号', text)) or (price_question and bool(selected_processes))
    if show_colors:
        selected_colors = colors or ([] if pending or retired else catalog['colors'])
        from app.ai_quote import CATALOG
        from app.profile_pricing import profile_price_per_meter
        # Longest exact variant matches take precedence over prefixes.
        models = [v for v in CATALOG['variants'] if re.search(r'(?<![A-Z0-9])'+re.escape(v['id'])+r'(?![A-Z0-9-])', text, re.I)]
        model = max(models, key=lambda v: len(v['id'])) if models else None
        for color in selected_colors:
            choices = list(_choices(color, processes))
            name = color['name']['cn']
            if not choices:
                lines.append(f'{name}当前没有该工艺的可售组合。')
                continue
            for process, ends, maximum in choices:
                end_label = '或'.join('截面本色' if end == 'natural' else '截面彩色' for end in ends)
                line = f"{name}：{process['name']['cn']}，{end_label}，最长{maximum / 1000:g}米。"
                if wanted_end and wanted_end not in ends:
                    line += '您指定的截面方式目前不销售。'
                if requested_length > maximum:
                    line += f'您提到的{requested_length / 1000:g}米超出此组合长度上限。'
                if price_question and model:
                    rates = []
                    for end in ends:
                        if wanted_end and end != wanted_end:
                            continue
                        finish = 'oxidized' if color['id'] == 'natural' else 'electrophoretic' if end == 'natural' else 'powder'
                        rates.append(f"{'截面本色' if end == 'natural' else '截面彩色'}{profile_price_per_meter(model['id'], finish, membership):g}元/米")
                    if rates:
                        line += f"{model['name']}：" + '，'.join(rates) + '（不含加工和运费）。'
                lines.append(line)
        if price_question and model:
            lines.append({'vip': 'VIP价。', 'vip_plus': 'VIP+价。'}.get(membership, '标准价。'))
        if colors and re.search(r'优点|好处|优缺点|耐磨|褪色|色差|附着|配件.*配合|区别', text):
            available = {p['id'] for color in colors for p, _, _ in _choices(color, processes)}
            lines.extend(PROCESS_NOTES[p['id']] for p in processes if p['id'] in available)
    elif process_question:
        lines.extend(PROCESS_NOTES[p['id']] for p in processes)
        lines.extend(_summary_lines(catalog, processes))
    if not lines:
        return None
    return {'id': 'color-process-catalog', 'version': 1, 'guidance': [], 'answer': '\n'.join(lines)}
