import { useSyncExternalStore } from "react";

const KEY = "fiorenzza:favoritos";
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let cache: string[] | undefined;

function read(): string[] {
  if (cache) return cache;
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = undefined;
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Favoritos guardados no aparelho do cliente, sem login. */
export function useFavorites() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    ids,
    toggle(id: string) {
      cache = ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids].slice(0, 100);
      try {
        localStorage.setItem(KEY, JSON.stringify(cache));
      } catch {
        // Navegação privada: mantém só em memória.
      }
      listeners.forEach((l) => l());
    },
  };
}
