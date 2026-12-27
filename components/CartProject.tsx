import React, { useEffect, useRef, useState } from 'react';
import { Boxes, ChevronDown, Pencil, Trash2 } from 'lucide-react';
import type { CartItem, Language } from '../types';
import { cartProjectName, type CartGroup } from '../utils/cartProjects';
import { formatEast8DateTime } from '../utils/orderFormatting';

type Props = {
  group: CartGroup;
  language: Language;
  currency: string;
  disabled: boolean;
  selectedIds?: ReadonlySet<string>;
  onToggleSelectGroup?: () => void;
  onOpen: () => void;
  onRemove: () => void;
  children: (row: CartItem) => React.ReactNode;
};

const CartProject: React.FC<Props> = ({
  group,
  language,
  currency,
  disabled,
  selectedIds,
  onToggleSelectGroup,
  onOpen,
  onRemove,
  children,
}) => {
  const [expanded, setExpanded] = useState(false);
  const checkboxRef = useRef<HTMLInputElement>(null);
  const { rows, quantity, subtotal } = group;
  const selectedRows = selectedIds ? rows.filter((row) => selectedIds.has(row.id)) : rows;
  const allSelected = selectedRows.length === rows.length && rows.length > 0;
  const partiallySelected = selectedRows.length > 0 && selectedRows.length < rows.length;
  const selectedSubtotal = selectedRows.reduce((sum, row) => sum + (Number(row.totalPrice) || 0), 0);

  useEffect(() => {
    if (checkboxRef.current) {
      checkboxRef.current.indeterminate = partiallySelected;
    }
  }, [partiallySelected]);

  const name = cartProjectName(group, language);
  const { designerProjectRevision: revision, designerUnsavedChanges: modified, cartAddedAt: addedAt } = rows[0].config;
  const label = (cn: string, en: string, jp: string) => ({ cn, en, jp }[language]);
  return (
    <section
      data-testid="cart-project"
      aria-label={name}
      className={`min-w-0 rounded-3xl border p-4 shadow-lg transition-all sm:p-6 ${
        selectedRows.length === 0
          ? 'border-slate-200 bg-slate-50/75 opacity-75'
          : 'border-blue-100 bg-white'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-44 items-start gap-3">
          {onToggleSelectGroup && (
            <input
              ref={checkboxRef}
              type="checkbox"
              data-testid="cart-select-project"
              aria-label={label(`选择项目 ${name}`, `Select project ${name}`, `プロジェクト ${name} を選択`)}
              checked={allSelected}
              disabled={disabled}
              onChange={onToggleSelectGroup}
              className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-blue-700">
              <Boxes className="h-4 w-4" />
              {label('设计项目', 'Design project', 'デザインプロジェクト')}
              {Number(revision) > 0 && <span className="rounded bg-blue-50 px-1.5">{modified ? label('含未保存修改','Unsaved edits','未保存の変更あり') : 'v' + Number(revision)}</span>}
              {partiallySelected && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                  {label(`已选 ${selectedRows.length}/${rows.length} 项`, `${selectedRows.length}/${rows.length} selected`, `${selectedRows.length}/${rows.length} 選択中`)}
                </span>
              )}
            </div>
            <h3 className="text-xl font-black text-slate-900 [overflow-wrap:anywhere]">{name}</h3>
            <p className="mt-1 text-sm text-slate-600">
              {label(`${rows.length} 项明细 · ${quantity} 件`, `${rows.length} line(s) · ${quantity} item(s)`, `${rows.length} 項目 · ${quantity} 点`)}
            </p>
            {addedAt && Number.isFinite(Date.parse(addedAt)) && <p className="mt-1 text-xs text-slate-500" data-testid="cart-added-at">
              {label('加入时间（北京时间）', 'Added (UTC+8)', '追加日時（UTC+8）')} <time dateTime={addedAt}>{formatEast8DateTime(addedAt)}</time>
            </p>}
          </div>
        </div>
        <div className="sm:text-right">
          <div className="text-xs font-bold text-slate-500">
            {partiallySelected
              ? label('已选小计', 'Selected subtotal', '選択分小計')
              : label('商品小计', 'Subtotal', '小計')}
          </div>
          <strong className="text-2xl font-black tabular-nums text-slate-900">
            {currency}{(partiallySelected ? selectedSubtotal : subtotal).toFixed(2)}
          </strong>
          {partiallySelected && (
            <div className="text-xs font-bold text-slate-400">
              {label(`项目总计 ${currency}${subtotal.toFixed(2)}`, `Total ${currency}${subtotal.toFixed(2)}`, `合計 ${currency}${subtotal.toFixed(2)}`)}
            </div>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
        <button type="button" onClick={onOpen} disabled={disabled} className="flex min-h-11 grow items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-white hover:bg-blue-700 disabled:opacity-50 sm:grow-0">
          <Pencil className="h-4 w-4" />{label('在设计器里查看 / 再次设计', 'Open in designer', 'デザイナーで開く')}
        </button>
        <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} className="flex min-h-11 grow items-center justify-center gap-1 rounded-xl bg-slate-100 px-3 text-slate-700 hover:bg-slate-200 sm:grow-0">
          {expanded ? label('收起明细', 'Hide details', '明細を閉じる') : label('展开明细', 'Show details', '明細を開く')}
          <ChevronDown className={expanded ? 'h-4 w-4 rotate-180' : 'h-4 w-4'} />
        </button>
        <button type="button" disabled={disabled} onClick={onRemove} className="flex min-h-11 grow items-center justify-center gap-1 rounded-xl px-3 text-red-600 hover:bg-red-50 disabled:opacity-50 sm:ml-auto sm:grow-0">
          <Trash2 className="h-4 w-4" />{label('移出购物车', 'Remove from cart', 'カートから削除')}
        </button>
      </div>
      {expanded && <div className="mt-4 space-y-3">
        <p className="text-xs text-slate-600">{label('如需修改零件，请在设计器中调整后重新加入购物车。', 'Edit parts in the designer and add the project again to update the cart.', '部品を変更するには、デザイナーで編集して再度カートに追加してください。')}</p>
        {rows.map(row => children(row))}
      </div>}
    </section>
  );
};

export default CartProject;
