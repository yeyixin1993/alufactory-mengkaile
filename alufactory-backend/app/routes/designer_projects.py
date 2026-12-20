"""Private designer projects and the read-only administrator view."""
from datetime import datetime
import json
import zlib

from flask import Blueprint, current_app, g, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from flask_jwt_extended.exceptions import JWTExtendedException
from jwt.exceptions import InvalidTokenError
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Load, undefer
from werkzeug.exceptions import RequestEntityTooLarge

from app.models.designer_project import DesignerProject
from app.models.user import db, User
from app.security import get_request_json_secure


designer_projects_bp = Blueprint('designer_projects', __name__, url_prefix='/api')
PROJECT_LIMIT = 50
DOCUMENT_LIMIT = 32 * 1024 * 1024


def _error(status, code, message):
    return jsonify(error=message, code=code), status


@designer_projects_bp.before_request
def _authorize():
    if request.method == 'OPTIONS':
        return
    try:
        verify_jwt_in_request()
    except (JWTExtendedException, InvalidTokenError):
        return _error(401, 'login_required', '请先登录，再管理设计项目。')
    viewer = db.session.get(User, get_jwt_identity())
    if not viewer or not viewer.is_active:
        return _error(403, 'account_unavailable', '账号不存在或已停用。')
    g.viewer = viewer
    if request.method in ('POST', 'PUT', 'DELETE'):
        try:
            g.body = get_request_json_secure()
        except (TypeError, ValueError, AttributeError, RecursionError):
            return _error(400, 'invalid_request', '无法读取项目数据，请重试。')


@designer_projects_bp.after_request
def _no_cache(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@designer_projects_bp.errorhandler(SQLAlchemyError)
def _db_error(exc):
    db.session.rollback()
    current_app.logger.error('Designer project database operation failed (%s)', type(exc).__name__)
    return _error(500, 'database_error', '读写设计项目失败，请稍后重试。')


@designer_projects_bp.errorhandler(RequestEntityTooLarge)
def _oversize(_exc):
    return _error(413, 'document_too_large', '项目文件过大，请精简模型后再保存。')


def _pack(document):
    # Validate the editor's envelope and identities, but keep the complete JSON,
    # including unpriced items, provenance, manufacturing notes and source meshes.
    if (not isinstance(document, dict) or document.get('format') != 'mengkaile-diy'
            or document.get('schemaVersion') not in (2, 3)
            or not isinstance(document.get('items'), list)
            or document.get('coordinateUnit', 'mm') != 'mm'):
        raise ValueError
    geometries = document.get('sourceGeometries', {})
    if not isinstance(geometries, dict) or not all(isinstance(v, dict) for v in geometries.values()):
        raise ValueError
    ids = set()
    for item in document['items']:
        if (not isinstance(item, dict) or not isinstance(item.get('id'), str) or not item['id'].strip()
                or item['id'] in ids or not isinstance(item.get('kind'), str) or not item['kind'].strip()):
            raise ValueError
        ids.add(item['id'])
        for key in ('position', 'rotation'):
            if key in item:
                vector = item[key]
                if not isinstance(vector, list) or len(vector) != 3 or any(type(n) not in (float, int) for n in vector):
                    raise ValueError
        mesh = item.get('sourceMesh')
        if mesh is not None and (not isinstance(mesh, dict)
                                 or ('geometryRef' in mesh and mesh['geometryRef'] not in geometries)):
            raise ValueError
    raw = json.dumps(document, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')
    if len(raw) > DOCUMENT_LIMIT:
        raise RequestEntityTooLarge
    return zlib.compress(raw, level=3)


def _changes(body, creating):
    changes = {}
    if creating or 'name' in body:
        name = body.get('name')
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80 or not name.strip().isprintable():
            return None, _error(400, 'invalid_name', '项目名需为 1 到 80 个可显示字符。')
        changes['name'] = name.strip()
    if creating or 'document' in body:
        try:
            changes['document_zlib'] = _pack(body.get('document'))
            changes['item_count'] = len(body['document']['items'])
        except (TypeError, ValueError, RecursionError):
            return None, _error(400, 'invalid_document', '设计文件格式或零件数据无效。')
    if not changes:
        return None, _error(400, 'invalid_request', '请提供项目名称或设计文件。')
    return changes, None


def _owned():
    return DesignerProject.query.filter_by(user_id=g.viewer.id)


def _detail(project, owner=None):
    if not project:
        return _error(404, 'project_not_found', '没有找到该项目。')
    try:
        document = json.loads(zlib.decompress(project.document_zlib))
    except (zlib.error, ValueError, RecursionError):
        return _error(500, 'document_unreadable', '设计数据无法读取，请联系管理员。')
    return jsonify(project=project.summary(owner), document=document)


@designer_projects_bp.get('/designer/projects')
def list_projects():
    rows = _owned().order_by(DesignerProject.updated_at.desc(), DesignerProject.id).all()
    return jsonify(projects=[p.summary() for p in rows], limit=PROJECT_LIMIT)


@designer_projects_bp.post('/designer/projects')
def create_project():
    changes, error = _changes(g.body, creating=True)
    if error:
        return error
    # Serialize quota checks for this account, including the first project
    # (no existing project row to lock). SQLite has no SELECT FOR UPDATE.
    if db.engine.dialect.name == 'sqlite':
        conn = db.session.connection()
        if not conn.connection.driver_connection.in_transaction:
            conn.exec_driver_sql('BEGIN IMMEDIATE')
    db.session.query(User.id).filter_by(id=g.viewer.id).with_for_update().one()
    # A locking read also avoids an earlier MySQL repeatable-read snapshot.
    if len(_owned().with_entities(DesignerProject.id).with_for_update().all()) >= PROJECT_LIMIT:
        db.session.rollback()
        return _error(409, 'project_limit', f'每个账号最多保存 {PROJECT_LIMIT} 个项目，请先删除不再需要的项目。')
    project = DesignerProject(user_id=g.viewer.id, **changes)
    db.session.add(project)
    db.session.flush()
    summary = project.summary()
    db.session.commit()
    return jsonify(project=summary), 201


@designer_projects_bp.get('/designer/projects/<project_id>')
def get_project(project_id):
    return _detail(_owned().options(undefer(DesignerProject.document_zlib)).filter_by(id=project_id).first())


@designer_projects_bp.route('/designer/projects/<project_id>', methods=['PUT', 'DELETE'])
def modify_project(project_id):
    revision = g.body.get('revision')
    if type(revision) is not int or not 1 <= revision < 2**31:
        return _error(400, 'invalid_revision', '请提供有效的项目版本号。')
    current = _owned().filter_by(id=project_id, revision=revision)
    if request.method == 'DELETE':
        if current.delete(synchronize_session=False):
            db.session.commit()
            return jsonify(success=True)
    else:
        changes, error = _changes(g.body, creating=False)
        if error:
            return error
        changes.update(revision=revision + 1, updated_at=datetime.utcnow())
        if current.update(changes, synchronize_session=False):
            summary = _owned().filter_by(id=project_id).one().summary()
            db.session.commit()
            return jsonify(project=summary)
    db.session.rollback()
    if not _owned().filter_by(id=project_id).first():
        return _error(404, 'project_not_found', '没有找到该项目。')
    return _error(409, 'revision_conflict', '该项目已有新版本，请重新打开或将当前设计另存为新项目。')


@designer_projects_bp.get('/admin/designer-projects')
def admin_list_projects():
    if not g.viewer.is_admin:
        return _error(403, 'admin_required', '仅管理员可查看全部项目。')
    page = min(2**31 - 1, max(1, request.args.get('page', 1, type=int)))
    size = min(100, max(1, request.args.get('pageSize', 20, type=int)))
    query = db.session.query(DesignerProject, User).join(User, DesignerProject.user_id == User.id)
    search = request.args.get('search', '').strip()
    if search:
        query = query.filter(or_(*(col.contains(search, autoescape=True)
                                  for col in (DesignerProject.name, User.username, User.phone, User.id))))
    total = query.with_entities(DesignerProject.id).count()
    rows = (query.options(Load(User).load_only(User.id, User.username, User.phone))
            .order_by(DesignerProject.updated_at.desc(), DesignerProject.id).offset((page - 1) * size).limit(size))
    return jsonify(projects=[p.summary(u) for p, u in rows], total=total, page=page, pageSize=size)


@designer_projects_bp.get('/admin/designer-projects/<project_id>')
def admin_get_project(project_id):
    if not g.viewer.is_admin:
        return _error(403, 'admin_required', '仅管理员可查看全部项目。')
    project = db.session.get(DesignerProject, project_id, options=[undefer(DesignerProject.document_zlib)])
    return _detail(project, project.owner if project else None)
