"""Staff identities are deliberately separate from customers and full administrators."""
from datetime import datetime
import os
import re
import secrets
from uuid import uuid4

from flask import g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from app.models.user import db, User
from app.order_utils import to_east8_isoformat


STAFF_PREFIX = 'fulfillment:'
STAFF_USERNAME = re.compile(r'[a-zA-Z][a-zA-Z0-9_.-]{2,39}')


def is_super_admin(user):
    """Only an existing full admin can own the staff console."""
    if not user or not user.is_active or not user.is_admin:
        return False
    owner_id = os.getenv('SUPER_ADMIN_USER_ID', '').strip()
    if owner_id:
        return user.id == owner_id
    owner_phone = os.getenv('ADMIN_OVERRIDE_PHONE', '').strip()
    if owner_phone:
        return user.phone == owner_phone
    # Legacy single-admin installations need no migration. With multiple admins
    # require an explicit selection, including when another admin is inactive.
    return not db.session.query(User.id).filter(User.is_admin.is_(True), User.id != user.id).first()


class FulfillmentAccount(db.Model):
    __tablename__ = 'fulfillment_accounts'

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    username = db.Column(db.String(40), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    session_version = db.Column(db.String(32), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    last_login = db.Column(db.DateTime)

    def revoke_sessions(self):
        self.session_version = secrets.token_hex(16)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)
        self.revoke_sessions()

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def summary(self):
        return {
            'id': self.id, 'username': self.username,
            'created_at': to_east8_isoformat(self.created_at),
            'last_login': to_east8_isoformat(self.last_login),
        }

    def session_user(self):
        return {
            'id': STAFF_PREFIX + self.id, 'username': self.username,
            'admin_role': 'fulfillment', 'is_admin': False, 'is_active': True,
        }


def restrict_staff_tokens(jwt):
    # Enforce the allowlist on every JWT-protected route, including optional
    # customer JWTs. A staff subject is never a users.id or a full admin.
    allowed = {
        'auth.get_current_user', 'auth.logout', 'fulfillment.orders',
        'fulfillment.tracking', 'fulfillment.download_pdf',
        'fulfillment.ship_order', 'fulfillment.design_preview',
    }

    @jwt.token_verification_loader
    def verify_staff(_header, claims):
        subject = claims['sub']
        if not subject.startswith(STAFF_PREFIX):
            return True
        if request.endpoint not in allowed:
            return False
        account = db.session.get(FulfillmentAccount, subject[len(STAFF_PREFIX):])
        if account is None or claims.get('staff_version') != account.session_version:
            return False
        g.staff = account
        return True

    @jwt.token_verification_failed_loader
    def staff_denied(_header, _claims):
        return jsonify(error='登录已失效或没有访问权限。'), 403
