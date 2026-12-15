"use server";

import { revalidatePath } from "next/cache";
import { isSlugInUse, readOwnedSong } from "../data/serverSongAccess";

export interface RevalidateSongPagesInput {
  /** The caller's Supabase session token: it proves who is asking and lets RLS apply. */
  accessToken: string;
  songId: string;
  /** The slug the song had before this save, when the title edit may have regenerated it. */
  previousSlug?: string;
  /** The save changed `is_public`, so the song's page and the listings change even though the
   *  song is private now (a song that just went private must disappear from them). */
  visibilityChanged?: boolean;
}

// Slugs are generated lowercase ASCII with hyphens (see the slug migrations); anything else cannot
// be a real song page, so it never reaches `revalidatePath`.
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,199}$/;

/**
 * Purges the cached public pages one save can change: the song's own page, the index and the
 * sitemap (which lists each song's `lastModified`). The song page, the index listing and the
 * sitemap are ISR-cached (see their `revalidate`), and the browser writes to Supabase directly, so
 * nothing else invalidates them.
 *
 * Only the song's owner may call this, and the slug always comes from the database. A private song
 * that was never public purges nothing. A renamed song's old URL is purged only while no song holds
 * that slug, so a caller can never evict another song's page.
 */
export async function revalidateSongPages({
  accessToken,
  songId,
  previousSlug,
  visibilityChanged = false,
}: RevalidateSongPagesInput): Promise<void> {
  if (!accessToken || !songId) return;
  const song = await readOwnedSong(accessToken, songId);
  if (!song) return;
  if (!song.isPublic && !visibilityChanged) return;

  revalidatePath(`/cancion/${song.slug}`);
  revalidatePath("/");
  revalidatePath("/sitemap.xml");

  if (
    previousSlug &&
    previousSlug !== song.slug &&
    SLUG_PATTERN.test(previousSlug) &&
    !(await isSlugInUse(accessToken, previousSlug))
  ) {
    revalidatePath(`/cancion/${previousSlug}`);
  }
}
