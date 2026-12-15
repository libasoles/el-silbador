import { setSongCategory, setSongKey, setSongYoutubeUrl } from "../data";
import { revalidateSongPages } from "./revalidateSongPages";

// The song key, the category and the video are rendered into a public song's cached page (ISR), and the browser
// writes them to Supabase directly, so each write must also purge that page. The purge is not
// awaited — the write is done and `revalidateSongPages` never throws — and is skipped entirely
// when the write fails.

export async function saveSongKey(songId: string, key: string | null) {
  const updated = await setSongKey(songId, key);
  void revalidateSongPages({ songId });
  return updated;
}

export async function saveSongYoutubeUrl(songId: string, url: string | null) {
  const updated = await setSongYoutubeUrl(songId, url);
  void revalidateSongPages({ songId });
  return updated;
}

export async function saveSongCategory(songId: string, category: string | null) {
  const updated = await setSongCategory(songId, category);
  void revalidateSongPages({ songId });
  return updated;
}
