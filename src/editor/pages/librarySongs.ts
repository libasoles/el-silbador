import type { SongSummary } from "../../data/types";

export interface LibrarySong {
  id: string;
  slug: string;
  title: string;
  author: string | null;
  /** Who performs the song ("intérpretes"), in load order; searchable from the library. */
  performers: string[];
  isPublic: boolean;
  /** Set by admins in the database (e.g. "Folklore"); `null` when unset. */
  category: string | null;
}

export function toLibrarySong(song: SongSummary): LibrarySong {
  return {
    id: song.id,
    slug: song.slug,
    title: song.title ?? "Sin título",
    author: song.author || null,
    performers: song.performers,
    isPublic: song.isPublic,
    category: song.category,
  };
}

export function toPublicLibrarySong(song: SongSummary): LibrarySong {
  return {
    id: song.id,
    slug: song.slug,
    title: song.title ?? "Sin título",
    author: song.author || null,
    performers: song.performers,
    isPublic: song.isPublic,
    category: song.category,
  };
}

export interface CategoryGroup {
  /** `null` groups the songs that have no category. */
  category: string | null;
  songs: LibrarySong[];
}

/** Splits songs into one group per category, taken from the data itself. The biggest category
 *  comes first (ties alphabetical); songs without a category go last. */
export function groupByCategory(songs: LibrarySong[]): CategoryGroup[] {
  const groups = new Map<string | null, LibrarySong[]>();
  for (const song of songs) {
    const category = song.category?.trim() || null;
    groups.set(category, [...(groups.get(category) ?? []), song]);
  }
  return [...groups.entries()]
    .map(([category, groupSongs]) => ({ category, songs: groupSongs }))
    .sort((a, b) => {
      if (a.category === null) return 1;
      if (b.category === null) return -1;
      return b.songs.length - a.songs.length || a.category.localeCompare(b.category, "es");
    });
}
