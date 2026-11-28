from copy import deepcopy
from datetime import date, datetime, timedelta
from unittest.mock import patch

import unittest

from app import create_app
from app.models.user import User, db
from app.profile_price_source import parse_daily_quote, SOURCE_URL
from app.profile_pricing import (DEFAULTS, MATERIAL, ProfilePricing, merge_daily_observations,
    pricing_snapshot, profile_price_per_meter, refresh_market, round_benchmark,
    update_settings, validate_market_quotes)


def headers(client, admin=True):
    user = User(username='pricing-admin' if admin else 'pricing-user',
                phone='13800000001' if admin else '13800000002', is_admin=admin)
    user.set_password('test-password')
    db.session.add(user)
    db.session.commit()
    token = client.post('/api/auth/login', json={'phone': user.phone, 'password': 'test-password'}).get_json()['access_token']
    return {'Authorization': f'Bearer {token}'}


def quote(day, price):
    return {'date': day, 'average': price}


def fixture_quotes():
    # Five actual publication dates, weekend excluded. Anchored near test time.
    day = date.today()
    result = []
    while len(result) < 5:
        if day.weekday() < 5:
            result.append(quote(day.isoformat(), [22960, 22700, 22320, 22630, 22590][len(result)]))
        day -= timedelta(days=1)
    return result


class ProfilePricingTest(unittest.TestCase):
    def test_excel_formula_and_boundary_rounding(self):
        assert [round_benchmark(n) for n in (22960, 23000, 23460, 23500, 23501)] == [23000, 23000, 23500, 23500, 24000]
        assert [profile_price_per_meter('2020', f, 'vip_plus') for f in ('oxidized', 'electrophoretic', 'powder')] == [11.5, 13.3, 14.7]
        assert [profile_price_per_meter('2020', f, 'vip') for f in ('oxidized', 'electrophoretic', 'powder')] == [12.4, 13.8, 17.4]
        assert [profile_price_per_meter('2020', f, 'standard') for f in ('oxidized', 'electrophoretic', 'powder')] == [13.3, 14.7, 19.7]
        assert profile_price_per_meter('2020-N2-OPP', 'oxidized') == profile_price_per_meter('2020-N2', 'oxidized')
        assert MATERIAL['weights']['2020'] == .431  # Not 0.6kg/m packaged shipping weight.
        settings = deepcopy(DEFAULTS)
        settings.update(effectivePrice=23501, lossRate=0)
        settings['constants']['standard']['oxidized'] = 0
        assert profile_price_per_meter('2020', 'oxidized', settings=settings) == 10.4


    def test_daily_parser_matches_named_market_unit_date_and_midpoint(self):
        table = '''<table><tr><th>品种名称</th><th>最低价</th><th>最高价</th><th>成交单位</th><th>今日均价</th><th>日期</th></tr>
          <tr><td>其他 铝A00</td><td>999</td><td>999</td><td>元/吨</td><td>999</td><td>2026-11-27</td></tr>
          <tr><td>长江 铝A00</td><td>22,940</td><td>22,980</td><td>元/吨</td><td><b>22,960</b></td><td>2026-11-27</td></tr></table>'''
        assert parse_daily_quote(table) == quote('2026-11-27', 22960)
        for invalid in (table.replace('元/吨', '元/kg'), table.replace('22,960', '22,965'), '<html>login</html>'):
            with self.assertRaises(ValueError):
                parse_daily_quote(invalid)


    def test_five_days_are_unique_and_gaps_not_silently_filled(self):
        values = fixture_quotes()
        assert len(validate_market_quotes(values + [values[0]])) == 5
        for invalid in (values[:4], values + [quote(values[0]['date'], 23000)], [quote('2099-01-01', 22000)]):
            with self.assertRaises(ValueError):
                validate_market_quotes(invalid)
        assert merge_daily_observations([quote('2026-11-20', 22000)], [quote('2026-11-23', 23000)]) == [quote('2026-11-23', 23000), quote('2026-11-20', 22000)]
        assert merge_daily_observations([quote('2026-11-20', 22000)], [quote('2026-11-24', 23000)]) == [quote('2026-11-24', 23000)]


    def test_public_admin_auth_validation_and_persistence(self):
        app = create_app('testing')
        with app.app_context():
            client = app.test_client()
            admin = headers(client)
            customer = headers(client, False)
            assert client.get('/api/profiles/pricing').get_json()['pricing']['roundedPrice'] == 23000
            assert client.put('/api/admin/profile-pricing', json={'mode': 'manual'}).status_code == 401
            assert client.put('/api/admin/profile-pricing', headers=customer, json={'mode': 'manual'}).status_code == 403
            for invalid in ({'manualPrice': ''}, {'manualPrice': True}, {'manualPrice': 'NaN'}, {'manualPrice': -1},
                            {'lossRate': 2}, {'constants': {}}, {'mode': 'bad'}, {'marketAverage': 1}):
                assert client.put('/api/admin/profile-pricing', headers=admin, json=invalid).status_code == 400
            changed = client.put('/api/admin/profile-pricing', headers=admin,
                                 json={'mode': 'manual', 'manualPrice': 23501, 'lossRate': 0}).get_json()['pricing']
            assert changed['roundedPrice'] == 24000
            db.session.remove()
            saved = client.get('/api/admin/profile-pricing', headers=admin).get_json()['pricing']
            assert saved['mode'] == 'manual' and saved['manualPrice'] == 23501 and saved['lossRate'] == 0


    def test_collection_auto_manual_failure_and_same_day_updates(self):
        app = create_app('testing')
        with app.app_context():
            values = fixture_quotes()
            with patch('app.profile_price_source.fetch_market_quotes', return_value=([values[-1]], SOURCE_URL)):
                first, success = refresh_market(force=True)
            assert success and first['collectionCount'] == 1 and first['marketAverage'] is None
            assert first['effectiveSource'] == 'fallback' and first['effectivePrice'] == 22960
            for observation in reversed(values[:-1]):
                with patch('app.profile_price_source.fetch_market_quotes', return_value=([observation], SOURCE_URL)):
                    latest, success = refresh_market(force=True)
            assert success and latest['collectionCount'] == 5
            assert latest['marketAverage'] == 22640 and latest['effectivePrice'] == 22640
            assert latest['marketAsOf'] == values[0]['date']
            update_settings({'mode': 'manual', 'manualPrice': 23501})
            with patch('app.profile_price_source.fetch_market_quotes', return_value=([values[0]], SOURCE_URL)):
                manual, success = refresh_market(force=True)
            assert success and manual['effectivePrice'] == 23501 and manual['collectionCount'] == 5
            update_settings({'mode': 'auto'})
            with patch('app.profile_price_source.fetch_market_quotes', side_effect=TimeoutError('network')):
                failed, success = refresh_market(force=True)
            assert not success and failed['effectivePrice'] == 22640 and failed['lastError']
            assert failed['marketQuotes'] == latest['marketQuotes']
            with patch('app.profile_price_source.fetch_market_quotes', return_value=([quote('2000-01-01', 22000)], SOURCE_URL)):
                old, success = refresh_market(force=True)
            assert not success and old['effectivePrice'] == 22640


    def test_public_refresh_is_throttled_and_manual_does_not_fetch(self):
        app = create_app('testing')
        with app.app_context():
            update_settings({'mode': 'manual'})
            app.config['TESTING'] = False
            with patch('app.profile_price_source.fetch_market_quotes') as fetch:
                refresh_market()
                fetch.assert_not_called()
            update_settings({'mode': 'auto'})
            with patch('app.profile_price_source.fetch_market_quotes', return_value=([fixture_quotes()[0]], SOURCE_URL)) as fetch:
                refresh_market()
                refresh_market()
                assert fetch.call_count == 1


    def test_ai_quote_and_unit_answer_read_current_controls(self):
        from app.ai_quote import quote_single
        from app.ai_advice import catalog_price_advice
        app = create_app('testing')
        with app.app_context():
            constants = deepcopy(DEFAULTS['constants'])
            constants['vip_plus']['oxidized'] = 12000
            update_settings({'mode': 'manual', 'manualPrice': 23501, 'lossRate': 0, 'constants': constants})
            expected = 15.6  # ceil(36000 / 1000 * .431, .1)
            assert profile_price_per_meter('2020', 'oxidized', 'vip_plus') == expected
            assert f'{expected:g}元/米' in catalog_price_advice('2020多少钱一米', 'vip_plus')['answer']
            _, result = quote_single({'model': '2020', 'color': 'natural', 'section': 'natural', 'length': 1000,
                                      'quantity': 2, 'tapping': 'none'}, 'vip_plus')
            assert result['unit_price'] == expected and result['subtotal'] == 31.2

if __name__ == '__main__':
    unittest.main()
