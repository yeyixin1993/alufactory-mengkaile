"""Short-lived STEP exchanges. No customer files or CAD state persist in Flask."""
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore

from flask import Blueprint, Response, jsonify, request

step_bp = Blueprint('designer_step', __name__, url_prefix='/api/designer/step')
_worker = Path(__file__).resolve().parents[1] / 'step_worker.py'
_capacity = BoundedSemaphore(2)
_MIB = 1024 ** 2


@step_bp.post('/import')
@step_bp.post('/export')
def exchange():
    importing = request.path.endswith('/import')
    maximum = (20 if importing else 8) * _MIB
    if (request.content_length or 0) > maximum:
        return jsonify(error='STEP 请求过大，请拆分文件。'), 413
    if not _capacity.acquire(blocking=False):
        return jsonify(error='STEP 转换繁忙，请稍后重试。'), 429
    try:
        data = request.stream.read(maximum + 1)
        if len(data) > maximum:
            return jsonify(error='STEP 请求过大，请拆分文件。'), 413
        if importing:
            data = data.removeprefix(b'\xef\xbb\xbf').strip()
            if (not data.startswith(b'ISO-10303-21;') or not data.endswith(b'END-ISO-10303-21;')
                    or b'\x00' in data):
                return jsonify(error='请选择未压缩的 STEP / STP 实体文件。'), 400
            if re.search(rb'\b(?:EXTERNALLY_DEFINED_ITEM|DOCUMENT_FILE|EXTERNAL_SOURCE|REFERENCE)\s*[;(]', data, re.I):
                return jsonify(error='请导出不带外部引用的独立装配文件。'), 400
        elif not request.is_json:
            return jsonify(error='请提交 JSON 装配数据。'), 415
        with TemporaryDirectory(prefix='step-') as tmp:
            source = Path(tmp, 'input')
            result = Path(tmp, 'output')
            source.write_bytes(data)
            try:
                completed = subprocess.run(
                    [sys.executable, '-I', str(_worker), 'import' if importing else 'export'],
                    cwd=tmp, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL, timeout=45, env={'LANG': 'en_US.UTF-8'},
                )
            except subprocess.TimeoutExpired:
                return jsonify(error='转换超时，请简化装配或分批处理。'), 422
            if completed.returncode:
                failure = Path(tmp, 'error')
                if failure.exists():
                    return jsonify(error=failure.read_text(encoding='utf-8')), (503 if completed.returncode == 3 else 422)
                return jsonify(error='几何转换失败，请检查文件完整性或简化装配。'), 422
            if not result.is_file() or not 0 < result.stat().st_size <= 64 * _MIB:
                return jsonify(error='模型超出转换限制，请拆分装配。'), 422
            raw = result.read_bytes()
            if importing:
                response = jsonify(json.loads(raw))
            else:
                response = Response(raw, mimetype='model/step')
                response.headers['Content-Disposition'] = 'attachment; filename="assembly.step"'
            response.headers['Cache-Control'] = 'no-store'
            return response
    finally:
        _capacity.release()
