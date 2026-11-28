"""Persisted aluminum benchmark and member/finish material tariffs.

Shipping weights stay in the shipping catalog. Only confirmed workbook kg/m
weights participate in this formula; unmatched models retain their old tariff.
"""
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_CEILING
import json
from pathlib import Path

from flask import current_app, has_app_context
from sqlalchemy.exc import IntegrityError

from app.models.user import db, normalize_membership_level
from app.profile_price_source import SOURCE_URL

CATALOG = json.loads(Path(__file__).with_name('ai_catalog.json').read_text())
MATERIAL = CATALOG.get('profileMaterialPricing')
if MATERIAL is None:
    # Source checkout fallback; packaged production catalogs include this object.
    MATERIAL = json.loads((Path(__file__).resolve().parents[2] / 'data' / 'profileMaterialPricing.json').read_text())
DEFAULTS = MATERIAL['defaults']
FINISHES = ('oxidized', 'electrophoretic', 'powder')
TIERS = ('standard', 'vip', 'vip_plus')


class ProfilePricing(db.Model):
    __tablename__ = 'profile_pricing'
    id = db.Column(db.Integer, primary_key=True)
    mode = db.Column(db.String(10), nullable=False, default='auto')
    manual_price = db.Column(db.Float, nullable=False, default=22960)
    loss_rate = db.Column(db.Float, nullable=False, default=0.06)
    constants = db.Column(db.JSON, nullable=False)
    market_average = db.Column(db.Float)
    market_quotes = db.Column(db.JSON)
    observation_quotes = db.Column(db.JSON)
    market_as_of = db.Column(db.String(10))
    source_url = db.Column(db.String(500))
    last_attempt_at = db.Column(db.DateTime)
    last_success_at = db.Column(db.DateTime)
    last_error = db.Column(db.String(500))
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)


def _decimal(value, name, minimum=0, maximum=None):
    if isinstance(value, bool) or value is None or isinstance(value, str) and not value.strip():
        raise ValueError(f'{name}必须是有效数字。')
    try:
        result = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError(f'{name}必须是有效数字。') from None
    if not result.is_finite() or result < minimum or maximum is not None and result > maximum:
        raise ValueError(f'{name}超出有效范围。')
    return result


def round_benchmark(price):
    return float((_decimal(price, '铝价', 1) / 500).to_integral_value(rounding=ROUND_CEILING) * 500)


def _iso(moment):
    return moment.isoformat(timespec='seconds') + 'Z' if moment else None


def get_settings_row(create=False):
    row = db.session.get(ProfilePricing, 1)
    if row is None and create:
        row = ProfilePricing(id=1, mode=DEFAULTS['mode'], manual_price=DEFAULTS['manualPrice'],
                             loss_rate=DEFAULTS['lossRate'], constants=deepcopy(DEFAULTS['constants']))
        db.session.add(row)
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            row = db.session.get(ProfilePricing, 1)
    return row


def pricing_snapshot(row=None):
    if row is None and has_app_context():
        row = get_settings_row()
    mode = row.mode if row else DEFAULTS['mode']
    manual = row.manual_price if row else DEFAULTS['manualPrice']
    market = row.market_average if row else None
    effective = manual if mode == 'manual' or market is None else market
    as_of = row.market_as_of if row else None
    today = datetime.now(timezone(timedelta(hours=8))).date()
    observations = row.observation_quotes or [] if row else []
    return {
        'mode': mode, 'manualPrice': manual, 'effectivePrice': effective,
        'roundedPrice': round_benchmark(effective),
        'lossRate': row.loss_rate if row else DEFAULTS['lossRate'],
        'constants': deepcopy(row.constants if row else DEFAULTS['constants']),
        'effectiveSource': 'manual' if mode == 'manual' else 'market' if market is not None else 'fallback',
        'marketAverage': market, 'marketQuotes': row.market_quotes or [] if row else [],
        'marketAsOf': as_of, 'tradingDays': 5,
        'observationQuotes': observations, 'collectionCount': len(observations),
        'collectionStatus': 'ready' if len(observations) == 5 else 'collecting',
        'collectionMessage': ('已收集连续5个交易日报价。' if len(observations) == 5 else
                              f'已收集{len(observations)}/5个交易日报价；凑齐前保留已有计价铝价。'),
        'sourceUrl': row.source_url or SOURCE_URL if row else SOURCE_URL,
        'lastAttemptAt': _iso(row.last_attempt_at) if row else None,
        'lastSuccessAt': _iso(row.last_success_at) if row else None,
        'lastError': row.last_error if row else None,
        'updatedAt': _iso(row.updated_at) if row else None,
        'stale': as_of is None or (today - date.fromisoformat(as_of)).days > 7,
        'pendingWeightModels': [v['id'] for v in CATALOG['variants'] if v['id'] not in MATERIAL['weights']],
    }


def update_settings(data):
    if not isinstance(data, dict) or not data or set(data) - {'mode', 'manualPrice', 'lossRate', 'constants'}:
        raise ValueError('仅支持修改模式、手动铝价、损耗率和加工常数。')
    changes = {}
    if 'mode' in data:
        if data['mode'] not in ('auto', 'manual'):
            raise ValueError('铝价模式必须是 auto 或 manual。')
        changes['mode'] = data['mode']
    if 'manualPrice' in data:
        changes['manual_price'] = float(_decimal(data['manualPrice'], '手动铝价', 1, 1000000))
    if 'lossRate' in data:
        changes['loss_rate'] = float(_decimal(data['lossRate'], '损耗率', 0, 1))
    if 'constants' in data:
        constants = data['constants']
        if not isinstance(constants, dict) or set(constants) != set(TIERS):
            raise ValueError('请提供普通、VIP、VIP+三档加工常数。')
        result = {}
        for tier in TIERS:
            if not isinstance(constants[tier], dict) or set(constants[tier]) != set(FINISHES):
                raise ValueError('每档必须提供银色、彩色截面本色和彩色截面彩色三个常数。')
            result[tier] = {finish: float(_decimal(constants[tier][finish], '加工常数', 0, 1000000)) for finish in FINISHES}
        changes['constants'] = result
    row = get_settings_row(create=True)
    for key, value in changes.items():
        setattr(row, key, value)
    row.updated_at = datetime.utcnow()
    db.session.commit()
    return pricing_snapshot(row)


def profile_price_per_meter(model, finish, membership='standard', settings=None, variant=None):
    tier = normalize_membership_level(membership)
    if finish not in FINISHES:
        raise ValueError('未知型材表面价格类型。')
    weight = MATERIAL['weights'].get(model)
    if weight is None:
        variant = variant or next((v for v in CATALOG['variants'] if v['id'] == model), None)
        if variant is None:
            raise ValueError('未知型材型号。')
        return max(0, variant['price'][finish] - {'vip': 2, 'vip_plus': 4}.get(tier, 0))
    snapshot = settings or pricing_snapshot()
    base = Decimal(str(round_benchmark(snapshot['effectivePrice'])))
    amount = ((base + Decimal(str(snapshot['constants'][tier][finish]))) / 1000
              * (1 + Decimal(str(snapshot['lossRate']))) * Decimal(str(weight)))
    return float(amount.quantize(Decimal('0.1'), rounding=ROUND_CEILING))


def validate_market_quotes(quotes, today=None, required=5):
    """A quote is one published daily midpoint, not a calendar-day interpolation."""
    today = today or datetime.now(timezone(timedelta(hours=8))).date()
    by_date = {}
    for quote in quotes:
        try:
            day = date.fromisoformat(quote['date'])
            average = _decimal(quote['average'], '市场均价', 1000, 100000)
        except (ValueError, TypeError, KeyError):
            raise ValueError('行情日期或均价无效。') from None
        if day > today:
            raise ValueError('行情包含未来日期。')
        if day.isoformat() in by_date and by_date[day.isoformat()] != float(average):
            raise ValueError('行情同一日期有冲突报价。')
        by_date[day.isoformat()] = float(average)
    selected = [{'date': d, 'average': by_date[d]} for d in sorted(by_date, reverse=True)[:5]]
    if len(selected) < required:
        raise ValueError('未取得完整的最近5个交易日报价。')
    if (today - date.fromisoformat(selected[0]['date'])).days > 14:
        raise ValueError('行情过旧，保留原价格，请手动核实。')
    return selected


def merge_daily_observations(previous, incoming):
    """Missing weekdays reset the run; do not assume an unknown gap was a holiday."""
    values = {item['date']: item['average'] for item in previous}
    values.update({item['date']: item['average'] for item in incoming})
    ordered = sorted(values, reverse=True)
    consecutive = []
    for day in ordered:
        if consecutive:
            cursor = date.fromisoformat(day) + timedelta(days=1)
            newer = date.fromisoformat(consecutive[-1]['date'])
            missing_weekday = False
            while cursor < newer:
                missing_weekday |= cursor.weekday() < 5
                cursor += timedelta(days=1)
            if missing_weekday:
                break
        consecutive.append({'date': day, 'average': values[day]})
        if len(consecutive) == 5:
            break
    return consecutive


def refresh_market(force=False):
    """Claim before HTTP and update only market columns, preserving manual edits."""
    from app.profile_price_source import fetch_market_quotes
    row = get_settings_row(create=True)
    # MySQL DATETIME without an fsp discards microseconds. Use the same stored
    # precision for the post-fetch compare-and-update predicate.
    now = datetime.utcnow().replace(microsecond=0)
    if not force:
        if row.mode != 'auto' or current_app.config.get('TESTING'):
            return pricing_snapshot(row), False
        interval = int(current_app.config.get('PROFILE_PRICING_REFRESH_SECONDS', 3600))
        if row.last_attempt_at and (now - row.last_attempt_at).total_seconds() < interval:
            return pricing_snapshot(row), False
    previous_attempt = row.last_attempt_at
    claimed = ProfilePricing.query.filter_by(id=1, last_attempt_at=previous_attempt).update(
        {'last_attempt_at': now}, synchronize_session=False)
    db.session.commit()
    if not claimed:
        db.session.expire_all()
        return pricing_snapshot(), False
    try:
        quotes, source_url = fetch_market_quotes()
        quotes = validate_market_quotes(quotes, required=1)
        newest = quotes[0]['date']
        db.session.expire_all()
        row = get_settings_row()
        if row.market_as_of and newest < row.market_as_of:
            raise ValueError('行情比已保存报价更旧，已保留原价格。')
        observations = merge_daily_observations(row.observation_quotes or [], quotes)
        updates = {
            'observation_quotes': observations,
            'source_url': source_url, 'last_success_at': now, 'last_error': None,
        }
        if len(observations) == 5:
            updates.update(market_average=float(sum(Decimal(str(q['average'])) for q in observations) / 5),
                           market_quotes=observations, market_as_of=newest)
        ProfilePricing.query.filter_by(id=1, last_attempt_at=now).update(updates, synchronize_session=False)
        db.session.commit()
        db.session.expire_all()
        return pricing_snapshot(), True
    except Exception as exc:
        db.session.rollback()
        # Avoid exposing network internals or HTML in public error messages.
        message = str(exc)[:300] if isinstance(exc, ValueError) else '联网获取长江铝价失败，已保留原价格。'
        ProfilePricing.query.filter_by(id=1, last_attempt_at=now).update(
            {'last_error': message}, synchronize_session=False)
        db.session.commit()
        db.session.expire_all()
        return pricing_snapshot(), False
