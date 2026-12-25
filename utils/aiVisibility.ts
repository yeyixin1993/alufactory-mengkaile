// Shared for the lifetime of this page, including route/account remounts.
// A fresh page load starts hidden (as if the "隐藏 AI" button were already pressed);
// returning home explicitly restores visibility, matching the hide button's behaviour.
let hidden = true;
const listeners = new Set<() => void>();
export const aiVisibility = {
  getSnapshot: () => hidden,
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  setHidden: (value: boolean) => {
    if (hidden === value) return;
    hidden = value;
    listeners.forEach(listener => listener());
  },
};
