"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IsRestoringProvider, useQueryClient, type Query } from "@tanstack/react-query";
import { persistQueryClientSubscribe } from "@tanstack/react-query-persist-client";
import type { Session } from "@supabase/supabase-js";
import {
  createLibraryPersister,
  isPersonalLibraryQuery,
  libraryCacheBuster,
  restoreLibraryCacheSync,
} from "../data/libraryQueryPersistence";

interface LibraryCacheProviderProps {
  session: Session | null | undefined;
  children: ReactNode;
}

/**
 * Restore only after auth identifies the owner, and keep queries paused until hydration finishes.
 * The restore is synchronous and runs in a layout effect, so the state flip that ends "restoring"
 * is applied before the browser paints: saved lists never flash as loading placeholders.
 */
export function LibraryCacheProvider({ session, children }: LibraryCacheProviderProps) {
  const queryClient = useQueryClient();
  const userId = session === undefined ? undefined : session?.user.id ?? null;
  const [restoredUser, setRestoredUser] = useState<string | null>();
  const previousUser = useRef<string | null | undefined>(undefined);

  useLayoutEffect(() => {
    if (userId === undefined) return;
    let unsubscribe: (() => void) | undefined;
    const { persister, deactivate } = createLibraryPersister();

    // Cancellation also prevents an old account's pending request from refilling the cache.
    const otherUsers = {
      predicate: (query: Query) =>
        isPersonalLibraryQuery(query) && (!userId || !isPersonalLibraryQuery(query, userId)),
    };
    void queryClient.cancelQueries(otherUsers);
    queryClient.removeQueries(otherUsers);
    if (!userId || (previousUser.current && previousUser.current !== userId)) {
      persister.removeClient();
    }
    previousUser.current = userId;

    if (userId) {
      const buster = libraryCacheBuster(userId);
      restoreLibraryCacheSync(queryClient, buster);
      unsubscribe = persistQueryClientSubscribe({
        queryClient,
        persister,
        buster,
        dehydrateOptions: {
          shouldDehydrateMutation: () => false,
          shouldDehydrateQuery: (query: Query) =>
            isPersonalLibraryQuery(query, userId) && query.state.status === "success",
        },
      });
    }
    // Deliberate: a layout-effect update re-renders before paint, which is the whole point.
    // oxlint-disable-next-line react/set-state-in-effect
    setRestoredUser(userId ?? null);

    return () => {
      deactivate();
      unsubscribe?.();
    };
  }, [queryClient, userId]);

  return (
    <IsRestoringProvider value={userId === undefined || restoredUser !== userId}>
      {children}
    </IsRestoringProvider>
  );
}
