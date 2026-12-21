from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime
from app.models.user import db, User, Cart, CartItem, Order, OrderItem, Profile
from app.order_utils import build_order_pdf_filename, to_east8_datetime
from app.product_order_db import sync_order_snapshot, remove_order_snapshot
from app.order_snapshot import refresh_order_json
from app.work_orders import record_work_order_upload, set_work_order_release
from app.pegboard_drawings import replace_drawings
from app.security import get_request_json_secure
from app.shipping_phone import SHIPPING_PHONE_ERROR, validate_shipping_phone
from app.invoice import apply_order_invoice
from app.profile_surface_validation import validate_surface_items
import uuid
import os
import base64

order_bp = Blueprint('orders', __name__, url_prefix='/api/orders')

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
    
    return jsonify({
        'orders': [order.to_dict() for order in orders]
    }), 200


@order_bp.route('/<order_id>', methods=['GET'])
@jwt_required()
def get_order(order_id):
    """Get single order"""
    current_user_id = get_jwt_identity()
    current_user = db.session.get(User, current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Account is inactive or not found'}), 403
    
    order = db.session.get(Order, order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404
    
    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403
    
    return jsonify(order.to_dict()), 200


@order_bp.route('', methods=['POST'])
@jwt_required()
def create_order():
    """Create a new order from cart"""
    current_user_id = get_jwt_identity()
    try:
        data = get_request_json_secure()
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
            subtotal=data.get('subtotal', 0),
            shipping_fee=data.get('shipping_fee', 0),
            total_amount=data['total_amount'],
            shipping_method=data.get('shipping_method'),
            overlength_fee=data.get('overlength_fee', 0),
            status='pending',
            memo=data.get('memo')
        )
        apply_order_invoice(order, data, user=user, creating=True)
        
        # Add items to order
        for item_data in data['items']:
            order_item = OrderItem(
                product_id=item_data.get('product_id'),
                product_name=item_data.get('product_name'),
                product_type=item_data.get('product_type'),
                quantity=item_data.get('quantity', 1),
                unit_price=item_data.get('unit_price', 0),
                total_price=item_data.get('total_price', 0),
                config=item_data.get('config')
            )
            order.items.append(order_item)

        # Clear user's cart after successful order creation to avoid stale/repeated items.
        cart = Cart.query.filter_by(user_id=current_user_id).first()
        if cart:
            CartItem.query.filter_by(cart_id=cart.id).delete()
            cart.updated_at = datetime.utcnow()
        
        db.session.add(order)
        db.session.flush()
        replace_drawings(order, order.items, data)
        refresh_order_json(order)
        db.session.commit()
        sync_order_snapshot(current_app.instance_path, order, user=user, pdf_available=False)
        
        return jsonify({
            'message': 'Order created successfully',
            'order': order.to_dict()
        }), 201
    except ValueError as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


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
        data = get_request_json_secure()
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
            if 'items' in data:
                validate_surface_items(data['items'])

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

            if 'items' in data:
                incoming_items = data.get('items') or []
                if not isinstance(incoming_items, list):
                    return jsonify({'error': 'items must be an array'}), 400

                # Replace current order items with provided draft snapshot.
                OrderItem.query.filter_by(order_id=order.id).delete()
                db.session.flush()

                replacement_items = []
                for item_data in incoming_items:
                    if not isinstance(item_data, dict):
                        return jsonify({'error': 'Invalid order item'}), 400

                    quantity = int(item_data.get('quantity', 1) or 1)
                    if quantity <= 0:
                        quantity = 1

                    unit_price = float(item_data.get('unit_price', 0) or 0)
                    total_price = float(item_data.get('total_price', unit_price * quantity) or unit_price * quantity)

                    order_item = OrderItem(
                        order_id=order.id,
                        product_id=item_data.get('product_id'),
                        product_name=item_data.get('product_name'),
                        product_type=item_data.get('product_type'),
                        quantity=quantity,
                        unit_price=unit_price,
                        total_price=total_price,
                        config=item_data.get('config')
                    )
                    db.session.add(order_item)
                    replacement_items.append(order_item)
                db.session.flush()
                replace_drawings(order, replacement_items, data)
                db.session.expire(order, ['items'])
        
        if not admin_update:
            apply_order_invoice(order, data)
        order.updated_at = datetime.utcnow()
        db.session.flush()
        refresh_order_json(order)
        db.session.commit()
        sync_order_snapshot(current_app.instance_path, order, user=order.user, pdf_available=False)
        
        return jsonify({
            'message': 'Order updated successfully',
            'order': order.to_dict()
        }), 200
    except ValueError as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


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


@order_bp.route('/<order_id>/pdf', methods=['POST'])
@jwt_required()
def upload_order_pdf(order_id):
    """Upload order PDF (stores to instance/order_pdfs and associates with user profile)"""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)
    if not current_user or not current_user.is_active:
        return jsonify({'error': 'Unauthorized'}), 403

    order = Order.query.get(order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.get_json() or {}
    pdf_base64 = data.get('pdf_base64')
    pdf_type_raw = str(data.get('pdf_type', 'with_price')).strip().lower()
    no_price_requested = pdf_type_raw in ('without_price', 'no_price', 'without-price', 'no-price')

    base_filename = build_order_pdf_filename(order)
    if no_price_requested:
        pdf_filename = base_filename[:-4] + '_no_price.pdf' if base_filename.lower().endswith('.pdf') else f"{base_filename}_no_price.pdf"
    else:
        pdf_filename = base_filename

    if not pdf_base64:
        return jsonify({'error': 'Missing pdf_base64'}), 400

    # Strip data URI prefix if present
    if isinstance(pdf_base64, str) and ',' in pdf_base64:
        pdf_base64 = pdf_base64.split(',', 1)[1]

    try:
        pdf_bytes = base64.b64decode(pdf_base64)
    except Exception:
        return jsonify({'error': 'Invalid PDF data'}), 400

    try:
        # Save to database first (critical for cloud environments)
        profile = Profile.query.filter_by(user_id=order.user_id).first()
        if not profile:
            profile = Profile(user_id=order.user_id)
            db.session.add(profile)

        if no_price_requested:
            profile.pdf_no_price_filename = pdf_filename
            profile.pdf_no_price_base64 = pdf_base64
        else:
            profile.pdf_filename = pdf_filename
            profile.pdf_base64 = pdf_base64
        profile.updated_at = datetime.utcnow()

        # Try to save to file system (optional, may fail in cloud)
        pdf_path = None
        try:
            pdf_dir = os.path.join(current_app.instance_path, 'order_pdfs')
            os.makedirs(pdf_dir, exist_ok=True)
            file_suffix = '_no_price.pdf' if no_price_requested else '.pdf'
            pdf_path = os.path.join(pdf_dir, f"{order.id}{file_suffix}")
            first_upload = not os.path.exists(pdf_path)
            with open(pdf_path, 'wb') as f:
                f.write(pdf_bytes)
            if no_price_requested:
                profile.pdf_no_price_path = pdf_path
            else:
                profile.pdf_path = pdf_path
        except Exception as file_error:
            # File write failed (common in cloud), but continue with DB save
            current_app.logger.warning(f"Failed to save PDF to file system: {file_error}")
            if no_price_requested:
                profile.pdf_no_price_path = None
            else:
                profile.pdf_path = None

        if no_price_requested:
            if profile.pdf_no_price_path:
                record_work_order_upload(order, pdf_bytes, first_upload=first_upload)
            else:
                set_work_order_release(order)
        db.session.commit()
        sync_order_snapshot(current_app.instance_path, order, user=order.user, pdf_available=True)

        return jsonify({'message': 'PDF uploaded', 'pdf_filename': pdf_filename, 'pdf_type': 'without_price' if no_price_requested else 'with_price'}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@order_bp.route('/<order_id>/pdf', methods=['GET'])
@jwt_required()
def get_order_pdf(order_id):
    """Download PDF for customer's own order"""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)

    order = Order.query.get(order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    if order.user_id != current_user_id and not current_user.is_admin:
        return jsonify({'error': 'Unauthorized'}), 403

    no_price_requested = request.args.get('without_price', '0').strip().lower() in ('1', 'true', 'yes')
    include_price_flag = request.args.get('include_price')
    if include_price_flag is not None:
        no_price_requested = str(include_price_flag).strip().lower() in ('0', 'false', 'no')

    from flask import send_file, Response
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
