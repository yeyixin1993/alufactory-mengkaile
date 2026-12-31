from sqlalchemy.orm import defer, joinedload, selectinload
from flask import Blueprint, request, jsonify, Response, current_app, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime
from app.models.user import db, User, Order, Profile, ProfileInventory, AccessoryInventory
from app.models.user import Cart
from app.models.user import normalize_membership_level
from app.order_utils import build_order_pdf_filename, to_east8_datetime
from app.order_snapshot import refresh_order_json
from app.order_pdf_jobs import pdf_status, queue_order_pdf
from app.routes.orders import sync_order_pdf_snapshot
from app.models.fulfillment import is_super_admin
from app.work_orders import (
    is_current_template, publish_owner_copy, read_work_order, released_ids,
    review_revision, set_work_order_release, work_order_path,
)
from app.pegboard_drawings import PegboardDrawing, attach_drawing_links
from io import BytesIO
from app.product_order_db import (
    query_order_snapshots,
    indexed_order_ids,
    find_order_ids_with_missing_item_details,
    update_product_order_task_progress,
    normalize_task_progress,
)
import uuid
import base64
import os
from collections import defaultdict
from app.profile_inventory import (
    ALLOWED_BAR_LENGTHS,
    INVENTORY_COLORS,
    PROFILE_COLORS,
    aggregate_public_stock,
    apply_inventory_records,
    build_inventory_xlsx,
    parse_inventory_xlsx,
    seed_profile_inventory,
)
from app.accessory_inventory import (
    ACCESSORY_FINISH_ID,
    apply_accessory_inventory_records,
    build_accessory_inventory_xlsx,
    parse_accessory_inventory_xlsx,
    seed_accessory_inventory,
    serialize_accessory_inventory,
)
from app.source_attribution import build_source_statistics, designer_usage

admin_bp = Blueprint('admin', __name__, url_prefix='/api/admin')

PAID_ORDER_STATUSES = ('confirmed', 'shipped', 'delivered')


def _profile_usage_from_order(order):
    totals = defaultdict(float)
    for item in list(order.items or []):
        if str(item.product_type or '').upper() != 'PROFILE':
            continue
        config = item.config if isinstance(item.config, dict) else {}
        variant_id = str(config.get('variantId') or config.get('variant_id') or item.product_id or 'unknown')
        color_id = str(config.get('colorId') or config.get('color_id') or 'natural')
        try:
            length_m = max(0.0, float(config.get('length') or 0) / 1000.0)
            quantity = max(0, int(item.quantity or 0))
        except (TypeError, ValueError):
            continue
        totals[(variant_id, color_id)] += length_m * quantity
    return totals


def _monthly_revenue_and_color_usage(orders):
    monthly_revenue = defaultdict(float)
    color_usage = defaultdict(float)
    for order in orders:
        if order.status not in PAID_ORDER_STATUSES:
            continue
        # Timestamps are stored in UTC but every admin screen renders them in
        # UTC+8, so bucket by the Beijing calendar month. Grouping by UTC would
        # push payments made in the first 8 hours of a month back into the
        # previous month (e.g. 10-01 00:30 as seen by the owner -> 2026-09).
        paid_moment = to_east8_datetime(order.paid_at or order.created_at or datetime.utcnow())
        month = paid_moment.strftime('%Y-%m')
        monthly_revenue[month] += float(order.total_amount or 0)
        for (_, color_id), meters in _profile_usage_from_order(order).items():
            if color_id != 'natural':
                color_usage[color_id] += meters
    return (
        [{'month': month, 'revenue': round(value, 2)} for month, value in sorted(monthly_revenue.items())],
        [
            {
                'color_id': color_id,
                'color_name': PROFILE_COLORS.get(color_id, color_id),
                'meters': round(meters, 3),
            }
            for color_id, meters in sorted(color_usage.items(), key=lambda item: (-item[1], item[0]))[:10]
        ],
    )

from functools import wraps

def admin_required(f):
    """Decorator to check if user is an active administrator"""
    @wraps(f)
    @jwt_required()
    def decorated_function(*args, **kwargs):
        current_user_id = get_jwt_identity()
        current_user = db.session.get(User, current_user_id)
        
        if not current_user or not current_user.is_active:
            return jsonify({'error': 'Account is inactive or not found'}), 403
        if not current_user.is_admin:
            return jsonify({'error': 'Admin access required'}), 403
        
        return f(*args, **kwargs)
    
    return decorated_function


def _protected_admin(user):
    # Legacy user management must not give another admin control of the owner.
    return user.is_admin and not is_super_admin(db.session.get(User, get_jwt_identity()))


@admin_bp.route('/users', methods=['GET'])
@admin_required
def get_all_users():
    """Get all users (admin only)"""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 50, type=int)
    phone = (request.args.get('phone', '', type=str) or '').strip()

    users_query = User.query
    if phone:
        users_query = users_query.filter(User.phone.like(f"%{phone}%"))

    users_paginated = users_query.paginate(page=page, per_page=per_page)
    
    return jsonify({
        'users': [user.to_dict() for user in users_paginated.items],
        'total': users_paginated.total,
        'pages': users_paginated.pages,
        'current_page': page
    }), 200


@admin_bp.route('/users/<user_id>/activate', methods=['POST'])
@admin_required
def activate_user(user_id):
    """Activate user account"""
    user = User.query.get(user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    if _protected_admin(user):
        return jsonify(error='仅超级管理员可管理后台账号。'), 403
    
    try:
        user.is_active = True
        user.updated_at = datetime.utcnow()
        db.session.commit()
        
        return jsonify({
            'message': 'User activated',
            'user': user.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/users/<user_id>/deactivate', methods=['POST'])
@admin_required
def deactivate_user(user_id):
    """Deactivate user account"""
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    if user.id == get_jwt_identity():
        return jsonify({'error': 'Cannot deactivate current admin account'}), 400
    if _protected_admin(user):
        return jsonify(error='仅超级管理员可管理后台账号。'), 403
    
    try:
        user.is_active = False
        user.updated_at = datetime.utcnow()
        db.session.commit()
        
        return jsonify({
            'message': 'User deactivated',
            'user': user.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/users/<user_id>/promote', methods=['POST'])
@admin_required
def promote_user(user_id):
    """Promote user to admin"""
    if not is_super_admin(db.session.get(User, get_jwt_identity())):
        return jsonify(error='仅超级管理员可授予完整后台权限。'), 403
    # The implicit single-admin owner would disappear after a second promotion.
    if not any(os.getenv(key, '').strip() for key in ('SUPER_ADMIN_USER_ID', 'ADMIN_OVERRIDE_PHONE')):
        return jsonify(error='请先配置 SUPER_ADMIN_USER_ID 或 ADMIN_OVERRIDE_PHONE 以保留超级管理员权限。'), 409
    user = User.query.get(user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    try:


        user.is_admin = True
        user.updated_at = datetime.utcnow()
        db.session.commit()
        
        return jsonify({
            'message': 'User promoted to admin',
            'user': user.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/users/<user_id>/membership', methods=['PUT'])
@admin_required
def update_membership(user_id):
    """Update user membership level"""
    user = User.query.get(user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    data = request.get_json()
    membership_level = normalize_membership_level(data.get('membership_level'))

    if membership_level not in ['standard', 'vip', 'vip_plus']:
        return jsonify({'error': 'Invalid membership level'}), 400
    
    try:
        user.membership_level = membership_level
        user.updated_at = datetime.utcnow()
        db.session.commit()
        


        return jsonify({
            'message': 'Membership updated',
            'user': user.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/users/<user_id>/reset-password', methods=['POST'])
@admin_required
def reset_user_password(user_id):
    """Reset user password"""
    user = User.query.get(user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    if _protected_admin(user):
        return jsonify(error='仅超级管理员可管理后台账号。'), 403
    
    data = request.get_json()
    new_password = data.get('new_password', '123456')
    
    try:
        user.set_password(new_password)
        user.updated_at = datetime.utcnow()
        db.session.commit()
        
        return jsonify({
            'message': 'Password reset successfully',
            'user': user.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/users/create', methods=['POST'])
@admin_required
def create_user():
    """Create a new user manually"""
    data = request.get_json()
    
    # Validation
    if not data or not data.get('username') or not data.get('phone') or not data.get('password'):
        return jsonify({'error': 'Missing required fields: username, phone, password'}), 400
    
    # Check if user already exists
    if User.query.filter_by(username=data['username']).first():
        return jsonify({'error': 'Username already exists'}), 409
    
    if User.query.filter_by(phone=data['phone']).first():
        return jsonify({'error': 'Phone number already registered'}), 409
    
    try:
        # Create new user
        user = User(
            username=data['username'],
            phone=data['phone'],
            email=data.get('email'),
            full_name=data.get('full_name', ''),
            membership_level='standard',
            is_active=True
        )
        user.set_password(data['password'])
        
        db.session.add(user)
        db.session.commit()
        
        return jsonify({
            'message': 'User created successfully',
            'user': user.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/users/<user_id>/delete', methods=['DELETE'])
@admin_required
def delete_user(user_id):
    """Delete user with admin password confirmation"""
    current_user_id = get_jwt_identity()
    current_user = User.query.get(current_user_id)
    
    if not current_user:
        return jsonify({'error': 'Admin user not found'}), 404
    
    # Get target user
    target_user = User.query.get(user_id)
    if not target_user:
        return jsonify({'error': 'User not found'}), 404
    
    # Prevent admin from deleting themselves
    if current_user.id == target_user.id:
        return jsonify({'error': 'Cannot delete your own account'}), 400
    if _protected_admin(target_user):
        return jsonify(error='仅超级管理员可管理后台账号。'), 403
    
    # Verify admin password
    data = request.get_json()
    admin_password = data.get('admin_password')
    
    if not admin_password:
        return jsonify({'error': 'Admin password is required'}), 400
    
    if not current_user.check_password(admin_password):
        return jsonify({'error': 'Invalid admin password'}), 401
    
    try:
        # Delete the user (cascade will handle related records)
        db.session.delete(target_user)
        db.session.commit()
        
        return jsonify({
            'message': 'User deleted successfully',
            'deleted_user_id': user_id
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/orders', methods=['GET'])
@admin_required
def get_all_orders():
    """Get all orders (admin only)"""
    try:
        page = max(1, request.args.get('page', 1, type=int))
        per_page = min(100, max(1, request.args.get('per_page', 20, type=int)))
        status = request.args.get('status')
        
        query = Order.query.options(defer(Order.order_json), selectinload(Order.pdf_job),
                                    selectinload(Order.owner_copy_version))
        if status:
            query = query.filter_by(status=status)
        
        orders_paginated = query.order_by(Order.created_at.desc(), Order.id.desc()).paginate(page=page, per_page=per_page, error_out=False)
        
        fingerprints = {
            order.duplicate_fingerprint for order in orders_paginated.items
            if order.duplicate_fingerprint
        }
        duplicate_groups = {}
        if fingerprints:
            matching_orders = db.session.query(Order.id, Order.order_number, Order.user_id, Order.duplicate_fingerprint).filter(Order.duplicate_fingerprint.in_(fingerprints)).all()
            for matching_order in matching_orders:
                key = (str(matching_order.user_id), matching_order.duplicate_fingerprint)
                duplicate_groups.setdefault(key, []).append(matching_order)

        users = {user.id: user for user in User.query.filter(User.id.in_({order.user_id for order in orders_paginated.items})).all()}
        orders_data = []
        released = released_ids(orders_paginated.items)
        for order in orders_paginated.items:
            order_dict = order.to_dict(summary_only=True)
            user = users.get(order.user_id)

            pdf_dir = os.path.join(current_app.instance_path, 'order_pdfs')
            pdf_path = os.path.join(pdf_dir, f"{order.id}.pdf")
            state = pdf_status(order, order.pdf_job)
            order_dict['pdf_status'] = state
            pdf_available = state['with_price'] if order.pdf_job else os.path.exists(pdf_path)
            work_path = work_order_path(order)
            pdf_no_price_available = (work_path.is_file() if not order.pdf_job or work_path.name.endswith('_work_order.pdf')
                                      else state['without_price'])

            order_dict['user'] = {
                'id': user.id if user else None,
                'username': user.username if user else None,
                'phone': user.phone if user else None,
                'full_name': user.full_name if user else None,
            }
            order_dict['customer_phone'] = order.phone
            duplicate_matches = duplicate_groups.get(
                (str(order.user_id), order.duplicate_fingerprint),
                [],
            )
            order_dict['duplicate_count'] = len(duplicate_matches)
            order_dict['is_duplicate'] = len(duplicate_matches) > 1
            order_dict['duplicate_order_ids'] = [str(match.id) for match in duplicate_matches]
            order_dict['duplicate_order_numbers'] = [match.order_number for match in duplicate_matches]
            order_dict['pdf'] = {
                'filename': build_order_pdf_filename(order),
                'available': pdf_available,
                'url': f"/api/admin/orders/{order.id}/pdf" if pdf_available else None,
                'no_price_filename': (build_order_pdf_filename(order)[:-4] + '_no_price.pdf') if build_order_pdf_filename(order).lower().endswith('.pdf') else (build_order_pdf_filename(order) + '_no_price.pdf'),
                'no_price_available': pdf_no_price_available,
                'staff_available': pdf_no_price_available and order.id in released,
                'no_price_url': f"/api/admin/orders/{order.id}/pdf?without_price=1" if pdf_no_price_available else None,
            }

            orders_data.append(order_dict)

        attach_drawing_links(orders_data)
        return jsonify({
            'orders': orders_data,
            'total': orders_paginated.total,
            'pages': orders_paginated.pages,
            'current_page': page
        }), 200
    except Exception as e:
        import traceback
        current_app.logger.error(f'Orders error: {traceback.format_exc()}')
        return jsonify({'error': f'Failed to load orders: {str(e)}'}), 500


@admin_bp.route('/orders/<order_id>/json', methods=['GET'])
@admin_required
def get_order_json(order_id):
    order = db.get_or_404(Order, order_id)
    if not order.order_json or not order.duplicate_fingerprint:
        refresh_order_json(order)
        db.session.commit()
    snapshot = order.order_json
    if 'designer_usage' not in snapshot:
        # Project the legacy metadata for review without rewriting an archived order.
        usage = designer_usage(row.get('config') for row in snapshot.get('items', []) if isinstance(row, dict))
        snapshot = {**snapshot, 'designer_usage': usage}
    return jsonify({'id': order.id, 'order_number': order.order_number,
                    'print_options': order.pdf_job.options if order.pdf_job else {},
                    'print_date': to_east8_datetime(order.created_at).date().isoformat(),
                    'order_json': snapshot, 'duplicate_fingerprint': order.duplicate_fingerprint})


@admin_bp.route('/orders/<order_id>/pegboard-drawings/<drawing_id>/<file_type>', methods=['GET'])
@admin_required
def download_pegboard_drawing(order_id, drawing_id, file_type):
    if file_type not in ('dwg', 'pdf'):
        return jsonify({'error': 'Unknown drawing format'}), 404
    drawing = PegboardDrawing.query.filter_by(order_id=order_id, id=drawing_id).first_or_404()
    name = f'{drawing.order.order_number}-pegboard-{drawing.id[:8]}.{file_type}'
    response = send_file(BytesIO(getattr(drawing, file_type)), as_attachment=True, download_name=name,
                         mimetype='application/pdf' if file_type == 'pdf' else 'image/vnd.dwg',
                         etag=getattr(drawing, file_type + '_sha256'))
    response.headers['Cache-Control'] = 'private, no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


@admin_bp.route('/orders/<order_id>/pdf', methods=['GET'])
@admin_required
def get_order_pdf(order_id):
    """Get profile PDF associated with an order's user"""
    order = Order.query.get(order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404

    no_price_requested = request.args.get('without_price', '0').strip().lower() in ('1', 'true', 'yes')
    include_price_flag = request.args.get('include_price')
    if include_price_flag is not None:
        no_price_requested = str(include_price_flag).strip().lower() in ('0', 'false', 'no')

    pdf_dir = os.path.join(current_app.instance_path, 'order_pdfs')
    pdf_path = work_order_path(order) if no_price_requested else os.path.join(pdf_dir, f"{order.id}.pdf")
    if order.pdf_job and not str(pdf_path).endswith('_work_order.pdf'):
        state = pdf_status(order, order.pdf_job)
        if not state['without_price' if no_price_requested else 'with_price']:
            return jsonify(error='PDF not ready for the current order'), 404
    if os.path.exists(pdf_path):
        base_filename = build_order_pdf_filename(order)
        filename = base_filename[:-4] + '_no_price.pdf' if no_price_requested and base_filename.lower().endswith('.pdf') else (f"{base_filename}_no_price.pdf" if no_price_requested else base_filename)
        return send_file(pdf_path, mimetype='application/pdf', as_attachment=False, download_name=filename)

    if no_price_requested:
        return jsonify({'error': 'No-price PDF not found for this order'}), 404

    return jsonify({'error': 'PDF not found for this order'}), 404


@admin_bp.get('/orders/<order_id>/work-order/source')
@admin_required
def work_order_source(order_id):
    if not is_super_admin(db.session.get(User, get_jwt_identity())):
        return jsonify(error='仅超级管理员可补生成工单。'), 403
    order = db.get_or_404(Order, order_id)
    if not order.duplicate_fingerprint:
        return jsonify(error='订单快照缺失，无法生成工单。'), 409
    revision = review_revision(order, read_work_order(order, preview=True) or b'')
    response = jsonify(order=order.to_dict(), revision=revision)
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@admin_bp.route('/orders/<order_id>/work-order', methods=['GET', 'POST', 'PUT', 'DELETE'])
@admin_required
def review_work_order(order_id):
    """Preview exactly the no-price file that would be shared with staff."""
    if not is_super_admin(db.session.get(User, get_jwt_identity())):
        return jsonify(error='仅超级管理员可审核工单。'), 403
    # A concurrent edit must not bind an old preview to a newer job revision.
    query = Order.query.options(defer(Order.order_json), joinedload(Order.pdf_job),
                                joinedload(Order.owner_copy_version), joinedload(Order.work_order_release))
    if request.method != 'GET':
        query = query.with_for_update()
    order = query.filter_by(id=order_id).first_or_404()
    if request.method == 'DELETE':
        set_work_order_release(order)
        db.session.commit()
        return jsonify(staff_available=False)

    content = read_work_order(order, preview=True)
    if content is None and request.method != 'POST':
        return jsonify(error='找不到无价工单 PDF。'), 404
    if not order.duplicate_fingerprint:
        return jsonify(error='该订单缺少快照，请重新加载订单后再试。'), 409
    revision = review_revision(order, content or b'')
    if request.method == 'GET':
        response = send_file(BytesIO(content), mimetype='application/pdf', etag=revision)
        response.headers['Cache-Control'] = 'private, no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        return response

    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get('revision') != revision:
        return jsonify(error='工单内容已变化，请重新核对。'), 409
    if request.method == 'POST':
        try:
            generated = base64.b64decode(data.get('pdf_base64'), validate=True)
        except (ValueError, TypeError):
            return jsonify(error='工单 PDF 数据无效。'), 400
        if not is_current_template(order, generated):
            return jsonify(error='请选择本订单生成的无价工单。'), 400
        try:
            publish_owner_copy(order, generated)
        except OSError:
            db.session.rollback()
            current_app.logger.exception('Work order storage failed')
            return jsonify(error='保存工单失败，请检查后台文件存储。'), 500
    else:
        set_work_order_release(order, content)
    db.session.commit()
    return jsonify(staff_available=True)


@admin_bp.route('/carts', methods=['GET'])
@admin_required
def get_all_carts():
    """Get all user carts (admin only)."""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 50, type=int)

        carts_paginated = Cart.query.order_by(Cart.updated_at.desc()).paginate(page=page, per_page=per_page)

        carts_data = []
        for cart in carts_paginated.items:
            user = User.query.get(cart.user_id)
            cart_dict = cart.to_dict()
            carts_data.append({
                'cart': cart_dict,
                'item_count': len(cart_dict.get('items', [])),
                'user': {
                    'id': user.id if user else cart.user_id,
                    'username': user.username if user else None,
                    'phone': user.phone if user else None,
                }
            })

        return jsonify({
            'carts': carts_data,
            'total': carts_paginated.total,
            'pages': carts_paginated.pages,
            'current_page': page
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/carts/<user_id>', methods=['GET'])
@admin_required
def get_user_cart(user_id):
    """Get a specific user's cart snapshot (admin only)."""
    user = User.query.get(user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404

    cart = Cart.query.filter_by(user_id=user_id).first()
    if not cart:
        return jsonify({
            'user': {
                'id': user.id,
                'username': user.username,
                'phone': user.phone,
            },
            'cart': {
                'id': None,
                'user_id': user.id,
                'items': [],
                'total_price': 0,
                'created_at': None,
                'updated_at': None,
            },
            'item_count': 0
        }), 200

    cart_dict = cart.to_dict()
    return jsonify({
        'user': {
            'id': user.id,
            'username': user.username,
            'phone': user.phone,
        },
        'cart': cart_dict,
        'item_count': len(cart_dict.get('items', []))
    }), 200


@admin_bp.route('/orders/<order_id>/status', methods=['PUT'])
@admin_required
def update_order_status(order_id):
    """Update order status"""
    order = Order.query.get(order_id)
    if not order:
        return jsonify({'error': 'Order not found'}), 404
    
    data = request.get_json()
    status = data.get('status')
    
    if status not in ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']:
        return jsonify({'error': 'Invalid status'}), 400
    
    try:
        order.status = status
        
        if status == 'confirmed':
            order.paid_at = datetime.utcnow()
        elif status == 'shipped':
            order.shipped_at = datetime.utcnow()
        elif status == 'delivered':
            order.delivered_at = datetime.utcnow()
        elif status == 'cancelled':
            order.cancelled_at = datetime.utcnow()
        
        if 'tracking_number' in data:
            order.tracking_number = data['tracking_number']
        
        if 'memo' in data and order.memo != data['memo']:
            order.memo = data['memo']
            refresh_order_json(order)
            queue_order_pdf(order, {})
        
        if 'admin_memo' in data:
            order.admin_memo = data['admin_memo']
        
        order.updated_at = datetime.utcnow()
        db.session.commit()
        sync_order_pdf_snapshot(order_id, refresh_items=True)
        
        return jsonify({
            'message': 'Order status updated',
            'order': order.to_dict()
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/product-orders', methods=['GET'])
@admin_required
def get_product_orders():
    """Get category-specific order snapshots from standalone product order database"""
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 50, type=int)
        status = request.args.get('status')
        category = request.args.get('category')

        # Backfill legacy rows that were created before item detail fields were introduced.
        missing_detail_order_ids = find_order_ids_with_missing_item_details(
            current_app.instance_path,
            category_code=category,
            limit=300,
        )
        for order_id in missing_detail_order_ids:
            sync_order_pdf_snapshot(order_id, refresh_items=True)

        entries, total = query_order_snapshots(
            current_app.instance_path,
            category_code=category,
            status=status,
            page=page,
            per_page=per_page,
        )

        if total == 0:
            # Repair missing entries only. Rebuilding current rows invalidates
            # staff task IDs and can erase the worker's PDF availability flag.
            indexed = indexed_order_ids(current_app.instance_path)
            for order_id, in db.session.query(Order.id):
                if order_id not in indexed:
                    sync_order_pdf_snapshot(order_id, refresh_items=True)

            entries, total = query_order_snapshots(
                current_app.instance_path,
                category_code=category,
                status=status,
                page=page,
                per_page=per_page,
            )

        attach_drawing_links(entries)
        pages = (total + per_page - 1) // per_page if per_page > 0 else 0
        return jsonify({
            'orders': entries,
            'total': total,
            'pages': pages,
            'current_page': page,
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/product-orders/<int:entry_id>/task-progress', methods=['PUT'])
@admin_required
def update_product_order_progress(entry_id):
    """Update task progress for a product-order snapshot row"""
    data = request.get_json() or {}
    task_progress = data.get('task_progress')

    if task_progress is None:
        return jsonify({'error': 'task_progress is required'}), 400

    normalized_progress = normalize_task_progress(task_progress)
    if normalized_progress not in ['started', 'in_progress', 'finished']:
        return jsonify({'error': 'Invalid task_progress'}), 400

    try:
        updated_row = update_product_order_task_progress(
            current_app.instance_path,
            entry_id=entry_id,
            task_progress=normalized_progress,
        )
        if not updated_row:
            return jsonify({'error': 'Product order entry not found'}), 404

        return jsonify({
            'message': 'Task progress updated',
            'order': updated_row,
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@admin_bp.route('/statistics', methods=['GET'])
@admin_required
def get_statistics():
    """Get admin dashboard statistics"""
    try:
        total_users = User.query.count()
        active_users = User.query.filter_by(is_active=True).count()
        total_orders = Order.query.count()
        pending_orders = Order.query.filter_by(status='pending').count()
        paid_orders = Order.query.filter(Order.status.in_(['confirmed', 'shipped', 'delivered'])).count()
        shipped_orders = Order.query.filter_by(status='shipped').count()
        delivered_orders = Order.query.filter_by(status='delivered').count()
        
        total_revenue = db.session.query(db.func.sum(Order.total_amount)).filter(
            Order.status.in_(PAID_ORDER_STATUSES)
        ).scalar() or 0
        all_orders = Order.query.all()
        monthly_revenue, top_profile_colors = _monthly_revenue_and_color_usage(all_orders)
        source_statistics = build_source_statistics(all_orders)
        
        return jsonify({
            'total_users': total_users,
            'active_users': active_users,
            'total_orders': total_orders,
            'pending_orders': pending_orders,
            'paid_orders': paid_orders,
            'shipped_orders': shipped_orders,
            'delivered_orders': delivered_orders,
            'total_revenue': float(total_revenue),
            'monthly_revenue': monthly_revenue,
            'top_profile_colors': top_profile_colors,
            'source_statistics': source_statistics,
        }), 200
    except Exception as e:
        import traceback
        current_app.logger.error(f'Statistics error: {traceback.format_exc()}')
        return jsonify({'error': f'Failed to load statistics: {str(e)}'}), 500


@admin_bp.route('/profile-pricing', methods=['GET'])
@admin_required
def get_profile_pricing_admin():
    from app.profile_pricing import pricing_snapshot
    return jsonify({'pricing': pricing_snapshot()}), 200


@admin_bp.route('/profile-pricing', methods=['PUT'])
@admin_required
def update_profile_pricing_admin():
    from app.profile_pricing import update_settings
    try:
        return jsonify({'pricing': update_settings(request.get_json(silent=True))}), 200
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400


@admin_bp.route('/profile-pricing/refresh', methods=['POST'])
@admin_required
def refresh_profile_pricing_admin():
    from app.profile_pricing import refresh_market
    pricing, success = refresh_market(force=True)
    if not success and pricing['lastError']:
        return jsonify({'pricing': pricing, 'error': pricing['lastError']}), 502
    return jsonify({'pricing': pricing}), 200


@admin_bp.route('/profile-inventory', methods=['GET'])
@admin_required
def get_profile_inventory_admin():
    seed_profile_inventory()
    rows = ProfileInventory.query.filter(
        ProfileInventory.color_id.in_(INVENTORY_COLORS),
        ProfileInventory.bar_length_m.in_(ALLOWED_BAR_LENGTHS),
    ).order_by(
        ProfileInventory.variant_id.asc(),
        ProfileInventory.color_id.asc(),
        ProfileInventory.bar_length_m.asc(),
    ).all()
    return jsonify({
        'inventory': [row.to_dict() for row in rows],
        'public_totals': aggregate_public_stock(),
        'color_names': INVENTORY_COLORS,
    }), 200


@admin_bp.route('/profile-inventory/<int:inventory_id>', methods=['PUT'])
@admin_required
def update_profile_inventory(inventory_id):
    row = ProfileInventory.query.filter(
        ProfileInventory.id == inventory_id,
        ProfileInventory.color_id.in_(INVENTORY_COLORS),
        ProfileInventory.bar_length_m.in_(ALLOWED_BAR_LENGTHS),
    ).first()
    if not row:
        return jsonify({'error': 'Inventory row not found'}), 404
    data = request.get_json(silent=True) or {}
    try:
        bar_count = int(data.get('bar_count'))
    except (TypeError, ValueError):
        return jsonify({'error': 'bar_count must be an integer'}), 400
    if bar_count < 0:
        return jsonify({'error': 'bar_count cannot be negative'}), 400
    row.bar_count = bar_count
    row.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify({'inventory': row.to_dict()}), 200


@admin_bp.route('/profile-inventory/export', methods=['GET'])
@admin_required
def export_profile_inventory():
    seed_profile_inventory()
    rows = ProfileInventory.query.filter(
        ProfileInventory.color_id.in_(INVENTORY_COLORS),
        ProfileInventory.bar_length_m.in_(ALLOWED_BAR_LENGTHS),
    ).order_by(
        ProfileInventory.variant_id.asc(),
        ProfileInventory.color_id.asc(),
        ProfileInventory.bar_length_m.asc(),
    ).all()
    return send_file(
        build_inventory_xlsx(rows),
        as_attachment=True,
        download_name=f'型材库存-{datetime.utcnow().strftime("%Y%m%d")}.xlsx',
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )


@admin_bp.route('/profile-inventory/import', methods=['POST'])
@admin_required
def import_profile_inventory():
    upload = request.files.get('file')
    if upload is None or not upload.filename:
        return jsonify({'error': '请选择要上传的Excel文件'}), 400
    if not upload.filename.lower().endswith('.xlsx'):
        return jsonify({'error': '仅支持.xlsx格式'}), 400
    try:
        records = parse_inventory_xlsx(upload.stream)
        updated = apply_inventory_records(records)
        return jsonify({'message': '库存导入成功', 'updated': updated}), 200
    except (ValueError, KeyError, OSError) as error:
        db.session.rollback()
        return jsonify({'error': str(error)}), 400


@admin_bp.route('/accessory-inventory', methods=['GET'])
@admin_required
def get_accessory_inventory_admin():
    seed_accessory_inventory()
    rows = AccessoryInventory.query.filter_by(color_id=ACCESSORY_FINISH_ID).order_by(
        AccessoryInventory.accessory_id.asc(),
        AccessoryInventory.profile_size.asc(),
    ).all()
    return jsonify({
        'inventory': [serialize_accessory_inventory(row) for row in rows],
    }), 200


@admin_bp.route('/accessory-inventory/<int:inventory_id>', methods=['PUT'])
@admin_required
def update_accessory_inventory(inventory_id):
    row = AccessoryInventory.query.filter_by(
        id=inventory_id,
        color_id=ACCESSORY_FINISH_ID,
    ).first()
    if not row:
        return jsonify({'error': 'Inventory row not found'}), 404
    data = request.get_json(silent=True) or {}
    try:
        quantity = int(data.get('quantity'))
    except (TypeError, ValueError):
        return jsonify({'error': 'quantity must be an integer'}), 400
    if quantity < 0:
        return jsonify({'error': 'quantity cannot be negative'}), 400
    row.quantity = quantity
    row.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify({'inventory': serialize_accessory_inventory(row)}), 200


@admin_bp.route('/accessory-inventory/export', methods=['GET'])
@admin_required
def export_accessory_inventory():
    seed_accessory_inventory()
    rows = AccessoryInventory.query.filter_by(color_id=ACCESSORY_FINISH_ID).order_by(
        AccessoryInventory.accessory_id.asc(),
        AccessoryInventory.profile_size.asc(),
    ).all()
    return send_file(
        build_accessory_inventory_xlsx(rows),
        as_attachment=True,
        download_name=f'配件库存-{datetime.utcnow().strftime("%Y%m%d")}.xlsx',
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )


@admin_bp.route('/accessory-inventory/import', methods=['POST'])
@admin_required
def import_accessory_inventory():
    upload = request.files.get('file')
    if upload is None or not upload.filename:
        return jsonify({'error': '请选择要上传的Excel文件'}), 400
    if not upload.filename.lower().endswith('.xlsx'):
        return jsonify({'error': '仅支持.xlsx格式'}), 400
    try:
        records = parse_accessory_inventory_xlsx(upload.stream)
        updated = apply_accessory_inventory_records(records)
        return jsonify({'message': '配件库存导入成功', 'updated': updated}), 200
    except (ValueError, KeyError, OSError) as error:
        db.session.rollback()
        return jsonify({'error': str(error)}), 400


@admin_bp.route('/profiles', methods=['GET'])
@admin_required
def get_all_profiles():
    """Get all user profiles (admin only)"""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 50, type=int)
    user_id = request.args.get('user_id')  # Optional filter by user
    
    query = Profile.query
    if user_id:
        query = query.filter_by(user_id=user_id)
    
    profiles_paginated = query.order_by(Profile.created_at.desc()).paginate(page=page, per_page=per_page)
    
    profiles_data = []
    for profile in profiles_paginated.items:
        user = User.query.get(profile.user_id)
        profile_dict = profile.to_dict()
        profile_dict['user'] = {
            'id': user.id,
            'username': user.username,
            'phone': user.phone,
            'full_name': user.full_name,
        }
        profiles_data.append(profile_dict)
    
    return jsonify({
        'profiles': profiles_data,
        'total': profiles_paginated.total,
        'pages': profiles_paginated.pages,
        'current_page': page
    }), 200


@admin_bp.route('/profiles/<profile_id>', methods=['GET'])
@admin_required
def get_profile_details(profile_id):
    """Get profile details with full data"""
    profile = Profile.query.get(profile_id)
    if not profile:
        return jsonify({'error': 'Profile not found'}), 404
    
    user = User.query.get(profile.user_id)
    profile_dict = profile.to_dict(include_pdf_data=True)
    profile_dict['user'] = {
        'id': user.id,
        'username': user.username,
        'phone': user.phone,
        'full_name': user.full_name,
        'email': user.email,
    }
    
    return jsonify({
        'profile': profile_dict
    }), 200
