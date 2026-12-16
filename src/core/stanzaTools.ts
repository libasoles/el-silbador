import {
  endSlotId,
  getLineCellSlots,
  getLineGaps,
  getLineUnits,
  isLineEdgeSlot,
  mergeKey,
  isSubtitleLineText,
  isUnsungWord,
  flattenSyllables,
  startSlotId,
} from "./model";
import type { EditorState, Line, Song } from "./types";
import { detectVerses, restoreTilde, scan } from "./verseMetrics";

/** Same reading as the Métrica pages: common words written without their accent keep their stress. */
const readVerse = (text: string) => scan(restoreTilde(text));

export type StanzaTrack = "chords" | "vocalNotes";

/** A repeat mark however it is written: "(bis)", "Bis.", "x2", "(2x)". */
const REPEAT_MARK = /^[^\p{L}\p{N}]*(bis|x\d+|\d+x)[^\p{L}\p{N}]*$/iu;

function sungWords(line: Line) {
  return line.words.filter((word) => !isUnsungWord(word) && !REPEAT_MARK.test(wordText(word)));
}

/** Whether a line has lyrics to analyze: not only signs, nor a section label such as "(Estribillo)"
 *  or "Intro:". */
function isVerse(line: Line) {
  const text = sungWords(line).map(wordText).join(" ").replace(/^\P{L}+|\P{L}+$/gu, "");
  return text !== "" && !isSubtitleLineText(text);
}

function wordText(word: Line["words"][number]) {
  return word.syllables.map((syllable) => syllable.text).join("").normalize("NFC");
}

/** Where each syllable starts in the words joined by single spaces, the text a verse is read from. */
function syllableOffsets(words: Line["words"]) {
  const offsets = new Map<string, number>();
  let offset = 0;
  for (const word of words) {
    for (const syllable of word.syllables) {
      offsets.set(syllable.id, offset);
      offset += syllable.text.normalize("NFC").length;
    }
    offset++;
  }
  return offsets;
}

/** Metric syllables of a verse, counting the ones joined by hand in the editor as one, on top of
 *  the sinalefas the reading already finds. */
function joinedCount(line: Line, words: Line["words"], merges: ReadonlySet<string>) {
  const reading = readVerse(words.map(wordText).join(" "));
  const starts = reading.groups.slice(1).map(([first]) => {
    const word = reading.words[first!.wi]!;
    return word.index + word.syllables.slice(0, first!.si).join("").length;
  });
  const offsets = syllableOffsets(words);
  const flat = flattenSyllables(line);
  const joined = new Set<number>();
  for (let index = 1; index < flat.length; index++) {
    const { id, text } = flat[index]!;
    const offset = offsets.get(id);
    if (offset === undefined || !offsets.has(flat[index - 1]!.id)) continue;
    if (!merges.has(mergeKey(flat[index - 1]!.id, id))) continue;
    // Past any opening sign, such as "(y".
    const start = offset + Math.max(0, text.normalize("NFC").search(/\p{L}/u));
    if (starts.includes(start)) joined.add(start);
  }

  // A join after the last stress changes the ending: "mí-a" sung as one syllable counts as aguda.
  const last = reading.last;
  let adjustment = reading.adjustment;
  if (last && !last.special) {
    const stressStart = last.index + last.syllables.slice(0, last.stress).join("").length;
    const after = starts.filter((start) => start > stressStart && !joined.has(start)).length;
    adjustment = after === 0 ? 1 : after === 1 ? 0 : -1;
  }
  return reading.words.length ? reading.groups.length - joined.size + adjustment : 0;
}

export interface StanzaInfo {
  lines: Line[];
  /** Position among the stanzas, and in the song, of its first line. */
  startIndex: number;
  /** Where its section label sits, when it has one ("Estribillo"). */
  labelIndex?: number;
  /** "Estrofa", "Estribillo 2"…: the section label, or "Estrofa" when it has none; numbered when repeated. */
  name: string;
  /** Text of its first verse, without repeat marks. */
  firstVerse: string;
}

function sectionName(label: string | undefined) {
  const text = label?.replace(/^\P{L}+|\P{L}+$/gu, "").trim();
  if (!text) return "Estrofa";
  return text.charAt(0).toLocaleUpperCase("es") + text.slice(1).toLocaleLowerCase("es");
}

export function songStanzaInfos(song: Song): StanzaInfo[] {
  const groups: Omit<StanzaInfo, "name">[] = [];
  const names: string[] = [];
  let lines: Line[] = [];
  let label: { text?: string; index: number } | undefined;
  let start = 0;
  const flush = () => {
    if (lines.length === 0) return;
    groups.push({
      lines, startIndex: start, labelIndex: label?.index,
      firstVerse: sungWords(lines[0]!).map(wordText).join(" "),
    });
    names.push(sectionName(label?.text));
    lines = [];
    label = undefined;
  };
  song.forEach((line, index) => {
    if (isVerse(line)) {
      if (lines.length === 0) start = index;
      lines.push(line);
      return;
    }
    flush();
    if (line.subtitle !== undefined) label = { text: line.subtitle, index };
  });
  flush();
  const totals = new Map<string, number>();
  for (const name of names) totals.set(name, (totals.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return groups.map((group, index) => {
    const base = names[index]!;
    const number = (seen.get(base) ?? 0) + 1;
    seen.set(base, number);
    return { ...group, name: totals.get(base)! > 1 ? `${base} ${number}` : base };
  });
}

/** The stanza the caret is in; on a section label or a blank line, the one that follows it, or the
 *  last one before it. Without a caret, the first. */
export function stanzaIndexAtLine(infos: StanzaInfo[], song: Song, lineId: string | undefined) {
  const caret = song.findIndex((line) => line.id === lineId);
  if (caret === -1 || infos.length === 0) return 0;
  const inside = infos.findIndex(({ lines, startIndex }) => caret >= startIndex && caret < startIndex + lines.length);
  if (inside !== -1) return inside;
  const labelled = infos.findIndex(({ labelIndex }) => labelIndex === caret);
  if (labelled !== -1) return labelled;
  return Math.max(0, infos.findLastIndex(({ startIndex }) => startIndex < caret));
}

export function songStanzas(song: Song): Line[][] {
  return songStanzaInfos(song).map(({ lines }) => lines);
}

export interface VerseRhyme {
  letter: string;
  kind: "asonante" | "consonante";
  /** The first verse of its family in the stanza: the others rhyme with it. */
  first: boolean;
  syllables: Map<string, { start: number; end: number }>;
}

export interface VerseAnnotation {
  count?: number;
  rhyme?: VerseRhyme;
}

/** Convert an NFC column back to the original text without splitting combining marks. */
function originalColumn(text: string, column: number) {
  if (text.normalize("NFC").length === text.length) return column;
  let normalized = 0;
  for (const match of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    if (normalized >= column) return match.index;
    normalized += match[0].normalize("NFC").length;
  }
  return text.length;
}

export function songVerseAnnotations(stanzas: Line[][], showRhymes: boolean, merges: ReadonlySet<string> = new Set()) {
  return new Map(stanzas.flatMap((stanza) => stanzaVerseAnnotations(stanza, showRhymes, merges)));
}

function stanzaVerseAnnotations(stanza: Line[], showRhymes: boolean, merges: ReadonlySet<string>) {
  const verses = stanza.map((line) => ({ id: line.id, line, words: sungWords(line) }));
  const readings = detectVerses(verses.map(({ words }) => words.map(wordText).join(" ")).join("\n"), readVerse);
  const seen = new Set<string>();
  return verses.map<[string, VerseAnnotation]>(({ id, line, words }, index) => {
    const { letter, kind, rhymeTonic } = readings[index]!;
    const count = joinedCount(line, words, merges);
    if (!showRhymes || !kind || !rhymeTonic) return [id, { count }];

    const syllables: VerseRhyme["syllables"] = new Map();
    let offset = 0;
    for (const word of words) {
      for (const syllable of word.syllables) {
        const length = syllable.text.normalize("NFC").length;
        const start = Math.max(0, rhymeTonic.start - offset);
        const end = Math.min(length, rhymeTonic.end - offset);
        if (start < end) {
          syllables.set(syllable.id, {
            start: originalColumn(syllable.text, start),
            end: originalColumn(syllable.text, end),
          });
        }
        offset += length;
      }
      offset++;
    }
    const first = !seen.has(letter);
    seen.add(letter);
    return [id, { count, rhyme: { letter, kind, first, syllables } }];
  });
}

type StanzaState = Pick<EditorState, "merges" | "cells">;
type Slot = { id: string; group: number; fraction: number; gap: boolean };

function verseSlots(line: Line, { merges, cells }: StanzaState, track: StanzaTrack) {
  const words = sungWords(line);
  const reading = readVerse(words.map(wordText).join(" "));
  const groupStarts = reading.groups.map(([first]) => {
    const word = reading.words[first!.wi]!;
    return word.index + word.syllables.slice(0, first!.si).join("").length;
  });
  const positions = syllableOffsets(words);

  const unitStarts = new Map(getLineUnits(line, merges).map((unit) => [unit.slotId, unit.syllableIds[0]!]));
  const gaps = new Map(getLineGaps(line, merges).map((gap) => [gap.slotId, gap.afterSyllableId]));
  const slots: Slot[] = [];
  for (const id of getLineCellSlots(line, merges, cells)) {
    const gap = track === "chords" ? gaps.get(id) : undefined;
    const anchor = gap ?? unitStarts.get(id);
    const position = anchor === undefined ? undefined : positions.get(anchor);
    if (position === undefined) continue;
    const group = Math.max(0, groupStarts.findLastIndex((start) => start <= position));
    slots.push({ id, group, gap: gap !== undefined, fraction: 0 });
  }
  // More than one editor slot can fall inside one metric syllable, for example with sinalefa.
  for (let start = 0; start < slots.length;) {
    let end = start + 1;
    while (end < slots.length && slots[end]!.group === slots[start]!.group) end++;
    for (let index = start; index < end; index++) {
      slots[index]!.fraction = (index - start) / (end - start);
    }
    start = end;
  }
  const edgeSlots = Object.keys(cells[track] ?? {}).filter((id) => isLineEdgeSlot(line.id, id));
  return { slots, edgeSlots, count: reading.count, groups: reading.groups.length };
}

/** Assigns the shorter sequence in full, in order, minimizing distance between paired items. */
function matchInOrder<A, B>(source: A[], target: B[], cost: (a: A, b: B, i: number, j: number) => number): [number, number][] {
  if (source.length > target.length) {
    return matchInOrder(target, source, (b, a, j, i) => cost(a, b, i, j)).map(([j, i]) => [i, j]);
  }
  if (source.length === target.length) return source.map((_, index) => [index, index]);

  let previous = new Float64Array(target.length + 1);
  const matches = source.map(() => new Uint8Array(target.length + 1));
  for (let i = 0; i < source.length; i++) {
    const next = new Float64Array(target.length + 1).fill(Infinity);
    for (let j = i; j < target.length; j++) {
      const paired = previous[j]! + cost(source[i]!, target[j]!, i, j);
      if (paired < next[j]!) {
        next[j + 1] = paired;
        matches[i]![j + 1] = 1;
      } else {
        next[j + 1] = next[j]!;
      }
    }
    previous = next;
  }

  const pairs: [number, number][] = [];
  for (let i = source.length - 1, j = target.length; i >= 0; j--) {
    if (matches[i]![j]) pairs.push([i--, j - 1]);
  }
  return pairs.reverse();
}

export function stanzaHasTrack(stanza: Line[], state: StanzaState, track: StanzaTrack) {
  return stanza.some((line) =>
    getLineCellSlots(line, state.merges, state.cells).some((slot) => state.cells[track]?.[slot]?.trim()),
  );
}

export interface StanzaCopy {
  track: StanzaTrack;
  clear: string[];
  placements: { from: string; to: string }[];
  omitted: number;
}

export function planStanzaCopy(source: Line[], target: Line[], state: StanzaState, track: StanzaTrack): StanzaCopy {
  const copy: StanzaCopy = { track, clear: [], placements: [], omitted: 0 };
  const trackCells = state.cells[track] ?? {};
  const fromVerses = source.map((line) => verseSlots(line, state, track));
  const toVerses = target.map((line) => verseSlots(line, state, track));
  const pairs = matchInOrder(fromVerses, toVerses, (from, to, i, j) =>
    Math.abs(from.count - to.count) + Math.abs(i / source.length - j / target.length),
  );
  const pairedVerses = new Set(pairs.map(([i]) => i));
  for (const [i, verse] of fromVerses.entries()) {
    if (pairedVerses.has(i)) continue;
    copy.omitted += [...verse.slots.map(({ id }) => id), ...verse.edgeSlots]
      .filter((id) => trackCells[id]?.trim()).length;
  }
  for (const [i, j] of pairs) {
    const from = fromVerses[i]!;
    const to = toVerses[j]!;
    const written = from.slots.filter(({ id }) => trackCells[id]?.trim());
    const writtenEdges = from.edgeSlots.filter((id) => trackCells[id]?.trim());
    if (written.length === 0 && writtenEdges.length === 0) continue;

    // Short verses can fit extra chords after the lyric, as on a manually annotated line.
    const overflow = track === "chords" ? written.slice(to.slots.length) : [];
    const inside = overflow.length > 0 ? written.slice(0, to.slots.length) : written;
    const slotPairs = matchInOrder(inside, to.slots, (a, b) => {
      const sameMeter = from.count === to.count;
      const aPosition = sameMeter ? a.group : a.group / Math.max(1, from.groups - 1);
      const bPosition = sameMeter ? b.group : b.group / Math.max(1, to.groups - 1);
      return Math.abs(aPosition - bPosition)
        + 0.1 * Math.abs(a.fraction - b.fraction)
        + (a.gap === b.gap ? 0 : 0.025);
    });
    const placements = slotPairs.map(([a, b]) => ({ from: inside[a]!.id, to: to.slots[b]!.id }));

    if (track === "chords") {
      const sourceId = source[i]!.id;
      const targetId = target[j]!.id;
      const leading = writtenEdges.filter((id) => id === startSlotId(sourceId) || id.startsWith(`start:${sourceId}:`));
      const trailing = writtenEdges.filter((id) => id === endSlotId(sourceId) || id.startsWith(`end:${sourceId}:`));
      const byIndex = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
      leading.sort(byIndex).forEach((id, index) => placements.push({ from: id, to: startSlotId(targetId, index) }));
      [...overflow.map(({ id }) => id), ...trailing.sort(byIndex)].forEach((id, index) => {
        placements.push({ from: id, to: endSlotId(targetId, index) });
      });
    }
    copy.omitted += inside.length - slotPairs.length;
    if (placements.length === 0) continue;
    copy.clear.push(...to.slots.map(({ id }) => id), ...to.edgeSlots);
    copy.placements.push(...placements);
  }
  return copy;
}
