from collections import defaultdict


KNOWN_SOURCE_CHANNELS = {
    'sketchup_plugin',
    'parametric_template',
    'maycad_scene',
    'step_assembly',
    'production_xlsx',
    'designer_json',
    'system_order',
    'manual_designer',
    'external_json',
    'mixed',
    'legacy_unspecified',
}

SOURCE_LABELS = {
    'sketchup_plugin': 'SketchUp 萌开了插件',
    'parametric_template': '参数化产品模板',
    'maycad_scene': 'MayCAD 场景',
    'step_assembly': 'STEP / STP',
    'production_xlsx': '生产 Excel',
    'designer_json': '设计器 JSON',
    'system_order': '系统订单 JSON',
    'manual_designer': '设计器手工创建',
    'external_json': '外部 JSON',
    'mixed': '多来源组合设计',
    'legacy_unspecified': '旧数据（来源未记录）',
}

DESIGNER_LABELS = {
    'designer_light': '设计器轻定制',
    'designer_pro': '设计器专业定制',
    'external_json': '外部直接导入 JSON',
    'designer_unknown': '设计器（模式未记录）',
}


def _design_evidence(config):
    if not isinstance(config, dict):
        return None
    source = config.get('designSource')
    source = source if isinstance(source, dict) else {}
    channel = source.get('channel')
    mode = source.get('designerMode')
    imported = source.get('importedFromJson') is True
    inferred = mode not in ('light', 'pro')
    if inferred:
        mode = None
        summary = config.get('parametricSummary')
        quote = config.get('finishedFurnitureQuote')
        params = quote.get('parameters') if isinstance(quote, dict) else None
        light_preset = any(isinstance(obj, dict) and obj.get('lightPresetId') for obj in (summary, params))
        description = str(source.get('sourceSummary') or '')
        # The old designer_json and system_order fallbacks were also used
        # for in-app reopen when an older document had no provenance.
        if channel == 'external_json' or (
            channel in ('designer_json', 'system_order')
            and str(source.get('modelName') or '').lower().endswith('.json')
        ):
            imported = True
        elif light_preset or description.startswith('参数化轻定制'):
            mode = 'light'
        elif channel == 'manual_designer' or description.startswith('参数化模板'):
            mode = 'pro'
        elif not (imported or config.get('designerSnapshot') or config.get('designerProjectId')
                  or channel in ('parametric_template', 'designer_json', 'system_order')):
            return None
    # File import takes precedence over the active tab for that project.
    category = 'external_json' if imported else 'designer_' + (mode or 'unknown')
    return category, mode, inferred


def designer_usage(configs):
    """Keep the checkout mode separate from a document's original producer.

    In particular a file may contain a template or a hand-made design. Merely
    reopening a saved project also sets importedAt, so it is not file evidence.
    """
    modes, categories = set(), set()
    inferred = False
    for config in configs:
        evidence = _design_evidence(config)
        if evidence:
            category, mode, legacy = evidence
            categories.add(category)
            if mode:
                modes.add(mode)
            inferred |= legacy
    return {
        'used_designer': bool(categories),
        'modes': sorted(modes),
        'imported_from_json': 'external_json' in categories,
        'inferred': inferred,
        'sources': [key for key in DESIGNER_LABELS if key in categories],
    }


def _clean_channel(value):
    channel = str(value or '').strip()
    return channel if channel in KNOWN_SOURCE_CHANNELS else None


def normalize_source_info(value):
    """Accept only the small, documented provenance surface from item config."""
    if not isinstance(value, dict):
        return None
    channel = _clean_channel(value.get('channel'))
    if not channel:
        return None
    contained = []
    raw_contained = value.get('containedChannels')
    if not isinstance(raw_contained, list):
        raw_contained = [channel]
    for raw_channel in raw_contained + [channel]:
        normalized = _clean_channel(raw_channel)
        if normalized and normalized != 'mixed' and normalized not in contained:
            contained.append(normalized)
    if not contained:
        contained = ['legacy_unspecified']
    verification = str(value.get('verification') or 'self_declared')
    if verification not in ('local', 'self_declared', 'legacy_inferred', 'server_verified'):
        verification = 'self_declared'
    return {
        'channel': channel,
        'label': SOURCE_LABELS[channel],
        'contained_channels': contained,
        'producer_id': str(value.get('producerId') or '')[:120],
        'producer_version': str(value.get('producerVersion') or '')[:40],
        'document_id': str(value.get('documentId') or '')[:120],
        'model_name': str(value.get('modelName') or '')[:180],
        'verification': verification,
    }


def _item_quantity(item):
    try:
        return max(0, int(getattr(item, 'quantity', 0) or 0))
    except (TypeError, ValueError):
        return 0


def summarize_order_source(order):
    sources = []
    total_quantity = 0
    for item in list(getattr(order, 'items', []) or []):
        total_quantity += _item_quantity(item)
        config = getattr(item, 'config', None)
        source = normalize_source_info(config.get('designSource') if isinstance(config, dict) else None)
        sources.append(source or {
            'channel': 'legacy_unspecified',
            'label': SOURCE_LABELS['legacy_unspecified'],
            'contained_channels': ['legacy_unspecified'],
            'producer_id': '',
            'producer_version': '',
            'document_id': '',
            'model_name': '',
            'verification': 'legacy_inferred',
        })

    if not sources:
        return {
            'channel': 'legacy_unspecified',
            'label': SOURCE_LABELS['legacy_unspecified'],
            'contained_channels': ['legacy_unspecified'],
            'item_quantity': total_quantity,
            'verification': 'legacy_inferred',
        }

    channels = []
    for source in sources:
        for channel in source['contained_channels']:
            if channel not in channels:
                channels.append(channel)
    primary_channels = {source['channel'] for source in sources}
    primary = next(iter(primary_channels)) if len(primary_channels) == 1 else 'mixed'
    if primary == 'mixed' and 'mixed' not in channels:
        # `mixed` is a summary classification; concrete origins remain in
        # contained_channels so plugin-attributed orders are still findable.
        pass
    verification = 'server_verified' if all(
        source['verification'] == 'server_verified' for source in sources
    ) else 'self_declared'
    return {
        'channel': primary,
        'label': SOURCE_LABELS[primary],
        'contained_channels': channels,
        'item_quantity': total_quantity,
        'verification': verification,
    }


def build_source_statistics(orders):
    breakdown = defaultdict(lambda: {'order_count': 0, 'item_quantity': 0})
    attributed_order_count = 0
    sketchup_plugin_order_count = 0
    server_verified_order_count = 0
    designer_order_count = 0
    inferred_order_count = 0

    for order in list(orders or []):
        source = summarize_order_source(order)
        # Multiple projects can share an order. Count each category once,
        # and only sum the quantities of the rows attributed to that category.
        quantities = defaultdict(int)
        inferred = False
        for item in getattr(order, 'items', None) or []:
            evidence = _design_evidence(getattr(item, 'config', None))
            if evidence:
                category, _, legacy = evidence
                inferred |= legacy
                quantities[category] += _item_quantity(item)
        if quantities:
            designer_order_count += 1
            inferred_order_count += int(inferred)
        else:
            quantities[source['channel']] = source['item_quantity']
        for channel, quantity in quantities.items():
            breakdown[channel]['order_count'] += 1
            breakdown[channel]['item_quantity'] += quantity
        if 'legacy_unspecified' not in quantities:
            attributed_order_count += 1
        if 'sketchup_plugin' in source['contained_channels']:
            sketchup_plugin_order_count += 1
        if source['verification'] == 'server_verified':
            server_verified_order_count += 1

    rows = [
        {
            'channel': channel,
            'label': DESIGNER_LABELS.get(channel) or SOURCE_LABELS[channel],
            'order_count': values['order_count'],
            'item_quantity': values['item_quantity'],
        }
        for channel, values in breakdown.items()
    ]
    rows.sort(key=lambda row: (-row['order_count'], row['channel']))
    return {
        'designer_order_count': designer_order_count,
        'inferred_order_count': inferred_order_count,
        'attributed_order_count': attributed_order_count,
        'sketchup_plugin_order_count': sketchup_plugin_order_count,
        'server_verified_order_count': server_verified_order_count,
        'breakdown': rows,
    }
