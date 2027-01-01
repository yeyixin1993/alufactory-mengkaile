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
from app.models.fulfillment import restrict_staff_tokens
from app.routes.staff import staff_bp
from app.routes.fulfillment import fulfillment_bp
from app.routes.profiles import profile_bp
from app.routes.accessories import accessory_bp
from app.routes.payments import payment_bp
from app.routes.ai_import import ai_import_bp
from app.routes.ai_chat import ai_bp
from app.routes.designer_assistant import designer_assistant_bp
from app.routes.designer_step import step_bp
from app.routes.designer_projects import designer_projects_bp
from app.ai_faq import seed_faq_rules
from app.product_order_db import init_product_order_db
from app.security import init_payload_encryption
from app.profile_inventory import seed_profile_inventory
from app.accessory_inventory import seed_accessory_inventory
from app.invoice import ensure_invoice_schema
from app.order_pdf_jobs import ensure_order_pdf_schema
from app.profile_pricing import ProfilePricing, refresh_market
import json
import os
import secrets

_INSECURE_DEFAULT_SECRETS = {
    'your-secret-key-change-in-production',
    'jwt-secret-key-change-in-production',
    'your-super-secret-key-change-this-in-production',
    'your-jwt-secret-key-change-this-in-production',
}


def _load_or_create_instance_secrets(instance_path: str) -> dict:
    """Persist strong fallback secrets in instance/ across workers if .env is absent."""
    os.makedirs(instance_path, exist_ok=True)
    secrets_path = os.path.join(instance_path, '.production_secrets.json')
    if not os.path.exists(secrets_path):
        tmp_path = f'{secrets_path}.{os.getpid()}.tmp'
        payload = {
            'SECRET_KEY': secrets.token_urlsafe(32),
            'JWT_SECRET_KEY': secrets.token_urlsafe(32),
        }
        fd = os.open(tmp_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            with os.fdopen(fd, 'w', encoding='utf-8') as fh:
                json.dump(payload, fh)
                fh.flush()
                os.fsync(fh.fileno())
            try:
                os.link(tmp_path, secrets_path)
            except FileExistsError:
                pass
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.unlink(tmp_path)
                except OSError:
                    pass
    with open(secrets_path, 'r', encoding='utf-8') as fh:
        return json.load(fh)


def _upgrade_mysql_pdf_columns(conn, columns, logger):
    """Even a 48 KiB PDF exceeds MySQL TEXT after base64 encoding."""
    from sqlalchemy import text

    types = {col['name']: str(col['type']).upper() for col in columns}
    for name in ('pdf_base64', 'pdf_no_price_base64'):
        if types.get(name) not in ('TINYTEXT', 'TEXT', 'MEDIUMTEXT'):
            continue
        try:
            conn.execute(text(f'ALTER TABLE profiles MODIFY COLUMN {name} LONGTEXT'))
            conn.commit()
        except Exception:
            conn.rollback()
            logger.exception('Failed to upgrade profiles.%s to LONGTEXT', name)


def create_app(config_name='development', instance_path=None):
    """Application factory"""
    # Get the base directory of the app
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    admin_dir = os.path.join(base_dir, 'admin')
    
    app = Flask(__name__, static_folder=admin_dir, static_url_path='/admin', instance_path=instance_path)
    
    # Load configuration
    app.config.from_object(config[config_name])
    if config_name != 'testing':
        raw_secret = os.environ.get('SECRET_KEY')
        raw_jwt_secret = os.environ.get('JWT_SECRET_KEY')
        raw_db_url = os.environ.get('DATABASE_URL')
        if raw_secret is not None:
            app.config['SECRET_KEY'] = raw_secret
        if raw_jwt_secret is not None:
            app.config['JWT_SECRET_KEY'] = raw_jwt_secret
        if raw_db_url:
            app.config['SQLALCHEMY_DATABASE_URI'] = raw_db_url

    if config_name == 'production':
        env_secret = os.environ.get('SECRET_KEY')
        env_jwt_secret = os.environ.get('JWT_SECRET_KEY')
        if (env_secret in _INSECURE_DEFAULT_SECRETS
                or env_jwt_secret in _INSECURE_DEFAULT_SECRETS):
            raise RuntimeError('Production deployment requires explicit non-default SECRET_KEY and JWT_SECRET_KEY.')
        if not env_secret or not env_jwt_secret:
            persisted = _load_or_create_instance_secrets(app.instance_path)
            if not env_secret:
                app.config['SECRET_KEY'] = persisted['SECRET_KEY']
            if not env_jwt_secret:
                app.config['JWT_SECRET_KEY'] = persisted['JWT_SECRET_KEY']
            app.logger.warning(
                'SECRET_KEY / JWT_SECRET_KEY not set in environment; using persisted keys in %s/.production_secrets.json',
                app.instance_path,
            )
        if not app.config.get('SQLALCHEMY_DATABASE_URI'):
            os.makedirs(app.instance_path, exist_ok=True)
            fallback_db = os.path.join(app.instance_path, 'alufactory.db')
            app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{fallback_db}'
            app.logger.warning(
                'DATABASE_URL not set in environment; falling back to sqlite:///%s',
                fallback_db,
            )
    app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = True
    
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
    
    restrict_staff_tokens(JWTManager(app))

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
    app.register_blueprint(staff_bp)
    app.register_blueprint(fulfillment_bp)
    app.register_blueprint(profile_bp)
    app.register_blueprint(accessory_bp)
    app.register_blueprint(payment_bp)
    app.register_blueprint(ai_bp)
    app.register_blueprint(designer_assistant_bp)
    app.register_blueprint(step_bp)
    app.register_blueprint(designer_projects_bp)
    from app.profile_colors import profile_colors_bp
    app.register_blueprint(profile_colors_bp)
    # AI reconstruction stays off unless a future deployment explicitly opts
    # in after its provider and API keys are ready.
    if os.getenv('ENABLE_MAYCAD_AI_IMPORT', '0') == '1':
        app.register_blueprint(ai_import_bp)
    
    # Create database tables and run auto-migrations
    with app.app_context():
        db.create_all()
        ensure_invoice_schema()
        ensure_order_pdf_schema()
        seed_faq_rules()
        init_product_order_db(app.instance_path)
        seed_profile_inventory()
        seed_accessory_inventory()
        
        # Auto-migrate: ensure all expected columns exist in orders table
        try:
            from sqlalchemy import text, inspect as sa_inspect
            inspector = sa_inspect(db.engine)
            is_mysql = db.engine.dialect.name == 'mysql'
            long_text_sql = 'LONGTEXT' if is_mysql else 'TEXT'
            if 'orders' in inspector.get_table_names():
                order_cols = inspector.get_columns('orders')
                existing_cols = [col['name'] for col in order_cols]
                migrations = [
                    ('shipping_method', 'VARCHAR(50)'),
                    ('overlength_fee', 'FLOAT DEFAULT 0'),
                    ('order_json', long_text_sql),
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
                    if is_mysql:
                        order_json_col = next((c for c in order_cols if c['name'] == 'order_json'), None)
                        if order_json_col is not None and str(order_json_col.get('type', '')).upper() == 'TEXT':
                            try:
                                conn.execute(text('ALTER TABLE orders MODIFY COLUMN order_json LONGTEXT'))
                                conn.commit()
                                print('  ✅ Auto-migrated: upgraded orders.order_json from TEXT to LONGTEXT')
                            except Exception:
                                pass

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
                profile_cols = inspector.get_columns('profiles')
                existing_profile_cols = [col['name'] for col in profile_cols]
                profile_migrations = [
                    ('pdf_base64', long_text_sql),
                    ('pdf_no_price_path', 'VARCHAR(500)'),
                    ('pdf_no_price_filename', 'VARCHAR(255)'),
                    ('pdf_no_price_base64', long_text_sql),
                ]
                with db.engine.connect() as conn:
                    for col_name, col_type in profile_migrations:
                        if col_name not in existing_profile_cols:
                            try:
                                conn.execute(text(f'ALTER TABLE profiles ADD COLUMN {col_name} {col_type}'))
                                conn.commit()
                                print(f'  ✅ Auto-migrated: added {col_name} to profiles')
                            except Exception:
                                conn.rollback()
                                app.logger.exception('Failed to add profiles.%s', col_name)
                    if is_mysql:
                        _upgrade_mysql_pdf_columns(conn, profile_cols, app.logger)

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

        # Dispose pooled startup connections before Gunicorn forks worker processes
        # so workers never share an inherited PyMySQL socket file descriptor.
        # Keep in-memory SQLite alive for unit tests.
        db_name = getattr(db.engine.url, 'database', None)
        if db_name and db_name != ':memory:':
            db.engine.dispose()
    
    # Health check endpoint
    @app.route('/api/health', methods=['GET'])
    def health():
        return {'status': 'ok', 'message': 'Alufactory Backend is running'}, 200
    
    # IP-based admin hosts may proxy only /api/ and /admin/ to this service.
    # Serve public build assets only. Order data still requires authenticated APIs.
    from order_ui_dist import order_ui_dist

    @app.get('/admin/order-ui/<path:filename>')
    @app.get('/api/order-ui/')
    @app.get('/api/order-ui/<path:filename>')
    def order_ui(filename='index.html'):
        try:
            ui_dist = order_ui_dist()
        except FileNotFoundError:
            return '后台设计器和打印模板未安装完整，请部署 admin/order-ui 后重试。', 503
        if filename in ('index.html', 'order-pdf.html', 'favicon.svg'):
            return send_from_directory(ui_dist, filename, max_age=0)
        if (filename.startswith(('assets/', 'images/', 'fonts/'))
                and os.path.splitext(filename)[1].lower() in {
                    '.js', '.css', '.woff2', '.woff', '.png', '.jpg', '.jpeg', '.webp', '.svg'}):
            return send_from_directory(ui_dist, filename)
        return 'Not found', 404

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
