import { hydrate, type Query, type QueryClient } from "@tanstack/react-query";
import type { PersistedClient } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

export const LIBRARY_CACHE_KEY = "el-silbador-library-cache";
export const LIBRARY_CACHE_MAX_AGE = 24 * 60 * 60 * 1000;

// Bump the schema version when the persisted LibrarySong shape changes.
export const libraryCacheBuster = (userId: string) => `v1:${userId}`;

export function isPersonalLibraryQuery(query: Query, userId?: string) {
  const [scope, list, owner] = query.queryKey;
  return (
    query.queryKey.length === 3 &&
    scope === "songs" && (list === "mine" || list === "favorites") &&
    typeof owner === "string" && (userId === undefined || owner === userId)
  );
}

/**
 * Puts the saved lists into the query cache before the next paint. TanStack's own restore awaits
 * its persister, so the lists would stay placeholders for at least one painted frame even though
 * the data is already on disk; localStorage is synchronous, so there is nothing to wait for.
 * Anything expired, from another schema, or unreadable is discarded and the lists load normally.
 */
export function restoreLibraryCacheSync(queryClient: QueryClient, buster: string): void {
  try {
    const raw = window.localStorage.getItem(LIBRARY_CACHE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as PersistedClient;
    const usable =
      Boolean(saved.timestamp) &&
      Date.now() - saved.timestamp <= LIBRARY_CACHE_MAX_AGE &&
      saved.buster === buster;
    if (usable) {
      hydrate(queryClient, saved.clientState);
      return;
    }
  } catch (error) {
    console.error("No se pudo leer el cache local de la biblioteca.", error);
  }
  try {
    window.localStorage.removeItem(LIBRARY_CACHE_KEY);
  } catch {
    // Storage may be blocked.
  }
}

export function createLibraryPersister() {
  let active = true;
  const storagePersister = createAsyncStoragePersister({
    key: LIBRARY_CACHE_KEY,
    storage: {
      getItem: (key) => {
        if (!active) return null;
        try {
          return window.localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      setItem: (key, value) => {
        // A throttled write from a previous session must not recreate its cache after logout.
        if (!active) return;
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // Memory cache still works when storage is blocked or full.
        }
      },
      removeItem: (key) => {
        if (!active) return;
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Storage may be blocked.
        }
      },
    },
  });
  return {
    persister: storagePersister,
    deactivate: () => { active = false; },
  };
}
