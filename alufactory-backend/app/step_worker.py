"""Run native CAD operations outside Flask, one temporary directory per request."""
import json
from pathlib import Path
import sys


def convert():
    if sys.platform != 'win32':
        import resource
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        resource.setrlimit(resource.RLIMIT_CPU, (35, 40))
        resource.setrlimit(resource.RLIMIT_FSIZE, (64 << 20, 64 << 20))
        if sys.platform.startswith('linux'):
            resource.setrlimit(resource.RLIMIT_AS, (2 << 30, 2 << 30))
    # Isolated Python ignores PYTHONPATH and the upload directory.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    if sys.argv[1] == 'import':
        from step_recognition import read_step
        parts = read_step('input')
        Path('output').write_text(json.dumps(parts, allow_nan=False), encoding='utf-8')
    else:
        from step_export import write_step
        payload = json.loads(Path('input').read_bytes())
        if not isinstance(payload, dict):
            raise ValueError('无效的装配数据。')
        write_step('output', payload.get('parts'))


if __name__ == '__main__':
    try:
        convert()
    except ImportError:
        Path('error').write_text('服务器尚未安装 STEP 转换组件，请联系管理员。', encoding='utf-8')
        sys.exit(3)
    except Exception as error:
        message = str(error) if isinstance(error, ValueError) else ''
        if not message or message.isascii():
            message = '无法转换该模型，请检查尺寸、轮廓、孔位和实体完整性。'
        Path('error').write_text(message[:240], encoding='utf-8')
        sys.exit(2)
