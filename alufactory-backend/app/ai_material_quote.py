"""QuickQuote material tariffs exported from the frontend's shared catalog."""
import math

KINDS = {'cabinet_door':'铝框门','aluminum_plate':'铝板','pegboard':'洞洞板','marine_board':'海洋板','frame':'画框','accessory':'配件'}
ALIASES = {**{v:k for k,v in KINDS.items()}, '铝型材':'profile', '型材':'profile', '相框':'frame', '铝框门':'cabinet_door', 'aluminium_plate':'aluminum_plate'}

def product_kind(row):
    value = row.get('product') or row.get('product_type') or row.get('category') or 'profile'
    return ALIASES.get(value, value)

def is_marine_pegboard(row):
    return product_kind(row) == 'pegboard' and row.get('boardMaterial') == 'marine'

def is_iron_board(row):
    """1 mm galvanized steel pegboard/door — rated by weight, never free shipping."""
    return row.get('boardMaterial') == 'iron'

def metal_minimum_area(row, rules):
    return 0.3 if is_iron_board(row) and product_kind(row) == 'pegboard' else rules['MIN_BOARD_CHARGE_AREA_SQM']


def includes_shipping(row):
    return product_kind(row) in ('aluminum_plate','pegboard','frame','cabinet_door') \
        and not is_marine_pegboard(row) and not is_iron_board(row)

def describe(row):
    kind = product_kind(row)
    name = KINDS.get(kind, str(kind))
    if kind == 'pegboard' and is_iron_board(row): name = '镀锌洞洞板'
    if kind == 'marine_board' or is_marine_pegboard(row):
        if is_marine_pegboard(row):
            pattern = {'ikea': '宜家孔', 'square': '方孔', 'round': '圆孔'}.get(str(row.get('pegHolePattern') or 'round'), '孔型待确认')
            name = f'海洋板洞洞板（{pattern}）'
        mode = 'BBB整张板（按张计价）' if row.get('board_purchase_mode') == 'full_sheet' else 'BBB定制裁切（按平方米计价）'
        finish = '两面UV清漆+覆膜' if row.get('marine_spec') == 'marine_bbb_uv_film' else '素板' if row.get('marine_spec') == 'marine_bbb_plain' else '表面待确认'
        return f"{name} / {mode} / {finish} / {row.get('width') or '?'} × {row.get('height') or '?'} × {row.get('thickness') or '?'}mm × {row.get('quantity') or '?'}张"
    if kind == 'accessory': return f"{row.get('name') or name} × {row.get('quantity') or '?'}件"
    if kind == 'frame': return f"{name} / 内宽{row.get('inner_width') or '?'} × 内高{row.get('inner_height') or '?'}mm × {row.get('quantity') or '?'}个"
    return f"{name} / {row.get('width') or '?'} × {row.get('height') or '?'} × {row.get('thickness') or '?'}mm × {row.get('quantity') or '?'}张"

def quote_material(row, membership, catalog, rounded):
    row = dict(row)
    kind = product_kind(row)
    row['product'] = kind
    from app.ai_product_surface import normalize_material_surface_spec
    row, surface_error = normalize_material_surface_spec(row, catalog)
    if surface_error:
        return surface_error, None
    rules = catalog['quickQuote']
    questions = []
    def integer(field, label, low=1, high=10000):
        value = row.get(field)
        if type(value) is not int or not low <= value <= high:
            questions.append(f'请提供{label}（{low}–{high}）。')
            return None
        return value
    qty = integer('quantity', '数量')
    weight = 0
    shipping_known = includes_shipping(row) or kind == 'accessory'
    extra = {}
    if kind in ('aluminum_plate','pegboard','marine_board','cabinet_door'):
        marine_peg = is_marine_pegboard(row)
        marine = kind == 'marine_board' or marine_peg
        door = kind == 'cabinet_door'
        full_sheet = kind == 'marine_board' and row.get('board_purchase_mode') == 'full_sheet'
        if marine_peg and row.get('board_purchase_mode') not in (None, 'custom'):
            questions.append('海洋板洞洞板按定制裁切和打孔计费，请确认定制尺寸。')
        elif marine and row.get('board_purchase_mode') not in (None, 'custom', 'full_sheet'):
            questions.append('海洋板请选择定制裁切或BBB整张板。')
        if full_sheet:
            if row.get('color') not in (None, 'natural', 'wood_natural'):
                questions.append('BBB整张板为原色；彩色需求请改为定制裁切计价。')
            if (row.get('width') is not None and row.get('width') not in (2440,1220)) or (row.get('height') is not None and row.get('height') not in (2440,1220)) or (row.get('width') is not None and row.get('height') is not None and row['width'] == row['height']):
                questions.append('BBB整张板固定2440×1220mm；其他尺寸请改为定制裁切。')
            row.update(width=2440,height=1220,color='natural')
        elif kind == 'marine_board' and not row.get('width') and not row.get('height'):
            questions.append('海洋板需要定制裁切，还是2440×1220mm的BBB整张板？')
        if door: row['thickness'] = 1 if is_iron_board(row) else 2
        width = integer('width','宽度mm',1,rules['MAX_DOOR_WIDTH_MM'] if door else (2440 if marine else 3000))
        height = integer('height','高度mm',1,rules['MAX_DOOR_HEIGHT_MM'] if door else (2440 if marine else 3000))
        if marine and width and height and min(width, height) > 1220:
            questions.append('海洋板短边不能超过1220mm，长边不能超过2440mm，可横竖放置。')
        if not marine and not door and width and height and min(width, height) > 1500:
            questions.append('铝板和洞洞板短边不能超过1500mm，长边不能超过3000mm。')
        thickness = row.get('thickness')
        iron = is_iron_board(row)
        # Galvanized steel boards are only 1 mm. Default it when omitted.
        if iron and thickness is None:
            thickness = 1
            row['thickness'] = 1
        allowed = rules['MARINE_BOARD_THICKNESSES'] if marine else ([1] if iron else rules['ENABLED_METAL_BOARD_THICKNESSES'])
        if type(thickness) is not int or thickness not in allowed:
            questions.append('需要多厚？可选 ' + '/'.join(map(str,allowed)) + 'mm。')
        if marine:
            spec_id = row.get('marine_spec')
            if spec_id not in rules['MARINE_BOARD_SPEC_PRICE_PER_SQM']:
                questions.append('海洋板要 BBB素板，还是 BBB两面UV清漆+覆膜？')
            color = row.get('color')
            colors = {c['id'] for c in catalog['colors']} | {c['id'] for c in catalog.get('marineColors',[])}
            from app.ai_color_process import color_process_catalog
            live_colors = color_process_catalog()
            if live_colors:
                colors |= {c['id'] for c in live_colors['colors']}
            if color not in colors: questions.append('海洋板要原木本色，还是其他颜色？请告诉我颜色。')
            if not questions:
                rate = rules['MARINE_BOARD_SPEC_PRICE_PER_SQM'][spec_id][str(thickness)] + (rules['MARINE_BOARD_COLORED_SURCHARGE_PER_SQM'] if color not in ('natural','wood_natural') else 0)
                if marine_peg:
                    # Apply the same hole defaults and geometry limits as drawing confirmation at checkout.
                    from app.pegboard_drawings import expected_pegboard_spec
                    try:
                        holes = expected_pegboard_spec(row)
                    except ValueError as exc:
                        return str(exc), None
                    row.update(pegHolePattern=holes['pattern'], pegHolePitch=holes['pitch'], board_purchase_mode='custom')
                    if holes['pattern'] == 'round':
                        row['pegHoleDiameter'] = holes['diameter']
                    else:
                        row.pop('pegHoleDiameter', None)
                    rate += rules['MARINE_PEGBOARD_SURCHARGE_PER_SQM']
                weight = width*height/1e6*qty*rules['MARINE_BOARD_WEIGHT_PER_SQM'][str(thickness)]
                shipping_known = True
        else:
            # Galvanized steel (iron) has flat per-m² rates, not the metal
            # thickness ladder, and is rated by packed weight (1 mm = 11.7 kg/m²).
            if is_iron_board(row):
                if not questions: rate = rules['IRON_PEGBOARD_PRICE_PER_SQM'] if kind == 'pegboard' else rules['IRON_PLATE_PRICE_PER_SQM']
                if not questions:
                    weight = width*height/1e6*qty*rules['IRON_BOARD_WEIGHT_PER_SQM']
                    shipping_known = True
            else:
                key = ('VIP_PLUS_' if membership == 'vip_plus' else '') + ('PEGBOARD' if kind=='pegboard' else 'ALUMINUM_PLATE') + '_PRICE_PER_SQM'
                if not questions: rate = rules[key][str(thickness)]
        if not questions:
            area = width*height/1e6
            charged = max(rules['MIN_BOARD_CHARGE_AREA_SQM'],area) if marine or door else max(metal_minimum_area(row, rules), area*qty)/qty
            amount = rules['MARINE_BOARD_FULL_SHEET_PRICE'][spec_id][str(thickness)] if full_sheet else charged*rate
            # Ignore binary floating-point residue before the shared half-up currency rounding.
            unit = rounded(round(amount, 10) if marine else amount)
            if door:
                hinges = 2 if height <= 1500 else 3 if height <= 2000 else 4 if height <= 2500 else 5
                unit = rounded(unit + hinges * rules['DOOR_HINGE_UNIT_PRICE'])
                extra['hinge_count'] = hinges
            extra.update({'unit_rate':rate,'area_sqm':area,'charged_area_sqm':charged,'min_area_applied':area<charged})
    elif kind == 'frame':
        width = integer('inner_width','相框宽度mm（至少150mm/15cm）',150)
        height = integer('inner_height','相框高度mm（至少150mm/15cm）',150)
        if row.get('frame_type') not in ('wood','aluminum','alu_wood'):
            questions.append('画框要木框、铝框还是铝木框？')
        if not questions: unit = rounded((width+height)/10)  # QuickQuote frameCalculated formula.
    elif kind == 'accessory':
        choices = [a for a in catalog['accessories'] if a['key'] == row.get('accessory_key')]
        if not choices:
            questions.append('需要哪种配件、哪个系列（如2020/3030）？可以发名称、编号或图片。')
        else:
            item = choices[0]
            row['name'] = item['name']['cn']
            row['names'] = item['name']
            if not item.get('naturalOnly') and row.get('color') not in ('natural','colored') and not row.get('surfaceProcess'):
                questions.append('配件要本色还是彩色？')
            length = integer('length','轴的长度mm',1,3000) if item.get('lengthPriced') else None
            if not questions:
                tier = 'natural' if item.get('naturalOnly') or row.get('color') == 'natural' else 'colored'
                if not item.get('naturalOnly') and (membership == 'vip_plus' or qty >= catalog['accessoryBulkThreshold']): tier += 'Bulk'
                unit = item['price'][tier]
                if item.get('lengthPriced'): unit = math.floor(unit*length/1000*100+0.5)/100
    else:
        questions.append('需要哪一类商品：型材、铝板、洞洞板、海洋板、画框或配件？请告诉我品类及尺寸数量。')
    if questions: return '\n'.join(questions), None
    subtotal = rounded(unit*qty)
    return '', {'spec':row,'unit_price':unit,'subtotal':subtotal,'weight_kg':weight,'shipping_weight_known':shipping_known,'free_shipping':includes_shipping(row),**extra}
