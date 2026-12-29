"""Price-free order fulfillment and work sheets."""
from datetime import datetime
from io import BytesIO

from flask import Blueprint, current_app, g, jsonify, request, send_file
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy import or_
from sqlalchemy.orm import load_only

from app.models.user import db, User, Order
from app.fulfillment_preview import order_design_preview
from app.order_utils import build_order_pdf_filename, to_east8_isoformat
from app.product_order_db import update_snapshot_dispatch
from app.work_orders import read_work_order, released_ids, work_order_path


fulfillment_bp = Blueprint('fulfillment', __name__, url_prefix='/api/fulfillment')


@fulfillment_bp.before_request
@jwt_required()
def authorize():
    if request.method == 'OPTIONS' or g.get('staff'):
        return
    user = db.session.get(User, get_jwt_identity())
    if not user or not user.is_active or not user.is_admin:
        return jsonify(error='需要工单账号。'), 403


@fulfillment_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


# Never serialize order.to_dict() here. It includes payment details, invoice
# data, free-text notes and item configs with prices nested inside them.
_FIELDS = (
    Order.id, Order.order_number, Order.recipient_name, Order.phone, Order.province,
    Order.address_detail, Order.status, Order.shipping_method, Order.tracking_number,
)


def _query():
    return Order.query.options(load_only(*_FIELDS, Order.created_at))


def _row(order, released):
    return {
        **{field.key: getattr(order, field.key) for field in _FIELDS},
        'created_at': to_east8_isoformat(order.created_at),
        'pdf_available': order.id in released and work_order_path(order).is_file(),
    }


def _dispatch_result(order_id, now):
    db.session.commit()
    order = _query().filter_by(id=order_id).first_or_404()
    update_snapshot_dispatch(current_app.instance_path, order.id, order.status, order.tracking_number, now)
    return jsonify(order=_row(order, released_ids([order])))


@fulfillment_bp.get('/orders')
def orders():
    page = max(1, request.args.get('page', 1, type=int))
    per_page = min(100, max(1, request.args.get('per_page', 20, type=int)))
    query = _query()
    status = request.args.get('status')
    if status:
        query = query.filter_by(status=status)
    q = request.args.get('q', '').strip()
    if q:
        if len(q) > 100:
            return jsonify(error='查询内容过长。'), 400
        query = query.filter(or_(*(column.contains(q, autoescape=True) for column in (
            Order.order_number, Order.recipient_name, Order.phone, Order.tracking_number,
        ))))
    result = query.order_by(Order.created_at.desc(), Order.id.desc()).paginate(
        page=page, per_page=per_page, error_out=False)
    released = released_ids(result.items)
    return jsonify(orders=[_row(order, released) for order in result.items],
                   page=page, total=result.total, pages=result.pages)


@fulfillment_bp.put('/orders/<order_id>/tracking')
def tracking(order_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'tracking_number', 'previous_tracking_number'}:
        return jsonify(error='只能更新物流单号，请先刷新订单。'), 400
    number, previous = data['tracking_number'], data['previous_tracking_number']
    if (not isinstance(previous, str) or not isinstance(number, str) or not number.isprintable()
            or not 1 <= len(number.strip()) <= 100 or '<' in number or '>' in number):
        return jsonify(error='请输入有效的物流单号，最长 100 个字符。'), 400
    number = number.strip()
    # Compare and update atomically so two workers cannot silently overwrite one another.
    match = Order.tracking_number == previous
    if not previous:
        match = or_(match, Order.tracking_number.is_(None))
    now = datetime.utcnow()
    changed = Order.query.filter(Order.id == order_id, match).update(
        {Order.tracking_number: number, Order.updated_at: now}, synchronize_session=False)
    if not changed:
        db.session.rollback()
        if not _query().filter_by(id=order_id).first():
            return jsonify(error='订单不存在。'), 404
        return jsonify(error='物流单号已有变化，请刷新后再试。'), 409
    return _dispatch_result(order_id, now)


@fulfillment_bp.put('/orders/<order_id>/status')
def ship_order(order_id):
    if request.get_json(silent=True) != {'status': 'shipped'}:
        return jsonify(error='只能将已付款订单标记为已发货。'), 400
    # Check the current state in the write itself. A retry or a stale tab
    # cannot replace the shipment time or advance a cancelled order.
    now = datetime.utcnow()
    changed = Order.query.filter_by(id=order_id, status='confirmed').update(
        {Order.status: 'shipped', Order.shipped_at: now, Order.updated_at: now},
        synchronize_session=False)
    if not changed:
        db.session.rollback()
        if not _query().filter_by(id=order_id).first():
            return jsonify(error='订单不存在。'), 404
        return jsonify(error='仅已付款订单可标记为已发货，请刷新订单。'), 409
    return _dispatch_result(order_id, now)


@fulfillment_bp.get('/orders/<order_id>/pdf')
def download_pdf(order_id):
    # No query parameter, user-profile fallback or legacy export can select a priced file.
    order = Order.query.options(load_only(Order.id, Order.order_number, Order.duplicate_fingerprint)
                                ).filter_by(id=order_id).first()
    data = read_work_order(order) if order else None
    if data is None:
        return jsonify(error='暂无可下载的工单，请联系管理员。'), 404
    return send_file(BytesIO(data), mimetype='application/pdf', as_attachment=True,
                     download_name=build_order_pdf_filename(order)[:-4] + '_no_price.pdf')


@fulfillment_bp.get('/orders/<order_id>/design-preview')
def design_preview(order_id):
    order = Order.query.options(load_only(Order.id, Order.order_number)).filter_by(id=order_id).first()
    if not order:
        return jsonify(error='订单不存在。'), 404
    return jsonify(id=order.id, order_number=order.order_number, **order_design_preview(order.items))
