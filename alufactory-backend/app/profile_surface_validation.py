"""Product-aware validation of explicit experimental manufacturing selections."""
from flask import current_app
import json
import math
from pathlib import Path

PRODUCT_KINDS = {'p1': 'pegboard', 'p2': 'profile', 'p3': 'cabinet_door', 'p4': 'frame',
                 'p5': 'aluminum_plate', 'p6': 'marine_board', 'accessory': 'accessory',
                 'p7': 'calligraphy_cabinet', 'p8': 'wardrobe', 'p9': 'display_rack_3_0'}
PROCESS_KINDS = {'profile': ('anodized', 'water_based', 'textured'),
                 'aluminum_frame': ('anodized', 'water_based', 'textured'),
                 'aluminum_plate': ('anodized', 'water_based'), 'pegboard': ('anodized', 'water_based'),
                 'marine_board': ('water_based',), 'wood_frame': ('water_based',), 'accessory': ('anodized', 'water_based'),
                 'veneered_frame': ()}
_CATALOG = json.loads(Path(__file__).with_name('ai_catalog.json').read_text())
ACCESSORIES = _CATALOG['accessories']
MARINE_BOARD_THICKNESSES = tuple(_CATALOG['boardRules']['marineBoard']['selectableThicknessesMm'])
_DESIGNER_SHELF_SUPPORTS = ('diy-shelf-support', 'diy-12mm-board-shelf-support', 'diy-18mm-board-shelf-support')
# Length-agnostic No.10 rows in data/designerScrewAccessoryCatalog.ts are
# designer-only and deliberately absent from the public/AI accessory catalog.
_DESIGNER_SCREW_FAMILIES = {
    f'10_{series}_{thread.lower()}_{suffix}::{series}': (series, thread, head)
    for series, thread in [('1515', 'M4'), ('2020', 'M6'), ('3030', 'M8'), ('4040', 'M8')]
    for head, suffix in [('socket_cylinder', 'cap'), ('button_socket', 'btn'), ('flat_socket', 'cs')]
}


def has_surface_selection(config):
    if not isinstance(config, dict):
        return False
    if 'surfaceProcess' in config or 'surfaceCutEnd' in config:
        return True
    for field in ('productionItems', 'lines'):
        values = config.get(field)
        if isinstance(values, list) and any(has_surface_selection(item.get('config') if field == 'productionItems' else item)
                                          for item in values if isinstance(item, dict)):
            return True
    return False


def product_surface_kind(product_id, config, product_type=None):
    kind = PRODUCT_KINDS.get(product_id) if isinstance(product_id, str) else None
    if not kind:
        raise ValueError('商品编号未对应已确认的工艺规则。')
    if product_type and str(product_type).lower() != kind:
        raise ValueError('商品编号与商品类别不一致，请重新选择商品。')
    if kind != 'profile' and any(key in config for key in ('variantId', 'tapping', 'holes', 'aPillarMilling')):
        raise ValueError('型材加工配置不能作为其他商品提交。')
    if kind != 'accessory' and config.get('type') == 'profile_accessory':
        raise ValueError('配件配置与商品编号不一致。')
    # Keep the P1 product identity and use the substrate for finish and size limits.
    if kind == 'pegboard' and config.get('boardMaterial') == 'marine':
        return 'marine_board'
    if kind == 'frame':
        kind = {'wood': 'wood_frame', 'aluminum': 'aluminum_frame', 'alu_wood': 'veneered_frame'}.get(config.get('frameType'))
        if not kind:
            raise ValueError('请选择木框、铝框或铝木框。')
    if kind == 'cabinet_door':
        kind = 'pegboard' if config.get('doorPanelType') == 'pegboard' else 'aluminum_plate'
    return kind


def _number(value):
    return type(value) in (int, float) and not (isinstance(value, float) and not math.isfinite(value)) and value > 0


def is_pegboard_door(config, product_type):
    return (config.get('doorMaterial') == 'pegboard' or config.get('doorPanelType') == 'pegboard'
            or (str(product_type).lower() == 'pegboard' and bool(config.get('cabinetDoor'))))


def pegboard_door_thickness(config):
    # Finished door depth is not the gauge of the face in the order drawing.
    for key in ('panelThickness', 'materialThicknessMm'):
        if config.get(key) is not None:
            return config[key]
    return 1 if config.get('boardMaterial') == 'iron' else 2


def _validated_dimensions(config, kind):
    width, height = config.get('width'), config.get('height')
    if kind.endswith('_frame') and config.get('dimensionBasis') != 'outer':
        width, height = config.get('innerWidth', width), config.get('innerHeight', height)
    if not _number(width) or not _number(height):
        raise ValueError('请提供大于 0 的有效宽度和高度。')
    if kind in ('aluminum_plate', 'pegboard') and (max(width, height) > 3000 or min(width, height) > 1500):
        raise ValueError('板材长边不能超过3000mm，短边不能超过1500mm。')
    if kind == 'marine_board' and (max(width, height) > 2440 or min(width, height) > 1220):
        raise ValueError('海洋板长边不能超过2440mm，短边不能超过1220mm。')
    return width, height


def _accessory_row(line, config):
    key = line.get('catalogKey') or line.get('accessoryKey') or line.get('id')
    family = next((_DESIGNER_SCREW_FAMILIES[ref] for ref in (key, line.get('id'))
                   if isinstance(ref, str) and ref in _DESIGNER_SCREW_FAMILIES), None)
    if family:
        series, thread, head = family
        if (line.get('code') != 10 or line.get('series') != series or line.get('id') != key
                or config.get('profileSize') != series or config.get('screwHead') != head
                or config.get('screwThreadSize') != thread or not _number(config.get('screwLengthMm'))):
            raise ValueError('设计器螺丝编号与系列、头型、螺纹或长度不匹配。')
        return {'key': key, 'code': 10, 'series': series, 'naturalOnly': False}
    row = next((a for a in ACCESSORIES if a['key'] == key), None)
    if row is None:
        # Designer rows may use an instance ID; the catalog defId/imageKey is stable.
        definition = line.get('imageKey')
        matches = [a for a in ACCESSORIES if a.get('defId') == definition and a.get('code') == line.get('code') and str(a.get('series')) == str(line.get('series'))]
        if matches and len({bool(a.get('naturalOnly')) for a in matches}) == 1:
            row = matches[0]
    if row is None and (key == 'diy-profile-end-cap' or key in _DESIGNER_SHELF_SUPPORTS) and line.get('code') == 0:
        row = {'key': key, 'code': 0, 'series': line.get('series'), 'naturalOnly': False}
    if row is not None and line.get('code') is not None and line['code'] != row.get('code'):
        raise ValueError('配件编号与目录标识不一致。')
    return row


def accessory_processes(row):
    code, series = row.get('code'), str(row.get('series', ''))
    if code == 0 and row.get('key') in _DESIGNER_SHELF_SUPPORTS:
        return ('anodized', 'water_based')
    return ('anodized', 'water_based') if code in (2, 3, 7) or (code == 9 and series == '1515') else ('water_based',)


def _validate_accessory_lines(config, color_limit, colors_registry=None):
    lines = config.get('lines')
    if not isinstance(lines, list) or not lines:
        raise ValueError('彩色配件须包含可核对的配件明细。')
    painted = 0
    for line in lines:
        if not isinstance(line, dict):
            raise ValueError('配件明细格式错误。')
        row = _accessory_row(line, config)
        kit_role = line.get('kitRole')
        locked_unpainted = bool((row and (row.get('naturalOnly') or row.get('unpaintedOnly'))) or kit_role in ('nut', 'self_tap'))
        if locked_unpainted and (line.get('colorId') not in (None, 'natural', 'wood_natural') or line.get('colorMode') == 'colored' or has_surface_selection(line)):
            raise ValueError('仅供应原色或隐藏304本色的配件（如T型螺母、自攻螺丝）不能标记彩色。')
        if not has_surface_selection(line):
            if row and not locked_unpainted and not kit_role and config.get('colorMode') == 'colored':
                raise ValueError('彩色配件明细须逐项记录工艺，不能仅记录整组工艺。')
            continue  # Unmarked installation hardware remains unpainted.
        if row is None or locked_unpainted:
            raise ValueError('该配件未确认可上色或仅供应原色，不能标记涂装工艺。')
        if 'surfaceCutEnd' in line:
            raise ValueError('该组配件不全部支持所选工艺，请改用水性漆或拆分选择；配件不使用型材截面选项。')
        if kit_role == 'screw':
            # Exterior kit screws are steel and always use water_based paint; they may match an anodized parent or use a manual color override.
            line_process = line.get('surfaceProcess')
            line_color = line.get('colorId', config.get('colorId'))
            line_rules = next((c for c in (colors_registry or ()) if c['id'] == line_color), None)
            if line_process != 'water_based' or not line_rules or 'water_based' not in line_rules.get('allowedProcesses', ()):
                raise ValueError('配套螺丝涂装仅支持目录开放的水性漆颜色。')
            painted += 1
            continue
        if line.get('surfaceProcess') != config.get('surfaceProcess') or line.get('surfaceProcess') not in accessory_processes(row):
            raise ValueError('该组配件不全部支持所选工艺，请改用水性漆或拆分选择；配件不使用型材截面选项。')
        if line['surfaceProcess'] == 'anodized':
            for key in ('length', 'width', 'height', 'accessoryLengthMm', 'accessoryWidthMm', 'accessoryHeightMm'):
                value = line.get(key, config.get(key))
                if value is not None and (not _number(value) or not color_limit or value > color_limit):
                    raise ValueError('该配件尺寸超出所选颜色阳极氧化长度上限。')
        if line.get('colorId', config.get('colorId')) != config.get('colorId'):
            raise ValueError('配件明细颜色与当前涂装颜色不一致。')
        painted += 1
    if not painted:
        raise ValueError('彩色配件组中至少一项可上色配件须明确所选涂装工艺。')


def validate_surface_config(config, depth=0, *, product_id='p2', product_type=None):
    if not isinstance(config, dict):
        return
    if depth > 12:
        raise ValueError('工艺配置嵌套过深，请重新选择制造配置。')
    direct = 'surfaceProcess' in config or 'surfaceCutEnd' in config
    line_selection = any(has_surface_selection(line) for line in config.get('lines', []) if isinstance(line, dict)) if isinstance(config.get('lines'), list) else False
    if product_id in ('p1', 'p5') and config.get('boardMaterial') != 'marine':
        thickness = config.get('thickness')
        if product_id == 'p1' and is_pegboard_door(config, product_type):
            thickness = pegboard_door_thickness(config)
        if config.get('boardMaterial') == 'aluminum' and thickness not in (None, 2, 5):
            raise ValueError('铝板和铝制洞洞板仅提供 2 mm 和 5 mm。')
        if not (direct or line_selection) and 'width' in config and 'height' in config:
            _validated_dimensions(config, PRODUCT_KINDS[product_id])
    if product_id == 'p1' and config.get('boardMaterial') == 'marine':
        if config.get('thickness') not in MARINE_BOARD_THICKNESSES:
            raise ValueError('海洋板洞洞板厚度可选 ' + '/'.join(map(str, MARINE_BOARD_THICKNESSES)) + ' mm。')
        # Natural wood has no coating marker but still uses the marine stock envelope.
        if not (direct or line_selection):
            _validated_dimensions(config, product_surface_kind(product_id, config, product_type))
    if product_id == 'p6' and not (direct or line_selection) and 'width' in config and 'height' in config:
        _validated_dimensions(config, 'marine_board')
    if direct or line_selection:
        if not current_app.config.get('PROFILE_COLOR_PROCESSES_ENABLED'):
            raise ValueError('颜色工艺实验尚未启用，暂不能提交带新工艺的制造配置。')
        kind = product_surface_kind(product_id, config, product_type)
        from app.profile_colors import registry_payload, PROCESSES
        all_colors = registry_payload()['colors']
        if kind == 'accessory' and not direct and line_selection and config.get('colorMode') != 'colored':
            # Natural accessory parent with manually painted contrast kit screws.
            _validate_accessory_lines(config, None, all_colors)
        else:
            process_id = config.get('surfaceProcess')
            process = next((p for p in PROCESSES if p['id'] == process_id), None)
            if not process or process_id not in PROCESS_KINDS.get(kind, ()):
                raise ValueError('该商品不支持所选表面工艺。')
            color_id = config.get('colorId')
            if kind in ('marine_board', 'wood_frame') and color_id in ('natural', 'wood_natural'):
                raise ValueError('原木本色不增加涂装工艺，请清除表面工艺选择。')
            if kind == 'accessory' and config.get('colorMode') != 'colored':
                raise ValueError('原色配件不增加涂装工艺。')
            rules = next((c for c in all_colors if c['id'] == color_id), None)
            if not rules or process_id not in rules['allowedProcesses']:
                raise ValueError('该颜色不支持所选工艺，请重新选择。')
            if config.get('boardMaterial') == 'iron' and process_id != 'water_based':
                raise ValueError('铁板仅支持水性漆。')
            limit = rules['maxLengthMmByProcess'].get(process_id)
            anodized_finish = config.get('anodizedFinish')
            if anodized_finish is not None:
                if process_id != 'anodized':
                    raise ValueError('仅喷砂阳极氧化工艺支持哑光／亮光表面效果。')
                allowed_finishes = rules.get('anodizedFinishes') or ['matte']
                if anodized_finish not in allowed_finishes:
                    raise ValueError('该颜色不支持所选的哑光／亮光表面效果。')
            if kind in ('profile', 'aluminum_frame'):
                finish = config.get('finish')
                cut_end = config.get('surfaceCutEnd', 'colored' if finish == 'powder' else 'natural')
                if cut_end not in ('natural', 'colored'):
                    raise ValueError('截面处理须为本色或彩色。')
                if kind == 'profile':
                    expected_finish = 'oxidized' if color_id == 'natural' else 'powder' if cut_end == 'colored' else 'electrophoretic'
                    if finish != expected_finish:
                        raise ValueError('型材颜色、截面选项与计价档不一致。')
                    if color_id != 'natural' and config.get('aPillarMilling') and cut_end != 'colored':
                        raise ValueError('彩色 A 柱铣槽型材必须使用截面彩色。')
                if cut_end not in process['allowedCutEnds'] or cut_end not in rules['allowedCutEndsByProcess'].get(process_id, []):
                    raise ValueError('所选颜色与工艺不支持该截面处理，请重新选择。')
            elif 'surfaceCutEnd' in config:
                raise ValueError('该商品不使用型材截面选项。')
            if kind == 'profile':
                length = config.get('length')
                if not _number(length) or length <= 20:
                    raise ValueError('型材长度须大于 20 毫米。')
                if not limit or length > limit:
                    raise ValueError(f"{rules['name']['cn']} · {process['name']['cn']}最长为 {limit or process['maxLengthMm']} 毫米。")
            elif kind == 'accessory':
                _validate_accessory_lines(config, limit, all_colors)
            else:
                width, height = _validated_dimensions(config, kind)
                if (kind == 'aluminum_frame' or (kind in ('aluminum_plate', 'pegboard') and process_id == 'anodized')) and (not limit or width > limit or height > limit):
                    raise ValueError(f"{rules['name']['cn']} · {process['name']['cn']}宽度和高度均不能超过{limit or 0}mm。")
    for item in config.get('productionItems', []) if isinstance(config.get('productionItems'), list) else []:
        if isinstance(item, dict):
            validate_surface_item(item, depth + 1)


def validate_surface_item(item, depth=0):
    product = item.get('product') if isinstance(item.get('product'), dict) else {}
    product_id = item.get('product_id', product.get('id'))
    product_type = item.get('product_type', product.get('type'))
    if item.get('product_id') and product.get('id') and item['product_id'] != product['id'] and has_surface_selection(item.get('config')):
        raise ValueError('商品编号不一致。')
    validate_surface_config(item.get('config'), depth, product_id=product_id, product_type=product_type)


def validate_surface_items(items):
    if not isinstance(items, list):
        if not current_app.config.get('PROFILE_COLOR_PROCESSES_ENABLED'):
            return
        raise ValueError('items must be an array')
    for item in items:
        if not isinstance(item, dict):
            if not current_app.config.get('PROFILE_COLOR_PROCESSES_ENABLED'):
                continue
            raise ValueError('Invalid order item')
        validate_surface_item(item)
