import type { CartItem } from '../types';

/**
 * Keeps cart item selection synchronized as rows are added, edited, or removed:
 * - Newly added cart IDs (not yet in `seenIds`) default to selected so 1-click full checkout works seamlessly.
 * - Explicitly unchecked IDs stay unchecked across quantity/option edits.
 * - Removed cart IDs are pruned from `selectedIds`.
 */
export function reconcileCartSelection(
  cartIds: readonly string[],
  prevSelectedIds: ReadonlySet<string>,
  prevSeenIds: ReadonlySet<string>,
): { selectedIds: Set<string>; seenIds: Set<string>; changed: boolean } {
  const currentSet = new Set(cartIds);
  const nextSelected = new Set<string>();
  const nextSeen = new Set<string>();

  for (const id of cartIds) {
    nextSeen.add(id);
    if (!prevSeenIds.has(id) || prevSelectedIds.has(id)) {
      nextSelected.add(id);
    }
  }

  let changed = nextSelected.size !== prevSelectedIds.size || nextSeen.size !== prevSeenIds.size;
  if (!changed) {
    for (const id of nextSelected) {
      if (!prevSelectedIds.has(id)) {
        changed = true;
        break;
      }
    }
  }
  if (!changed) {
    for (const id of prevSelectedIds) {
      if (!currentSet.has(id)) {
        changed = true;
        break;
      }
    }
  }

  return { selectedIds: nextSelected, seenIds: nextSeen, changed };
}

export function partitionCartBySelection(
  cart: readonly CartItem[],
  selectedIds: ReadonlySet<string>,
): { selectedCart: CartItem[]; remainingCart: CartItem[] } {
  const selectedCart: CartItem[] = [];
  const remainingCart: CartItem[] = [];
  for (const item of cart) {
    if (selectedIds.has(item.id)) selectedCart.push(item);
    else remainingCart.push(item);
  }
  return { selectedCart, remainingCart };
}

export function toggleCartIdsSelection(
  prevSelectedIds: ReadonlySet<string>,
  targetIds: readonly string[],
  forceSelected?: boolean,
): Set<string> {
  const next = new Set(prevSelectedIds);
  const shouldSelect =
    typeof forceSelected === 'boolean'
      ? forceSelected
      : targetIds.some((id) => !next.has(id));
  for (const id of targetIds) {
    if (shouldSelect) next.add(id);
    else next.delete(id);
  }
  return next;
}
