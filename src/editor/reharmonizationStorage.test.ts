import { buildSong, flattenSyllables, mergeKey } from "../core/model";
import type { SongContent } from "../data/types";
import { beforeEach, describe, expect, it } from "vitest";
import {
  readLocalReharmonization,
  readReharmonizationModes,
  readReharmonizationToggle,
  saveReharmonizationModes,
  saveReharmonizationToggle,
  readLocalFork,
  saveLocalFork,
} from "./reharmonizationStorage";

function installFakeLocalStorage() {
  const store = new Map<string, string>();
  const fakeStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  (globalThis as { window?: { localStorage: typeof fakeStorage } }).window = {
    localStorage: fakeStorage,
  };
}

function songContent(): SongContent {
  const lyricsText = "do re";
  const song = buildSong(lyricsText);
  const [a, b] = flattenSyllables(song[0]!);
  return {
    title: "Vals",
    author: "A",
    lyricsText,
    song,
    bisGroups: [],
    cells: { chords: { [a!.id]: "Am" } },
    chordVariants: {},
    pitchDirections: {},
    tabs: {},
    merges: new Set([mergeKey(a!.id, b!.id)]),
  };
}

describe("reharmonizationStorage", () => {
  beforeEach(installFakeLocalStorage);

  it("starts empty", () => {
    expect(readLocalReharmonization("s1")).toEqual({ chords: {} });
    expect(readLocalFork("s1")).toBeNull();
  });

  it("keeps a whole copy of the song, its merges and its key per song", () => {
    const content = songContent();
    saveLocalFork("s1", { content, key: "9:minor" });
    const fork = readLocalFork("s1");
    expect(fork).toEqual({ content, key: "9:minor" });
    expect(fork?.content.merges).toBeInstanceOf(Set);
    expect([...fork!.content.merges]).toEqual([...content.merges]);
    expect(readLocalFork("s2")).toBeNull();
  });

  it("remembers an explicit return to the inferred key", () => {
    saveLocalFork("s1", { content: songContent(), key: null });
    expect(readLocalFork("s1")?.key).toBeNull();
  });

  it("reads a fork saved before merges were serialized, marking its merges as lost", () => {
    // Before v0.46.3 the content went to JSON as-is, so its `merges` Set was stored as `{}`.
    const legacy = { ...songContent(), merges: {} };
    window.localStorage.setItem("el-silbador:local-fork:s1", JSON.stringify({ content: legacy, key: null }));
    const fork = readLocalFork("s1");
    expect(fork?.mergesLost).toBe(true);
    expect(fork?.content.merges).toEqual(new Set());
    expect(fork?.content.lyricsText).toBe(legacy.lyricsText);
  });

  it("ignores corrupt data", () => {
    window.localStorage.setItem("el-silbador:reharmonization:s1", "{nope");
    window.localStorage.setItem("el-silbador:local-fork:s1", "{nope");
    expect(readLocalReharmonization("s1")).toEqual({ chords: {} });
    expect(readLocalFork("s1")).toBeNull();
  });
});

describe("reharmonization toggle", () => {
  beforeEach(installFakeLocalStorage);

  it("starts off and remembers the saved state", () => {
    expect(readReharmonizationToggle()).toBe(false);
    saveReharmonizationToggle(true);
    expect(readReharmonizationToggle()).toBe(true);
    saveReharmonizationToggle(false);
    expect(readReharmonizationToggle()).toBe(false);
  });
});

describe("reharmonization modes", () => {
  beforeEach(installFakeLocalStorage);

  it("defaults to mode 1 and restores what was saved", () => {
    expect(readReharmonizationModes()).toEqual([1]);
    saveReharmonizationModes([2, 4]);
    expect(readReharmonizationModes()).toEqual([2, 4]);
    saveReharmonizationModes([]);
    expect(readReharmonizationModes()).toEqual([]);
  });
});
