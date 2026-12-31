import json
from datetime import datetime
from decimal import Decimal, InvalidOperation

from flask import Blueprint, Response, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy.orm import defer

from app.models.user import Order, User, db
from app.payment_settings import get_payment_settings, is_payment_configured
from app.product_order_db import update_snapshot_dispatch
from app.shipping_address import shipping_address_error

payment_bp = Blueprint('payments', __name__, url_prefix='/api/payments')


def _is_paid_status(status: str) -> bool:
    return status in ('confirmed', 'shipped', 'delivered')


def _build_alipay_client():
    settings = get_payment_settings()
    conf = settings.get('alipay', {})

    try:
        from alipay import AliPay  # type: ignore
    except Exception:
        return None, 'python-alipay-sdk is not installed'

    if not (conf.get('app_id') and conf.get('private_key') and conf.get('public_key')):
        return None, 'Alipay credentials are not configured'

    try:
        client = AliPay(
            appid=conf.get('app_id'),
            app_notify_url=conf.get('notify_url') or None,
            app_private_key_string=conf.get('private_key'),
            alipay_public_key_string=conf.get('public_key'),
            sign_type='RSA2',
            debug=bool(conf.get('debug', False)),
        )
        return client, None
    except Exception as exc:
        return None, str(exc)


def _lock_alipay_order(reference):
    # The browser return and asynchronous notification may arrive together.
    orders = Order.query.options(defer(Order.order_json)).with_for_update()
    return orders.filter_by(order_number=reference).first() or orders.filter_by(id=reference).first()


def _save_order_payment(order: Order, method: str, transaction_no: str = ''):
    order.payment_method = method
    order.payment_transaction_no = transaction_no or order.payment_transaction_no
    order.status = 'confirmed'
    order.paid_at = order.updated_at = datetime.utcnow()
    dispatch = (order.id, order.status, order.tracking_number, order.updated_at)
    db.session.commit()
    # A PDF worker may already have indexed this order as pending. Update the
    # existing rows in place, preserving task progress and available files.
    try:
        update_snapshot_dispatch(current_app.instance_path, *dispatch)
    except Exception as exc:
        current_app.logger.error('Category payment sync failed for committed order %s (%s)',
                                 dispatch[0], type(exc).__name__)


def _verify_alipay_order_payload(payload: dict, order: Order) -> bool:
    """Verify callback app_id, optional seller_id, trade_no, and order total_amount."""
    settings = get_payment_settings()
    merchant = settings.get('alipay', {}) or {}

    expected_app_id = str(merchant.get('app_id') or '').strip()
    callback_app_id = str(payload.get('app_id') or '').strip()
    if expected_app_id and callback_app_id != expected_app_id:
        current_app.logger.warning(
            'Alipay callback app_id mismatch for order %s: got %r, expected %r',
            order.order_number or order.id,
            callback_app_id,
            expected_app_id,
        )
        return False

    expected_seller_id = str(merchant.get('seller_id') or '').strip()
    callback_seller_id = str(payload.get('seller_id') or '').strip()
    if expected_seller_id and callback_seller_id and callback_seller_id != expected_seller_id:
        current_app.logger.warning(
            'Alipay callback seller_id mismatch for order %s: got %r, expected %r',
            order.order_number or order.id,
            callback_seller_id,
            expected_seller_id,
        )
        return False

    trade_no = str(payload.get('trade_no') or '').strip()
    if not trade_no:
        current_app.logger.warning(
            'Alipay callback missing trade_no for order %s',
            order.order_number or order.id,
        )
        return False

    raw_total = str(payload.get('total_amount') or '').strip()
    try:
        callback_amount = Decimal(raw_total)
        if not callback_amount.is_finite():
            return False
        expected_amount = Decimal(f"{round(float(order.total_amount or 0), 2):.2f}")
        if callback_amount.quantize(Decimal('0.01')) != expected_amount:
            current_app.logger.warning(
                'Alipay callback total_amount mismatch for order %s: got %s, expected %s',
                order.order_number or order.id,
                raw_total,
                expected_amount,
            )
            return False
    except (InvalidOperation, TypeError, ValueError):
        return False

    return True


@payment_bp.route('/config', methods=['GET'])
@jwt_required()
def get_payment_config():
    """Return payment-process page config without exposing secret keys."""
    settings = get_payment_settings()

    return jsonify({
        'merchant_display_name': settings.get('merchant_display_name'),
        'manual_confirmation': settings.get('manual_confirmation', True),
        'wechat_contact': settings.get('wechat_contact', ''),
        'alipay_effective': {
            'gateway_url': (settings.get('alipay', {}) or {}).get('gateway_url', ''),
            'notify_url': (settings.get('alipay', {}) or {}).get('notify_url', ''),
            'return_url': (settings.get('alipay', {}) or {}).get('return_url', ''),
            'public_site_base': settings.get('public_site_base', ''),
        },
        'methods': {
            'alipay': {
                'enabled': True,
                'configured': is_payment_configured('alipay'),
                'display_name': 'Alipay',
                'qr_image_url': settings.get('alipay_qr_image_url') or '/images/alipay-qr.jpg',
                'web_pay_enabled': is_payment_configured('alipay'),
            },
            'wechat_pay': {
                'enabled': True,
                'configured': is_payment_configured('wechat_pay'),
                'display_name': 'WeChat Pay',
                'qr_image_url': settings.get('wechat_qr_image_url') or '/images/wechatpay-qr.png',
            },
        },
    }), 200


@payment_bp.route('/orders/<order_id>/alipay/create', methods=['POST'])
@jwt_required()
def create_alipay_page_payment(order_id):
    """Create real Alipay page payment URL for an order."""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)
    if not current_user:
        return jsonify({'error': 'User not found'}), 404

    order = db.session.get(Order, order_id, options=[defer(Order.order_json)])
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403

    if _is_paid_status(order.status):
        return jsonify({'error': 'Order already paid'}), 400

    # Pre-existing drafts have an independent address snapshot. Check before
    # initiating a payment, never refuse a callback for money already received.
    error = shipping_address_error(order.province, order.address_detail)
    if error:
        return jsonify(error=error, reason='shipping_address'), 400

    alipay_client, client_error = _build_alipay_client()
    if not alipay_client:
        return jsonify({'error': client_error or 'Alipay initialization failed'}), 500

    settings = get_payment_settings()
    alipay_conf = settings.get('alipay', {})

    public_site_base = str(settings.get('public_site_base') or '').strip()
    default_base = public_site_base or request.url_root.rstrip('/')

    notify_url = alipay_conf.get('notify_url') or f"{default_base}/api/payments/alipay/notify"
    return_url = alipay_conf.get('return_url') or f"{default_base}/api/payments/alipay/return"
    amount = round(float(order.total_amount or 0), 2)
    out_trade_no = order.order_number or order.id
    subject = f"Mengkaile Order {out_trade_no}"

    try:
        order_string = alipay_client.api_alipay_trade_page_pay(
            out_trade_no=out_trade_no,
            total_amount=f'{amount:.2f}',
            subject=subject,
            return_url=return_url,
            notify_url=notify_url,
        )
        gateway_url = (alipay_conf.get('gateway_url') or 'https://openapi.alipay.com/gateway.do').strip()
        pay_url = f"{gateway_url}?{order_string}"

        order.payment_method = 'alipay'
        order.updated_at = datetime.utcnow()
        db.session.commit()

        return jsonify({
            'order_id': order.id,
            'out_trade_no': out_trade_no,
            'pay_url': pay_url,
        }), 200
    except Exception as exc:
        db.session.rollback()
        current_app.logger.exception('Failed to create Alipay payment URL')
        return jsonify({'error': str(exc)}), 500


@payment_bp.route('/alipay/notify', methods=['POST'])
def alipay_notify():
    """Alipay async callback: verify signature and mark order as paid."""
    data = request.form.to_dict(flat=True) or {}
    sign = data.pop('sign', None)
    data.pop('sign_type', None)

    if not sign:
        return Response('failure', mimetype='text/plain')

    alipay_client, client_error = _build_alipay_client()
    if not alipay_client:
        current_app.logger.error(f'Alipay notify client init failed: {client_error}')
        return Response('failure', mimetype='text/plain')

    try:
        verified = alipay_client.verify(data, sign)
    except Exception:
        verified = False

    if not verified:
        return Response('failure', mimetype='text/plain')

    out_trade_no = str(data.get('out_trade_no') or '').strip()
    trade_no = str(data.get('trade_no') or '').strip()
    if not out_trade_no:
        return Response('failure', mimetype='text/plain')

    order = _lock_alipay_order(out_trade_no)
    if not order:
        return Response('failure', mimetype='text/plain')

    if not _verify_alipay_order_payload(data, order):
        return Response('failure', mimetype='text/plain')

    trade_status = str(data.get('trade_status') or '')
    if trade_status not in ('TRADE_SUCCESS', 'TRADE_FINISHED'):
        return Response('success', mimetype='text/plain')

    if _is_paid_status(order.status):
        if order.payment_transaction_no and order.payment_transaction_no != trade_no:
            return Response('failure', mimetype='text/plain')
        return Response('success', mimetype='text/plain')

    try:
        _save_order_payment(order, method='alipay', transaction_no=trade_no)
        return Response('success', mimetype='text/plain')
    except Exception:
        db.session.rollback()
        return Response('failure', mimetype='text/plain')


@payment_bp.route('/alipay/return', methods=['GET'])
def alipay_return():
    """Alipay sync return page. User-facing result page after browser redirect."""
    args = request.args.to_dict(flat=True) or {}
    sign = args.pop('sign', None)
    args.pop('sign_type', None)
    out_trade_no = str(args.get('out_trade_no') or '').strip()

    alipay_client, client_error = _build_alipay_client()
    verified = False
    if alipay_client and sign and out_trade_no:
        try:
            verified = alipay_client.verify(args, sign)
        except Exception:
            verified = False

    order = _lock_alipay_order(out_trade_no) if verified else None
    if not verified or not order or not _verify_alipay_order_payload(args, order):
        html = """
        <html><body style='font-family:Arial;padding:24px;'>
        <h3>Payment verification failed</h3>
        <p>Please return to payment page and check order status.</p>
        </body></html>
        """
        return Response(html, mimetype='text/html')

    trade_no = str(args.get('trade_no') or '').strip()
    if not _is_paid_status(order.status):
        try:
            _save_order_payment(order, method='alipay', transaction_no=trade_no)
        except Exception:
            db.session.rollback()

    settings = get_payment_settings()
    redirect_target = settings.get('payment_success_redirect') or '/#/history'
    safe_out_trade_no = json.dumps(out_trade_no)
    safe_redirect_target = json.dumps(redirect_target)
    html = f"""
    <html>
      <body style='font-family:Arial;padding:24px;'>
        <h3>Payment callback received</h3>
        <p>You can return to order history.</p>
        <script>
          try {{
            if (window.opener && !window.opener.closed) {{
              window.opener.postMessage({{ type: 'ALIPAY_RETURN', outTradeNo: {safe_out_trade_no} }}, window.location.origin);
            }}
          }} catch (e) {{}}
          setTimeout(function() {{ window.location.href = {safe_redirect_target}; }}, 800);
        </script>
      </body>
    </html>
    """
    return Response(html, mimetype='text/html')


@payment_bp.route('/orders/<order_id>/process', methods=['POST'])
@jwt_required()
def process_order_payment(order_id):
    """
    Temporary payment process endpoint.
    Marks order as paid (confirmed) after payment success on payment page.
    """
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)
    if not current_user:
        return jsonify({'error': 'User not found'}), 404

    order = Order.query.options(defer(Order.order_json)).filter_by(id=order_id).with_for_update().first()
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json() or {}
    method = str(data.get('payment_method') or '').strip().lower()
    if method not in ('alipay', 'wechat_pay'):
        return jsonify({'error': 'Unsupported payment method'}), 400

    if _is_paid_status(order.status):
        # A second tab may still display the confirmation button after shipment.
        return jsonify(message='Order already paid', order=order.to_dict()), 200
    if order.status != 'pending':
        return jsonify(error='Only pending orders can be paid'), 400
    error = shipping_address_error(order.province, order.address_detail)
    if error:
        return jsonify(error=error, reason='shipping_address'), 400

    transaction_no = str(data.get('transaction_no') or '').strip()

    try:
        _save_order_payment(order, method=method, transaction_no=transaction_no)

        return jsonify({
            'message': 'Payment processed and order marked as paid',
            'order': order.to_dict(),
        }), 200
    except Exception as exc:
        db.session.rollback()
        return jsonify({'error': str(exc)}), 500
