import { nextId, reserveIds } from "../core/ids";
import type { BisGroup, CellsByTrack, PitchDirection, Song, TabBlock } from "../core/types";
import { getSupabaseClient, type SupabaseClient } from "./supabaseClient";
import { DEFAULT_SONG_CATEGORY } from "./songCategories";
import type {
  SaveSongInput,
  SavedSong,
  SongContent,
  SongDetail,
  SongSummary,
} from "./types";

export interface StoredSongContent {
  title: string;
  author: string;
  lyricsText: string;
  song: Song;
  /** Absent on songs saved before BIS groups existed. */
  bisGroups?: BisGroup[];
  merges: string[];
  cells: CellsByTrack;
  chordVariants: Record<string, number>;
  /** Absent on songs saved before pitch direction indicators existed. */
  pitchDirections?: Record<string, PitchDirection>;
  /** Absent on songs saved before tab blocks existed. */
  tabs?: Record<string, TabBlock>;
}

interface SongRow {
  id: string;
  slug: string;
  title: string | null;
  owner_id: string;
  content: StoredSongContent;
  is_public: boolean;
  is_listed: boolean;
  youtube_url: string | null;
  song_key: string | null;
  category: string | null;
  forked_from: string | null;
  created_at: string;
  updated_at: string;
  song_performers?: PerformerRow[];
}

interface PerformerRow {
  position: number;
  artists: { name: string } | null;
}

interface FavoriteRow {
  songs: SongRow | null;
}

// The author belongs to the song content rather than the owner profile, so summaries include the
// content needed to show the work's own author in the index. Performers live in their own tables
// (see supabase/migrations/0011_artists_and_performers.sql) rather than in `content`, so forks and
// the PDF never carry them; every list embeds them so the library can search them without a
// query per song.
const SUMMARY_COLUMNS =
  "id, slug, title, owner_id, content, is_public, is_listed, youtube_url, song_key, category, forked_from, created_at, updated_at, song_performers(position, artists(name))";

export function serializeContent(content: SongContent): StoredSongContent {
  return {
    title: content.title,
    author: content.author,
    lyricsText: content.lyricsText,
    song: content.song,
    bisGroups: content.bisGroups,
    cells: content.cells,
    chordVariants: content.chordVariants,
    pitchDirections: content.pitchDirections,
    tabs: content.tabs ?? {},
    merges: [...content.merges],
  };
}

/** Songs saved before ids were reserved on load can hold two lines with the same id, which React
 * rejects as a duplicate key. Line ids are only used as keys, so the later duplicate gets a fresh one. */
function withUniqueLineIds(song: Song): Song {
  const seen = new Set<string>();
  return song.map((line) => {
    if (!seen.has(line.id)) {
      seen.add(line.id);
      return line;
    }
    const id = nextId("line");
    seen.add(id);
    return { ...line, id };
  });
}

export function deserializeContent(stored: StoredSongContent): SongContent {
  reserveIds(
    stored.song.flatMap((line) => [
      line.id,
      ...line.words.flatMap((word) => [word.id, ...word.syllables.map((syl) => syl.id)]),
    ]),
  );
  return {
    title: stored.title,
    author: stored.author,
    lyricsText: stored.lyricsText,
    song: withUniqueLineIds(stored.song),
    bisGroups: stored.bisGroups ?? [],
    cells: stored.cells,
    // Songs saved before chord variants existed have no such column in their stored jsonb.
    chordVariants: stored.chordVariants ?? {},
    pitchDirections: stored.pitchDirections ?? {},
    // A `TAB` line with no entry here opens as an empty block (see the editor's `loadContent`).
    tabs: stored.tabs ?? {},
    merges: new Set(stored.merges),
  };
}

function toSummary(row: SongRow): SongSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    author: row.content.author ?? "",
    ownerId: row.owner_id,
    isPublic: row.is_public,
    isListed: row.is_listed,
    youtubeUrl: row.youtube_url,
    songKey: row.song_key,
    category: row.category,
    forkedFrom: row.forked_from,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    performers: toPerformers(row.song_performers),
  };
}

function toPerformers(rows: PerformerRow[] | undefined): string[] {
  return [...(rows ?? [])]
    .sort((a, b) => a.position - b.position)
    .flatMap((row) => (row.artists ? [row.artists.name] : []));
}

function toDetail(row: SongRow): SongDetail {
  return {
    ...toSummary(row),
    content: deserializeContent(row.content),
  };
}

async function requireUserId(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const userId = data.user?.id;
  if (!userId) throw new Error("Not authenticated.");
  return userId;
}

export async function listMySongs(): Promise<SongSummary[]> {
  const supabase = await getSupabaseClient();
  const userId = await requireUserId(supabase);

  const { data, error } = await supabase
    .from("songs")
    .select(SUMMARY_COLUMNS)
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;

  return ((data ?? []) as unknown as SongRow[]).map(toSummary);
}

export async function listPublicSongs(): Promise<SongSummary[]> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase
    .from("songs")
    .select(SUMMARY_COLUMNS)
    .eq("is_public", true)
    .eq("is_listed", true)
    .order("updated_at", { ascending: false });
  if (error) throw error;

  return ((data ?? []) as unknown as SongRow[]).map(toSummary);
}

export async function listFavorites(): Promise<SongSummary[]> {
  const supabase = await getSupabaseClient();
  const userId = await requireUserId(supabase);

  const { data, error } = await supabase
    .from("favorites")
    .select(`songs(${SUMMARY_COLUMNS})`)
    .eq("user_id", userId);
  if (error) throw error;

  return ((data ?? []) as unknown as FavoriteRow[])
    .map((row) => row.songs)
    .filter((song): song is SongRow => song !== null)
    .map(toSummary);
}

export async function getSong(songId: string): Promise<SongDetail> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase.from("songs").select(SUMMARY_COLUMNS).eq("id", songId).single();
  if (error) throw error;

  return toDetail(data as unknown as SongRow);
}

/** Looks a song up by its URL-facing slug (see /cancion/:slug in Root.tsx) rather than its id. */
export async function getSongBySlug(slug: string): Promise<SongDetail> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase.from("songs").select(SUMMARY_COLUMNS).eq("slug", slug).single();
  if (error) throw error;

  return toDetail(data as unknown as SongRow);
}

export async function saveSong(input: SaveSongInput): Promise<SavedSong> {
  const supabase = await getSupabaseClient();
  const userId = await requireUserId(supabase);
  // PostgreSQL deliberately has no id default: every client-side creation supplies a UUID so an
  // interrupted magic-link flow can retry idempotently instead of inserting a second song.
  const id = input.id ?? crypto.randomUUID();

  if (id) {
    const { data: existing, error: ownerError } = await supabase
      .from("songs")
      .select("owner_id")
      .eq("id", id)
      .maybeSingle();
    if (ownerError) throw ownerError;
    if (existing && existing.owner_id !== userId) {
      throw new Error("You don't own this song.");
    }
  }

  const { data, error } = await supabase
    .from("songs")
    .upsert({
      id,
      owner_id: userId,
      title: input.content.title || null,
      content: serializeContent(input.content),
    })
    .select("id, slug, updated_at")
    .single();
  if (error) {
    if (error.code === "42501") throw new Error("You don't own this song.");
    throw error;
  }

  return { id: data.id as string, slug: data.slug as string, updatedAt: data.updated_at as string };
}

export async function deleteSong(songId: string): Promise<void> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase.from("songs").delete().eq("id", songId).select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("You don't own this song.");
  }
}

export async function forkSong(songId: string): Promise<SongDetail> {
  const supabase = await getSupabaseClient();
  const userId = await requireUserId(supabase);

  const { data: sourceData, error: sourceError } = await supabase
    .from("songs")
    .select(SUMMARY_COLUMNS)
    .eq("id", songId)
    .single();
  if (sourceError) throw sourceError;
  const source = sourceData as unknown as SongRow;

  const { data, error } = await supabase
    .from("songs")
    .insert({
      id: crypto.randomUUID(),
      owner_id: userId,
      title: source.title,
      content: source.content,
      // Only sticks when the caller is an admin; otherwise guard_song_category copies the source's
      // category itself (see supabase/migrations/0013_song_category.sql).
      category: source.category ?? DEFAULT_SONG_CATEGORY,
      forked_from: songId,
      is_public: false,
    })
    .select(SUMMARY_COLUMNS)
    .single();
  if (error) throw error;

  return toDetail(data as unknown as SongRow);
}

/** Saves a reviewed import as a private song using the caller's normal Supabase session. */
export async function saveMusicXmlSong(input: {
  id: string;
  content: SongContent;
  sourceId?: string;
}): Promise<SavedSong> {
  const supabase = await getSupabaseClient();
  const userId = await requireUserId(supabase);
  const source = input.sourceId ? await getSong(input.sourceId) : undefined;
  if (source && source.ownerId !== userId) throw new Error("Solo podés importar sobre una copia de una canción propia.");

  const { data, error } = await supabase.from("songs").upsert({
    id: input.id,
    owner_id: userId,
    title: input.content.title || null,
    content: serializeContent(input.content),
    is_public: false,
    is_listed: false,
    forked_from: source?.id ?? null,
    youtube_url: source?.youtubeUrl ?? null,
    song_key: source?.songKey ?? null,
    category: source?.category ?? DEFAULT_SONG_CATEGORY,
  }, { onConflict: "id", ignoreDuplicates: true }).select("id, slug, updated_at").maybeSingle();
  if (error) throw error;
  if (data) return { id: data.id, slug: data.slug, updatedAt: data.updated_at };

  const existing = await getSong(input.id);
  if (existing.ownerId !== userId || existing.isPublic || existing.forkedFrom !== (source?.id ?? null)) {
    throw new Error("No se pudo confirmar la copia privada.");
  }
  return { id: existing.id, slug: existing.slug, updatedAt: existing.updatedAt };
}

export async function toggleFavorite(songId: string): Promise<void> {
  const supabase = await getSupabaseClient();
  const userId = await requireUserId(supabase);

  const { data: existing, error: lookupError } = await supabase
    .from("favorites")
    .select("song_id")
    .eq("user_id", userId)
    .eq("song_id", songId)
    .maybeSingle();
  if (lookupError) throw lookupError;

  if (existing) {
    const { error } = await supabase.from("favorites").delete().eq("user_id", userId).eq("song_id", songId);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from("favorites").insert({ user_id: userId, song_id: songId });
  if (error) {
    if (error.code === "42501") throw new Error("You can only favorite public songs.");
    throw error;
  }
}

export async function setSongPublic(songId: string, isPublic: boolean): Promise<SongSummary> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase
    .from("songs")
    .update({ is_public: isPublic })
    .eq("id", songId)
    .select(SUMMARY_COLUMNS)
    .single();
  if (error) throw error;

  const summary = toSummary(data as unknown as SongRow);
  return summary;
}

export async function setSongYoutubeUrl(songId: string, youtubeUrl: string | null): Promise<SongSummary> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase
    .from("songs")
    .update({ youtube_url: youtubeUrl })
    .eq("id", songId)
    .select(SUMMARY_COLUMNS)
    .single();
  if (error) throw error;

  return toSummary(data as unknown as SongRow);
}

/** Fixes a song's key for reharmonization (`null` goes back to inferring it). Only an admin's
 *  write sticks; see supabase/migrations/0015_song_key.sql. */
export async function setSongKey(songId: string, songKey: string | null): Promise<SongSummary> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase
    .from("songs")
    .update({ song_key: songKey })
    .eq("id", songId)
    .select(SUMMARY_COLUMNS)
    .single();
  if (error) throw error;

  return toSummary(data as unknown as SongRow);
}

/** Files a song under a category (`null` clears it). Only an admin's write sticks; see
 *  supabase/migrations/0013_song_category.sql. */
export async function setSongCategory(songId: string, category: string | null): Promise<SongSummary> {
  const supabase = await getSupabaseClient();

  const { data, error } = await supabase
    .from("songs")
    .update({ category })
    .eq("id", songId)
    .select(SUMMARY_COLUMNS)
    .single();
  if (error) throw error;

  return toSummary(data as unknown as SongRow);
}

/**
 * Replaces a song's performers with `names`, in that order (admins only; see
 * `public.set_song_performers`). Names matching an existing artist regardless of case or accents
 * reuse it with its stored spelling; blank and repeated names are ignored.
 */
export async function setSongPerformers(songId: string, names: string[]): Promise<void> {
  const supabase = await getSupabaseClient();

  const { error } = await supabase.rpc("set_song_performers", { song_id: songId, names });
  if (error) throw error;
}
