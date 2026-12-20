"""One editable design per project. Cart and order snapshots live separately."""
from datetime import datetime
from uuid import uuid4

from sqlalchemy.dialects.mysql import DATETIME, LONGBLOB
from sqlalchemy.orm import deferred

from app.models.user import db

_TIMESTAMP = db.DateTime().with_variant(DATETIME(fsp=6), 'mysql')


class DesignerProject(db.Model):
    __tablename__ = 'designer_projects'
    __table_args__ = (db.Index('ix_designer_projects_owner_updated', 'user_id', 'updated_at'),)

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    owner = db.relationship('User', backref=db.backref('designer_projects', cascade='all, delete-orphan'))
    name = db.Column(db.String(80), nullable=False)
    revision = db.Column(db.Integer, default=1, nullable=False)
    item_count = db.Column(db.Integer, nullable=False)
    created_at = db.Column(_TIMESTAMP, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(_TIMESTAMP, default=datetime.utcnow, nullable=False, index=True)
    # A shared CAD mesh can exceed MySQL BLOB's 64 KiB. Never fetch it in lists.
    document_zlib = deferred(db.Column(db.LargeBinary().with_variant(LONGBLOB(), 'mysql'), nullable=False))

    def summary(self, owner=None):
        result = {
            'id': self.id, 'name': self.name, 'revision': self.revision, 'itemCount': self.item_count,
            'createdAt': self.created_at.isoformat() + 'Z', 'updatedAt': self.updated_at.isoformat() + 'Z',
        }
        if owner:
            result.update(userId=owner.id, username=owner.username, phone=owner.phone)
        return result
