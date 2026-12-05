// In-process event bus (single app instance). For multi-instance use Postgres LISTEN/NOTIFY.
type Listener = () => void;
const g = globalThis as unknown as { __obpListeners?: Set<Listener> };
const listeners = (g.__obpListeners ??= new Set<Listener>());

export function subscribeEvents(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function publishChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}
