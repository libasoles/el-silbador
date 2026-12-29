import { describe, expect, it } from "vitest";
import { buildSong } from "../core/model";
import { deserializeContent, serializeContent } from "./songs";
import { authorOfStoredContent, parseStoredContent } from "./storedContent";

describe("parseStoredContent", () => {
  it("keeps content the editor saved exactly as it was", () => {
    const song = buildSong("Hola mundo\nTAB");
    const content = {
      title: "Zamba",
      author: "Autora",
      lyricsText: "Hola mundo\nTAB",
      song: [{ ...song[0]!, subtitle: "Estribillo" }, { ...song[1]!, tab: true as const }],
      bisGroups: [{ startLineIndex: 0, endLineIndex: 0 }],
      merges: new Set(["a|b"]),
      cells: { chords: { s1: "Am" }, vocalNotes: { s2: "do" } },
      chordVariants: { s1: 2 },
      pitchDirections: { s2: "up" as const },
      tabs: { [song[1]!.id]: { tabs: [[[0, null, 2, null, null, null]]], spacing: 3 } },
    };
    const stored = serializeContent(content);
    expect(parseStoredContent(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });

  it("opens any value that is not an object as an empty song", () => {
    for (const raw of [null, undefined, 42, "texto", [], true]) {
      expect(parseStoredContent(raw)).toMatchObject({ title: "", author: "", lyricsText: "", song: [], merges: [] });
    }
  });

  it("drops fields of the wrong type instead of failing", () => {
    const parsed = parseStoredContent({
      title: { evil: true },
      author: 7,
      lyricsText: ["no"],
      song: [{ id: "l1", words: [{ id: "w1", syllables: [{ id: "s1", text: "ho" }] }] }, { id: 3 }, "x", null],
      bisGroups: [{ startLineIndex: -1, endLineIndex: 2 }, { startLineIndex: 0, endLineIndex: 1 }],
      merges: {},
      cells: { chords: { ok: "C", bad: { x: 1 } }, broken: "x" },
      chordVariants: { a: 1, b: "2", c: -1, d: 1.5 },
      pitchDirections: { a: "up", b: "sideways" },
      tabs: { t1: { tabs: [[[0, "x"]]] }, t2: { tabs: [[[5, null]]], spacing: "wide" } },
    });
    expect(parsed).toEqual({
      title: "",
      author: "",
      lyricsText: "",
      song: [{ id: "l1", words: [{ id: "w1", syllables: [{ id: "s1", text: "ho" }] }] }],
      bisGroups: [{ startLineIndex: 0, endLineIndex: 1 }],
      merges: [],
      cells: { chords: { ok: "C" } },
      chordVariants: { a: 1 },
      pitchDirections: { a: "up" },
      tabs: { t2: { tabs: [[[5, null]]] } },
    });
  });

  it("never lets a stored key reach an object's prototype", () => {
    const parsed = parseStoredContent(JSON.parse('{"cells": {"__proto__": {"polluted": "yes"}}, "tabs": {"__proto__": {"tabs": []}}}'));
    expect(Object.keys(parsed.cells)).toEqual([]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("lets deserializeContent open malformed content without throwing", () => {
    expect(() => deserializeContent({ song: {}, merges: 5, cells: null })).not.toThrow();
    expect(deserializeContent({ song: {}, merges: 5 }).merges).toEqual(new Set());
  });
});

describe("authorOfStoredContent", () => {
  it("reads only a textual author", () => {
    expect(authorOfStoredContent({ author: "Yupanqui" })).toBe("Yupanqui");
    expect(authorOfStoredContent({ author: { name: "x" } })).toBe("");
    expect(authorOfStoredContent(null)).toBe("");
  });
});
