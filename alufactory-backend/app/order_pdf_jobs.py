"""A durable, revision-bound PDF job per order. No browser runs in the web process."""
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4

from flask import current_app
from sqlalchemy import inspect, text
from sqlalchemy.orm import defer

from app.models.user import Order, db
from app.order_utils import to_east8_datetime
from app.work_orders import set_work_order_release


class OrderPdfJob(db.Model):
    __tablename__ = 'order_pdf_jobs'
    order_id = db.Column(db.String(36), db.ForeignKey('orders.id', ondelete='CASCADE'), primary_key=True)
    order = db.relationship(Order, backref=db.backref('pdf_job', uselist=False, cascade='all, delete-orphan'))
    fingerprint = db.Column(db.String(64), nullable=False)
    # Bound to the sheet contents, unlike the worker lease token which rotates on retry.
    sheet_revision = db.Column(db.String(32), nullable=False, default=lambda: uuid4().hex)
    options = db.Column(db.JSON, nullable=False)
    token = db.Column(db.String(32), nullable=False)
    status = db.Column(db.String(16), nullable=False, index=True)
    progress = db.Column(db.Integer, nullable=False)
    with_price = db.Column(db.Boolean, nullable=False)
    without_price = db.Column(db.Boolean, nullable=False)
    # A missing file after a withdrawal is a replacement, never a first upload.
    has_rendered_unpriced = db.Column(db.Boolean, nullable=False, default=False)
    attempts = db.Column(db.Integer, nullable=False)
    # Next attempt when queued, lease expiration while rendering.
    due = db.Column(db.DateTime, nullable=False, index=True)

    def enqueue(self):
        self.token = uuid4().hex
        self.status = 'queued'
        self.progress = 55 if self.without_price else 5
        self.attempts = 0
        self.due = datetime.utcnow()


def ensure_order_pdf_schema():
    """Upgrade the first PDF queue without resetting leases or re-releasing files."""
    columns = {col['name']: col for col in inspect(db.engine).get_columns('order_pdf_jobs')}
    with db.engine.begin() as conn:
        if 'has_rendered_unpriced' not in columns:
            conn.execute(text('ALTER TABLE order_pdf_jobs ADD COLUMN '
                              'has_rendered_unpriced BOOLEAN NOT NULL DEFAULT 0'))
        if 'sheet_revision' not in columns:
            conn.execute(text("ALTER TABLE order_pdf_jobs ADD COLUMN "
                              "sheet_revision VARCHAR(32) NOT NULL DEFAULT ''"))
        # A DDL commit may survive an interrupted backfill. Only seed missing
        # revisions, since later claims rotate the token independently.
        if 'sheet_revision' not in columns or columns['sheet_revision']['default'] is not None:
            conn.execute(text("UPDATE order_pdf_jobs SET sheet_revision = token, "
                              "has_rendered_unpriced = without_price WHERE sheet_revision = ''"))


def queue_order_pdf(order, data):
    """Called after refresh_order_json and BEFORE committing the order and cart."""
    options = data.get('pdf_options')
    job = order.pdf_job
    if options is None and not job:
        return  # Older clients still upload their own files.
    if options is not None and not isinstance(options, dict):
        raise ValueError('Invalid PDF options')
    previous = job.options if job else {}
    options = options or {}
    language = options.get('language', previous.get('language', 'cn'))
    if language not in ('cn', 'en', 'jp'):
        raise ValueError('Invalid PDF language')
    settings = {
        'language': language,
        'include304Screws': options.get('include_304_screws', previous.get('include304Screws')) is True,
        'labelFee': float(data.get('label_fee') or 0) if 'label_fee' in data else previous.get('labelFee', 0),
    }
    if job and job.fingerprint == order.duplicate_fingerprint and job.options == settings:
        return
    # Even a change to screw packing or language alone can invalidate a sheet
    # without changing the duplicate-order fingerprint.
    set_work_order_release(order)
    if not job:
        job = OrderPdfJob(order=order)
        db.session.add(job)
    job.fingerprint = order.duplicate_fingerprint
    job.sheet_revision = uuid4().hex
    job.options = settings
    job.with_price = job.without_price = False
    job.enqueue()


def pdf_status(order, job):
    if not job:
        return dict(status='legacy', progress=0, with_price=False, without_price=False)
    folder = Path(current_app.instance_path) / 'order_pdfs'
    current = job.fingerprint == order.duplicate_fingerprint
    priced = current and job.with_price and (folder / f'{order.id}.pdf').is_file()
    unpriced = current and job.without_price and (folder / f'{order.id}_no_price.pdf').is_file()
    status = job.status
    if not current or (status == 'ready' and not (priced and unpriced)):
        status = 'failed'
    return dict(status=status, progress=job.progress if status != 'failed' else (55 if unpriced else 5),
                with_price=priced, without_price=unpriced)


def retry_job(order, job):
    state = pdf_status(order, job)
    if state['status'] == 'failed':
        job.fingerprint = order.duplicate_fingerprint
        job.with_price = state['with_price']
        job.without_price = state['without_price']
        job.enqueue()
        state = pdf_status(order, job)
        db.session.commit()
    return state


class Superseded(Exception):
    """A newer edit, a deletion or another worker won the lease."""


def claim_job():
    now = datetime.utcnow()
    job = OrderPdfJob.query.filter(
        OrderPdfJob.status.in_(['queued', 'rendering']), OrderPdfJob.due <= now,
    ).order_by(OrderPdfJob.due).first()
    if not job:
        db.session.rollback()
        return None
    order_id, token = job.order_id, uuid4().hex
    # Compare-and-swap instead of relying on SQLite to implement SKIP LOCKED.
    eligible = OrderPdfJob.query.filter_by(order_id=order_id, token=job.token).filter(
        OrderPdfJob.due <= now, OrderPdfJob.status.in_(['queued', 'rendering']),
    )
    if job.attempts >= 3:
        # Even repeated hard crashes must eventually allow manual recovery.
        expired = eligible.update(dict(token=token, status='failed'), synchronize_session=False)
        db.session.commit()
        if expired:
            current_app.logger.error('Order PDF lease expired three times order=%s', order_id)
        return None
    won = eligible.update(dict(token=token, status='rendering', due=now + timedelta(minutes=5),
                  attempts=job.attempts + 1, progress=55 if job.without_price else 10),
             synchronize_session=False)
    db.session.commit()
    return (order_id, token) if won else None


def process_one(render):
    """Run outside HTTP requests. Never hold a transaction while Chromium works."""
    from app.routes.orders import save_order_pdf, sync_order_pdf_snapshot
    claim = claim_job()
    if not claim:
        return False
    order_id, token = claim

    def current():
        job = OrderPdfJob.query.filter_by(order_id=order_id, token=token, status='rendering').with_for_update().first()
        if not job:
            raise Superseded()
        return job

    def progress(percent):
        job = current()
        job.progress = max(job.progress, percent)
        job.due = datetime.utcnow() + timedelta(minutes=5)
        db.session.commit()

    try:
        job = current()
        order = job.order
        if job.fingerprint != order.duplicate_fingerprint or not order.order_json:
            raise ValueError('Order revision unavailable')
        payload = dict(snapshot=order.order_json, orderNumber=order.order_number,
                       date=to_east8_datetime(order.created_at).date().isoformat(), **job.options)
        missing = [no_price for no_price in (True, False)
                   if not (job.without_price if no_price else job.with_price)]
        first_attempt = job.attempts == 1
        db.session.remove()
        if first_attempt:
            sync_order_pdf_snapshot(order_id, refresh_items=True)
            db.session.remove()
        for no_price in missing:
            content, safe = render(payload, no_price, progress)
            order = Order.query.options(defer(Order.order_json)).filter_by(id=order_id).with_for_update().first()
            job = current()
            if not order or order.duplicate_fingerprint != job.fingerprint:
                raise Superseded()
            save_order_pdf(order, content, without_price=no_price,
                           trusted_template=no_price and safe and not job.has_rendered_unpriced)
            if no_price:
                job.without_price = True
                job.has_rendered_unpriced = True
            else:
                job.with_price = True
            if job.with_price and job.without_price:
                job.status, job.progress = 'ready', 100
            else:
                job.progress = 55
            db.session.commit()
            sync_order_pdf_snapshot(order_id)
            db.session.remove()
        current_app.logger.info('Order PDF ready order=%s', order_id)
    except Superseded:
        db.session.rollback()
    except Exception as exc:
        db.session.rollback()
        job = OrderPdfJob.query.filter_by(order_id=order_id, token=token, status='rendering').with_for_update().first()
        if job:
            current_app.logger.error('Order PDF failed order=%s attempt=%s progress=%s error=%s',
                                     order_id, job.attempts, job.progress, type(exc).__name__)
            job.status = 'failed' if job.attempts >= 3 else 'queued'
            job.due = datetime.utcnow() + timedelta(seconds=10 * job.attempts)
            db.session.commit()
    finally:
        db.session.remove()
    return True
