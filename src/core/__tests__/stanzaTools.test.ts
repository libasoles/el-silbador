import { expect, it } from "vitest";
import { beforeSlotId, endSlotId, flattenSyllables, mergeKey, startSlotId } from "../model";
import { createInitialState, editorReducer } from "../state";
import { planStanzaCopy, songStanzaInfos, songStanzas, songVerseAnnotations, stanzaIndexAtLine } from "../stanzaTools";

it("uses final stress but no automatic sinalefa, while leaving section labels, free text and BIS out of the analysis", () => {
  const state = editorReducer(createInitialState(), {
    type: "setLyricsText",
    text: "Estrofa\nVuela a la cuna BIS\n<-- indicación -->\nEstribillo\nBrilla la luna\nEl tambor",
  });
  const stanzas = songStanzas(state.song);
  expect(stanzas.map((stanza) => stanza.length)).toEqual([1, 2]);
  expect([...songVerseAnnotations(stanzas, true).values()].map(({ count, rhyme }) => [count, rhyme?.letter])).toEqual([
    [6, undefined], [5, undefined], [4, undefined],
  ]);
});

it("counts only the syllables joined by hand as one, never an automatic sinalefa", () => {
  const state = editorReducer(createInitialState(), {
    type: "setLyricsText",
    text: "yo presentía tu existencia\ny que nunca habías amado\nla casa mía",
  });
  const stanzas = songStanzas(state.song);
  const join = (line: number, first: string, second: string) => {
    const syllables = flattenSyllables(state.song[line]!);
    const index = syllables.findIndex(({ text }, i) => text === first && syllables[i + 1]?.text === second);
    return mergeKey(syllables[index]!.id, syllables[index + 1]!.id);
  };
  const counts = (merges?: Set<string>) =>
    [...songVerseAnnotations(stanzas, false, merges).values()].map(({ count }) => count);
  // Nothing joined: "tu existencia" and "nunca habías" stay apart too.
  expect(counts()).toEqual([10, 10, 5]);
  expect(counts(new Set([join(0, "tí", "a"), join(0, "tu", "e"), join(1, "ca", "ha")]))).toEqual([8, 9, 5]);
  // Joining the ending "mí-a" drops a syllable and makes the verse aguda, which adds it back.
  expect(counts(new Set([join(1, "bí", "as"), join(2, "mí", "a")]))).toEqual([10, 9, 5]);
});

it("respects metric positions even when the editor shows both syllables of a sinalefa", () => {
  const state = editorReducer(createInitialState(), {
    type: "setLyricsText",
    text: "Canta la luna\n\nVuela a la cuna",
  });
  const [source, target] = songStanzas(state.song);
  const sourceSlots = flattenSyllables(source![0]!).map(({ id }) => beforeSlotId(id));
  const targetSlots = flattenSyllables(target![0]!).map(({ id }) => beforeSlotId(id));
  state.cells.vocalNotes = { [sourceSlots[2]!]: "do", [sourceSlots[3]!]: "sol" };
  state.pitchDirections = { [sourceSlots[3]!]: "up" };
  const copy = planStanzaCopy(source!, target!, state, "vocalNotes");
  const edited = editorReducer(state, { type: "copyStanzaTrack", copy });
  expect(edited.cells.vocalNotes).toMatchObject({ [targetSlots[3]!]: "do", [targetSlots[4]!]: "sol" });
  expect(edited.pitchDirections[targetSlots[4]!]).toBe("up");
});

it("preserves chord order, edge slots and chord variants when the destination has fewer syllables", () => {
  const state = editorReducer(createInitialState(), {
    type: "setLyricsText",
    text: "Canta la luna\n\nSol",
  });
  const [source, target] = songStanzas(state.song);
  const from = source![0]!;
  const to = target![0]!;
  const syllables = flattenSyllables(from);
  state.cells.chords = {
    [startSlotId(from.id)]: "Am",
    [startSlotId(from.id, 1)]: "E7",
    [beforeSlotId(syllables[0]!.id)]: "C",
    [beforeSlotId(syllables[2]!.id)]: "G",
    [endSlotId(from.id)]: "F",
  };
  state.chordVariants = { [beforeSlotId(syllables[2]!.id)]: 2 };
  const copy = planStanzaCopy(source!, target!, state, "chords");
  const edited = editorReducer(state, { type: "copyStanzaTrack", copy });
  expect(copy.omitted).toBe(0);
  expect(edited.cells.chords).toMatchObject({
    [startSlotId(to.id)]: "Am",
    [startSlotId(to.id, 1)]: "E7",
    [beforeSlotId(flattenSyllables(to)[0]!.id)]: "C",
    [endSlotId(to.id)]: "G",
    [endSlotId(to.id, 1)]: "F",
  });
  expect(edited.chordVariants[endSlotId(to.id)]).toBe(2);
});

it("does not count lines without lyrics, nor section labels and repeat marks however they are written", () => {
  const state = editorReducer(createInitialState(), {
    type: "setLyricsText",
    text: "(Estribillo)\nIntro: x2\n...\n-\n//\n​\n(bis)\nCanta la luna (Bis) x2",
  });
  const annotations = songVerseAnnotations(songStanzas(state.song), false);
  expect([...annotations]).toEqual([[state.song.at(-1)!.id, { count: 5 }]]);
});

it("names choruses by their label, treats other labels as separators only, and finds the stanza at a line", () => {
  const { song } = editorReducer(createInitialState(), {
    type: "setLyricsText",
    text: "Canta la luna\nBrilla el sol\n\nEstribillo\nAy, qué camino\nInterludio\nVuela a la cuna\n\nESTRIBILLO\n\nAy, qué lejos",
  });
  const infos = songStanzaInfos(song);
  expect(infos.map(({ name }) => name)).toEqual(["Estrofa 1", "Estribillo 1", "Estrofa 2", "Estribillo 2"]);
  expect(infos.map(({ firstVerse }) => firstVerse)).toEqual(["Canta la luna", "Ay, qué camino", "Vuela a la cuna", "Ay, qué lejos"]);
  expect(stanzaIndexAtLine(infos, song, song[1]!.id)).toBe(0);
  expect(stanzaIndexAtLine(infos, song, song[4]!.id)).toBe(1);
  expect(stanzaIndexAtLine(infos, song, song[3]!.id)).toBe(1);
  expect(stanzaIndexAtLine(infos, song, undefined)).toBe(0);
});

function melodyState(text: string) {
  const state = editorReducer(createInitialState(), { type: "setLyricsText", text });
  const slotsOf = (line: number) => flattenSyllables(state.song[line]!).map(({ id }) => beforeSlotId(id));
  return { state, slotsOf };
}

it("copies the melody from a stanza that is not the first, such as a chorus, to the others", () => {
  const { state, slotsOf } = melodyState("Canta la luna\n\nEstribillo\nAy qué camino\n\nVuela a la cuna");
  const infos = songStanzaInfos(state.song);
  expect(infos.map(({ name }) => name)).toEqual(["Estrofa 1", "Estribillo", "Estrofa 2"]);
  const chorusLine = state.song.findIndex((line) => line.id === infos[1]!.lines[0]!.id);
  const source = slotsOf(chorusLine);
  state.cells.vocalNotes = { [source[0]!]: "re", [source[2]!]: "mi" };
  state.pitchDirections = { [source[2]!]: "down" };

  expect(stanzaIndexAtLine(infos, state.song, infos[1]!.lines[0]!.id)).toBe(1);
  for (const targetIndex of [0, 2]) {
    const target = infos[targetIndex]!.lines;
    const copy = planStanzaCopy(infos[1]!.lines, target, state, "vocalNotes");
    const edited = editorReducer(state, { type: "copyStanzaTrack", copy });
    const targetSlots = flattenSyllables(target[0]!).map(({ id }) => beforeSlotId(id));
    const written = targetSlots.filter((id) => edited.cells.vocalNotes![id]);
    expect(written.map((id) => edited.cells.vocalNotes![id])).toEqual(["re", "mi"]);
    expect(edited.pitchDirections[written[1]!]).toBe("down");
    expect(edited.cells.vocalNotes![source[0]!]).toBe("re");
  }
});

it("counts the notes that find no syllable in a shorter destination as omitted", () => {
  const { state, slotsOf } = melodyState("Canta la luna llena\n\nSol");
  const source = slotsOf(0);
  state.cells.vocalNotes = { [source[0]!]: "do", [source[1]!]: "re", [source[2]!]: "mi", [source[3]!]: "fa" };
  const [from, to] = songStanzas(state.song);
  const copy = planStanzaCopy(from!, to!, state, "vocalNotes");
  expect(copy.placements).toHaveLength(1);
  expect(copy.omitted).toBe(3);
  const edited = editorReducer(state, { type: "copyStanzaTrack", copy });
  expect(Object.values(edited.cells.vocalNotes!)).toHaveLength(5);
});
