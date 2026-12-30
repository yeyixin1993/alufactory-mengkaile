from flask import Blueprint, request, jsonify, current_app, g
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import monotonic
from sqlalchemy.orm import defer, load_only
from app.models.user import db, User, Cart, CartItem, Order, OrderItem, Profile
from app.order_utils import build_order_pdf_filename, to_east8_datetime
from app.product_order_db import sync_order_snapshot, remove_order_snapshot, update_snapshot_pdf_available
from app.order_snapshot import refresh_order_json
from app.order_transport import restore_order_payload
from app.order_pdf_jobs import OrderPdfJob, pdf_status, queue_order_pdf, retry_job
from app.work_orders import record_work_order_upload
from app.pegboard_drawings import replace_drawings
from app.security import get_request_json_secure
from app.shipping_address import shipping_address_error
from app.shipping_phone import SHIPPING_PHONE_ERROR, validate_shipping_phone
from app.order_freight import validate_order_freight
from app.invoice import apply_order_invoice
from app.profile_surface_validation import validate_surface_items
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import uuid
import os
import base64

order_bp = Blueprint('orders', __name__, url_prefix='/api/orders')


@order_bp.before_request
def start_checkout_timer():
    if request.endpoint in ('orders.create_order', 'orders.update_order'):
        g.checkout_started = monotonic()


@order_bp.after_request
def log_checkout_result(response):
    if 'checkout_started' in g:
        # A rejected request has no order record. Never log the address, raw
        # payload, SQL parameters, credentials or an uploaded drawing.
        elapsed = int((monotonic() - g.checkout_started) * 1000)
        log = current_app.logger.warning if response.status_code >= 400 else current_app.logger.info
        log('Order save method=%s status=%s bytes=%s elapsed_ms=%s order=%s',
            request.method, response.status_code, request.content_length, elapsed,
            g.get('saved_order_id', '-'))
    return response


def sync_order_pdf_snapshot(order_id, *, refresh_items=False):
    """The category index is secondary. Never report a committed write as failed."""
    try:
        instance = current_app.instance_path
        available = (Path(instance) / 'order_pdfs' / f'{order_id}.pdf').is_file()
        if available:
            job = db.session.get(OrderPdfJob, order_id)
            available = not job or job.with_price
        if not refresh_items and update_snapshot_pdf_available(instance, order_id, available):
            return
        # Also repairs a missing index entry if the initial snapshot failed.
        order = Order.query.options(defer(Order.order_json)).filter_by(id=order_id).first()
        if order:
            sync_order_snapshot(instance, order, user=order.user, pdf_available=available)
    except Exception as exc:
        current_app.logger.error('Category snapshot failed for committed order %s (%s)',
                                 order_id, type(exc).__name__)


def _shipping_error(data, items, user, existing=None):
    """A partial draft edit must validate the resulting order, not just the patch."""
    province = data.get('province', getattr(existing, 'province', None))
    detail = data.get('address_detail', getattr(existing, 'address_detail', None))
    error = shipping_address_error(province, detail)
    if error:
        return jsonify(error=error, reason='shipping_address'), 400

    if items is None:
        items = [row.to_dict() for row in existing.items]
    try:
        validate_order_freight(
            items, province, data.get('shipping_method', getattr(existing, 'shipping_method', None)),
            data.get('shipping_fee', getattr(existing, 'shipping_fee', 0)), user.membership_level,
        )
    except ValueError as exc:
        return jsonify(error=str(exc), reason='shipping_fee'), 400
    return None


def _parse_decimal_money(value, field_name: str, *, allow_zero: bool = True) -> Decimal:
    """Parse a finite monetary amount and reject booleans, NaN/Inf, and negative values."""
    if isinstance(value, bool) or value is None:
        raise ValueError(f'{field_name} must be a finite number')
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError(f'{field_name} must be a finite number')
    if not amount.is_finite():
        raise ValueError(f'{field_name} must be a finite number')
    if allow_zero:
        if amount < 0:
            raise ValueError(f'{field_name} cannot be negative')
    elif amount <= 0:
        raise ValueError(f'{field_name} must be greater than 0')
    return amount


def _validate_and_normalize_order_items(raw_items) -> tuple[list[dict], Decimal]:
    """Only acknowledged, unpriced source parts may have a zero line price."""
    from app.pending_source_parts import is_acknowledged_source_part

    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise ValueError('Order must contain at least one item')

    normalized: list[dict] = []
    items_sum = Decimal('0')
    pending_parts = {}
    for item_data in raw_items:
        if not isinstance(item_data, dict):
            raise ValueError('Invalid order item')

        raw_qty = item_data.get('quantity', 1)
        if isinstance(raw_qty, bool) or raw_qty is None:
            raise ValueError('Item quantity must be an integer >= 1')
        try:
            qty_dec = Decimal(str(raw_qty))
        except (InvalidOperation, ValueError, TypeError):
            raise ValueError('Item quantity must be an integer >= 1')
        if not qty_dec.is_finite() or qty_dec < 1 or qty_dec != int(qty_dec):
            raise ValueError('Item quantity must be an integer >= 1')
        quantity = int(qty_dec)

        unit_dec = _parse_decimal_money(item_data.get('unit_price'), 'unit_price')
        if unit_dec == 0 and not is_acknowledged_source_part(item_data, quantity, pending_parts):
            raise ValueError('unit_price must be greater than 0')
        raw_total = item_data.get('total_price')
        if raw_total is None:
            total_dec = (unit_dec * Decimal(quantity)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        else:
            total_dec = _parse_decimal_money(raw_total, 'total_price', allow_zero=unit_dec == 0)
            if unit_dec == 0 and total_dec != 0:
                raise ValueError('Unpriced source parts must have a zero total_price')

        expected_total = unit_dec * Decimal(quantity)
        tolerance = max(Decimal('0.20'), Decimal('0.01') * Decimal(quantity))
        if abs(expected_total - total_dec) > tolerance:
            raise ValueError('Item total_price does not match unit_price * quantity')

        items_sum += total_dec
        normalized.append({
            'product_id': item_data.get('product_id'),
            'product_name': item_data.get('product_name'),
            'product_type': item_data.get('product_type'),
            'quantity': quantity,
            'unit_price': float(unit_dec),
            'total_price': float(total_dec),
            'config': item_data.get('config'),
        })

    return normalized, items_sum


def _validate_order_amounts(order: Order, data: dict, *, items_sum: Decimal, user=None, creating: bool = False) -> None:
    """Validate subtotal, shipping/service fees, invoice surcharge, and final total_amount."""
    shipping_dec = _parse_decimal_money(
        order.shipping_fee if order.shipping_fee is not None else 0,
        'shipping_fee',
        allow_zero=True,
    )
    _parse_decimal_money(
        order.overlength_fee if order.overlength_fee is not None else 0,
        'overlength_fee',
        allow_zero=True,
    )
    label_dec = Decimal('0')
    if 'label_fee' in data and data.get('label_fee') is not None:
        label_dec = _parse_decimal_money(data.get('label_fee'), 'label_fee', allow_zero=True)

    subtotal_dec = _parse_decimal_money(order.subtotal, 'subtotal', allow_zero=False)
    if subtotal_dec + Decimal('0.05') < items_sum + label_dec:
        raise ValueError('Order subtotal cannot be less than the sum of item totals')

    order.shipping_fee = float(shipping_dec)
    order.subtotal = float(subtotal_dec)

    apply_order_invoice(order, data, user=user, creating=creating)

    kind = order.invoice_type or 'none'
    invoice_recalculated = kind != 'none' or 'invoice_type' in data
    if not invoice_recalculated:
        expected_total = (subtotal_dec + shipping_dec).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        if creating or 'total_amount' in data:
            total_dec = _parse_decimal_money(order.total_amount, 'total_amount', allow_zero=False)
            if abs(total_dec - expected_total) > Decimal('0.05'):
                raise ValueError('Order total_amount does not match subtotal + shipping_fee')
            order.total_amount = float(total_dec)
        else:
            order.total_amount = float(expected_total)

    _parse_decimal_money(order.total_amount, 'total_amount', allow_zero=False)


def _normalize_remaining_cart_items(raw_items) -> list[dict]:
    """Validate and normalize remaining unchecked cart items during partial cart checkout."""
    if not isinstance(raw_items, list):
        raise ValueError('remaining_cart_items must be an array')
    validate_surface_items(raw_items)
    normalized: list[dict] = []
    for idx, item in enumerate(raw_items):
        if not isinstance(item, dict):
            raise ValueError(f'Invalid remaining cart item at index {idx}')
        product_id = str(item.get('product_id') or '').strip()
        if not product_id:
            raise ValueError(f'Missing product_id in remaining cart item at index {idx}')
        product_name = str(item.get('product_name') or product_id).strip()
        product_type = str(item.get('product_type') or 'PROFILE').strip()
        raw_qty = item.get('quantity', 1)
        if isinstance(raw_qty, bool):
            raise ValueError(f'Invalid quantity in remaining cart item at index {idx}')
        try:
            quantity = max(1, int(raw_qty or 1))
        except (TypeError, ValueError, OverflowError):
            raise ValueError(f'Invalid quantity in remaining cart item at index {idx}')
        config = item.get('config')
        try:
            unit_price = float(item.get('unit_price', 0))
        except (TypeError, ValueError):
            unit_price = 0.0
        if unit_price <= 0 and isinstance(config, dict):
            try:
                unit_price = float(config.get('unitPrice', 0))
            except (TypeError, ValueError):
                unit_price = 0.0
        if unit_price < 0 or not Decimal(str(unit_price)).is_finite():
            unit_price = 0.0
        raw_total = item.get('total_price')
        try:
            total_price = round(float(raw_total), 2) if raw_total is not None else round(unit_price * quantity, 2)
        except (TypeError, ValueError):
            total_price = round(unit_price * quantity, 2)
        if total_price < 0 or not Decimal(str(total_price)).is_finite():
            total_price = round(unit_price * quantity, 2)
        normalized.append({
            'product_id': product_id,
            'product_name': product_name,
            'product_type': product_type,
            'quantity': quantity,
            'unit_price': unit_price,
            'total_price': total_price,
            'config': config,
        })
    return normalized

@order_bp.route('', methods=['GET'])
@jwt_required()
def get_orders():
    """Get orders for current user or all orders if admin"""
    current_user_id = get_jwt_identity()
    current_user = db.session.get(User, current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Account is inactive or not found'}), 403
    
    if current_user.is_admin:
        orders = Order.query.all()
    else:
        orders = Order.query.filter_by(user_id=current_user_id).all()
    
    jobs = {job.order_id: job for job in OrderPdfJob.query.filter(
        OrderPdfJob.order_id.in_([order.id for order in orders])).all()}
    return jsonify({
        'orders': [{**order.to_dict(), 'pdf_status': pdf_status(order, jobs.get(order.id))} for order in orders]
    }), 200


@order_bp.route('/<order_id>', methods=['GET'])
@jwt_required()
def get_order(order_id):
    """Get single order"""
    current_user_id = get_jwt_identity()
    current_user = db.session.get(User, current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Account is inactive or not found'}), 403
    
    summary = request.args.get('summary') == '1'
    order = db.session.get(Order, order_id, options=[defer(Order.order_json)] if summary else [])
    if not order:
        return jsonify({'error': 'Order not found'}), 404
    
    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403
    
    result = order.to_dict(summary_only=summary)
    if summary:
        result['pdf_status'] = pdf_status(order, order.pdf_job)
    return jsonify(result), 200


def _save_remaining_cart(current_user_id, normalized_remaining_cart):
    # The selected items and their unchecked remainder must commit together.
    cart = Cart.query.filter_by(user_id=current_user_id).first()
    if normalized_remaining_cart is not None:
        if not cart and len(normalized_remaining_cart) > 0:
            cart = Cart(user_id=current_user_id)
            db.session.add(cart)
            db.session.flush()
        if cart:
            CartItem.query.filter_by(cart_id=cart.id).delete(synchronize_session=False)
            for rem_item in normalized_remaining_cart:
                db.session.add(CartItem(cart_id=cart.id, **rem_item))
            cart.updated_at = datetime.utcnow()
    elif cart:
        CartItem.query.filter_by(cart_id=cart.id).delete()
        cart.updated_at = datetime.utcnow()


@order_bp.route('', methods=['POST'])
@jwt_required()
def create_order():
    """Create a new order from cart"""
    current_user_id = get_jwt_identity()
    try:
        data = restore_order_payload(get_request_json_secure())
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    
    user = User.query.get(current_user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    # Validation
    required_fields = ['items', 'recipient_name', 'phone', 'province', 'address_detail', 'total_amount']
    if not data or not all(k in data for k in required_fields):
        return jsonify({'error': 'Missing required fields'}), 400

    try:
        phone = validate_shipping_phone(data['phone'])
    except ValueError:
        return jsonify({'error': SHIPPING_PHONE_ERROR}), 400
    
    try:
        validate_surface_items(data['items'])
        normalized_items, items_sum = _validate_and_normalize_order_items(data['items'])
        error = _shipping_error(data, normalized_items, user)
        if error:
            return error
        has_explicit_remaining_cart = 'remaining_cart_items' in data and data.get('remaining_cart_items') is not None
        normalized_remaining_cart = (
            _normalize_remaining_cart_items(data['remaining_cart_items'])
            if has_explicit_remaining_cart
            else None
        )
        raw_subtotal = data.get('subtotal')
        defaulted_subtotal = (
            float(items_sum.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
            if raw_subtotal is None
            else raw_subtotal
        )
        # Generate order number. Use the Beijing calendar stamp so the human
        # readable prefix matches the date the admin actually sees (an order
        # placed at 10-01 00:29 CST must not be numbered ORD20260930...).
        order_number = (
            f"ORD{to_east8_datetime(datetime.utcnow()).strftime('%Y%m%d%H%M%S')}"
            f"{str(uuid.uuid4())[:8].upper()}"
        )
        
        order = Order(
            order_number=order_number,
            user_id=current_user_id,
            address_id=data.get('address_id'),
            recipient_name=data['recipient_name'],
            phone=phone,
            province=data['province'],
            address_detail=data['address_detail'],
            subtotal=defaulted_subtotal,
            shipping_fee=0 if data.get('shipping_fee') is None else data.get('shipping_fee'),
            total_amount=data['total_amount'],
            shipping_method=data.get('shipping_method'),
            overlength_fee=0 if data.get('overlength_fee') is None else data.get('overlength_fee'),
            status='pending',
            memo=data.get('memo')
        )
        _validate_order_amounts(order, data, items_sum=items_sum, user=user, creating=True)
        
        # Add items to order
        for item_data in normalized_items:
            order_item = OrderItem(
                product_id=item_data['product_id'],
                product_name=item_data['product_name'],
                product_type=item_data['product_type'],
                quantity=item_data['quantity'],
                unit_price=item_data['unit_price'],
                total_price=item_data['total_price'],
                config=item_data['config']
            )
            order.items.append(order_item)

        _save_remaining_cart(current_user_id, normalized_remaining_cart)

        db.session.add(order)
        db.session.flush()
        replace_drawings(order, order.items, data)
        refresh_order_json(order)
        queue_order_pdf(order, data)
        saved = order.to_dict(summary_only='pdf_options' in data)
        queued = order.pdf_job and order.pdf_job.status == 'queued'
        db.session.commit()
        g.saved_order_id = saved['id']
        if not queued:
            sync_order_pdf_snapshot(saved['id'], refresh_items=True)
        
        return jsonify({
            'message': 'Order created successfully',
            'order': saved
        }), 201
    except ValueError as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        db.session.rollback()
        current_app.logger.error('Order creation failed (%s)', type(e).__name__)
        return jsonify(error='Could not save order'), 500


@order_bp.route('/<order_id>', methods=['PUT'])
@jwt_required()
def update_order(order_id):
    """Update order (admin full update; customer can update own pending order draft fields)."""
    current_user_id = get_jwt_identity()
    current_user = db.session.get(User, current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Account is inactive or not found'}), 403

    order = db.session.get(Order, order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    is_admin = bool(current_user and current_user.is_active and current_user.is_admin)
    is_owner = str(order.user_id) == str(current_user_id)

    if not is_admin and not is_owner:
        return jsonify({'error': 'Unauthorized'}), 403

    try:
        data = restore_order_payload(get_request_json_secure())
    except ValueError as e:
        return jsonify({'error': str(e)}), 400

    # Storefront edits include the full item snapshot, even when the customer
    # also has an admin account. Never silently ignore a replacement drawing.
    if 'pegboard_drawings' in data and 'items' not in data:
        return jsonify({'error': '洞洞板加工图须与订单明细一起提交。'}), 400
    if 'items' in data and not is_owner:
        return jsonify({'error': 'Unauthorized'}), 403
    admin_update = is_admin and 'items' not in data
    if not admin_update and 'phone' in data:
        try:
            data['phone'] = validate_shipping_phone(data['phone'])
        except ValueError:
            return jsonify({'error': SHIPPING_PHONE_ERROR}), 400

    try:
        if admin_update:
            if 'status' in data:
                order.status = data['status']

                # Update timestamps based on status
                if data['status'] == 'confirmed':
                    order.paid_at = datetime.utcnow()
                elif data['status'] == 'shipped':
                    order.shipped_at = datetime.utcnow()
                elif data['status'] == 'delivered':
                    order.delivered_at = datetime.utcnow()
                elif data['status'] == 'cancelled':
                    order.cancelled_at = datetime.utcnow()

            if 'tracking_number' in data:
                order.tracking_number = data['tracking_number']

            if 'memo' in data:
                order.memo = data['memo']

            if 'admin_memo' in data:
                order.admin_memo = data['admin_memo']
        else:
            # Customer can only update their own pending order draft details.
            if order.status != 'pending':
                return jsonify({'error': 'Only pending orders can be edited'}), 400
            normalized_items = None
            items_sum = None
            if 'items' in data:
                validate_surface_items(data['items'])
                normalized_items, items_sum = _validate_and_normalize_order_items(data['items'])
            if any(key in data for key in ('province', 'address_detail', 'items', 'shipping_method', 'shipping_fee')):
                error = _shipping_error(data, normalized_items, current_user, order)
                if error:
                    return error

            if 'recipient_name' in data:
                order.recipient_name = data['recipient_name']
            if 'phone' in data:
                order.phone = data['phone']
            if 'province' in data:
                order.province = data['province']
            if 'address_detail' in data:
                order.address_detail = data['address_detail']
            if 'address_id' in data:
                order.address_id = data['address_id']
            if 'subtotal' in data:
                order.subtotal = data['subtotal']
            if 'shipping_fee' in data:
                order.shipping_fee = data['shipping_fee']
            if 'total_amount' in data:
                order.total_amount = data['total_amount']
            if 'shipping_method' in data:
                order.shipping_method = data['shipping_method']
            if 'overlength_fee' in data:
                order.overlength_fee = data['overlength_fee']
            if 'memo' in data:
                order.memo = data['memo']

            if normalized_items is not None:
                # Replace current order items with provided draft snapshot.
                OrderItem.query.filter_by(order_id=order.id).delete()
                db.session.flush()

                replacement_items = []
                for item_data in normalized_items:
                    order_item = OrderItem(
                        order_id=order.id,
                        product_id=item_data['product_id'],
                        product_name=item_data['product_name'],
                        product_type=item_data['product_type'],
                        quantity=item_data['quantity'],
                        unit_price=item_data['unit_price'],
                        total_price=item_data['total_price'],
                        config=item_data['config']
                    )
                    db.session.add(order_item)
                    replacement_items.append(order_item)
                db.session.flush()
                replace_drawings(order, replacement_items, data)
                db.session.expire(order, ['items'])
        
        if not admin_update:
            amount_fields_touched = any(
                key in data
                for key in ('items', 'subtotal', 'shipping_fee', 'overlength_fee', 'total_amount', 'invoice_type', 'label_fee')
            )
            if amount_fields_touched:
                if items_sum is None:
                    items_sum = sum(
                        (Decimal(str(existing_item.total_price or 0)) for existing_item in order.items),
                        Decimal('0'),
                    )
                if (order.subtotal is None or float(order.subtotal or 0) <= 0) and items_sum > 0:
                    order.subtotal = float(items_sum.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
                _validate_order_amounts(order, data, items_sum=items_sum, user=order.user, creating=False)
            else:
                apply_order_invoice(order, data)
        order.updated_at = datetime.utcnow()
        db.session.flush()
        refresh_order_json(order)
        if not admin_update:
            if 'items' in data and 'remaining_cart_items' in data:
                _save_remaining_cart(current_user_id, _normalize_remaining_cart_items(data['remaining_cart_items']))
        queue_order_pdf(order, {} if admin_update else data)
        saved = order.to_dict(summary_only='pdf_options' in data)
        queued = order.pdf_job and order.pdf_job.status == 'queued'
        db.session.commit()
        g.saved_order_id = saved['id']
        if not queued:
            sync_order_pdf_snapshot(saved['id'], refresh_items=True)
        
        return jsonify({
            'message': 'Order updated successfully',
            'order': saved
        }), 200
    except ValueError as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        db.session.rollback()
        current_app.logger.error('Order update failed (%s)', type(e).__name__)
        return jsonify(error='Could not save order'), 500


@order_bp.route('/<order_id>', methods=['DELETE'])
@jwt_required()
def delete_order(order_id):
    """Delete a pending/cancelled order owned by the customer, or as admin."""
    current_user_id = get_jwt_identity()
    current_user = db.session.get(User, current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Account is inactive or not found'}), 403

    order = db.session.get(Order, order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    is_admin = bool(current_user and current_user.is_active and current_user.is_admin)
    is_owner = bool(current_user and str(order.user_id) == str(current_user_id))
    if not is_admin and not is_owner:
        return jsonify({'error': 'Unauthorized'}), 403

    if order.status not in ('pending', 'cancelled'):
        return jsonify({
            'error': 'Only pending or cancelled orders can be deleted',
            'status': order.status,
        }), 409
    
    try:
        # Intentionally keep any stored PDF files and PDF fallback data untouched.
        order_id_for_cleanup = order.id
        db.session.delete(order)
        db.session.commit()
        remove_order_snapshot(current_app.instance_path, str(order_id_for_cleanup))
        
        return jsonify({'message': 'Order deleted successfully'}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


def save_order_pdf(order, pdf_bytes, *, without_price, trusted_template=False):
    """Stage the profile/release and publish the order file. Caller commits."""
    if not pdf_bytes.startswith(b'%PDF-'):
        raise ValueError('Invalid PDF data')
    suffix = '_no_price.pdf' if without_price else '.pdf'
    filename = build_order_pdf_filename(order)[:-4] + suffix
    target = Path(current_app.instance_path) / 'order_pdfs' / (order.id + suffix)
    target.parent.mkdir(parents=True, exist_ok=True)

    # Serialize first-profile creation and first-upload checks for this customer.
    db.session.query(User.id).filter_by(id=order.user_id).with_for_update().one()
    profile = (Profile.query.options(load_only(Profile.id))
               .filter_by(user_id=order.user_id).with_for_update().first())
    if not profile:
        profile = Profile(user_id=order.user_id)
        db.session.add(profile)

    encoded = base64.b64encode(pdf_bytes).decode('ascii')
    if without_price:
        profile.pdf_no_price_filename = filename
        profile.pdf_no_price_base64 = encoded
        profile.pdf_no_price_path = str(target)
        record_work_order_upload(order, pdf_bytes, first_upload=not target.exists(),
                                 trusted_template=trusted_template)
    else:
        profile.pdf_filename = filename
        profile.pdf_base64 = encoded
        profile.pdf_path = str(target)
    profile.updated_at = datetime.utcnow()
    # Reject database write errors before replacing an existing order file.
    db.session.flush()

    # Downloads consult this exact file, never the account's latest PDF. A
    # failed write must not truncate an old file or be reported as success.
    temporary = NamedTemporaryFile(dir=target.parent, delete=False)
    source = Path(temporary.name)
    try:
        with temporary as out:
            out.write(pdf_bytes)
        source.replace(target)
    finally:
        source.unlink(missing_ok=True)
    return filename


@order_bp.route('/<order_id>/pdf', methods=['POST'])
@jwt_required()
def upload_order_pdf(order_id):
    """Upload order PDF (stores to instance/order_pdfs and associates with user profile)"""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Unauthorized'}), 403

    order = Order.query.options(defer(Order.order_json)).filter_by(id=order_id).first()
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json() or {}
    pdf_base64 = data.get('pdf_base64')
    pdf_type_raw = str(data.get('pdf_type', 'with_price')).strip().lower()
    no_price_requested = pdf_type_raw in ('without_price', 'no_price', 'without-price', 'no-price')

    if order.pdf_job:
        return jsonify(error='This order uses server-generated PDFs'), 409
    if not isinstance(pdf_base64, str) or not pdf_base64:
        return jsonify({'error': 'Missing pdf_base64'}), 400
    try:
        pdf_bytes = base64.b64decode(pdf_base64.split(',', 1)[-1], validate=True)
    except ValueError:
        return jsonify({'error': 'Invalid PDF data'}), 400
    if not pdf_bytes.startswith(b'%PDF-'):
        return jsonify({'error': 'Invalid PDF data'}), 400

    try:
        # Never accept a trusted-template flag from an upload request.
        pdf_filename = save_order_pdf(order, pdf_bytes, without_price=no_price_requested)
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        current_app.logger.error('PDF save failed for order %s (without_price=%s, %s)',
                                 order_id, no_price_requested, type(exc).__name__)
        return jsonify({'error': 'Could not save order PDF'}), 500

    sync_order_pdf_snapshot(order_id)
    return jsonify({'message': 'PDF uploaded', 'pdf_filename': pdf_filename,
                    'pdf_type': 'without_price' if no_price_requested else 'with_price'}), 200


@order_bp.route('/<order_id>/pdf/status', methods=['GET'])
@order_bp.route('/<order_id>/pdf/retry', methods=['POST'])
@jwt_required()
def order_pdf_status(order_id):
    user = db.session.get(User, get_jwt_identity())
    if not user or not user.is_active:
        return jsonify(error='Unauthorized'), 403
    order = Order.query.options(load_only(Order.id, Order.user_id, Order.duplicate_fingerprint)).filter_by(id=order_id).first()
    if not order:
        return jsonify(error='Order not found'), 404
    if order.user_id != user.id and not user.is_admin:
        return jsonify(error='Unauthorized'), 403
    if request.method == 'POST':
        job = OrderPdfJob.query.filter_by(order_id=order_id).with_for_update().first()
        state = retry_job(order, job)
    else:
        state = pdf_status(order, order.pdf_job)
    return jsonify(state), 200, {'Cache-Control': 'private, no-store'}


@order_bp.route('/<order_id>/pdf', methods=['GET'])
@jwt_required()
def get_order_pdf(order_id):
    """Download PDF for customer's own order"""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)

    order = Order.query.options(defer(Order.order_json)).filter_by(id=order_id).first()
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    if not current_user or not current_user.is_active or (order.user_id != current_user_id and not current_user.is_admin):
        return jsonify({'error': 'Unauthorized'}), 403

    no_price_requested = request.args.get('without_price', '0').strip().lower() in ('1', 'true', 'yes')
    include_price_flag = request.args.get('include_price')
    if include_price_flag is not None:
        no_price_requested = str(include_price_flag).strip().lower() in ('0', 'false', 'no')

    state = pdf_status(order, order.pdf_job)
    if state['status'] != 'legacy' and not state['without_price' if no_price_requested else 'with_price']:
        return jsonify(error='PDF not ready for the current order'), 404

    from flask import send_file
    # Try file system first
    pdf_dir = os.path.join(current_app.instance_path, 'order_pdfs')
    file_suffix = '_no_price.pdf' if no_price_requested else '.pdf'
    pdf_path = os.path.join(pdf_dir, f"{order.id}{file_suffix}")
    if os.path.exists(pdf_path):
        base_filename = build_order_pdf_filename(order)
        filename = base_filename[:-4] + '_no_price.pdf' if no_price_requested and base_filename.lower().endswith('.pdf') else (f"{base_filename}_no_price.pdf" if no_price_requested else base_filename)
        return send_file(pdf_path, mimetype='application/pdf', as_attachment=False, download_name=filename)

    if no_price_requested:
        return jsonify({'error': 'No-price PDF not found for this order'}), 404

    # Try database
    return jsonify({'error': 'PDF not found for this order'}), 404


@order_bp.route('/stats', methods=['GET'])
@jwt_required()
def get_order_stats():
    """Get order statistics (admin only)"""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)
    
    if not current_user.is_admin:
        return jsonify({'error': 'Admin access required'}), 403
    
    total_orders = Order.query.count()
    pending_orders = Order.query.filter_by(status='pending').count()
    shipped_orders = Order.query.filter_by(status='shipped').count()
    delivered_orders = Order.query.filter_by(status='delivered').count()
    
    total_revenue = db.session.query(db.func.sum(Order.total_amount)).scalar() or 0
    
    return jsonify({
        'total_orders': total_orders,
        'pending': pending_orders,
        'shipped': shipped_orders,
        'delivered': delivered_orders,
        'total_revenue': float(total_revenue)
    }), 200
