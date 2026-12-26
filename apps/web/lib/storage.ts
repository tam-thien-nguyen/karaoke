const listeners = new Set<() => void>();

/** Reports changes made through `save`, in the shape `useSyncExternalStore` expects. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Keeps a value on this device. Null forgets it. */
export function save(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  listeners.forEach((listener) => listener());
}
