"""Invoice settings and order surcharges, independent of catalog repricing."""
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP


INVOICE_RATES = {'none': Decimal('0'), 'ordinary': Decimal('0.01'), 'vat': Decimal('0.10')}


def normalize_invoice_info(value):
    if value is None:
        return {'title': '', 'tax_number': '', 'email': ''}
    if not isinstance(value, dict):
        raise ValueError('invoice_info must be an object')
    result = {}
    for field, limit in (('title', 200), ('tax_number', 80), ('email', 254)):
        text = value.get(field, '')
        if not isinstance(text, str):
            raise ValueError(f'invoice_info.{field} must be text')
        text = text.strip()
        if len(text) > limit:
            raise ValueError(f'invoice_info.{field} is too long')
        result[field] = text
    return result


def invoice_type(value):
    if not isinstance(value, str) or value not in INVOICE_RATES:
        raise ValueError('invoice_type must be none, ordinary or vat')
    return value


def invoice_amounts(kind, subtotal, shipping_fee):
    """Subtotal includes all goods/services; shipping already includes overlength."""
    rate = INVOICE_RATES[invoice_type(kind)]
    amounts = []
    for value in (subtotal, shipping_fee):
        try:
            amount = Decimal(str(value))
        except (InvalidOperation, ValueError, TypeError):
            raise ValueError('Invoice base amounts must be finite non-negative numbers')
        if not amount.is_finite() or amount < 0:
            raise ValueError('Invoice base amounts must be finite non-negative numbers')
        amounts.append(amount)
    base = sum(amounts).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    fee = (base * rate).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    return float(rate), float(fee), float(base + fee)


def apply_order_invoice(order, data, user=None, creating=False):
    """Keep invoice decisions/snapshots on the order and derive the surcharge."""
    if 'invoice_type' in data:
        order.invoice_type = invoice_type(data['invoice_type'])
    elif creating:
        order.invoice_type = 'none'
    if 'invoice_info' in data:
        order.invoice_info = normalize_invoice_info(data['invoice_info'])
    elif creating:
        order.invoice_info = normalize_invoice_info(getattr(user, 'invoice_info', None))

    kind = order.invoice_type or 'none'
    # Legacy requests without the new selection retain their established totals.
    # Once an invoice is selected, no client-supplied fee/rate/total is authoritative.
    recalculate = kind != 'none' or 'invoice_type' in data
    if recalculate:
        order.invoice_rate, order.invoice_fee, order.total_amount = invoice_amounts(
            kind, order.subtotal or 0, order.shipping_fee or 0,
        )
    elif creating:
        order.invoice_rate = 0
        order.invoice_fee = 0


def ensure_invoice_schema():
    """Idempotently add fields before startup queries load legacy account/order rows."""
    from sqlalchemy import inspect, text
    from app.models.user import db

    additions = {
        'users': [('invoice_info', 'TEXT')],
        'orders': [
            ('invoice_type', "VARCHAR(20) DEFAULT 'none'"),
            ('invoice_rate', 'FLOAT DEFAULT 0'),
            ('invoice_fee', 'FLOAT DEFAULT 0'),
            ('invoice_info', 'TEXT'),
        ],
    }
    inspector = inspect(db.engine)
    for table, columns in additions.items():
        existing = {column['name'] for column in inspector.get_columns(table)}
        for name, definition in columns:
            if name not in existing:
                db.session.execute(text(f'ALTER TABLE {table} ADD COLUMN {name} {definition}'))
    db.session.commit()
