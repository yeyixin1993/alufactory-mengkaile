// Share a project's snapshot across the selected and unselected rows during
// checkout only. The cart, saved order and PDF template still use full rows.
type Line = { config?: { designerSnapshot?: unknown } };

export function compactOrderPayload<T extends { items: Line[]; remaining_cart_items?: Line[] }>(payload: T) {
  const snapshots: string[] = [];
  const indices = new Map<string, number>();
  let repeated = false;
  const encode = (row: Line) => {
    const snapshot = row.config?.designerSnapshot;
    if (!snapshot || typeof snapshot !== 'string') return row;
    let cacheSnapshotIndex = indices.get(snapshot);
    if (cacheSnapshotIndex === undefined) {
      cacheSnapshotIndex = snapshots.length;
      snapshots.push(snapshot);
      indices.set(snapshot, cacheSnapshotIndex);
    } else {
      repeated = true;
    }
    return { ...row, config: { ...row.config, designerSnapshot: { cacheSnapshotIndex } } };
  };
  const rows = payload.items.map(encode);
  const remaining = payload.remaining_cart_items?.map(encode);
  if (!repeated) return payload;
  return {
    ...payload,
    items: { format: 'shared-snapshots-v1', snapshots, rows },
    ...(remaining ? { remaining_cart_items: remaining } : {}),
  };
}
