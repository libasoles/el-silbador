import type { SuggestionMode } from "../core/reharmonization";
import { deserializeContent, serializeContent, type StoredSongContent } from "../data/songs";
import type { SongContent } from "../data/types";

const STORAGE_KEY_PREFIX = "el-silbador:reharmonization:";

/**
 * A reader's pre-fork reharmonization of one song kept in this browser instead of the database: the chords
 * they wrote (slot id → text, "" for a removed chord) and, when they picked one, the song key
 * ("<pitch class>:<major|minor>", or `null` to go back to inferring it). Legacy: only read to fold it into a
 * local fork (see `LocalFork`).
 */
export interface LocalReharmonization {
  chords: Record<string, string>;
  /** Absent: no local choice, so the song's saved key (or the inferred one) applies. */
  key?: string | null;
}

function storageKey(songId: string): string {
  return `${STORAGE_KEY_PREFIX}${songId}`;
}

/** Keyed by the database id, like the reader's other preferences, so renaming the song keeps it. */
export function readLocalReharmonization(songId: string): LocalReharmonization {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey(songId)) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return { chords: {} };
    const { chords, key } = parsed as { chords?: unknown; key?: unknown };
    const result: LocalReharmonization = {
      chords:
        typeof chords === "object" && chords !== null
          ? Object.fromEntries(Object.entries(chords).filter(([, text]) => typeof text === "string"))
          : {},
    };
    if (key === null || typeof key === "string") result.key = key;
    return result;
  } catch (error) {
    // Privacy-restricted browsers can deny storage. Reading must still work for this visit.
    console.error("No se pudo leer la rearmonización guardada.", error);
    return { chords: {} };
  }
}

const FORK_KEY_PREFIX = "el-silbador:local-fork:";

/**
 * A reader's own copy of a song, kept in this browser. It is created the first time they change
 * the song outside edit mode and from then on replaces the author's version for them: later edits
 * by the author are never shown or merged. `key` is the song key the copy uses ("<pitch
 * class>:<major|minor>", or `null` to infer it).
 */
export interface LocalFork {
  content: SongContent;
  key: string | null;
}

/** A fork as read back. `mergesLost` marks a copy saved before v0.46.3, when the content went to
 *  JSON as-is and its `merges` Set became `{}`: its merges are unknown, not empty. */
export interface StoredLocalFork extends LocalFork {
  mergesLost?: true;
}

export function readLocalFork(songId: string): StoredLocalFork | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(`${FORK_KEY_PREFIX}${songId}`) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const { content, key } = parsed as { content?: unknown; key?: unknown };
    if (typeof content !== "object" || content === null) return null;
    const stored = content as Partial<StoredSongContent> & { merges?: unknown };
    if (
      typeof stored.lyricsText !== "string" ||
      !Array.isArray(stored.song) ||
      typeof stored.cells !== "object" ||
      stored.cells === null
    )
      return null;
    const mergesLost = !Array.isArray(stored.merges);
    const fork: StoredLocalFork = {
      content: deserializeContent({ ...stored, merges: mergesLost ? [] : stored.merges } as StoredSongContent),
      key: typeof key === "string" ? key : null,
    };
    if (mergesLost) fork.mergesLost = true;
    return fork;
  } catch (error) {
    // Privacy-restricted browsers can deny storage; the song then opens as the author left it.
    console.error("No se pudo leer la copia local de la canción.", error);
    return null;
  }
}

export function saveLocalFork(songId: string, fork: LocalFork): void {
  try {
    // Serialized like a saved song: `merges` is a Set, which JSON would turn into `{}`.
    window.localStorage.setItem(
      `${FORK_KEY_PREFIX}${songId}`,
      JSON.stringify({ content: serializeContent(fork.content), key: fork.key }),
    );
  } catch (error) {
    // A failed write must never prevent the change from showing for the current visit.
    console.error("No se pudo guardar la copia local de la canción.", error);
  }
}

/** Drops the pre-fork overlay once its chords and key have been folded into a local fork. */
export function clearLegacyLocalReharmonization(songId: string): void {
  try {
    window.localStorage.removeItem(storageKey(songId));
  } catch {
    // Nothing to do: a leftover overlay is ignored once a fork exists.
  }
}

const TOGGLE_KEY = "el-silbador:reharmonization-toggle";

/** Whether the admin left the reharmonization tool on; off when absent or unreadable. */
export function readReharmonizationToggle(): boolean {
  try {
    return window.localStorage.getItem(TOGGLE_KEY) === "true";
  } catch {
    // Storage can be denied; the tool then starts off.
    return false;
  }
}

export function saveReharmonizationToggle(on: boolean): void {
  try {
    window.localStorage.setItem(TOGGLE_KEY, String(on));
  } catch (error) {
    // A failed write must never prevent the toggle from changing for the current visit.
    console.error("No se pudo guardar el estado de la rearmonización.", error);
  }
}

const MODES_KEY = "el-silbador:reharmonization-modes";
const DEFAULT_MODES: SuggestionMode[] = [1];

/** The suggestion modes (1–4) the admin left active, shared by every song; just mode 1 when absent or unreadable. */
export function readReharmonizationModes(): SuggestionMode[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(MODES_KEY) ?? "null");
    if (!Array.isArray(parsed)) return [...DEFAULT_MODES];
    return ([1, 2, 3, 4] as const).filter((mode) => parsed.includes(mode));
  } catch {
    // Storage can be denied or corrupt; the popup then starts with the default mode.
    return [...DEFAULT_MODES];
  }
}

export function saveReharmonizationModes(modes: SuggestionMode[]): void {
  try {
    window.localStorage.setItem(MODES_KEY, JSON.stringify(modes));
  } catch (error) {
    // A failed write must never prevent the modes from changing for the current visit.
    console.error("No se pudieron guardar los modos de rearmonización.", error);
  }
}
