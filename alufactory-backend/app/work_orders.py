"""Only the current no-price work sheet, or an owner-reviewed copy, is releasable."""
from hashlib import sha256
from pathlib import Path

from flask import current_app
from app.models.user import Order, db


class WorkOrderRelease(db.Model):
    __tablename__ = 'work_order_releases'

    order_id = db.Column(db.String(36), db.ForeignKey('orders.id', ondelete='CASCADE'), primary_key=True)
    order = db.relationship('Order', backref=db.backref('work_order_release', uselist=False, cascade='all, delete-orphan'))
    fingerprint = db.Column(db.String(64), nullable=False)
    pdf_digest = db.Column(db.String(64), nullable=False)


def work_order_path(order):
    return Path(current_app.instance_path) / 'order_pdfs' / f'{order.id}_no_price.pdf'


def released_ids(orders):
    if not orders:
        return set()
    return {row.order_id for row in WorkOrderRelease.query.filter(
        WorkOrderRelease.order_id.in_([order.id for order in orders])
    ).join(WorkOrderRelease.order).filter(
        WorkOrderRelease.fingerprint == Order.duplicate_fingerprint
    )}


def pdf_digest(content):
    return sha256(content).hexdigest()


def is_current_template(order, content):
    # The storefront exports raster pages. The PDF Subject distinguishes the
    # corrected template from legacy uploads; it is not a signature or OCR.
    subject = f'/Subject (Mengkaile/no-price-v2/{order.order_number})'.encode()
    return content.startswith(b'%PDF-') and subject in content[-8192:].splitlines()


def review_revision(order, content):
    return f'{order.duplicate_fingerprint}.{pdf_digest(content)}'


def record_work_order_upload(order, content, *, first_upload):
    # A subsequent upload cannot undo an owner's withdrawal or silently swap
    # the document they reviewed. An exact retry keeps the existing decision.
    if first_upload and is_current_template(order, content):
        set_work_order_release(order, content)
    elif order.work_order_release and order.work_order_release.pdf_digest != pdf_digest(content):
        set_work_order_release(order)


def set_work_order_release(order, content=None):
    release = order.work_order_release
    if content is None or not order.duplicate_fingerprint:
        if release:
            order.work_order_release = None
        return
    if not release:
        release = WorkOrderRelease(order=order)
        db.session.add(release)
    release.fingerprint = order.duplicate_fingerprint
    release.pdf_digest = pdf_digest(content)


def read_work_order(order, *, preview=False):
    """Check the same bytes we send, even if a file is replaced concurrently."""
    if not preview:
        release = order.work_order_release
        if not release or release.fingerprint != order.duplicate_fingerprint:
            return None
    try:
        data = work_order_path(order).read_bytes()
    except OSError:
        return None
    if not data.startswith(b'%PDF-') or (not preview and release.pdf_digest != pdf_digest(data)):
        return None
    return data
