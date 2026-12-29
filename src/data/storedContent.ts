import type { BisGroup, CellsByTrack, Line, PitchDirection, Song, Syllable, TabBlock, TabColumn, Word } from "../core/types";

/** A song's content as it is stored in `songs.content` (jsonb) and in this browser's storage. */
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

/*
 * Anyone with an account can write any JSON to `songs.content` through the API, not only what the
 * editor produces, and a public song is shown to everyone who opens its link (or has it among their
 * favorites). So stored content is never trusted to have the editor's shape: everything below keeps
 * what has the expected type and drops the rest, so a malformed song opens with what is usable
 * instead of breaking the page.
 */

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const asString = (value: unknown): string => (typeof value === "string" ? value : "");

/** Own entries of a plain object, minus keys that would reach a prototype if later assigned with
 *  `target[key] = value`. */
function entriesOf(value: unknown): [string, unknown][] {
  if (!isObject(value)) return [];
  return Object.entries(value).filter(([key]) => key !== "__proto__" && key !== "constructor" && key !== "prototype");
}

function recordOf<T>(value: unknown, keep: (item: unknown) => item is T): Record<string, T> {
  return Object.fromEntries(entriesOf(value).filter((entry): entry is [string, T] => keep(entry[1])));
}

const isString = (value: unknown): value is string => typeof value === "string";
const isNonNegativeInteger = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isPitchDirection = (value: unknown): value is PitchDirection => value === "up" || value === "down";

function parseSyllable(value: unknown): Syllable | null {
  if (!isObject(value) || !isString(value.id) || !isString(value.text)) return null;
  return { id: value.id, text: value.text };
}

function parseWord(value: unknown): Word | null {
  if (!isObject(value) || !isString(value.id) || !Array.isArray(value.syllables)) return null;
  const syllables = value.syllables.map(parseSyllable);
  if (syllables.some((syllable) => syllable === null)) return null;
  return { id: value.id, syllables: syllables as Syllable[] };
}

const OPTIONAL_LINE_TEXTS = ["subtitle", "freeText", "chordLine", "partituraLink"] as const;

function parseLine(value: unknown): Line | null {
  if (!isObject(value) || !isString(value.id) || !Array.isArray(value.words)) return null;
  const words = value.words.map(parseWord);
  if (words.some((word) => word === null)) return null;
  const line: Line = { id: value.id, words: words as Word[] };
  for (const key of OPTIONAL_LINE_TEXTS) {
    const text = value[key];
    if (isString(text)) line[key] = text;
  }
  if (value.tab === true) line.tab = true;
  return line;
}

function parseBisGroup(value: unknown): BisGroup | null {
  if (!isObject(value)) return null;
  const { startLineIndex, endLineIndex } = value;
  if (!isNonNegativeInteger(startLineIndex) || !isNonNegativeInteger(endLineIndex)) return null;
  return { startLineIndex, endLineIndex };
}

const isFret = (value: unknown): value is number | null => value === null || isNonNegativeInteger(value);

function parseTabBlock(value: unknown): TabBlock | null {
  if (!isObject(value) || !Array.isArray(value.tabs)) return null;
  const tabs: TabColumn[][] = [];
  for (const tab of value.tabs) {
    if (!Array.isArray(tab)) return null;
    for (const column of tab) {
      if (!Array.isArray(column) || !column.every(isFret)) return null;
    }
    tabs.push(tab as TabColumn[]);
  }
  const block: TabBlock = { tabs };
  if (typeof value.spacing === "number" && Number.isFinite(value.spacing)) block.spacing = value.spacing;
  return block;
}

function compact<T>(values: unknown, parse: (value: unknown) => T | null): T[] {
  if (!Array.isArray(values)) return [];
  return values.map(parse).filter((value): value is T => value !== null);
}

/** Reads stored content of unknown shape, keeping only what the editor can use. Never throws. */
export function parseStoredContent(raw: unknown): StoredSongContent {
  const content = isObject(raw) ? raw : {};
  const cells: CellsByTrack = {};
  for (const [trackId, track] of entriesOf(content.cells)) {
    if (isObject(track)) cells[trackId] = recordOf(track, isString);
  }
  const tabs: Record<string, TabBlock> = {};
  for (const [lineId, block] of entriesOf(content.tabs)) {
    const parsed = parseTabBlock(block);
    if (parsed) tabs[lineId] = parsed;
  }
  return {
    title: asString(content.title),
    author: asString(content.author),
    lyricsText: asString(content.lyricsText),
    song: compact(content.song, parseLine),
    bisGroups: compact(content.bisGroups, parseBisGroup),
    merges: Array.isArray(content.merges) ? content.merges.filter(isString) : [],
    cells,
    chordVariants: recordOf(content.chordVariants, isNonNegativeInteger),
    pitchDirections: recordOf(content.pitchDirections, isPitchDirection),
    tabs,
  };
}

/** The work's author as stored in content, or "" when it is missing or not text. */
export function authorOfStoredContent(raw: unknown): string {
  return isObject(raw) ? asString(raw.author) : "";
}
