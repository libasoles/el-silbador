import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  beforeSlotId,
  buildSong,
  endSlotId,
  flattenSyllables,
  getLineCellSlots,
  getLineUnits,
  mergeKey,
  startSlotId,
} from "../model";
import { YPACARAI_LYRICS } from "../fixtures/ypacarai";
import { createInitialState, editorReducer, getCell, type Action } from "../state";
import type { EditorState } from "../types";

function reduce(state: EditorState, ...actions: Action[]): EditorState {
  return actions.reduce(editorReducer, state);
}

describe("setLyricsText", () => {
  it("starts a new song with chords and melody notes visible", () => {
    const state = createInitialState();

    expect(state.tracks).toEqual([
      { id: "chordNotes", label: "Notas del acorde", visible: false },
      { id: "chords", label: "Acordes", visible: true },
      { id: "vocalNotes", label: "Notas de la melodía", visible: true },
    ]);
  });

  it("hyphenates every word of every line, preserving line order", () => {
    const state = reduce(createInitialState(), {
      type: "setLyricsText",
      text: YPACARAI_LYRICS,
    });

    expect(state.song).toHaveLength(YPACARAI_LYRICS.split("\n").length);
    expect(state.song[0].words.map((w) => w.syllables.map((s) => s.text))).toEqual([
      ["U", "na"],
      ["no", "che"],
      ["ti", "bia"],
      ["nos"],
      ["co", "no", "ci", "mos"],
    ]);
    expect(state.song[1].words[5].syllables.map((s) => s.text)).toEqual(["Y", "pa", "ca", "ra", "í"]);
  });
});

describe("BIS groups", () => {
  it("marks a selected run and removes the shared rule when its BIS word is deleted", () => {
    let state = reduce(createInitialState(), {
      type: "setLyricsText",
      text: "primera frase\nsegunda frase",
    });

    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 1, remove: false });
    expect(state.lyricsText).toBe("primera frase\nsegunda frase BIS");
    expect(state.bisGroups).toEqual([{ startLineIndex: 0, endLineIndex: 1 }]);

    state = editorReducer(state, {
      type: "reconcileLyricsText",
      text: "primera frase\nsegunda frase",
    });
    expect(state.bisGroups).toEqual([]);
  });

  it("keeps a multi-line BIS group on its lines when lines are added above it", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "uno\ndos\ntres" });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 2, remove: false });

    state = editorReducer(state, { type: "reconcileLyricsText", text: "nueva\nuno\ndos\ntres BIS" });
    expect(state.bisGroups).toEqual([{ startLineIndex: 1, endLineIndex: 3 }]);

    state = editorReducer(state, { type: "reconcileLyricsText", text: "otra\nnueva\nuno\ndos\ntres BIS" });
    expect(state.bisGroups).toEqual([{ startLineIndex: 2, endLineIndex: 4 }]);
  });

  it("uses the same shortcut to remove a single-line BIS", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "una frase" });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 0, remove: false });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 0, remove: true });

    expect(state.lyricsText).toBe("una frase");
    expect(state.bisGroups).toEqual([]);
  });

  it.each([
    {
      name: "keeps the second line as a single BIS when removing the first of two lines",
      selectedLineIndex: 0,
      text: "primera\nsegunda BIS",
      groups: [{ startLineIndex: 1, endLineIndex: 1 }],
    },
    {
      name: "keeps the first line as a single BIS when removing the second of two lines",
      selectedLineIndex: 1,
      text: "primera BIS\nsegunda",
      groups: [{ startLineIndex: 0, endLineIndex: 0 }],
    },
  ])("$name", ({ selectedLineIndex, text, groups }) => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "primera\nsegunda" });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 1, remove: false });

    state = editorReducer(state, {
      type: "toggleBis",
      startLineIndex: selectedLineIndex,
      endLineIndex: selectedLineIndex,
      remove: true,
    });

    expect(state.lyricsText).toBe(text);
    expect(state.bisGroups).toEqual(groups);
  });

  it("removes a fully selected BIS group", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "primera\nsegunda" });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 1, remove: false });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 1, remove: true });

    expect(state.lyricsText).toBe("primera\nsegunda");
    expect(state.bisGroups).toEqual([]);
  });

  it("keeps only the final line as a BIS when removing a middle line", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "primera\nsegunda\ntercera" });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 0, endLineIndex: 2, remove: false });
    state = editorReducer(state, { type: "toggleBis", startLineIndex: 1, endLineIndex: 1, remove: true });

    expect(state.lyricsText).toBe("primera\nsegunda\ntercera BIS");
    expect(state.bisGroups).toEqual([{ startLineIndex: 2, endLineIndex: 2 }]);
  });
});

describe("loadContent", () => {
  it("keepMerges keeps the merges already loaded that still fit the new song", () => {
    const song = buildSong("do re mi");
    const [a, b, c] = flattenSyllables(song[0]!);
    const content = {
      title: "T",
      author: "A",
      lyricsText: "do re mi",
      song,
      cells: {},
      chordVariants: {},
      pitchDirections: {},
    };
    const author = editorReducer(createInitialState(), {
      type: "loadContent",
      content: { ...content, merges: new Set([mergeKey(a!.id, b!.id), "gone|gone2"]) },
      isMobile: false,
    });
    expect(author.merges).toEqual(new Set([mergeKey(a!.id, b!.id)]));

    // A fork whose merges were lost: its own (empty) set is ignored in favour of the author's.
    const fork = editorReducer(author, {
      type: "loadContent",
      content: { ...content, merges: new Set([mergeKey(b!.id, c!.id)]) },
      isMobile: false,
      keepMerges: true,
    });
    expect(fork.merges).toEqual(new Set([mergeKey(a!.id, b!.id)]));

    const plain = editorReducer(author, {
      type: "loadContent",
      content: { ...content, merges: new Set([mergeKey(b!.id, c!.id)]) },
      isMobile: false,
    });
    expect(plain.merges).toEqual(new Set([mergeKey(b!.id, c!.id)]));
  });

  it("shows only chords and hides the remaining view toggles for an existing song", () => {
    let state = createInitialState();
    state = {
      ...state,
      tracks: state.tracks.map((track) => ({ ...track, visible: true })),
      showUnderline: true,
    };

    state = editorReducer(state, {
      type: "loadContent",
      content: {
        title: "Canción existente",
        author: "Autor",
        lyricsText: "amor",
        song: state.song,
        cells: {},
        chordVariants: {},
        pitchDirections: {},
        merges: new Set(),
      },
      isMobile: false,
    });

    expect(state.tracks).toEqual([
      { id: "chordNotes", label: "Notas del acorde", visible: false },
      { id: "chords", label: "Acordes", visible: true },
      { id: "vocalNotes", label: "Notas de la melodía", visible: false },
    ]);
    expect(state.showUnderline).toBe(false);
  });

  it("also shows a track that already has annotations, like melody notes", () => {
    const state = editorReducer(createInitialState(), {
      type: "loadContent",
      content: {
        title: "Canción existente",
        author: "Autor",
        lyricsText: "amor",
        song: [],
        cells: { vocalNotes: { slot1: "Do" }, chordNotes: { slot1: "" } },
        chordVariants: {},
        pitchDirections: {},
        merges: new Set(),
      },
      isMobile: false,
    });

    expect(state.tracks).toEqual([
      { id: "chordNotes", label: "Notas del acorde", visible: false },
      { id: "chords", label: "Acordes", visible: true },
      { id: "vocalNotes", label: "Notas de la melodía", visible: true },
    ]);
    expect(state.showUnderline).toBe(true);
  });

  it("does not auto-enable the underline toggle on mobile, even with existing melody notes", () => {
    const state = editorReducer(createInitialState(), {
      type: "loadContent",
      content: {
        title: "Canción existente",
        author: "Autor",
        lyricsText: "amor",
        song: [],
        cells: { vocalNotes: { slot1: "Do" }, chordNotes: { slot1: "" } },
        chordVariants: {},
        pitchDirections: {},
        merges: new Set(),
      },
      isMobile: true,
    });

    expect(state.tracks.find((t) => t.id === "vocalNotes")?.visible).toBe(true);
    expect(state.showUnderline).toBe(false);
  });
});

describe("cell tracks (pista Acordes)", () => {
  let state: EditorState;
  let firstLineSlots: string[];

  beforeEach(() => {
    state = reduce(createInitialState(), { type: "setLyricsText", text: "amor y paz" });
    firstLineSlots = getLineCellSlots(state.song[0], state.merges);
  });

  it("addresses pre, between, and post cells independently", () => {
    const [, pre, between1, between2, post] = firstLineSlots;

    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: pre, text: "G7" },
      { type: "setCellText", trackId: "chords", slotId: between1, text: "Dm" },
      { type: "setCellText", trackId: "chords", slotId: between2, text: "C" },
      { type: "setCellText", trackId: "chords", slotId: post, text: "F" },
    );

    expect(getCell(state.cells, "chords", pre)).toBe("G7");
    expect(getCell(state.cells, "chords", between1)).toBe("Dm");
    expect(getCell(state.cells, "chords", between2)).toBe("C");
    expect(getCell(state.cells, "chords", post)).toBe("F");
  });

  it("writes melody notes in lowercase, leaving chords as typed", () => {
    const [, pre] = firstLineSlots;

    state = reduce(
      state,
      { type: "setCellText", trackId: "vocalNotes", slotId: pre, text: "Sol#" },
      { type: "setCellText", trackId: "chords", slotId: pre, text: "Am" },
    );

    expect(getCell(state.cells, "vocalNotes", pre)).toBe("sol#");
    expect(getCell(state.cells, "chords", pre)).toBe("Am");
  });

  it("moveCellText moves text and empties the origin", () => {
    const [, pre, , , post] = firstLineSlots;
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: pre, text: "G7" });
    state = reduce(state, { type: "moveCellText", trackId: "chords", fromSlotId: pre, toSlotId: post });

    expect(getCell(state.cells, "chords", pre)).toBe("");
    expect(getCell(state.cells, "chords", post)).toBe("G7");
  });

  it("compacts leading slots after moving the nearest chord away", () => {
    const line = state.song[0]!;
    const nearest = startSlotId(line.id);
    const next = startSlotId(line.id, 1);
    const third = startSlotId(line.id, 2);
    const firstSyllableSlot = beforeSlotId(flattenSyllables(line)[0]!.id);

    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: nearest, text: "C" },
      { type: "setCellText", trackId: "chords", slotId: next, text: "G" },
      { type: "setCellText", trackId: "chords", slotId: third, text: "Am" },
      { type: "setChordVariant", slotId: next, index: 1 },
      { type: "moveCellText", trackId: "chords", fromSlotId: nearest, toSlotId: firstSyllableSlot },
    );

    expect(getCell(state.cells, "chords", nearest)).toBe("G");
    expect(getCell(state.cells, "chords", next)).toBe("Am");
    expect(getCell(state.cells, "chords", third)).toBe("");
    expect(state.chordVariants[nearest]).toBe(1);
    expect(state.chordVariants[next]).toBeUndefined();
  });

  it("compacts leading slots after clearing the nearest chord", () => {
    const line = state.song[0]!;
    const nearest = startSlotId(line.id);
    const next = startSlotId(line.id, 1);

    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: nearest, text: "C" },
      { type: "setCellText", trackId: "chords", slotId: next, text: "G" },
      { type: "setCellText", trackId: "chords", slotId: nearest, text: "" },
    );

    expect(getCell(state.cells, "chords", nearest)).toBe("G");
    expect(getCell(state.cells, "chords", next)).toBe("");
  });
});

describe("toggleSyllableMerge", () => {
  let state: EditorState;

  beforeEach(() => {
    state = reduce(createInitialState(), { type: "setLyricsText", text: "canción" });
  });

  it("toggles a melisma on and off between adjacent syllables", () => {
    const [aId, bId] = flattenSyllables(state.song[0]).map((s) => s.id);
    const lineId = state.song[0].id;

    state = reduce(state, { type: "toggleSyllableMerge", lineId, aId, bId });
    expect(getLineUnits(state.song[0], state.merges)).toHaveLength(1);

    state = reduce(state, { type: "toggleSyllableMerge", lineId, aId, bId });
    expect(getLineUnits(state.song[0], state.merges)).toHaveLength(2);
  });

  it("merging keeps the first cell's content and discards the second's", () => {
    const [aId, bId] = flattenSyllables(state.song[0]).map((s) => s.id);
    const lineId = state.song[0].id;

    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(aId), text: "G7" },
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(bId), text: "Dm" },
      { type: "toggleSyllableMerge", lineId, aId, bId },
    );

    expect(getCell(state.cells, "chords", beforeSlotId(aId))).toBe("G7");
    expect(getCell(state.cells, "chords", beforeSlotId(bId))).toBe("");
  });

  it("merging carries the second cell's content over when the first has none", () => {
    const [aId, bId] = flattenSyllables(state.song[0]).map((s) => s.id);
    const lineId = state.song[0].id;

    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(bId), text: "Dm" },
      { type: "toggleSyllableMerge", lineId, aId, bId },
    );

    expect(getCell(state.cells, "chords", beforeSlotId(aId))).toBe("Dm");
    expect(getCell(state.cells, "chords", beforeSlotId(bId))).toBe("");
  });

  it("fixture: merging the syllables of Ypacaraí collapses them into one annotation unit", () => {
    state = reduce(createInitialState(), {
      type: "setLyricsText",
      text: "Junto al lago azul de Ypacaraí",
    });
    const line = state.song[0];
    const ypacaraiWord = line.words[line.words.length - 1];
    const [y1, y2, y3, y4, y5] = ypacaraiWord.syllables.map((s) => s.id);
    expect(ypacaraiWord.syllables.map((s) => s.text)).toEqual(["Y", "pa", "ca", "ra", "í"]);

    state = reduce(
      state,
      { type: "toggleSyllableMerge", lineId: line.id, aId: y1, bId: y2 },
      { type: "toggleSyllableMerge", lineId: line.id, aId: y2, bId: y3 },
      { type: "toggleSyllableMerge", lineId: line.id, aId: y3, bId: y4 },
      { type: "toggleSyllableMerge", lineId: line.id, aId: y4, bId: y5 },
    );

    const units = getLineUnits(state.song[0], state.merges);
    const mergedUnit = units.find((u) => u.syllableIds.includes(y1));
    expect(mergedUnit?.syllableIds).toEqual([y1, y2, y3, y4, y5]);
  });
});

describe("second track + visibility", () => {
  it("toggling one track's visibility does not affect another track's content", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "canción" });
    const slot = beforeSlotId(flattenSyllables(state.song[0])[0].id);

    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: slot, text: "G7" },
      { type: "setCellText", trackId: "vocalNotes", slotId: slot, text: "do" },
      { type: "setTrackVisibility", trackId: "chords", visible: false },
    );

    expect(state.tracks.find((t) => t.id === "chords")?.visible).toBe(false);
    expect(getCell(state.cells, "chords", slot)).toBe("G7");
    expect(getCell(state.cells, "vocalNotes", slot)).toBe("do");
  });
});

describe("resyllabify + reconciliation", () => {
  it("keeps annotations intact when the syllable count does not change", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "cansión" });
    const line = state.song[0];
    const word = line.words[0];
    const slot = beforeSlotId(word.syllables[0].id);
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: slot, text: "G7" });

    state = reduce(state, {
      type: "resyllabify",
      lineId: line.id,
      wordId: word.id,
      newText: "canción",
    });

    const newWord = state.song[0].words[0];
    expect(newWord.syllables.map((s) => s.text)).toEqual(["can", "ción"]);
    expect(newWord.syllables[0].id).toBe(word.syllables[0].id);
    expect(getCell(state.cells, "chords", slot)).toBe("G7");
  });

  it("applies prefix/suffix reconciliation when syllable count changes", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "pescador" });
    const line = state.song[0];
    const word = line.words[0];
    const [pesId, caId, dorId] = word.syllables.map((s) => s.id);
    expect(word.syllables.map((s) => s.text)).toEqual(["pes", "ca", "dor"]);
    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(pesId), text: "G7" },
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(caId), text: "Dm" },
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(dorId), text: "F" },
    );

    state = reduce(state, {
      type: "resyllabify",
      lineId: line.id,
      wordId: word.id,
      newText: "pescadores",
    });

    const newWord = state.song[0].words[0];
    expect(newWord.syllables.map((s) => s.text)).toEqual(["pes", "ca", "do", "res"]);
    // "pes" and "ca" match the front, so they keep their id and annotation; "dor" has no
    // suffix match against "res", but it lines up positionally with "do", so it keeps its id
    // (and its chord); "res" is new.
    expect(newWord.syllables[0].id).toBe(pesId);
    expect(newWord.syllables[1].id).toBe(caId);
    expect(newWord.syllables[2].id).toBe(dorId);
    expect(getCell(state.cells, "chords", beforeSlotId(pesId))).toBe("G7");
    expect(getCell(state.cells, "chords", beforeSlotId(caId))).toBe("Dm");
    expect(getCell(state.cells, "chords", beforeSlotId(dorId))).toBe("F");
  });

  it("keeps the chord when a syllable is corrected in place (sas -> as)", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "sas" });
    const line = state.song[0];
    const word = line.words[0];
    const slot = beforeSlotId(word.syllables[0].id);
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: slot, text: "Am" });

    state = reduce(state, { type: "resyllabify", lineId: line.id, wordId: word.id, newText: "as" });

    expect(state.song[0].words[0].syllables.map((s) => s.text)).toEqual(["as"]);
    expect(getCell(state.cells, "chords", slot)).toBe("Am");
  });

  it("moves the chord of a deleted first syllable onto the next syllable", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "amorcito" });
    const line = state.song[0];
    const word = line.words[0];
    const [aId, morId] = word.syllables.map((s) => s.id);
    expect(word.syllables.map((s) => s.text)).toEqual(["a", "mor", "ci", "to"]);
    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(aId), text: "D" },
      { type: "setChordVariant", slotId: beforeSlotId(aId), index: 2 },
    );

    state = reduce(state, { type: "resyllabify", lineId: line.id, wordId: word.id, newText: "morcito" });

    expect(state.song[0].words[0].syllables[0].id).toBe(morId);
    expect(getCell(state.cells, "chords", beforeSlotId(morId))).toBe("D");
    expect(getCell(state.cells, "chords", beforeSlotId(aId))).toBe("");
    expect(state.chordVariants[beforeSlotId(morId)]).toBe(2);
    expect(beforeSlotId(aId) in state.chordVariants).toBe(false);
  });

  it("lets the chord of a kept syllable win over one carried from a deleted syllable", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "amorcito" });
    const line = state.song[0];
    const word = line.words[0];
    const [aId, morId] = word.syllables.map((s) => s.id);
    state = reduce(
      state,
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(aId), text: "D" },
      { type: "setCellText", trackId: "chords", slotId: beforeSlotId(morId), text: "G" },
    );

    state = reduce(state, { type: "resyllabify", lineId: line.id, wordId: word.id, newText: "morcito" });

    expect(getCell(state.cells, "chords", beforeSlotId(morId))).toBe("G");
    expect(getCell(state.cells, "chords", beforeSlotId(aId))).toBe("");
  });

  it("carries the chord of a trailing deleted syllable to the last kept syllable", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "mariposa" });
    const line = state.song[0];
    const word = line.words[0];
    const ids = word.syllables.map((s) => s.id);
    expect(word.syllables.map((s) => s.text)).toEqual(["ma", "ri", "po", "sa"]);
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: beforeSlotId(ids[3]), text: "E" });

    state = reduce(state, { type: "resyllabify", lineId: line.id, wordId: word.id, newText: "mari" });

    expect(getCell(state.cells, "chords", beforeSlotId(ids[1]))).toBe("E");
    expect(getCell(state.cells, "chords", beforeSlotId(ids[3]))).toBe("");
  });

  it("does not double-dispatch resyllabify for the same edit across word-boundary and debounce", async () => {
    const { createResyllabifyCoordinator } = await import("../resyllabifyCoordinator");
    vi.useFakeTimers();

    let state = reduce(createInitialState(), { type: "setLyricsText", text: "pescador" });
    const line = state.song[0];
    const word = line.words[0];

    let dispatchCount = 0;
    const coordinator = createResyllabifyCoordinator(() => {
      dispatchCount += 1;
      state = editorReducer(state, {
        type: "resyllabify",
        lineId: line.id,
        wordId: word.id,
        newText: "pescadores",
      });
    });

    coordinator.notifyKeystroke();
    coordinator.notifyWordBoundary();
    vi.advanceTimersByTime(2000);

    expect(dispatchCount).toBe(1);
    expect(state.song[0].words[0].syllables.map((s) => s.text)).toEqual(["pes", "ca", "do", "res"]);
    vi.useRealTimers();
  });
});

describe("reconcileLyricsText", () => {
  it("keeps the chord when a word is corrected in place through free-form editing", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "sas" });
    const slot = beforeSlotId(state.song[0].words[0].syllables[0].id);
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: slot, text: "Am" });

    state = reduce(state, { type: "reconcileLyricsText", text: "as" });

    expect(getCell(state.cells, "chords", slot)).toBe("Am");
  });

  it("moves the chord of a deleted first syllable through free-form editing", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "amorcito" });
    const [aId, morId] = state.song[0].words[0].syllables.map((s) => s.id);
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: beforeSlotId(aId), text: "D" });

    state = reduce(state, { type: "reconcileLyricsText", text: "morcito" });

    expect(getCell(state.cells, "chords", beforeSlotId(morId))).toBe("D");
    expect(getCell(state.cells, "chords", beforeSlotId(aId))).toBe("");
  });

  it("keeps an annotation on an equivalent syllable after an in-place word correction", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "cansión" });
    const original = state.song[0].words[0].syllables[0];
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: beforeSlotId(original.id), text: "G7" });

    state = reduce(state, { type: "reconcileLyricsText", text: "canción" });

    expect(state.song[0].words[0].syllables[0].id).toBe(original.id);
    expect(getCell(state.cells, "chords", beforeSlotId(original.id))).toBe("G7");
  });

  it("keeps unchanged lines and their annotations when a line is inserted before them", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "amor\npaz" });
    const retainedLine = state.song[1];
    const retainedSyllable = retainedLine.words[0].syllables[0];
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: beforeSlotId(retainedSyllable.id), text: "Dm" });

    state = reduce(state, { type: "reconcileLyricsText", text: "intro\namor\npaz" });

    expect(state.song[2].id).toBe(retainedLine.id);
    expect(getCell(state.cells, "chords", beforeSlotId(retainedSyllable.id))).toBe("Dm");
  });

  it("removes annotations attached to syllables deleted by a document edit", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "amor paz" });
    const removed = state.song[0].words[0].syllables[0];
    state = reduce(state, { type: "setCellText", trackId: "chords", slotId: beforeSlotId(removed.id), text: "G7" });

    state = reduce(state, { type: "reconcileLyricsText", text: "paz" });

    expect(getCell(state.cells, "chords", beforeSlotId(removed.id))).toBe("");
  });

  it("leaves no lines behind when the whole document is deleted (e.g. select-all + delete)", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "amor paz" });

    state = reduce(state, { type: "reconcileLyricsText", text: "" });

    expect(state.song).toEqual([]);
  });
});

describe("loadContent", () => {
  it("upgrades a legacy section label into an unsyllabified subtitle", () => {
    const legacyContent = {
      title: "",
      author: "",
      lyricsText: "INTRODUCCIÓN",
      song: [
        {
          id: "line-intro",
          words: [
            {
              id: "word-intro",
              syllables: [
                { id: "syl-in", text: "IN" },
                { id: "syl-tro", text: "TRO" },
                { id: "syl-duc", text: "DUC" },
                { id: "syl-cion", text: "CIÓN" },
              ],
            },
          ],
        },
      ],
      merges: new Set<string>(),
      cells: {},
      chordVariants: {},
      pitchDirections: {},
    };

    const state = reduce(createInitialState(), { type: "loadContent", content: legacyContent, isMobile: false });

    expect(state.song[0].subtitle).toBe("INTRODUCCIÓN");
    expect(flattenSyllables(state.song[0])).toEqual([]);
  });

  it("opens chords saved on the edges of an empty line as a chord line", () => {
    const saved = reduce(createInitialState(), { type: "setLyricsText", text: "\nYa nunca" });
    const empty = saved.song[0]!;
    const content = {
      title: "",
      author: "",
      lyricsText: saved.lyricsText,
      song: saved.song,
      merges: new Set<string>(),
      cells: { chords: { [startSlotId(empty.id)]: "A", [endSlotId(empty.id)]: "D7" } },
      chordVariants: { [endSlotId(empty.id)]: 1 },
      pitchDirections: {},
    };

    const state = reduce(createInitialState(), { type: "loadContent", content, isMobile: false });

    expect(state.lyricsText).toBe("A  D7\nYa nunca");
    expect(state.song[0]).toEqual({ id: empty.id, words: [], chordLine: "A  D7" });
    expect(state.cells.chords).toEqual({});
    expect(state.chordVariants).toEqual({});
  });
});

describe("chord lines", () => {
  it("builds a line of only chords as a chord line, keeping its spacing", () => {
    const state = reduce(createInitialState(), { type: "setLyricsText", text: "  A    D\nYa nunca" });

    expect(state.song[0]).toMatchObject({ words: [], chordLine: "  A    D" });
    expect(getLineCellSlots(state.song[1]!, state.merges, state.cells).length).toBeGreaterThan(0);
  });

  it("keeps the line's identity while it turns into a chord line and back into lyrics", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "A\nYa nunca" });
    const id = state.song[0]!.id;
    expect(state.song[0]!.chordLine).toBeUndefined();

    state = reduce(state, { type: "reconcileLyricsText", text: "A D\nYa nunca" });
    expect(state.song[0]).toMatchObject({ id, chordLine: "A D" });

    state = reduce(state, { type: "reconcileLyricsText", text: "A Do\nYa nunca" });
    expect(state.song[0]!.id).toBe(id);
    expect(state.song[0]!.chordLine).toBeUndefined();
  });

  it("rewrites a chord line's text", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "A   D\nYa nunca" });
    state = reduce(state, { type: "setChordLineTexts", texts: { [state.song[0]!.id]: "Bb  Eb" } });

    expect(state.lyricsText).toBe("Bb  Eb\nYa nunca");
    expect(state.song[0]!.chordLine).toBe("Bb  Eb");
  });
});

describe("pasteText", () => {
  it("seeds the chords track from detected chord-line placements, aligned by column", () => {
    const state = reduce(createInitialState(), {
      type: "pasteText",
      text: "Jai guru deva om\nNothing's gonna change my world",
      startLineIndex: 0,
      startOffset: 0,
      placements: [
        { lineIndex: 0, column: 0, chord: "D" },
        { lineIndex: 1, column: 26, chord: "A7" },
      ],
    });

    const firstSyllable = state.song[0].words[0].syllables[0];
    const worldWord = state.song[1].words[state.song[1].words.length - 1];

    expect(getCell(state.cells, "chords", beforeSlotId(firstSyllable.id))).toBe("D");
    expect(getCell(state.cells, "chords", beforeSlotId(worldWord.syllables[0].id))).toBe("A7");
  });

  it("shifts placements on the first pasted line by the caret's start offset", () => {
    let state = reduce(createInitialState(), { type: "setLyricsText", text: "Nothing's gonna change" });
    state = reduce(state, {
      type: "pasteText",
      text: "Nothing's gonna change my world",
      startLineIndex: 0,
      startOffset: 23,
      placements: [{ lineIndex: 0, column: 0, chord: "A7" }],
    });

    const myWord = state.song[0].words.find((w) => w.syllables.map((s) => s.text).join("") === "my")!;
    expect(getCell(state.cells, "chords", beforeSlotId(myWord.syllables[0].id))).toBe("A7");
  });

  it("routes a chord left of the first syllable's own column to the line's start slot", () => {
    const state = reduce(createInitialState(), {
      type: "pasteText",
      text: "  Hola",
      startLineIndex: 0,
      startOffset: 0,
      placements: [{ lineIndex: 0, column: 0, chord: "Em" }],
    });

    const firstLineSlots = getLineCellSlots(state.song[0], state.merges);
    expect(getCell(state.cells, "chords", firstLineSlots[0])).toBe("Em");
    expect(firstLineSlots[0]).not.toBe(beforeSlotId(state.song[0].words[0].syllables[0].id));
  });
});
