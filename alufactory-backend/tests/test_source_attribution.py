from app.source_attribution import build_source_statistics, summarize_order_source
from app.order_snapshot import fingerprint_order_json


class Item:
    def __init__(self, quantity, config):
        self.quantity = quantity
        self.config = config


class Order:
    def __init__(self, items):
        self.items = items


def test_plugin_source_survives_order_item_config_and_is_counted():
    plugin_source = {
        'schemaVersion': 1,
        'channel': 'sketchup_plugin',
        'producerId': 'mengkaile.sketchup.exporter',
        'producerVersion': '1.1.0',
        'documentId': 'export-001',
        'containedChannels': ['sketchup_plugin'],
        'verification': 'self_declared',
    }
    order = Order([
        Item(2, {'variantId': '3030', 'designSource': plugin_source}),
        Item(3, {'type': 'profile_accessory', 'designSource': plugin_source}),
    ])

    source = summarize_order_source(order)
    assert source['channel'] == 'sketchup_plugin'
    assert source['item_quantity'] == 5
    assert source['verification'] == 'self_declared'

    statistics = build_source_statistics([order, Order([Item(1, {})])])
    assert statistics['attributed_order_count'] == 1
    assert statistics['sketchup_plugin_order_count'] == 1
    assert statistics['server_verified_order_count'] == 0
    assert statistics['breakdown'] == [
        {
            'channel': 'legacy_unspecified',
            'label': '旧数据（来源未记录）',
            'order_count': 1,
            'item_quantity': 1,
        },
        {
            'channel': 'sketchup_plugin',
            'label': 'SketchUp 萌开了插件',
            'order_count': 1,
            'item_quantity': 5,
        },
    ]


def test_mixed_source_keeps_plugin_attribution():
    mixed_source = {
        'channel': 'mixed',
        'producerId': 'mengkaile.mixed-design',
        'documentId': 'mixed-001',
        'containedChannels': ['sketchup_plugin', 'manual_designer'],
        'verification': 'local',
    }
    statistics = build_source_statistics([
        Order([Item(4, {'designSource': mixed_source})]),
    ])
    assert statistics['sketchup_plugin_order_count'] == 1
    assert statistics['breakdown'][0]['channel'] == 'mixed'


def test_tagged_and_legacy_rows_are_reported_as_mixed():
    plugin_source = {
        'channel': 'sketchup_plugin',
        'producerId': 'mengkaile.sketchup.exporter',
        'documentId': 'export-002',
        'containedChannels': ['sketchup_plugin'],
        'verification': 'self_declared',
    }
    source = summarize_order_source(Order([
        Item(1, {'designSource': plugin_source}),
        Item(2, {}),
    ]))
    assert source['channel'] == 'mixed'
    assert source['contained_channels'] == ['sketchup_plugin', 'legacy_unspecified']


def test_provenance_is_preserved_but_ignored_by_duplicate_fingerprint():
    first = {
        'items': [{'product_id': '3030', 'config': {
            'length': 800,
            'designSource': {'channel': 'sketchup_plugin', 'documentId': 'export-a'},
        }}],
    }
    second = {
        'items': [{'product_id': '3030', 'config': {
            'length': 800,
            'designSource': {'channel': 'sketchup_plugin', 'documentId': 'export-b'},
        }}],
    }
    assert fingerprint_order_json(first) == fingerprint_order_json(second)
    assert first['items'][0]['config']['designSource']['documentId'] == 'export-a'


def test_cart_addition_metadata_does_not_split_duplicate_fingerprint():
    from copy import deepcopy
    first = {'items': [{'product_id': 'p2', 'quantity': 2, 'config': {
        'variantId': '2020', 'length': 800,
        'cartEntryId': 'first-addition', 'cartAddedAt': '2026-11-14T10:00:00.000Z',
    }}]}
    second = deepcopy(first)
    second['items'][0]['config'].update({
        'cartEntryId': 'second-addition', 'cartAddedAt': '2026-11-14T11:00:00.000Z',
    })
    assert fingerprint_order_json(first) == fingerprint_order_json(second)
    assert first['items'][0]['config']['cartEntryId'] == 'first-addition'
    assert second['items'][0]['config']['cartAddedAt'] == '2026-11-14T11:00:00.000Z'
    second['items'][0]['config']['length'] = 801
    assert fingerprint_order_json(first) != fingerprint_order_json(second)
    second['items'][0]['config']['length'] = 800
    second['items'][0]['quantity'] = 3
    assert fingerprint_order_json(first) != fingerprint_order_json(second)


def test_design_checkout_source_is_separate_from_document_provenance():
    from app.order_snapshot import build_order_json
    from app.source_attribution import designer_usage

    light = {'designerSnapshot': 'sample', 'designSource': {'channel': 'parametric_template', 'designerMode': 'light'}}
    pro = {'parametricSummary': {'lightPresetId': 'open-rack'}, 'designSource': {
        'channel': 'parametric_template', 'designerMode': 'pro', 'importedFromJson': False,
    }}
    imported = {'designSource': {
        'channel': 'manual_designer', 'designerMode': 'pro', 'importedFromJson': True,
    }}
    order = Order([Item(1, light), Item(2, pro), Item(3, pro), Item(4, imported), Item(5, {})])
    snapshot = build_order_json(order)
    assert snapshot['designer_usage'] == {
        'used_designer': True, 'modes': ['light', 'pro'], 'imported_from_json': True,
        'inferred': False, 'sources': ['designer_light', 'designer_pro', 'external_json'],
    }
    assert designer_usage([imported])['sources'] == ['external_json']
    assert designer_usage([pro])['sources'] == ['designer_pro']
    assert not designer_usage([{}, None])['used_designer']
    stats = build_source_statistics([order, Order([Item(1, imported)])])
    assert stats['designer_order_count'] == 2
    assert stats['inferred_order_count'] == 0
    assert {row['channel']: row['order_count'] for row in stats['breakdown']} == {
        'designer_light': 1, 'designer_pro': 1, 'external_json': 2,
    }
    assert {row['channel']: row['item_quantity'] for row in stats['breakdown']} == {
        'designer_light': 1, 'designer_pro': 5, 'external_json': 5,
    }
    old = {k: v for k, v in snapshot.items() if k != 'designer_usage'}
    assert fingerprint_order_json(snapshot) == fingerprint_order_json(old)


def test_historical_design_orders_use_only_available_evidence():
    from app.source_attribution import designer_usage
    light = {'parametricSummary': {'lightPresetId': 'trofast-cabinet'}, 'designerSnapshot': 'sample',
             'designSource': {'channel': 'parametric_template'}}
    manual = {'designerProjectId': 'id', 'designerSnapshot': 'sample', 'designSource': {
        'channel': 'manual_designer', 'importedAt': '2026-12-28T10:54:20Z',
    }}
    assert designer_usage([light])['modes'] == ['light']
    assert designer_usage([manual])['modes'] == ['pro']
    assert not designer_usage([manual])['imported_from_json']
    for origin in ('designer_json', 'system_order'):
        file = {'designSource': {'channel': origin, 'modelName': 'backup.JSON'}}
        assert designer_usage([file])['imported_from_json']
    for origin in ('parametric_template', 'designer_json', 'system_order'):
        assert designer_usage([{'designSource': {'channel': origin}}])['sources'] == ['designer_unknown']
    stats = build_source_statistics([Order([Item(1, light)]), Order([Item(2, manual)] * 12)])
    assert stats['designer_order_count'] == stats['inferred_order_count'] == 2
    assert {row['channel']: row['order_count'] for row in stats['breakdown']} == {'designer_light': 1, 'designer_pro': 1}
