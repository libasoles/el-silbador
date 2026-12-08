import {
  endSlotId,
  getLineCellSlots,
  getLineGaps,
  getLineUnits,
  isLineEdgeSlot,
  isSubtitleLineText,
  isUnsungWord,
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

export function songStanzas(song: Song): Line[][] {
  const stanzas: Line[][] = [];
  let stanza: Line[] = [];
  for (const line of song) {
    if (isVerse(line)) {
      stanza.push(line);
    } else if (stanza.length > 0) {
      stanzas.push(stanza);
      stanza = [];
    }
  }
  if (stanza.length > 0) stanzas.push(stanza);
  return stanzas;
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

export function songVerseAnnotations(stanzas: Line[][], showRhymes: boolean) {
  return new Map(stanzas.flatMap((stanza) => stanzaVerseAnnotations(stanza, showRhymes)));
}

function stanzaVerseAnnotations(stanza: Line[], showRhymes: boolean) {
  const verses = stanza.map((line) => ({ id: line.id, words: sungWords(line) }));
  const readings = detectVerses(verses.map(({ words }) => words.map(wordText).join(" ")).join("\n"), readVerse);
  const seen = new Set<string>();
  return verses.map<[string, VerseAnnotation]>(({ id, words }, index) => {
    const { count, letter, kind, rhymeTonic } = readings[index]!;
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
  const positions = new Map<string, number>();
  let offset = 0;
  for (const word of words) {
    for (const syllable of word.syllables) {
      positions.set(syllable.id, offset);
      offset += syllable.text.normalize("NFC").length;
    }
    offset++;
  }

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
