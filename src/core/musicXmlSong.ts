import type { SongContent } from "../data/types";
import { nextId } from "./ids";
import { beforeSlotId, endSlotId, gapSlotId, isUnsungWord, mergeKey, startSlotId } from "./model";
import type { CellsByTrack, Line, PitchDirection, Song, Syllable } from "./types";
import type { MusicXmlScore } from "./musicXml";

const letters = (text: string) => text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function lyricsFromMusicXml(score: MusicXmlScore): string {
  return score.lyrics.map((lyric, index) => {
    const text = lyric.text.replaceAll("‿", " ");
    const next = score.lyrics[index + 1];
    if (!next) return text;
    if (lyric.endsParagraph) return text + "\n\n";
    if (lyric.endsLine) return text + "\n";
    if (lyric.syllabic === "begin" || lyric.syllabic === "middle") return text;
    const newPhrase = /[.!?]$/.test(text) || /^\p{Lu}/u.test(next.text) || next.start - lyric.end >= 0.99;
    return text + (newPhrase ? "\n" : " ");
  }).join("");
}

function newSongFromLyrics(lyricsText: string, score: MusicXmlScore): Song {
  // Use the musical syllable boundaries even when the written word hyphenates differently.
  const boundaries = new Set<number>();
  let end = 0;
  for (const lyric of score.lyrics) {
    end += letters(lyric.text).length;
    boundaries.add(end);
  }
  let offset = 0;
  return lyricsText.split("\n").map((line) => ({
    id: nextId("line"),
    words: (line.match(/\S+/g) ?? []).map((word) => {
      const syllables: Syllable[] = [];
      let fragment = "";
      for (const character of word.normalize("NFC")) {
        if (letters(character)) {
          if (fragment && boundaries.has(offset) && letters(fragment)) {
            syllables.push({ id: nextId("syl"), text: fragment });
            fragment = "";
          }
          offset += letters(character).length;
        }
        fragment += character;
      }
      if (fragment) syllables.push({ id: nextId("syl"), text: fragment });
      return { id: nextId("word"), syllables };
    }),
  }));
}

interface Anchor {
  line: Line;
  wordId: string;
  syllable: Syllable;
  firstInWord: boolean;
  lastInWord: boolean;
}

export interface MusicXmlPreview {
  content: SongContent;
  warnings: string[];
}

export function prepareMusicXmlSong(
  score: MusicXmlScore,
  lyricsText: string,
  source?: SongContent,
): MusicXmlPreview {
  const warnings = [...score.warnings];
  const song = source?.song ?? newSongFromLyrics(lyricsText, score);
  const syllables = song.flatMap((line) => line.words.filter((word) => !isUnsungWord(word)).flatMap((word) =>
    word.syllables.map((syllable, index) => ({
      line, wordId: word.id, syllable, firstInWord: index === 0, lastInWord: index === word.syllables.length - 1,
    })).filter(({ syllable }) => letters(syllable.text)),
  ));
  const merges = new Set(source?.merges);
  const vocalNotes: Record<string, string> = {};
  const pitchDirections: Record<string, PitchDirection> = {};
  const anchors: { first: Anchor; last: Anchor }[] = [];
  const hiddenSlots: string[] = [];
  let offset = 0;
  let previousPitch: number | undefined;
  for (const lyric of score.lyrics) {
    const target = letters(lyric.text);
    const first = syllables[offset];
    if (!first || !target) throw new Error("La letra no coincide con las sílabas del MusicXML.");
    let actual = "";
    let last = first;
    while (offset < syllables.length && actual.length < target.length) {
      const item = syllables[offset++]!;
      if (item.line !== first.line) throw new Error(`Mantené «${lyric.text}» en el mismo renglón.`);
      const preceding = syllables[offset - 2];
      if (preceding?.line === item.line) {
        const key = mergeKey(preceding.syllable.id, item.syllable.id);
        if (item === first) merges.delete(key);
        else {
          merges.add(key);
          hiddenSlots.push(beforeSlotId(item.syllable.id), gapSlotId(preceding.syllable.id));
        }
      }
      actual += letters(item.syllable.text);
      last = item;
    }
    if (actual !== target) {
      throw new Error(`La sílaba «${lyric.text}» del MusicXML no coincide con «${first.syllable.text}» en la letra.`);
    }
    const slot = beforeSlotId(first.syllable.id);
    vocalNotes[slot] = lyric.note;
    if (previousPitch !== undefined && Math.abs(lyric.pitch - previousPitch) >= 6) {
      pitchDirections[slot] = lyric.pitch > previousPitch ? "up" : "down";
    }
    previousPitch = lyric.pitch;
    anchors.push({ first, last });
  }
  if (offset !== syllables.length) throw new Error("La letra contiene sílabas que no están en el MusicXML.");

  const cells: CellsByTrack = { ...source?.cells, vocalNotes };
  if (score.chords.length) {
    cells.chords = placeChords(score, anchors, warnings);
    if (source?.cells.chords && Object.keys(source.cells.chords).length) {
      warnings.push("Los cifrados del MusicXML reemplazan la pista de acordes en la copia.");
    }
  } else if (hiddenSlots.some((slot) => cells.chords?.[slot])) {
    throw new Error("La unión de sílabas ocultaría un acorde existente. Revisá la letra de la canción antes de importar.");
  } else {
    warnings.push(source?.cells.chords ? "El archivo no trae cifrados. La copia conserva los acordes existentes." : "El archivo no trae cifrados de acordes.");
  }

  return {
    content: {
      title: source?.title ?? score.title, author: source?.author ?? score.author,
      lyricsText: source?.lyricsText ?? lyricsText, song, merges, cells, pitchDirections,
      chordVariants: score.chords.length ? {} : source?.chordVariants ?? {},
      bisGroups: source?.bisGroups, tabs: source?.tabs,
    },
    warnings,
  };
}

function placeChords(score: MusicXmlScore, anchors: { first: Anchor; last: Anchor }[], warnings: string[]) {
  const chords: Record<string, string> = {};
  const epsilon = 1e-7;
  let nextIndex = 0;
  let collisions = 0;
  const leading = new Map<string, string[]>();
  const trailing = new Map<string, string[]>();
  for (const chord of score.chords) {
    while (nextIndex < score.lyrics.length && score.lyrics[nextIndex]!.start <= chord.time + epsilon) nextIndex++;
    const previous = anchors[nextIndex - 1];
    const next = anchors[nextIndex];
    if (previous && chord.time < score.lyrics[nextIndex - 1]!.end - epsilon) {
      const slot = beforeSlotId(previous.first.syllable.id);
      if (chords[slot]) collisions++;
      else chords[slot] = chord.symbol;
    } else if (!next) {
      const id = previous!.last.line.id;
      trailing.set(id, [...trailing.get(id) ?? [], chord.symbol]);
    } else if (!previous || previous.last.line !== next.first.line) {
      const id = next.first.line.id;
      leading.set(id, [...leading.get(id) ?? [], chord.symbol]);
    } else {
      const before = beforeSlotId(next.first.syllable.id);
      const gap = gapSlotId(previous.last.syllable.id);
      const useGap = previous.last.lastInWord && next.first.firstInWord && previous.last.wordId !== next.first.wordId;
      const slot = useGap && !chords[gap] ? gap : before;
      if (chords[slot]) collisions++;
      else chords[slot] = chord.symbol;
    }
  }
  for (const [id, symbols] of leading) {
    symbols.reverse().forEach((symbol, index) => { chords[startSlotId(id, index)] = symbol; });
  }
  for (const [id, symbols] of trailing) {
    symbols.forEach((symbol, index) => { chords[endSlotId(id, index)] = symbol; });
  }
  if (collisions) warnings.push(`${collisions} cambios de acorde comparten un espacio ocupado y requieren ajuste manual.`);
  return chords;
}
