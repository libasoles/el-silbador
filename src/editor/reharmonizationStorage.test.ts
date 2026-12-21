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

describe("reharmonizationStorage", () => {
  beforeEach(installFakeLocalStorage);

  it("starts empty", () => {
    expect(readLocalReharmonization("s1")).toEqual({ chords: {} });
    expect(readLocalFork("s1")).toBeNull();
  });

  it("keeps a whole copy of the song and its key per song", () => {
    const content = { title: "Vals", author: "A", lyricsText: "x" } as unknown as SongContent;
    saveLocalFork("s1", { content, key: "9:minor" });
    expect(readLocalFork("s1")).toEqual({ content, key: "9:minor" });
    expect(readLocalFork("s2")).toBeNull();
  });

  it("remembers an explicit return to the inferred key", () => {
    saveLocalFork("s1", { content: {} as SongContent, key: null });
    expect(readLocalFork("s1")?.key).toBeNull();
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
