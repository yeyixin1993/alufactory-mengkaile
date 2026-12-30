"""Only the current no-price work sheet, or an owner-reviewed copy, is releasable."""
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile

from flask import current_app
from app.models.user import Order, db


class WorkOrderRelease(db.Model):
    __tablename__ = 'work_order_releases'

    order_id = db.Column(db.String(36), db.ForeignKey('orders.id', ondelete='CASCADE'), primary_key=True)
    order = db.relationship('Order', backref=db.backref('work_order_release', uselist=False, cascade='all, delete-orphan'))
    fingerprint = db.Column(db.String(64), nullable=False)
    pdf_digest = db.Column(db.String(64), nullable=False)


class OwnerCopyVersion(db.Model):
    """Keep the file's origin even when the owner withdraws employee access."""
    __tablename__ = 'work_order_owner_versions'

    order_id = db.Column(db.String(36), db.ForeignKey('orders.id', ondelete='CASCADE'), primary_key=True)
    order = db.relationship(Order, backref=db.backref('owner_copy_version', uselist=False, cascade='all, delete-orphan'))
    revision = db.Column(db.String(97), nullable=False)


def _sheet_revision(order):
    job = order.pdf_job
    return (f'{order.duplicate_fingerprint}.{job.sheet_revision}' if job else order.duplicate_fingerprint)


def _owner_copy(order):
    return Path(current_app.instance_path) / 'order_pdfs' / f'{order.id}_work_order.pdf'


def work_order_path(order):
    owner_copy = _owner_copy(order)
    if owner_copy.is_file():
        version = order.owner_copy_version
        if version:
            if version.revision == _sheet_revision(order):
                return owner_copy
        elif not order.pdf_job:
            # Legacy copies predate both the version table and server PDF jobs.
            release = order.work_order_release
            if not release or release.fingerprint == order.duplicate_fingerprint:
                return owner_copy
    return owner_copy.with_name(f'{order.id}_no_price.pdf')


def publish_owner_copy(order, content):
    """Keep the customer's original PDF files and profile intact."""
    target = _owner_copy(order)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = NamedTemporaryFile(dir=target.parent, delete=False)
    path = Path(temporary.name)
    try:
        with temporary as out:
            out.write(content)
        path.replace(target)
    finally:
        path.unlink(missing_ok=True)
    revision = _sheet_revision(order)
    if not order.owner_copy_version:
        order.owner_copy_version = OwnerCopyVersion(revision=revision)
    else:
        order.owner_copy_version.revision = revision
    set_work_order_release(order, content)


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
    return f'{_sheet_revision(order)}.{pdf_digest(content)}'


def record_work_order_upload(order, content, *, first_upload, trusted_template=False):
    # A subsequent upload cannot undo an owner's withdrawal or silently swap
    # the document they reviewed. An exact retry keeps the existing decision.
    if work_order_path(order) == _owner_copy(order):
        return
    if content is None:
        set_work_order_release(order)
    elif first_upload and not _owner_copy(order).exists() and (trusted_template or is_current_template(order, content)):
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
    path = work_order_path(order)
    if path != _owner_copy(order) and order.pdf_job and (
            not order.pdf_job.without_price or order.pdf_job.fingerprint != order.duplicate_fingerprint):
        return None
    if not preview:
        release = order.work_order_release
        if not release or release.fingerprint != order.duplicate_fingerprint:
            return None
    try:
        data = path.read_bytes()
    except OSError:
        return None
    if not data.startswith(b'%PDF-') or (not preview and release.pdf_digest != pdf_digest(data)):
        return None
    return data
