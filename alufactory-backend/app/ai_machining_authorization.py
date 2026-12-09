"""Keep sales suggestions out of machining changes during specification follow-ups."""
import copy
import re
from collections import Counter

from app.ai_material_quote import product_kind
from app.ai_quote_edits import latest_quote_spec


MACHINING_FIELDS = (
    'tapping', 'tapping_ports', 'holes', 'through_hole_count',
    'countersunk_count', 'threaded_hole_count', 'miter_cut',
    'miter45_count', 'machining_confirmed',
)
_MACHINING_TEXT = re.compile(r'加工|攻丝|攻牙|打孔|钻孔|开孔|通孔|沉头|螺纹|孔位|斜切|斜割|槽位|端面|[ABCD]面', re.I)


def _may_answer_machining(message):
    text = re.sub(r'[\s\u200b-\u200f\ufeff]', '', message)
    # These can answer an earlier machining question without repeating its name.
    # Leave them to extraction; a dimension/address confirmation is not one of them.
    return bool(_MACHINING_TEXT.search(text) or re.search(
        r'(?:两|双|单|左|右|每|一|左右)端|端距|距(?:离)?(?:左|右)?端|'
        r'(?:按|照|采用|同意).{0,12}(?:方案|建议)|'
        r'(?:第?[一二三四五六七八九十\d]+)(?:个)?(?:槽|孔)', text)
        or re.fullmatch(r'(?:按你说的加工|按这个加工方案做)[，,。.!！?？]*', text))


def _profiles(spec):
    rows = spec.get('items') if 'items' in spec else [spec]
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        return []
    return [(index, row) for index, row in enumerate(rows)
            if product_kind({**spec, **row}) == 'profile']


def _state(row, root):
    state = {key: copy.deepcopy(row[key]) for key in MACHINING_FIELDS if key in row}
    # These are the only machining defaults inherited by quote/review today.
    for key in ('tapping', 'machining_confirmed'):
        if key not in state and key in root:
            state[key] = copy.deepcopy(root[key])
    return state


def _identity(row, root):
    effective = {**root, **row}
    return tuple(effective.get(key) for key in ('model', 'color', 'section', 'length', 'quantity'))


def _machining_question(question):
    return (isinstance(question, dict) and
            (question.get('field') in (*MACHINING_FIELDS, 'machining') or
             bool(_MACHINING_TEXT.search(str(question.get('question') or '')))))


def _restore_notes(row, previous):
    for key in ('source_notes', 'remark'):
        value = row.get(key)
        if not isinstance(value, str) or not _MACHINING_TEXT.search(value):
            continue
        # Retain new color/dimension notes, but only carry machining wording from
        # the previous structured quote, never the new assistant suggestion.
        fragments = [part for part in re.split(r'[；;，,。\n]+', value)
                     if part and not _MACHINING_TEXT.search(part)]
        old = previous.get(key) if previous else None
        if isinstance(old, str):
            fragments += [part for part in re.split(r'[；;，,。\n]+', old)
                          if part and _MACHINING_TEXT.search(part)]
        if fragments:
            row[key] = '；'.join(dict.fromkeys(fragments))
        else:
            row.pop(key, None)


def preserve_machining_on_spec_followup(history, message, spec):
    """Restore known machining on non-machining replies; never guess row ownership.

    Call only for text extraction, not uploaded files or explicit UI confirmation.
    Unknown machining remains unknown, so a material estimate cannot become a
    customer-approved manufacturing configuration.
    """
    result = copy.deepcopy(spec)
    if not isinstance(result, dict) or result.get('intent') == 'answer' or _may_answer_machining(message):
        return result
    previous = latest_quote_spec(history)
    if previous is None:
        return result
    old_rows, new_rows = _profiles(previous), _profiles(result)
    if not old_rows or not new_rows:
        return result
    old_states = [_state(row, previous) for _, row in old_rows]
    # A shared state also handles changed dimensions/colors, but not newly added
    # products or a change to a different section with different physical ports.
    common = old_states[0] if (all(state == old_states[0] for state in old_states)
        and len(old_rows) == len(new_rows)
        and Counter(row.get('model', previous.get('model')) for _, row in old_rows)
        == Counter(row.get('model', result.get('model')) for _, row in new_rows)) else None
    ambiguous = []
    used = set()
    for index, row in new_rows:
        matches = [old_index for old_index, old in old_rows
                   if _identity(old, previous) == _identity(row, result)]
        if sum(_identity(new, result) == _identity(row, result) for _, new in new_rows) != 1:
            matches = []
        # source_row is not always unique: image rows can split by machining.
        source_row = row.get('source_row')
        if len(matches) != 1 and source_row is not None:
            source_matches = [old_index for old_index, old in old_rows
                              if old.get('source_row') == source_row
                              and old.get('model', previous.get('model')) == row.get('model', result.get('model'))]
            if len(source_matches) == 1 and sum(new.get('source_row') == source_row for _, new in new_rows) == 1:
                matches = source_matches
        matched = next((old for old_index, old in old_rows if len(matches) == 1 and old_index == matches[0] and old_index not in used), None)
        if matched is not None:
            used.add(matches[0])
            state = _state(matched, previous)
        elif common is not None:
            state = common
        else:
            # Do not transfer one customer's hole pattern to an indistinguishable
            # line or accept newly invented machining. Quote material pending review.
            state = {'tapping': None, 'holes': [], 'through_hole_count': 0,
                     'countersunk_count': 0, 'threaded_hole_count': 0,
                     'miter45_count': 0, 'machining_confirmed': False}
            ambiguous.append({'field': 'machining', 'stage': 'order',
                              'question': f'第{index + 1}项与原清单的对应关系不明确，请确认该项加工要求；当前仅估算材料。'})
        for key in MACHINING_FIELDS:
            row.pop(key, None)
        row.update(copy.deepcopy(state))
        _restore_notes(row, matched)
    if 'items' in result:
        for key in MACHINING_FIELDS:
            result.pop(key, None)
        _restore_notes(result, previous)
    # Specifications/shipping may change; unresolved machining questions do not
    # become answered just because an assistant recommended a configuration.
    questions = result.get('clarifications', [])
    if isinstance(questions, list):
        retained = [q for q in questions if not _machining_question(q)]
        old_questions = previous.get('clarifications', [])
        if isinstance(old_questions, list):
            retained += [copy.deepcopy(q) for q in old_questions if _machining_question(q)]
        for question in ambiguous:
            if question not in retained:
                retained.append(question)
        result['clarifications'] = retained
    return result
