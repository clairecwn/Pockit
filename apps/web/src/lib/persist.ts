import { useEffect, useState } from "react";

/** useState that survives a pull-to-refresh: kept in sessionStorage under `key`. */
export function usePersisted<T>(key: string, init: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => {
    try { const raw = sessionStorage.getItem(`pockit.${key}`); return raw != null ? (JSON.parse(raw) as T) : init; } catch { return init; }
  });
  useEffect(() => {
    try { sessionStorage.setItem(`pockit.${key}`, JSON.stringify(v)); } catch { /* storage full or blocked: carry on */ }
  }, [key, v]);
  return [v, setV];
}
