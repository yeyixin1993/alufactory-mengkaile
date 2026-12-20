// Local, per-account convenience draft. JSON downloads remain the portable backup.
export const designerDraftKey = (userId?: string) => `mengkaile:diy-draft:v1:${userId ? `user:${userId}` : 'guest'}`;

export const readDesignerDraft = <T>(storage: Pick<Storage, 'getItem'>, key: string): T[] => {
  const raw = storage.getItem(key);
  if (!raw) return [];
  const document = JSON.parse(raw);
  if (document.format !== 'mengkaile-diy-draft' || document.schemaVersion !== 1 || !Array.isArray(document.items)) {
    throw new Error('Invalid designer draft');
  }
  return document.items;
};

export const writeDesignerDraft = <T>(storage: Pick<Storage, 'setItem' | 'removeItem'>, key: string, items: T[], metadata: Record<string, unknown> = {}) => {
  // A cleared cloud project remains an editable project. Clearing its local
  // contents must not silently detach it or restore the old cloud contents.
  const project = metadata.project as {id?:string} | undefined;
  if (!items.length && !project?.id) {
    storage.removeItem(key);
    return;
  }
  storage.setItem(key, JSON.stringify({ format: 'mengkaile-diy-draft', schemaVersion: 1, savedAt: new Date().toISOString(), ...metadata, items }));
};
