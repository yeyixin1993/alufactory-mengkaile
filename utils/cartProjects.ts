import type { CartItem, Language } from '../types';

export type CartGroup = {
  key: string;
  project: boolean;
  rows: CartItem[];
  quantity: number;
  subtotal: number;
};

export function cartProjectId(item: CartItem): string | undefined {
  const id = item.config?.designerProjectId;
  return typeof id === 'string' && id.length ? id : undefined;
}

// A snapshot is repeated on each manufacturing row. Only legacy rows need
// snapshot equality as a fallback. Never use the editable name as identity.
export function groupCartItems(items: CartItem[], combineCatalog = false): CartGroup[] {
  const projects = new Map<string, CartGroup>();
  const legacy = new Map<string, CartGroup>();
  const groups: CartGroup[] = [];
  let catalog: CartGroup | undefined;
  for (const row of items) {
    const id = cartProjectId(row);
    const snapshot = row.config?.designerSnapshot;
    const project = Boolean(id || snapshot);
    let group = id ? projects.get(id) : snapshot ? legacy.get(snapshot) : catalog;
    if (!group) {
      group = { key: id ? 'project-' + id : 'row-' + row.id, project, rows: [], quantity: 0, subtotal: 0 };
      groups.push(group);
      if (id) projects.set(id, group);
      else if (snapshot) legacy.set(snapshot, group);
      else if (combineCatalog) catalog = group;
    }
    group.rows.push(row);
    group.quantity += Number(row.quantity) || 0;
    group.subtotal += Number(row.totalPrice) || 0;
  }
  return groups;
}

export function cartProjectName(group: CartGroup, language: Language) {
  const name = group.rows[0].config?.designerProjectName;
  if (typeof name === 'string' && name.trim()) return name.trim();
  const label = { cn: '设计项目', en: 'Design project', jp: 'デザインプロジェクト' }[language];
  return label + ' · ' + group.rows[0].product.name[language];
}

// Update one entire snapshot, keeping its first position in a mixed cart.
export function replaceCartProject(previous: CartItem[], added: CartItem[]): CartItem[] {
  if (!added.length) return previous;
  const id = cartProjectId(added[0]);
  if (!id || added.some(item => cartProjectId(item) !== id)) return [...previous, ...added];
  const index = previous.findIndex(item => cartProjectId(item) === id);
  if (index === -1) return [...previous, ...added];
  return [...previous.slice(0, index), ...added, ...previous.slice(index + 1).filter(item => cartProjectId(item) !== id)];
}

// Reopening a pending order for editing makes a new cart copy. Its snapshot
// must never become a save target for the live project that produced it.
export function detachOrderProjects(added: CartItem[]): CartItem[] {
  const identities = new Map<CartItem, string>();
  for (const group of groupCartItems(added)) {
    if (group.project) group.rows.forEach(row => identities.set(row, 'order-' + group.rows[0].id));
  }
  return added.map(row => {
    const designerProjectId = identities.get(row);
    if (!designerProjectId) return row;
    const { designerCloudProjectId, designerProjectRevision, ...rest } = row.config;
    return { ...row, config: { ...rest, designerProjectId } };
  });
}
