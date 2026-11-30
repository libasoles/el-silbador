import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { beforeSlotId, buildSong, flattenSyllables } from "../../core/model";
import { createInitialState } from "../../core/state";
import type { CellsByTrack } from "../../core/types";
import { mockMatchMedia } from "../../test/matchMedia";
import { SongView } from "./SongView";

const TEXT = "Ya nunca";

function renderSong({
  reharmonization,
  chords = {},
  nextChord,
  songKey = null,
  onChangeSongKey,
  canMoveChords = false,
  yaChord,
}: {
  yaChord?: string;
  canMoveChords?: boolean;
  reharmonization: boolean;
  chords?: Record<string, string>;
  nextChord?: string;
  songKey?: string | null;
  onChangeSongKey?: (key: string | null) => void;
}) {
  const song = buildSong(TEXT);
  const [ya, next] = flattenSyllables(song[0]!);
  const yaSlot = beforeSlotId(ya!.id);
  const cells: CellsByTrack = {
    vocalNotes: { [yaSlot]: "do" },
    chords: yaChord ? { ...chords, [yaSlot]: yaChord } : nextChord ? { ...chords, [beforeSlotId(next!.id)]: nextChord } : chords,
  };
  const onSetCellText = vi.fn();
  const noop = vi.fn();
  render(
    <SongView
      song={song}
      lyricsText={TEXT}
      bisGroups={[]}
      merges={new Set()}
      tracks={createInitialState().tracks}
      cells={cells}
      chordVariants={{}}
      pitchDirections={{}}
      showUnderline
      placeholder={null}
      canEdit={false}
      reharmonization={reharmonization}
      canMoveChords={canMoveChords}
      songKey={songKey}
      onChangeSongKey={onChangeSongKey}
      onSetCellText={onSetCellText}
      onSetChordVariant={noop}
      onToggleMerge={noop}
      onMoveCellText={noop}
      onDragPitchDirection={noop}
      onReconcileLyricsText={noop}
      onToggleBis={noop}
      onPasteText={noop}
    />,
  );
  return { onSetCellText, yaSlot };
}

afterEach(() => {
  vi.unstubAllGlobals();
  // Active suggestion modes persist globally; keep tests independent.
  localStorage.clear();
});

/** The popup opens from the chord slot over the syllable, not from the syllable itself. */
function openPopup() {
  fireEvent.click(screen.getByRole("button", { name: /^Rearmonizar/ }));
}

describe("SongView reharmonization", () => {
  it.each([false, true])("opens the popup only from a syllable with a note (mobile: %s)", (mobile) => {
    mockMatchMedia(mobile);
    renderSong({ reharmonization: true });

    // Only the slot over the syllable with a note is a button; the others stay inert.
    expect(screen.getAllByRole("button", { name: /^Rearmonizar/ })).toHaveLength(1);
    fireEvent.click(screen.getByText("nun"));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("Ya"));
    expect(screen.queryByRole("dialog")).toBeNull();

    openPopup();
    const modes = within(screen.getByRole("group", { name: "Modos de sugerencia" }));
    expect(modes.getAllByRole("button")).toHaveLength(4);
    expect(modes.getByRole("button", { name: /^1\./, pressed: true })).toBeEnabled();
    expect(modes.getByRole("button", { name: /^4\./ })).toBeDisabled();
    expect(modes.getByRole("button", { name: /^2\./, pressed: false })).toBeEnabled();
  });

  it("writes the chosen chord to the chords track, even on mobile", () => {
    mockMatchMedia(true);
    const { onSetCellText, yaSlot } = renderSong({ reharmonization: true });

    openPopup();
    fireEvent.click(within(screen.getByRole("list", { name: "Triadas" })).getAllByRole("button")[0]!);
    expect(onSetCellText).toHaveBeenCalledWith("chords", yaSlot, "C");
    // Choosing a chord applies it and closes the popup.
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the II-V-I button disabled when no chord is before or after the syllable", () => {
    mockMatchMedia(false);
    const { onSetCellText, yaSlot } = renderSong({ reharmonization: true, chords: { "after:other": "F" } });
    openPopup();
    expect(screen.getByRole("button", { name: /^4\./ })).toBeDisabled();
    expect(onSetCellText).not.toHaveBeenCalled();
    expect(yaSlot).toBeTruthy();
  });

  it("suggests from the saved key instead of the inferred one", () => {
    mockMatchMedia(false);
    // The note is "do", which belongs to do mayor but not to re mayor: with re mayor fixed, every
    // suggestion is flagged as outside the key.
    renderSong({ reharmonization: true, songKey: "2:major" });
    openPopup();
    const buttons = within(screen.getByRole("list", { name: "Triadas" }))
      .getAllByRole("button")
      .filter((button) => !button.classList.contains("preview-icon-button"));
    expect(buttons.every((b) => b.textContent!.includes("fuera de la tonalidad"))).toBe(true);
  });

  it("lets an admin fix the key or go back to the inferred one; others only see it", () => {
    mockMatchMedia(false);
    const onChangeSongKey = vi.fn();
    renderSong({ reharmonization: true, songKey: "2:major", onChangeSongKey });
    openPopup();
    const select = screen.getByRole("combobox", { name: "Tonalidad" });
    expect(select).toHaveTextContent("Re mayor");

    fireEvent.keyDown(select, { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "La menor" }));
    expect(onChangeSongKey).toHaveBeenLastCalledWith("9:minor");

    fireEvent.keyDown(select, { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: /^Automática/ }));
    expect(onChangeSongKey).toHaveBeenLastCalledWith(null);
  });

  it("shows no key selector without permission to change it", () => {
    mockMatchMedia(false);
    renderSong({ reharmonization: true });
    openPopup();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("leaves syllables inert when reharmonization is off", () => {
    mockMatchMedia(false);
    renderSong({ reharmonization: false });
    expect(screen.queryByRole("button", { name: /^Rearmonizar/ })).toBeNull();
  });

  it("highlights the chord slot while the pointer is over its syllable", () => {
    mockMatchMedia(false);
    renderSong({ reharmonization: true });
    const slot = screen.getByRole("button", { name: /^Rearmonizar/ });
    expect(slot).not.toHaveClass("track-cell--hovered");
    fireEvent.mouseEnter(screen.getByText("Ya"));
    expect(slot).toHaveClass("track-cell--hovered");
    fireEvent.mouseLeave(screen.getByText("Ya"));
    expect(slot).not.toHaveClass("track-cell--hovered");
  });

  it.each([false, true])("stacks independently toggled suggestions below the melody note (mobile: %s)", (mobile) => {
    mockMatchMedia(mobile);
    renderSong({ reharmonization: true, songKey: "0:major", nextChord: "F" });
    openPopup();
    const popup = within(screen.getByRole("dialog"));
    const modes = popup.getByRole("group", { name: "Modos de sugerencia" });
    const note = popup.getByText(/^Nota de la melodía:/);
    expect(note.compareDocumentPosition(modes)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    const [triads, melody, chords, progression] = within(modes).getAllByRole("button");
    fireEvent.click(progression!);
    fireEvent.click(chords!);
    fireEvent.click(melody!);
    expect(within(modes).getAllByRole("button", { pressed: true })).toHaveLength(4);
    expect(popup.getAllByRole("list")).toEqual([
      popup.getByRole("list", { name: "Triadas" }),
      popup.getByRole("list", { name: "Extensión armónica por melodía" }),
      popup.getByRole("list", { name: "Extensión armónica por acordes" }),
      popup.getByRole("list", { name: "Progresión II-V-I" }),
    ]);

    fireEvent.click(melody!);
    expect(melody).toHaveAttribute("aria-pressed", "false");
    expect(popup.queryByRole("list", { name: "Extensión armónica por melodía" })).toBeNull();
    expect(popup.getAllByRole("list")).toHaveLength(3);

    fireEvent.click(triads!);
    fireEvent.click(chords!);
    fireEvent.click(progression!);
    expect(popup.queryAllByRole("list")).toHaveLength(0);
    expect(note).toBeVisible();
  });

  it("shows each block's description only after clicking its (i) icon", () => {
    mockMatchMedia(false);
    renderSong({ reharmonization: true, songKey: "0:major" });
    openPopup();
    expect(screen.queryByText(/^Acordes que contienen/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Descripción: Triadas" }));
    expect(screen.getByText(/^Acordes que contienen/)).toBeVisible();
  });

  it("opens a chord diagram from the row icon without closing the popup", () => {
    mockMatchMedia(false);
    renderSong({ reharmonization: true, songKey: "0:major" });
    openPopup();
    const [preview] = screen.getAllByRole("button", { name: /^Ver diagrama de / });
    fireEvent.click(preview!);
    expect(screen.getByRole("img", { name: /^Diagrama del acorde / })).toBeVisible();
    expect(screen.getByRole("dialog", { name: "Rearmonización" })).toBeVisible();
  });

  it.each([
    [true, false, "true"],
    [false, false, "false"],
    [true, true, "false"],
  ])("chord chips are draggable only when allowed (canMoveChords %s, mobile %s)", (canMoveChords, mobile, draggable) => {
    mockMatchMedia(mobile);
    renderSong({ reharmonization: true, canMoveChords, yaChord: "Do" });
    expect(screen.getByRole("button", { name: /^Rearmonizar/ }).getAttribute("draggable")).toBe(draggable);
  });
});
