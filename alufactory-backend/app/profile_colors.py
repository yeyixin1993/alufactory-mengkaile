"""Built-in color/process rules shared with the frontend. No admin CRUD or database registry."""
import json
from pathlib import Path
from flask import Blueprint, jsonify

PROCESSES = [
    {'id': 'anodized', 'name': {'cn': '喷砂阳极氧化', 'en': 'Sandblasted anodizing', 'jp': 'サンドブラストアルマイト'},
     'description': {'cn': '先喷砂处理，再进行阳极氧化；支持截面本色或截面彩色。', 'en': 'Sandblasting before anodizing; natural or colored cut ends.', 'jp': 'サンドブラスト処理後にアルマイト。切断面は無着色または着色。'},
     'allowedCutEnds': ['natural', 'colored'], 'defaultCutEnd': 'natural', 'maxLengthMm': 3000},
    {'id': 'water_based', 'name': {'cn': '喷砂高定水性漆', 'en': 'Sandblasted custom water-based paint', 'jp': 'サンドブラスト特注水性塗装'},
     'description': {'cn': '先喷砂处理，再进行高定水性漆涂装；仅支持截面彩色。', 'en': 'Sandblasting before custom water-based painting; colored cut ends only.', 'jp': 'サンドブラスト処理後に特注水性塗装。切断面は着色のみ。'},
     'allowedCutEnds': ['colored'], 'defaultCutEnd': 'colored', 'maxLengthMm': 3000},
    {'id': 'textured', 'name': {'cn': '喷涂砂纹', 'en': 'Sprayed textured coating', 'jp': '砂目スプレー塗装'},
     'description': {'cn': '以喷涂形成砂纹表面；仅支持截面本色。', 'en': 'Spraying creates the textured surface; natural cut ends only.', 'jp': 'スプレーで砂目を形成。切断面は無着色のみ。'},
     'allowedCutEnds': ['natural'], 'defaultCutEnd': 'natural', 'maxLengthMm': 3000},
]
PROCESS_IDS = {process['id'] for process in PROCESSES}
PROCESS_BY_ID = {process['id']: process for process in PROCESSES}
COLOR_SEEDS = json.loads(Path(__file__).with_name('profile_colors_seed.json').read_text(encoding='utf-8'))
SEED_BY_ID = {color['id']: color for color in COLOR_SEEDS}
profile_colors_bp = Blueprint('profile_colors_experiment', __name__)


def _default_ends(color_id, processes):
    seed = SEED_BY_ID.get(color_id, {}).get('allowedCutEndsByProcess', {})
    return {p: list(seed.get(p, ['natural'] if color_id == 'natural' or p == 'textured' else ['colored']))
            for p in processes if p in PROCESS_BY_ID}


def _default_lengths(color_id, processes):
    seed = SEED_BY_ID.get(color_id, {}).get('maxLengthMmByProcess', {})
    return {p: seed.get(p, 1500 if p == 'anodized' else 3000) for p in processes if p in PROCESS_BY_ID}


def _default_finishes(color_id, processes):
    """Anodized colors default to matte; only the owner-confirmed swatches add gloss."""
    seed = SEED_BY_ID.get(color_id, {}).get('anodizedFinishes', ['matte'])
    if 'anodized' not in processes:
        return None
    return list(seed)



def registry_payload(admin=False):
    rows = [{**color, 'active': True, 'mappingStatus': color.get('mappingStatus', 'confirmed'),
             'allowedCutEndsByProcess': _default_ends(color['id'], color['allowedProcesses']),
             'maxLengthMmByProcess': _default_lengths(color['id'], color['allowedProcesses']),
             'anodizedFinishes': _default_finishes(color['id'], color['allowedProcesses'])} for color in COLOR_SEEDS]
    return {'enabled': True, 'processes': PROCESSES, 'colors': rows, 'legacyColors': [], 'retiredColors': []}

@profile_colors_bp.get('/api/profiles/colors')
@profile_colors_bp.get('/api/profiles/color-processes')
def public_colors():
    return jsonify(registry_payload())
