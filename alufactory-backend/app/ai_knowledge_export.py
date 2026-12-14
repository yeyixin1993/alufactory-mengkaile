"""Admin workbook backup includes live rules, confirmed replies, and source provenance."""
import io
import math
import json
from pathlib import Path
from datetime import datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from app.ai_models import AIFaqRule
from app.ai_advice import (END_TAPPING_STANDARD_ANSWER, SURFACE_PROCESS_ANSWER,
                          supplied_material_coloring_advice, equipment_tree_advice, catalog_price_advice)

OWNER_RULES = json.loads(Path(__file__).with_name('ai_owner_knowledge.json').read_text())

def workbook_rows():
    rows = [[r.question, r.answer, r.category, '已启用' if r.enabled else '未启用',
             '\n'.join(r.aliases or []), r.notes or '', r.source or '', r.id, r.version]
            for r in AIFaqRule.query.order_by(AIFaqRule.category, AIFaqRule.question).all()]
    from app.ai_color_process import process_knowledge_text
    policies = [('型材端面攻丝规格', END_TAPPING_STANDARD_ANSWER),
                ('彩色是什么表面工艺', process_knowledge_text() or SURFACE_PROCESS_ANSWER),
                ('来料上色怎么收费', supplied_material_coloring_advice('来料上色')['answer']),
                ('设备树安装要求', equipment_tree_advice('设备树安装要求')['answer']),
                ('设备树光轴和打印件材质', equipment_tree_advice('设备树材料规格')['answer'])]
    for question, answer in policies:
        rows.append([question, answer, '系统确认话术', '系统生效', '', '', '当前代码规则', '', ''])
    for tier in ('standard', 'vip', 'vip_plus'):
        for question in ('2020多少钱一米','3030多少钱一米','4040多少钱一米','铝板价格','洞洞板价格','海洋板价格','海洋板整张价格','攻丝多少钱'):
            result = catalog_price_advice(question, tier)
            if result: rows.append([question, result['answer'], '目录价格 / '+tier, '导出时价格', '', '实时回复按账号等级和当前目录计算。', '当前价格目录', '', ''])
    return rows

def export_workbook():
    wb = Workbook(); sheet = wb.active; sheet.title = 'AI话术汇总'
    sheet.append(['问','答','分类','状态','同义问法','备注','来源','编号','版本'])
    for row in workbook_rows(): sheet.append(row)
    sheet.freeze_panes='C2'; sheet.auto_filter.ref=sheet.dimensions
    widths=[38,88,24,18,45,55,55,30,10]
    for i,w in enumerate(widths,1): sheet.column_dimensions[sheet.cell(1,i).column_letter].width=w
    for row in sheet:
        for cell in row:
            cell.alignment=Alignment(vertical='top',wrap_text=True)
            # Treat administrator-authored strings as text, never spreadsheet formulas.
            if isinstance(cell.value,str): cell.data_type='s'
        lines = max(sum(max(1, math.ceil(sum(2 if ord(ch)>127 else 1 for ch in line)/widths[i])) for line in str(cell.value or '').split('\n')) for i,cell in enumerate(row))
        sheet.row_dimensions[row[0].row].height=min(409, max(30, lines*17+10)) if row[0].row>1 else 28
    for cell in sheet[1]: cell.font=Font(bold=True,color='FFFFFF');cell.fill=PatternFill('solid',fgColor='195E50')
    info=wb.create_sheet('备份说明');info.append(['导出时间（UTC）',datetime.utcnow().isoformat()]);info.append(['内容','包含当前后台所有问答（含未启用）、系统确认话术和当前会员价格示例。后台保存后重新下载即可取得最新备份。']);info.append(['原始文件','后台可另行下载2026-11-27上传原件；原件中的待补内容不自动启用。']);info.column_dimensions['A'].width=30;info.column_dimensions['B'].width=100
    for row in info:
        for c in row:c.alignment=Alignment(wrap_text=True,vertical='top')
        info.row_dimensions[row[0].row].height=50
    buf=io.BytesIO();wb.save(buf);buf.seek(0);return buf
