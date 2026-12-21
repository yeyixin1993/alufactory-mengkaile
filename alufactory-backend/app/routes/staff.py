"""Owner-only management of fulfillment identities."""
import secrets

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy.exc import IntegrityError

from app.models.fulfillment import FulfillmentAccount, STAFF_USERNAME, is_super_admin
from app.models.user import User, db
from app.security import get_request_json_secure


staff_bp = Blueprint('staff', __name__, url_prefix='/api/admin/staff')


@staff_bp.before_request
@jwt_required()
def require_owner():
    if request.method != 'OPTIONS' and not is_super_admin(db.session.get(User, get_jwt_identity())):
        return jsonify(error='仅超级管理员可管理工单账号。'), 403


@staff_bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@staff_bp.errorhandler(IntegrityError)
def duplicate_username(_error):
    db.session.rollback()
    return jsonify(error='工单用户名已存在。'), 409


def _credentials(create=False):
    data = get_request_json_secure()
    if set(data) != ({'username', 'password'} if create else {'password'}):
        raise ValueError('请检查提交的账号信息。')
    username = data.get('username', '')
    if create and (not isinstance(username, str) or not STAFF_USERNAME.fullmatch(username.strip())):
        raise ValueError('用户名需以英文字母开头，限 3–40 位字母、数字、下划线、点或短横线。')
    password = data['password']
    if not isinstance(password, str) or not 12 <= len(password) <= 128 or password.strip() != password:
        raise ValueError('密码需为 12–128 个字符，首尾不能留空格。')
    return username.strip().lower(), password


def _add_account(username, password):
    account = FulfillmentAccount(username=username)
    account.set_password(password)
    db.session.add(account)
    return account


@staff_bp.get('')
def accounts():
    rows = FulfillmentAccount.query.order_by(FulfillmentAccount.username).all()
    return jsonify(accounts=[row.summary() for row in rows])


@staff_bp.post('')
def create_account():
    try:
        account = _add_account(*_credentials(create=True))
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    db.session.commit()
    return jsonify(account=account.summary()), 201


@staff_bp.post('/initialize')
def initialize_accounts():
    if FulfillmentAccount.query.first():
        return jsonify(error='已有工单账号，请单独新增或重置密码。'), 409
    credentials = []
    for username in ('factory01', 'factory02'):
        password = secrets.token_urlsafe(18)
        _add_account(username, password)
        credentials.append({'username': username, 'password': password})
    db.session.commit()
    return jsonify(accounts=credentials), 201


@staff_bp.post('/<account_id>/reset-password')
def reset_password(account_id):
    account = db.session.get(FulfillmentAccount, account_id)
    if account is None:
        return jsonify(error='工单账号不存在。'), 404
    try:
        _, password = _credentials()
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    account.set_password(password)
    db.session.commit()
    return jsonify(account=account.summary())


@staff_bp.delete('/<account_id>')
def delete_account(account_id):
    account = db.session.get(FulfillmentAccount, account_id)
    if account is None:
        return jsonify(error='工单账号不存在。'), 404
    db.session.delete(account)
    db.session.commit()
    return jsonify(deleted=True)
