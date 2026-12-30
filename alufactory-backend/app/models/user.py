from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.mysql import LONGTEXT
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
import uuid
from app.order_utils import to_east8_isoformat

db = SQLAlchemy()


def normalize_membership_level(value):
    raw = str(value or '').strip().lower()

    if raw in ('vip_plus', 'vip+', 'vip plus', 'vipp', 'vplus', '会员plus', '高级vip'):
        return 'vip_plus'
    if raw in ('vip', '会员', '会员vip'):
        return 'vip'
    return 'standard'

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    username = db.Column(db.String(80), unique=True, nullable=False)
    phone = db.Column(db.String(20), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=True)
    password_hash = db.Column(db.String(255), nullable=False)
    
    # Profile info
    full_name = db.Column(db.String(120), nullable=True)
    invoice_info = db.Column(db.JSON, nullable=True)
    membership_level = db.Column(db.String(50), default='standard')  # standard, vip, vip_plus
    membership_points = db.Column(db.Integer, default=0)
    
    # Account status
    is_active = db.Column(db.Boolean, default=True)
    is_admin = db.Column(db.Boolean, default=False)
    
    # Timestamps
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_login = db.Column(db.DateTime, nullable=True)
    
    # Relationships
    addresses = db.relationship('Address', backref='user', lazy=True, cascade='all, delete-orphan')
    orders = db.relationship('Order', backref='user', lazy=True, cascade='all, delete-orphan')
    cart = db.relationship('Cart', backref='user', uselist=False, cascade='all, delete-orphan')
    
    def set_password(self, password):
        self.password_hash = generate_password_hash(password)
    
    def check_password(self, password):
        return check_password_hash(self.password_hash, password)
    
    def to_dict(self, include_password=False):
        normalized_level = normalize_membership_level(self.membership_level)
        data = {
            'id': self.id,
            'username': self.username,
            'phone': self.phone,
            'email': self.email,
            'full_name': self.full_name,
            'invoice_info': self.invoice_info or {'title': '', 'tax_number': '', 'email': ''},
            'membership_level': normalized_level,
            'membership_points': self.membership_points,
            'is_active': self.is_active,
            'is_admin': self.is_admin,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
            'last_login': self.last_login.isoformat() if self.last_login else None,
            'addresses': [addr.to_dict() for addr in self.addresses],
        }
        return data


class Address(db.Model):
    __tablename__ = 'addresses'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    
    recipient_name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    province = db.Column(db.String(50), nullable=False)
    detail = db.Column(db.Text, nullable=False)
    
    is_default = db.Column(db.Boolean, default=False)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'recipient_name': self.recipient_name,
            'phone': self.phone,
            'province': self.province,
            'detail': self.detail,
            'is_default': self.is_default,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
        }


class Cart(db.Model):
    __tablename__ = 'carts'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False, unique=True)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    items = db.relationship('CartItem', backref='cart', lazy=True, cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'items': [item.to_dict() for item in self.items],
            'total_price': sum(item.total_price for item in self.items),
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
        }


class CartItem(db.Model):
    __tablename__ = 'cart_items'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    cart_id = db.Column(db.String(36), db.ForeignKey('carts.id'), nullable=False)
    
    product_id = db.Column(db.String(50), nullable=False)
    product_name = db.Column(db.String(255), nullable=False)
    product_type = db.Column(db.String(50), nullable=False)
    
    quantity = db.Column(db.Integer, default=1, nullable=False)
    unit_price = db.Column(db.Float, nullable=False)
    total_price = db.Column(db.Float, nullable=False)
    
    # Config stored as JSON for complex product configurations
    config = db.Column(db.JSON, nullable=True)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'product_id': self.product_id,
            'product_name': self.product_name,
            'product_type': self.product_type,
            'quantity': self.quantity,
            'unit_price': self.unit_price,
            'total_price': self.total_price,
            'config': self.config,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
        }


class Order(db.Model):
    __tablename__ = 'orders'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_number = db.Column(db.String(50), unique=True, nullable=False)  # User-friendly order number
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False)
    
    # Shipping address at order time
    address_id = db.Column(db.String(36), nullable=True)  # Reference to original address ID
    recipient_name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    province = db.Column(db.String(50), nullable=False)
    address_detail = db.Column(db.Text, nullable=False)
    
    # Order totals
    subtotal = db.Column(db.Float, default=0)
    shipping_fee = db.Column(db.Float, default=0)
    total_amount = db.Column(db.Float, nullable=False)
    shipping_method = db.Column(db.String(50), nullable=True)  # standard / sf / anneng
    overlength_fee = db.Column(db.Float, default=0)  # 超长费
    invoice_type = db.Column(db.String(20), default='none', nullable=True)
    invoice_rate = db.Column(db.Float, default=0)
    invoice_fee = db.Column(db.Float, default=0)
    invoice_info = db.Column(db.JSON, nullable=True)

    # Canonical content snapshot for admin JSON review and accidental-duplicate detection.
    order_json = db.Column(db.JSON, nullable=True)
    duplicate_fingerprint = db.Column(db.String(64), nullable=True, index=True)
    
    # Status: pending, confirmed, shipped, delivered, cancelled
    status = db.Column(db.String(50), default='pending', nullable=False)

    # Payment snapshot
    payment_method = db.Column(db.String(50), nullable=True)
    payment_transaction_no = db.Column(db.String(120), nullable=True)
    paid_at = db.Column(db.DateTime, nullable=True)
    
    # Tracking info
    tracking_number = db.Column(db.String(100), nullable=True)
    
    # Order memo (customer memo)
    memo = db.Column(db.Text, nullable=True)
    
    # Admin memo (visible to customer as read-only)
    admin_memo = db.Column(db.Text, nullable=True)
    
    # Timestamps
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    shipped_at = db.Column(db.DateTime, nullable=True)
    delivered_at = db.Column(db.DateTime, nullable=True)
    cancelled_at = db.Column(db.DateTime, nullable=True)
    
    # Relationships
    items = db.relationship('OrderItem', backref='order', lazy=True, cascade='all, delete-orphan')
    
    def to_dict(self, include_order_json=False, summary_only=False):
        from app.source_attribution import summarize_order_source

        result = {
            'id': self.id,
            'order_number': self.order_number,
            'user_id': self.user_id,
            'recipient_name': self.recipient_name,
            'phone': self.phone,
            'province': self.province,
            'address_detail': self.address_detail,
            'subtotal': self.subtotal,
            'shipping_fee': self.shipping_fee,
            'total_amount': self.total_amount,
            'invoice_type': self.invoice_type or 'none',
            'invoice_rate': self.invoice_rate or 0,
            'invoice_fee': self.invoice_fee or 0,
            'invoice_info': self.invoice_info or {'title': '', 'tax_number': '', 'email': ''},
            'status': self.status,
            'items': [] if summary_only else [item.to_dict() for item in self.items],
            'created_at': to_east8_isoformat(self.created_at),
            'updated_at': to_east8_isoformat(self.updated_at),
            'source_attribution': None if summary_only else summarize_order_source(self),
        }
        # Safely access columns that may not exist in older DB schemas
        for attr in ('address_id', 'shipping_method', 'overlength_fee', 'tracking_number',
                      'memo', 'admin_memo', 'payment_method', 'payment_transaction_no', 'paid_at',
                      'shipped_at', 'delivered_at', 'cancelled_at'):
            try:
                val = getattr(self, attr, None)
                if val is not None and hasattr(val, 'isoformat'):
                    val = to_east8_isoformat(val)
                result[attr] = val
            except Exception:
                result[attr] = None
        if include_order_json:
            result['order_json'] = self.order_json
            result['duplicate_fingerprint'] = self.duplicate_fingerprint
        return result


class OrderItem(db.Model):
    __tablename__ = 'order_items'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id = db.Column(db.String(36), db.ForeignKey('orders.id'), nullable=False)
    
    product_id = db.Column(db.String(50), nullable=False)
    product_name = db.Column(db.String(255), nullable=False)
    product_type = db.Column(db.String(50), nullable=False)
    
    quantity = db.Column(db.Integer, default=1, nullable=False)
    unit_price = db.Column(db.Float, nullable=False)
    total_price = db.Column(db.Float, nullable=False)
    
    # Config stored as JSON for complex product configurations
    config = db.Column(db.JSON, nullable=True)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'product_id': self.product_id,
            'product_name': self.product_name,
            'product_type': self.product_type,
            'quantity': self.quantity,
            'unit_price': self.unit_price,
            'total_price': self.total_price,
            'config': self.config,
            'created_at': self.created_at.isoformat(),
        }


class ProfileInventory(db.Model):
    """Raw profile stock, tracked as full bars by model, color and bar length."""
    __tablename__ = 'profile_inventory'
    __table_args__ = (
        db.UniqueConstraint('variant_id', 'color_id', 'bar_length_m', name='uq_profile_inventory_sku'),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    variant_id = db.Column(db.String(50), nullable=False, index=True)
    color_id = db.Column(db.String(50), nullable=False, index=True)
    bar_length_m = db.Column(db.Float, nullable=False)
    bar_count = db.Column(db.Integer, nullable=False, default=0)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    @property
    def total_meters(self):
        return round(float(self.bar_length_m or 0) * int(self.bar_count or 0), 3)

    def to_dict(self):
        return {
            'id': self.id,
            'variant_id': self.variant_id,
            'color_id': self.color_id,
            'bar_length_m': float(self.bar_length_m or 0),
            'bar_count': int(self.bar_count or 0),
            'total_meters': self.total_meters,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }


class AccessoryInventory(db.Model):
    """Silver-white finished accessory stock, tracked by SKU and compatible profile size.

    The legacy color column remains for schema compatibility and is fixed to ``natural``.
    """
    __tablename__ = 'accessory_inventory'
    __table_args__ = (
        db.UniqueConstraint(
            'accessory_id', 'profile_size', 'color_id',
            name='uq_accessory_inventory_sku',
        ),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    accessory_id = db.Column(db.String(80), nullable=False, index=True)
    profile_size = db.Column(db.String(20), nullable=False, index=True)
    color_id = db.Column(db.String(50), nullable=False, index=True)
    quantity = db.Column(db.Integer, nullable=False, default=0)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'accessory_id': self.accessory_id,
            'profile_size': self.profile_size,
            'color_id': self.color_id,
            'quantity': int(self.quantity or 0),
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }

class Profile(db.Model):
    """Store user profile data with PDF uploads"""
    __tablename__ = 'profiles'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id'), nullable=False, unique=True)
    
    # Profile information
    profile_name = db.Column(db.String(255), nullable=True)
    profile_data = db.Column(db.JSON, nullable=True)  # Store profile configuration as JSON
    
    # Address information
    address_recipient_name = db.Column(db.String(120), nullable=True)
    address_phone = db.Column(db.String(20), nullable=True)
    address_province = db.Column(db.String(50), nullable=True)
    address_detail = db.Column(db.Text, nullable=True)
    
    # PDF file path
    pdf_path = db.Column(db.String(500), nullable=True)
    pdf_filename = db.Column(db.String(255), nullable=True)
    pdf_base64 = db.Column(db.Text().with_variant(LONGTEXT(), 'mysql'), nullable=True)
    pdf_no_price_path = db.Column(db.String(500), nullable=True)
    pdf_no_price_filename = db.Column(db.String(255), nullable=True)
    pdf_no_price_base64 = db.Column(db.Text().with_variant(LONGTEXT(), 'mysql'), nullable=True)
    
    # Timestamps
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    user = db.relationship('User', backref='profiles')
    
    def to_dict(self, include_pdf_data=False):
        data = {
            'id': self.id,
            'user_id': self.user_id,
            'profile_name': self.profile_name,
            'profile_data': self.profile_data,
            'address': {
                'recipient_name': self.address_recipient_name,
                'phone': self.address_phone,
                'province': self.address_province,
                'detail': self.address_detail,
            },
            'pdf_filename': self.pdf_filename,
            'pdf_no_price_filename': self.pdf_no_price_filename,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
        }
        
        if include_pdf_data and self.pdf_base64:
            data['pdf_base64'] = self.pdf_base64
        if include_pdf_data and self.pdf_no_price_base64:
            data['pdf_no_price_base64'] = self.pdf_no_price_base64
        
        return data
