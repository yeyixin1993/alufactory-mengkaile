from flask import Blueprint, g, request, jsonify
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from datetime import datetime, timedelta
from app.models.fulfillment import FulfillmentAccount, STAFF_PREFIX, STAFF_USERNAME, is_super_admin
from app.models.user import db, User, Address
from app.security import get_public_encryption_material, get_request_json_secure
import uuid
import os
import hmac

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')


def _session_user(user):
    data = user.to_dict()
    if user.is_admin:
        data['admin_role'] = 'super_admin' if is_super_admin(user) else 'admin'
    return data


def _staff_login(data):
    username = data.get('username')
    password = data.get('password')
    if (not isinstance(username, str) or not STAFF_USERNAME.fullmatch(username.strip())
            or not isinstance(password, str) or not 12 <= len(password) <= 128):
        return jsonify(error='用户名或密码错误。'), 401
    account = FulfillmentAccount.query.filter_by(username=username.strip().lower()).first()
    if account is None or not account.check_password(password):
        return jsonify(error='用户名或密码错误。'), 401
    # Use the session version whose password was verified, even if the owner
    # concurrently resets the password during this login.
    token = create_access_token(
        identity=STAFF_PREFIX + account.id,
        additional_claims={'staff_version': account.session_version},
        expires_delta=timedelta(hours=12),
    )
    account.last_login = datetime.utcnow()
    db.session.commit()
    response = jsonify(user=account.session_user(), access_token=token)
    response.headers['Cache-Control'] = 'no-store'
    return response


def _is_override_admin_login(user, phone, password):
    """Optional admin login override using environment variables.

    When enabled and matched, ONLY the override password is accepted,
    regardless of the password hash stored in DB.
    """
    override_phone = (os.getenv('ADMIN_OVERRIDE_PHONE') or '').strip()
    override_password = os.getenv('ADMIN_OVERRIDE_PASSWORD') or ''

    if not override_phone or not override_password:
        return False

    if not user or not user.is_admin:
        return False

    if str(phone or '').strip() != override_phone:
        return False

    return hmac.compare_digest(str(password or ''), override_password)


def _is_override_admin_policy_active(user, phone):
    """Whether admin override policy should apply for this login attempt."""
    override_phone = (os.getenv('ADMIN_OVERRIDE_PHONE') or '').strip()
    override_password = os.getenv('ADMIN_OVERRIDE_PASSWORD') or ''
    if not override_phone or not override_password:
        return False
    if not user or not user.is_admin:
        return False
    return str(phone or '').strip() == override_phone


@auth_bp.route('/public-key', methods=['GET'])
def public_key():
    """Get public key for client-side payload encryption"""
    try:
        return jsonify(get_public_encryption_material()), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@auth_bp.route('/register', methods=['POST'])
def register():
    """Register a new user"""
    try:
        data = get_request_json_secure()
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    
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
            membership_level='standard'
        )
        user.set_password(data['password'])
        
        db.session.add(user)
        db.session.commit()
        
        # Create access token
        access_token = create_access_token(identity=user.id)
        
        return jsonify({
            'message': 'User registered successfully',
            'user': user.to_dict(),
            'access_token': access_token
        }), 201
    
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


def _authenticate_credentials(data):
    """Shared credential verification for user and admin login endpoints."""
    if not data or not data.get('phone') or not data.get('password'):
        return None, (jsonify({'error': 'Missing phone or password'}), 400)

    phone = data.get('phone')
    password = data.get('password')
    user = User.query.filter_by(phone=phone).first()

    override_policy_active = _is_override_admin_policy_active(user, phone)

    password_ok = False
    if override_policy_active:
        # Override mode: DB password is intentionally ignored.
        password_ok = _is_override_admin_login(user, phone, password)
    elif user and user.check_password(password):
        password_ok = True

    if not user or not password_ok:
        return None, (jsonify({'error': 'Invalid phone or password'}), 401)

    if not user.is_active:
        return None, (jsonify({'error': 'Account is inactive'}), 403)

    return user, None


@auth_bp.route('/login', methods=['POST'])
def login():
    """Login user"""
    try:
        data = get_request_json_secure()
    except ValueError as e:
        return jsonify({'error': str(e)}), 400

    user, err = _authenticate_credentials(data)
    if err:
        return err

    try:
        user.last_login = datetime.utcnow()
        db.session.commit()

        access_token = create_access_token(identity=user.id)

        return jsonify({
            'message': 'Login successful',
            'user': user.to_dict(),
            'access_token': access_token
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@auth_bp.route('/admin/login', methods=['POST'])
def admin_login():
    """Full admins use a phone. Fulfillment accounts use a separate username."""
    try:
        data = get_request_json_secure()
    except ValueError as e:
        return jsonify({'error': str(e)}), 400

    if 'username' in data:
        if 'phone' in data:
            return jsonify(error='请使用手机号或工单用户名登录。'), 400
        return _staff_login(data)
    user, err = _authenticate_credentials(data)
    if err:
        return err

    if not user.is_admin:
        return jsonify({'error': 'Admin access required'}), 403

    try:
        user.last_login = datetime.utcnow()
        db.session.commit()

        access_token = create_access_token(identity=user.id)

        return jsonify({
            'message': 'Admin login successful',
            'user': _session_user(user),
            'access_token': access_token
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user():
    """Get current user info"""
    if g.get('staff'):
        return jsonify(user=g.staff.session_user())
    user_id = get_jwt_identity()
    user = db.session.get(User, user_id)
    
    if not user:
        return jsonify({'error': 'User not found'}), 404
    if not user.is_active:
        return jsonify({'error': 'Account is inactive'}), 403
    
    return jsonify({
        'user': _session_user(user),
        'addresses': [addr.to_dict() for addr in user.addresses]
    }), 200


@auth_bp.route('/change-password', methods=['POST'])
@jwt_required()
def change_password():
    """Change user password"""
    user_id = get_jwt_identity()
    try:
        data = get_request_json_secure()
    except ValueError as e:
        return jsonify({'error': str(e)}), 400
    
    if not data or not data.get('old_password') or not data.get('new_password'):
        return jsonify({'error': 'Missing old_password or new_password'}), 400

    new_password = str(data.get('new_password') or '')
    if len(new_password.strip()) < 6:
        return jsonify({'error': 'New password must be at least 6 characters'}), 400
    
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'error': 'User not found'}), 404
    if not user.is_active:
        return jsonify({'error': 'Account is inactive'}), 403
    
    if not user.check_password(data['old_password']):
        return jsonify({'error': 'Old password is incorrect'}), 401
    
    try:
        user.set_password(data['new_password'])
        db.session.commit()
        
        return jsonify({'message': 'Password changed successfully'}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


@auth_bp.route('/logout', methods=['POST'])
@jwt_required()
def logout():
    if g.get('staff'):
        g.staff.revoke_sessions()
        db.session.commit()
    return jsonify({'message': 'Logout successful'}), 200
