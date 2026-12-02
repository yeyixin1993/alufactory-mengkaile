from flask import Flask, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config import config
from app.models.user import db
from app.routes.auth import auth_bp
from app.routes.users import user_bp
from app.routes.cart import cart_bp
from app.routes.orders import order_bp
from app.routes.admin import admin_bp
from app.routes.profiles import profile_bp
from app.routes.accessories import accessory_bp
from app.routes.payments import payment_bp
from app.routes.ai_import import ai_import_bp
from app.routes.ai_chat import ai_bp
from app.ai_faq import seed_faq_rules
from app.product_order_db import init_product_order_db
from app.security import init_payload_encryption
from app.profile_inventory import seed_profile_inventory
from app.accessory_inventory import seed_accessory_inventory
from app.invoice import ensure_invoice_schema
from app.profile_pricing import ProfilePricing, refresh_market
import os

def create_app(config_name='development', instance_path=None):
    """Application factory"""
    # Get the base directory of the app
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    admin_dir = os.path.join(base_dir, 'admin')
    
    app = Flask(__name__, static_folder=admin_dir, static_url_path='/admin', instance_path=instance_path)
    
    # Load configuration
    app.config.from_object(config[config_name])
    app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = os.getenv('ENABLE_PROFILE_COLOR_PROCESSES', '0') == '1'
    
    # Initialize extensions
    db.init_app(app)
    init_payload_encryption(app)
    
    # CORS configuration with explicit settings
    CORS(app, 
         resources={r"/*": {
             "origins": "*",
             "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
             "allow_headers": ["Content-Type", "Authorization"],
             "expose_headers": ["Content-Type", "Authorization"],
             "supports_credentials": False,
             "max_age": 3600
         }})
    
    JWTManager(app)

    @app.cli.command('refresh-profile-pricing')
    def refresh_profile_pricing_command():
        """Fetch the aluminum benchmark (schedule daily with the deployment cron)."""
        import click
        pricing, success = refresh_market(force=True)
        if not success:
            raise click.ClickException(pricing['lastError'] or '已有刷新任务正在运行。')
        if pricing.get('collectionCount', 0) < 5:
            click.echo(f"{pricing.get('collectionMessage', '正在收集每日行情')}；当前计价铝价 {pricing['roundedPrice']}")
        else:
            click.echo(f"{pricing['marketAsOf']}：5交易日均价 {pricing['marketAverage']}，计价铝价 {pricing['roundedPrice']}")
    
    # Register blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(user_bp)
    app.register_blueprint(cart_bp)
    app.register_blueprint(order_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(profile_bp)
    app.register_blueprint(accessory_bp)
    app.register_blueprint(payment_bp)
    app.register_blueprint(ai_bp)
    if app.config['PROFILE_COLOR_PROCESSES_ENABLED']:
        from app.profile_colors import profile_colors_bp, seed_profile_colors, ensure_profile_colors_schema
        app.register_blueprint(profile_colors_bp)
    else:
        @app.get('/api/profiles/colors')
        @app.get('/api/profiles/color-processes')
        def profile_colors_disabled():
            return {'error': 'Color/process experiment is disabled'}, 404
    # AI reconstruction stays off unless a future deployment explicitly opts
    # in after its provider and API keys are ready.
    if os.getenv('ENABLE_MAYCAD_AI_IMPORT', '0') == '1':
        app.register_blueprint(ai_import_bp)
    
    # Create database tables and run auto-migrations
    with app.app_context():
        db.create_all()
        if app.config['PROFILE_COLOR_PROCESSES_ENABLED']:
            ensure_profile_colors_schema()
            seed_profile_colors()
        ensure_invoice_schema()
        seed_faq_rules()
        init_product_order_db(app.instance_path)
        seed_profile_inventory()
        seed_accessory_inventory()
        
        # Auto-migrate: ensure all expected columns exist in orders table
        try:
            from sqlalchemy import text, inspect as sa_inspect
            inspector = sa_inspect(db.engine)
            if 'orders' in inspector.get_table_names():
                existing_cols = [col['name'] for col in inspector.get_columns('orders')]
                migrations = [
                    ('shipping_method', 'VARCHAR(50)'),
                    ('overlength_fee', 'FLOAT DEFAULT 0'),
                    ('order_json', 'TEXT'),
                    ('duplicate_fingerprint', 'VARCHAR(64)'),
                    ('address_id', 'VARCHAR(36)'),
                    ('admin_memo', 'TEXT'),
                    ('memo', 'TEXT'),
                    ('tracking_number', 'VARCHAR(100)'),
                    ('payment_method', 'VARCHAR(50)'),
                    ('payment_transaction_no', 'VARCHAR(120)'),
                    ('paid_at', 'DATETIME'),
                    ('shipped_at', 'DATETIME'),
                    ('delivered_at', 'DATETIME'),
                    ('cancelled_at', 'DATETIME'),
                ]
                with db.engine.connect() as conn:
                    for col_name, col_type in migrations:
                        if col_name not in existing_cols:
                            try:
                                conn.execute(text(f'ALTER TABLE orders ADD COLUMN {col_name} {col_type}'))
                                conn.commit()
                                print(f'  ✅ Auto-migrated: added {col_name} to orders')
                            except Exception:
                                pass  # Column might already exist or DB doesn't support ALTER

                # Backfill old rows once so existing repeated orders are also detected.
                try:
                    from app.models.user import Order
                    from app.order_snapshot import refresh_order_json
                    missing_snapshots = Order.query.filter(
                        (Order.order_json.is_(None)) | (Order.duplicate_fingerprint.is_(None))
                    ).all()
                    for order in missing_snapshots:
                        refresh_order_json(order)
                    if missing_snapshots:
                        db.session.commit()
                        print(f'  ✅ Backfilled JSON snapshots for {len(missing_snapshots)} orders')
                except Exception as snapshot_error:
                    db.session.rollback()
                    print(f'  ⚠️ Order JSON backfill skipped: {snapshot_error}')

            if 'profiles' in inspector.get_table_names():
                existing_profile_cols = [col['name'] for col in inspector.get_columns('profiles')]
                profile_migrations = [
                    ('pdf_no_price_path', 'VARCHAR(500)'),
                    ('pdf_no_price_filename', 'VARCHAR(255)'),
                    ('pdf_no_price_base64', 'TEXT'),
                ]
                with db.engine.connect() as conn:
                    for col_name, col_type in profile_migrations:
                        if col_name not in existing_profile_cols:
                            try:
                                conn.execute(text(f'ALTER TABLE profiles ADD COLUMN {col_name} {col_type}'))
                                conn.commit()
                                print(f'  ✅ Auto-migrated: added {col_name} to profiles')
                            except Exception:
                                pass

            if 'ai_accounts' in inspector.get_table_names():
                # Chat-log origin: recorded once per account so the admin chat log can tell two
                # anonymous guests apart. Existing rows stay NULL and read as 「—」.
                existing_account_cols = [col['name'] for col in inspector.get_columns('ai_accounts')]
                account_migrations = [
                    ('first_ip', 'VARCHAR(45)'),
                    ('first_user_agent', 'VARCHAR(300)'),
                    ('first_seen_at', 'DATETIME'),
                ]
                # Run the DDL on the session connection: the seeded inventory above still holds
                # SQLite's write lock, so a second connection gets "database is locked" and the
                # column would silently never appear on local/dev databases.
                for col_name, col_type in account_migrations:
                    if col_name in existing_account_cols:
                        continue
                    try:
                        db.session.execute(text(f'ALTER TABLE ai_accounts ADD COLUMN {col_name} {col_type}'))
                        db.session.commit()
                        print(f'  ✅ Auto-migrated: added {col_name} to ai_accounts')
                    except Exception as exc:
                        db.session.rollback()
                        print(f'  ⚠️ ai_accounts.{col_name} not added: {exc}')
        except Exception as e:
            print(f'  ⚠️ Auto-migration check skipped: {e}')
    
    # Health check endpoint
    @app.route('/api/health', methods=['GET'])
    def health():
        return {'status': 'ok', 'message': 'Alufactory Backend is running'}, 200
    
    # Serve admin index.html
    @app.route('/admin/', methods=['GET'])
    def admin_index():
        return send_from_directory(admin_dir, 'index.html')
    
    @app.route('/admin/index.html', methods=['GET'])
    def admin_index_direct():
        return send_from_directory(admin_dir, 'index.html')
    
    # Serve admin login.html
    @app.route('/admin/login.html', methods=['GET'])
    def admin_login():
        return send_from_directory(admin_dir, 'login.html')
    
    # Serve static files from admin directory
    @app.route('/admin/<path:filename>', methods=['GET'])
    def admin_files(filename):
        return send_from_directory(admin_dir, filename)
    
    # Serve root as health check
    @app.route('/', methods=['GET'])
    def root():
        return {'status': 'ok', 'message': 'Alufactory Backend API'}, 200
    
    return app

if __name__ == '__main__':
    app = create_app(os.getenv('FLASK_ENV', 'development'))
    app.run(debug=True, host='0.0.0.0', port=5000)
