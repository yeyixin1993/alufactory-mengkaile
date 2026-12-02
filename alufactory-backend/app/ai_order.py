"""Validated cart configurations for AI quotes; client prices are never trusted."""
import copy
from app.ai_quote import CATALOG, quote_profile
from app.ai_material_quote import product_kind
from app.ai_review import build_review

PRODUCT_IDS = {'profile':'p2','aluminum_plate':'p5','pegboard':'p1','marine_board':'p6','cabinet_door':'p3','frame':'p4','accessory':'accessory'}

def apply_configuration(original, config, quantity):
    if not isinstance(config, dict) or type(quantity) is not int or not 1 <= quantity <= 10000:
        raise ValueError('请检查配置及数量。')
    row = copy.deepcopy(original)
    kind = product_kind(row)
    if kind not in PRODUCT_IDS: raise ValueError('此项请先在对应商品模块确认配置。')
    row.update(product=kind, quantity=quantity)
    if kind == 'profile':
        holes,taps,miter=config.get('holes'),config.get('tapping'),config.get('miterCut')
        if not isinstance(holes,list) or len(holes)>100 or any(not isinstance(h,dict) for h in holes) or not isinstance(taps,dict) or any(not isinstance(taps.get(end),list) or len(taps[end])>20 or any(type(v) is not bool for v in taps[end]) for end in ('left','right')):
            raise ValueError('请检查型材孔位和攻丝配置。')
        if miter is not None and (not isinstance(miter,dict) or any(not isinstance(miter.get(e),dict) or type(miter[e].get('enabled')) is not bool for e in ('left','right'))): raise ValueError('斜切配置不正确。')
        row.update(model=config.get('variantId'),color=config.get('colorId'),length=config.get('length'),section='colored' if config.get('finish')=='powder' else 'natural',holes=holes,tapping_ports=taps,
            tapping={(False,False):'none',(True,False):'left',(False,True):'right',(True,True):'both'}[(any(taps['left']),any(taps['right']))],miter_cut=miter,
            miter45_count=sum(miter[e]['enabled'] for e in ('left','right')) if miter else 0,machining_confirmed=True,remark=str(config.get('remark') or '')[:1000])
        for field in ('surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'colorNames', 'colorHex', 'colorImageUrl'):
            row.pop(field, None)
            if field in config:
                row[field] = copy.deepcopy(config[field])
        if config.get('surfaceCutEnd') is not None:
            row['section'] = config['surfaceCutEnd']
        for field,kind_name in [('through_hole_count','through'),('countersunk_count','countersunk'),('threaded_hole_count','threaded')]: row[field]=sum(h.get('type')==kind_name for h in holes)
    elif kind == 'accessory':
        lines = [line for line in config.get('lines', []) if isinstance(line, dict) and not line.get('kitRole')]
        if len(lines) != 1:
            raise ValueError('AI 单项配件编辑须保持一个目录配件，请将多项作为独立清单行。')
        line = lines[0]
        row.update(accessory_key=line.get('catalogKey') or line.get('id'), color=config.get('colorId') if config.get('colorMode') == 'colored' else 'natural', quantity=line.get('quantity', quantity), length=config.get('shaftLengthMm'))
    elif kind == 'frame':
        row.update(frame_type=config.get('frameType'),inner_width=config.get('width', config.get('innerWidth')),inner_height=config.get('height', config.get('innerHeight')),dimension_basis='outer' if config.get('dimensionBasis') == 'outer' else 'inner',color=config.get('colorId'))
        from app.ai_color_process import enabled as surface_enabled
        if not surface_enabled() and row['color'] not in {c['id'] for c in CATALOG['colors']}: raise ValueError('请选择相框颜色。')
    else:
        row.update(width=config.get('width'),height=config.get('height'),thickness=config.get('thickness'),color=config.get('colorId'))
        if kind=='marine_board':
            row['marine_spec']=config.get('marineSpecId')
            row['board_purchase_mode']=config.get('boardPurchaseMode','custom')
            if row['color']=='wood_natural': row['color']='natural'
            choices={c['id'] for c in CATALOG['marineColors']}|{'natural'}
        else: choices={c['id'] for c in CATALOG['colors']}
        from app.ai_color_process import enabled as surface_enabled
        if not surface_enabled() and row['color'] not in choices: raise ValueError('请选择目录中的颜色。')
        if kind=='cabinet_door':
            if config.get('openingSide') not in ('left','right'): raise ValueError('请选择左开或右开。')
            row['opening_side']=config['openingSide']
            if row['thickness']!=2: raise ValueError('铝框门使用2mm门板。')
        min_w=101 if kind in ('pegboard','cabinet_door') else 1
        min_h=230 if kind=='cabinet_door' else 101 if kind=='pegboard' else 1
        if type(row['width']) is not int or type(row['height']) is not int or row['width']<min_w or row['height']<min_h: raise ValueError(f'请填写有效尺寸：宽至少{min_w}mm，高至少{min_h}mm。')
    if kind != 'profile':
        for field in ('surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'colorNames', 'colorHex', 'colorImageUrl'):
            row.pop(field, None)
            if config.get(field) is not None:
                row[field] = copy.deepcopy(config[field])
        if config.get('surfaceCutEnd') is not None:
            row['section'] = config['surfaceCutEnd']
    row.pop('unsupported',None)
    return row

def cart_configuration(row, membership):
    # Per-item validation is independent of unresolved questions on other rows.
    clean=copy.deepcopy(row)
    clean.pop('clarifications',None)
    reply,q=quote_profile(clean,membership)
    if not q or q.get('partial'): raise ValueError(reply)
    priced=q['items'][0];s=priced['spec'];kind=product_kind(s)
    if kind=='profile':
        review=build_review({**clean,'machining_confirmed':True,'accessories':'none'},q)
        if not review or review['blocking_questions']: raise ValueError('；'.join((review or {}).get('blocking_questions',[])) or '型材配置未完整。')
        r=review['items'][0]
        cfg={'variantId':s['model'],'colorId':s['color'],'length':s['length'],'finish':'oxidized' if s['color']=='natural' else 'powder' if s.get('section')=='colored' else 'electrophoretic','holes':r['holes'],'tapping':s.get('tapping_ports'),'miterCut':r['miter_cut'],'remark':s.get('remark',''),'unitPrice':priced['unit_price']}
    elif kind=='accessory':
        definition = next(a for a in CATALOG['accessories'] if a['key'] == s['accessory_key'])
        painted = bool(s.get('surfaceProcess')) and not definition.get('naturalOnly')
        line = {'id': definition['key'], 'catalogKey': definition['key'], 'code': definition['code'], 'name': definition['name']['cn'], 'series': definition['series'], 'quantity': s['quantity'], 'unitPrice': priced['unit_price'], 'subtotal': priced['subtotal'], 'isBulk': False}
        if painted:
            line.update({key: copy.deepcopy(s[key]) for key in ('surfaceProcess', 'surfaceProcessName', 'colorNames', 'colorHex', 'colorImageUrl') if s.get(key) is not None})
            line['colorId'] = s['color']
        cfg={'type':'profile_accessory','colorMode':'colored' if painted or s.get('color') == 'colored' else 'natural','colorId':s['color'],'lines':[line],'quantities':{definition['key']:s['quantity']},'totalQuantity':s['quantity'],'unitTotal':priced['subtotal'],'shaftLengthMm':s.get('length')}
    elif kind=='frame':
        cfg={'dimensionBasis':s.get('dimension_basis', 'inner'),'frameType':s['frame_type'],'innerWidth':s['inner_width'],'innerHeight':s['inner_height'],'width':s['inner_width'],'height':s['inner_height'],'colorId':s['color'],'unitPrice':priced['unit_price']}
    else:
        cfg={'width':s['width'],'height':s['height'],'thickness':s['thickness'],'colorId':'wood_natural' if kind=='marine_board' and s['color']=='natural' else s['color'],'unitPrice':priced['unit_price'],'areaSqm':priced['area_sqm'],'unitRate':priced.get('unit_rate'),'chargedArea':priced['charged_area_sqm'],'minAreaApplied':priced['min_area_applied']}
        colors=CATALOG['marineColors'] if kind=='marine_board' else CATALOG['colors']
        cfg['colorName']=next((c['name']['cn'] for c in colors if c['id']==cfg['colorId']),cfg['colorId'])
        if kind=='marine_board':
            cfg.update(boardPurchaseMode=s.get('board_purchase_mode','custom'),marineSpecId=s['marine_spec'],marineSpecName='BBB素板' if s['marine_spec']=='marine_bbb_plain' else 'BBB两面UV清漆+覆膜')
        if kind=='pegboard':cfg.update(pegHolePattern='ikea',pegHolePatternName='宜家孔（竖向长圆孔）')
        if kind=='cabinet_door':
            h=s['height'];n=priced['hinge_count']
            positions=[100+(h-200)*i/(n-1) for i in range(n)]
            side=s['opening_side']
            cfg.update(openingSide=side,panelThickness=2,frameThickness=18,handleLength=200,handlePosition='right_center' if side=='left' else 'left_center',hingeSide=side,hingePositions=positions,hingeCount=n,hingeUnitPrice=CATALOG['quickQuote']['DOOR_HINGE_UNIT_PRICE'],hingeFeePerPiece=n*CATALOG['quickQuote']['DOOR_HINGE_UNIT_PRICE'],hingeGaps=[round(positions[i+1]-positions[i],1) for i in range(n-1)],topHingeOffset=100,bottomHingeOffset=100)
    if kind == 'frame' and s.get('frame_type') == 'aluminum' and s.get('surfaceProcess'):
        cfg['finish'] = 'oxidized' if s['color'] == 'natural' else 'powder' if s.get('surfaceCutEnd') == 'colored' else 'electrophoretic'
    for field in ('surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'colorNames', 'colorHex', 'colorImageUrl'):
        if s.get(field) is not None:
            cfg[field] = copy.deepcopy(s[field])
    from app.profile_surface_validation import validate_surface_config
    from flask import has_app_context
    if has_app_context():
        validate_surface_config(cfg, product_id=PRODUCT_IDS[kind])
    return {'product_id':PRODUCT_IDS[kind],'quantity':s['quantity'],'totalPrice':priced['subtotal'],'config':cfg}
