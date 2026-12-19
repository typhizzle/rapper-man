// Minimal event bus so systems talk to each other without importing each other.
const handlers = new Map();
export const bus = {
  on(name, fn) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(fn); return () => handlers.get(name).delete(fn); },
  emit(name, data) { const s = handlers.get(name); if (s) for (const fn of [...s]) { try { fn(data); } catch (e) { console.error('[bus]', name, e); } } },
};
