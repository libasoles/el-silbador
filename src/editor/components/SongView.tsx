import type { VerseAnnotation } from "../../core/stanzaTools";
import { SongChordDiagrams } from "./SongChordDiagrams";
import { inferKey, parseKey, parseMelodyNote, serializeKey } from "../../core/reharmonization";
import { ReharmonizationPopup } from "./ReharmonizationPopup";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { parseChordSheet, type ChordPlacement } from "../../core/chordSheet";
import { previousChordNotesBySlot } from "../../core/chordNotes";
import { columnForSlot, freeTextBlockRoles, getLineCellSlots, isLyricLineText, isTabLineText, TAB_MARKER } from "../../core/model";
import { EMPTY_TAB_BLOCK, getCell, type PastedTab, type ReconcileOptions } from "../../core/state";
import { lineStarts, tabLinesAfterReplace, type TabLineAfterEdit } from "../../core/tabEdits";
import type {
  BisGroup,
  CellsByTrack,
  PitchDirection,
  Song,
  TabBlock as TabBlockContent,
  TrackDef,
  TrackId,
} from "../../core/types";
import { splitAsciiTabs, type PasteSegment } from "../../core/asciiTabPaste";
import { loadAsciiTabs, loadedAsciiTabs } from "../asciiTabsLoader";
import { useIsMobile } from "../useIsMobile";
import { useRhymeTips } from "../useRhymeTips";
import { pitchDirectionFromDrag, type DragDelta } from "../pitchDragGesture";
import { shouldPreserveTextSelection } from "../selectionGesture";
import { EditorHelp } from "./EditorHelp";
import { LineView } from "./LineView";
import { TabBlock } from "./TabBlock";
import { YoutubeEmbed } from "./YoutubeEmbed";

const NO_TABS: Record<string, TabBlockContent> = {};

interface DragCell {
  trackId: TrackId;
  slotId: string;
}

interface SongViewProps {
  song: Song;
  lyricsText: string;
  bisGroups: BisGroup[];
  merges: ReadonlySet<string>;
  tracks: TrackDef[];
  cells: CellsByTrack;
  chordVariants: Record<string, number>;
  pitchDirections: Record<string, PitchDirection>;
  showUnderline: boolean;
  verseAnnotations?: ReadonlyMap<string, VerseAnnotation>;
  /** Admin-attached YouTube link (see App.tsx's track-toolbar button), rendered below the
   *  lyrics. `null`/`undefined` when none is set. */
  youtubeUrl?: string | null;
  /** Shown at the foot of the song, below the video (e.g. its performers). */
  footer?: ReactNode;
  /** The editor's corner help button. Off where the editor is embedded in a page that already
   *  explains it (e.g. an article). */
  showHelp?: boolean;
  /** The help also explains the harmonization button (only for viewers who have it). */
  helpShowsReharmonization?: boolean;
  /** What the empty song shows before anything is typed. `null` shows nothing. */
  placeholder: ReactNode;
  /** False while the viewer isn't allowed to edit this song (not its owner and not a fork of
   *  it) — the whole document becomes non-editable, and every track cell and syllable-join
   *  toggle underneath it follows suit. */
  canEdit: boolean;
  /** Reharmonization is on (admins only; decided by the app): syllables with a vocal note open
   *  the chord-suggestion popup, which writes to the chords track. */
  reharmonization?: boolean;
  /** Chords can be dragged to other syllables even though `canEdit` is off (reharmonization in edit mode). */
  canMoveChords?: boolean;
  /** The key an admin saved with the song ("<tonic>:<major|minor>"); null = infer it. */
  songKey?: string | null;
  /** Given to admins only: fixes the song's key (null goes back to inferring it). */
  onChangeSongKey?: (songKey: string | null) => void;
  /** Puts the caret in the document as soon as it mounts. Only for the editor page itself: on a
   *  page that merely embeds an editor (an article), focusing it would open a phone's keyboard
   *  on arrival. */
  autoFocus?: boolean;
  /** The line the caret is on, each time it moves; stays at the last one when the document loses focus. */
  onCaretLineChange?: (lineId: string) => void;
  onSetCellText: (trackId: TrackId, slotId: string, text: string) => void;
  onSetChordVariant: (slotId: string, index: number) => void;
  onToggleMerge: (lineId: string, aId: string, bId: string) => void;
  onMoveCellText: (
    trackId: TrackId,
    fromSlotId: string,
    toSlotId: string,
  ) => void;
  onDragPitchDirection: (slotId: string, direction: PitchDirection) => void;
  onReconcileLyricsText: (text: string, options?: ReconcileOptions) => void;
  onToggleBis: (startLineIndex: number, endLineIndex: number, remove: boolean) => void;
  onPasteText: (
    text: string,
    startLineIndex: number,
    startOffset: number,
    placements: ChordPlacement[],
    options?: ReconcileOptions,
    pastedTabs?: PastedTab[],
  ) => void;
  /** The content of each tab block, by line id. */
  tabs?: Record<string, TabBlockContent>;
  /** Whether tab blocks are drawn, controlled by the Tabs toggle. */
  showTabs?: boolean;
  showChordDiagrams?: boolean;
  /** A typed TAB has been confirmed as a new block. */
  onInsertTabBlock?: () => void;
  onSetTabBlock?: (lineId: string, block: TabBlockContent) => void;
  onSetTabSpacing?: (lineId: string, spacing: number) => void;
  onRemoveTabBlock?: (lineId: string) => void;
}

interface CaretPosition {
  lineIndex: number;
  offset: number;
}

type TabSide = "before" | "after";
interface TabCaret {
  lineId: string;
  side: TabSide;
}

/** A word-boundary gap is a non-editable `<button>` with no text content of its own \u2014 it
    represents a space purely through layout. Any code that measures text length from the DOM
    must synthesize that space itself, matching this translation exactly. */
function nodesText(nodes: Iterable<Node>): string {
  let text = "";
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? "";
      continue;
    }
    if (!(node instanceof HTMLElement)) continue;
    if (node.hasAttribute("data-verse-annotation") || node.hasAttribute("data-empty-line-caret")) {
      continue;
    }
    if (node.tagName === "BR") {
      text += "\n";
    } else if (node.classList.contains("syllable-gap--word-boundary")) {
      text += " ";
    } else {
      text += node.textContent ?? "";
    }
  }
  return text.replaceAll("\u00a0", " ");
}

/** A tab block reads as its `TAB` marker, whatever ascii-tabs draws inside it. */
function lineText(line: HTMLElement): string {
  if (isTabLine(line)) return TAB_MARKER;
  return nodesText(line.childNodes);
}

function isTabLine(line: Element): boolean {
  return line.hasAttribute("data-tab-line");
}

const BIS_AT_LINE_END = /(?:^|\s)BIS\s*$/;

function bisLineStyles(lines: string[], groups: BisGroup[]) {
  const styles = new Map<number, "single" | "start" | "middle" | "end">();
  for (const { startLineIndex, endLineIndex } of groups) {
    if (!BIS_AT_LINE_END.test(lines[endLineIndex] ?? "")) continue;
    for (let index = startLineIndex; index <= endLineIndex; index++) {
      styles.set(
        index,
        startLineIndex === endLineIndex
          ? "single"
          : index === startLineIndex
            ? "start"
            : index === endLineIndex
              ? "end"
              : "middle",
      );
    }
  }
  lines.forEach((line, index) => {
    if (BIS_AT_LINE_END.test(line) && !styles.has(index)) styles.set(index, "single");
  });
  return styles;
}

/** The lyric lines whose DOM no longer shows `lyricsText` after a render, by index — or `"all"`
    when the lines themselves no longer match it. An edit the browser made on its own (a phone
    keyboard's composition) can leave text React doesn't know about inside a line it reuses. */
function staleLyricLines(root: HTMLElement, lyricsText: string): number[] | "all" {
  const expected = lyricsText.split("\n");
  const lines = Array.from(root.querySelectorAll<HTMLElement>("[data-lyrics-line]"));
  const strayText = Array.from(root.childNodes).some(
    (node) => node.nodeType === Node.TEXT_NODE,
  );
  if (strayText || lines.length !== expected.length) return "all";
  return lines.flatMap((line, index) => (lineText(line) === expected[index] ? [] : [index]));
}

function readDocument(root: HTMLElement): string {
  return Array.from(root.querySelectorAll<HTMLElement>("[data-lyrics-line]"))
    .map(lineText)
    .join("\n");
}

/** `edge` is which end of a range the position is. A range that ends or starts inside a tab block
    takes the whole block, never part of its marker: a block is deleted whole or not at all. */
function positionForNode(
  root: HTMLElement,
  node: Node,
  nodeOffset: number,
  edge: "start" | "end" = "start",
): CaretPosition | null {
  const lines = Array.from(
    root.querySelectorAll<HTMLElement>("[data-lyrics-line]"),
  );

  // A select-all range is commonly anchored on the editing host itself: `(root, 0)` through
  // `(root, root.childNodes.length)`. That is still a selection of lyric text, even though
  // neither endpoint has a lyric-line ancestor. Translate a host boundary to the nearest line
  // boundary so beforeinput can perform the edit through the document model. Each root child is a
  // line wrapper (chord track rows plus the `[data-lyrics-line]` row), not the line itself, so the
  // match has to look inside each child rather than test the child directly.
  if (node === root) {
    const nextLine = Array.from(root.childNodes)
      .slice(nodeOffset)
      .map((child): HTMLElement | null =>
        !(child instanceof HTMLElement)
          ? null
          : child.matches("[data-lyrics-line]")
            ? child
            : child.querySelector<HTMLElement>("[data-lyrics-line]"),
      )
      .find((line): line is HTMLElement => line !== null);
    if (nextLine) return { lineIndex: lines.indexOf(nextLine), offset: 0 };

    const lastLine = lines.at(-1);
    return lastLine
      ? { lineIndex: lines.length - 1, offset: lineText(lastLine).length }
      : null;
  }

  const element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  const line = element?.closest<HTMLElement>("[data-lyrics-line]");
  if (!line) {
    const owningLine = element?.closest<HTMLElement>(".line");
    const lyricLine = owningLine?.querySelector<HTMLElement>("[data-lyrics-line]");
    if (!lyricLine || !root.contains(lyricLine)) return null;
    const isBeforeLyricLine = Boolean(
      node.compareDocumentPosition(lyricLine) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    return {
      lineIndex: lines.indexOf(lyricLine),
      offset: isBeforeLyricLine ? 0 : lineText(lyricLine).length,
    };
  }
  if (!root.contains(line)) return null;
  if (isTabLine(line)) {
    return { lineIndex: lines.indexOf(line), offset: edge === "start" ? 0 : TAB_MARKER.length };
  }
  const range = document.createRange();
  range.selectNodeContents(line);
  try {
    range.setEnd(node, nodeOffset);
  } catch {
    return null;
  }
  // `range.toString()` renders the browser's native text, which has no character for a
  // word-boundary gap button (it carries no text content of its own). Using it here would
  // undercount the offset by one for every word boundary before this position, so the same
  // node-to-text translation `lineText()` uses is applied to the range's cloned contents instead.
  return {
    lineIndex: lines.indexOf(line),
    offset: nodesText(range.cloneContents().childNodes).length,
  };
}

function captureCaret(root: HTMLElement): CaretPosition | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  return positionForNode(root, selection.anchorNode!, selection.anchorOffset);
}

/** Both edges of the current selection, in document order (start may equal end for a collapsed
    caret). Used to compute text edits ourselves instead of letting the browser mutate the
    React-managed DOM directly \u2014 see the comment on `handleBeforeInput`. */
function captureSelectionRange(
  root: HTMLElement,
): { start: CaretPosition; end: CaretPosition } | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const start = positionForNode(root, range.startContainer, range.startOffset, "start");
  const end = positionForNode(root, range.endContainer, range.endOffset, "end");
  if (!start || !end) return null;
  return { start, end };
}

function flatOffset(lines: string[], position: CaretPosition): number {
  let offset = 0;
  for (let i = 0; i < position.lineIndex; i++) offset += lines[i].length + 1;
  return offset + position.offset;
}

function positionFromFlatOffset(lines: string[], flat: number): CaretPosition {
  let remaining = flat;
  for (let i = 0; i < lines.length; i++) {
    const length = lines[i].length;
    if (remaining <= length) return { lineIndex: i, offset: remaining };
    remaining -= length + 1;
  }
  const lastIndex = lines.length - 1;
  return { lineIndex: lastIndex, offset: lines[lastIndex]?.length ?? 0 };
}

/** The clipboard text for `[start, end)` of the document, in the same chord-sheet convention
 *  `parseChordSheet` reads on paste: each chord written on its own line, above the lyric line it
 *  applies to, aligned by character column. Only chords whose column falls inside the selected
 *  slice of their line are included, so a partial-line selection doesn't drag in a chord that sits
 *  outside it. This is what makes copy/paste of a phrase carry its chords along, and — just as
 *  importantly — what replaces the browser's default plain-text serialization of the selection,
 *  which (via the non-editable `<button>` syllable-gap widgets between syllables) otherwise
 *  breaks each syllable onto its own line. */
function clipboardTextForRange(
  song: Song,
  cells: CellsByTrack,
  merges: ReadonlySet<string>,
  lines: string[],
  start: CaretPosition,
  end: CaretPosition,
  tabText: (lineId: string) => string | null,
): string {
  const outLines: string[] = [];
  for (
    let lineIndex = start.lineIndex;
    lineIndex <= end.lineIndex;
    lineIndex++
  ) {
    // A tab block copies as the ASCII tablature it shows, which a paste turns back into a block.
    const tabLine = song[lineIndex];
    if (tabLine?.tab) {
      const ascii = tabText(tabLine.id);
      if (ascii !== null) outLines.push(ascii);
      continue;
    }
    const lineStartCol = lineIndex === start.lineIndex ? start.offset : 0;
    const lineEndCol =
      lineIndex === end.lineIndex ? end.offset : lines[lineIndex].length;
    const lineSlice = lines[lineIndex].slice(lineStartCol, lineEndCol);

    const modelLine = song[lineIndex];
    const tokens: { column: number; chord: string }[] = [];
    if (modelLine) {
      for (const slotId of getLineCellSlots(modelLine, merges, cells)) {
        const chord = getCell(cells, "chords", slotId);
        if (!chord) continue;
        const column = columnForSlot(modelLine, slotId) - lineStartCol;
        if (column < 0 || column > lineSlice.length) continue;
        tokens.push({ column, chord });
      }
    }
    if (tokens.length > 0) {
      tokens.sort((a, b) => a.column - b.column);
      let chordLine = "";
      for (const token of tokens)
        chordLine = chordLine.padEnd(token.column, " ") + token.chord;
      outLines.push(chordLine);
    }
    outLines.push(lineSlice);
  }
  return outLines.join("\n");
}

function wordBoundaryBackward(text: string, index: number): number {
  let i = index;
  while (i > 0 && /\s/.test(text[i - 1])) i--;
  while (i > 0 && !/\s/.test(text[i - 1])) i--;
  return i;
}

function wordBoundaryForward(text: string, index: number): number {
  let i = index;
  while (i < text.length && /\s/.test(text[i])) i++;
  while (i < text.length && !/\s/.test(text[i])) i++;
  return i;
}

function lineStartBoundary(text: string, index: number): number {
  const i = text.lastIndexOf("\n", index - 1);
  return i === -1 ? 0 : i + 1;
}

function lineEndBoundary(text: string, index: number): number {
  const i = text.indexOf("\n", index);
  return i === -1 ? text.length : i;
}

function placeCaretAt(node: Node, offsetInNode: number) {
  const range = document.createRange();
  range.setStart(node, offsetInNode);
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Walks `nodes` in the same order and with the same per-node length rules as `nodesText`
    (a word-boundary gap button and a `<br>` each consume exactly one offset unit, an
    empty-line-caret marker consumes none) so that an offset produced by `captureCaret` lands on
    the matching DOM position here. Returns the remaining, unconsumed offset if it places the
    caret nowhere in `nodes` (the caller then knows to fall back to the end of the line). */
function walkAndPlaceCaret(nodes: Node[], remaining: number): number {
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        placeCaretAt(node, remaining);
        return -1;
      }
      remaining -= length;
      continue;
    }
    if (!(node instanceof HTMLElement)) continue;
    if (node.hasAttribute("data-verse-annotation") || node.hasAttribute("data-empty-line-caret")) continue;
    // A caret inside a non-editable element with no text of its own (a line-edge drop zone, a gap
    // inside a word) can't be typed at.
    if (node.getAttribute("contenteditable") === "false" && !node.textContent && !node.classList.contains("syllable-gap--word-boundary"))
      continue;
    if (
      node.tagName === "BR" ||
      node.classList.contains("syllable-gap--word-boundary")
    ) {
      if (remaining <= 0) {
        const parent = node.parentNode!;
        placeCaretAt(
          parent,
          Array.from(parent.childNodes).indexOf(node as ChildNode),
        );
        return -1;
      }
      remaining -= 1;
      continue;
    }
    const length = node.textContent?.length ?? 0;
    if (remaining <= length) {
      const result = walkAndPlaceCaret(Array.from(node.childNodes), remaining);
      if (result === -1) return -1;
      placeCaretAt(node, node.childNodes.length);
      return -1;
    }
    remaining -= length;
  }
  return remaining;
}

/** Selects the full text of a lyric line. The browser's own triple-click paragraph selection is
    unreliable here — each line is a flex row sprinkled with non-editable `<button>` gap widgets
    rather than a plain text block — so a triple click is caught explicitly and replaced with this
    instead of trusting whatever the browser's own heuristic produced. */
function selectLine(root: HTMLElement, lineIndex: number) {
  const line =
    root.querySelectorAll<HTMLElement>("[data-lyrics-line]")[lineIndex];
  if (!line) return;
  const range = document.createRange();
  range.selectNodeContents(line);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function restoreCaret(root: HTMLElement, position: CaretPosition) {
  const lines = root.querySelectorAll<HTMLElement>("[data-lyrics-line]");
  const line = lines[position.lineIndex];
  if (!line) return;
  // There is no caret inside a tab block: it goes to the lyrics right after it, or before it.
  if (isTabLine(line)) {
    const next = Array.from(lines).findIndex((candidate, index) => index > position.lineIndex && !isTabLine(candidate));
    if (next !== -1) return restoreCaret(root, { lineIndex: next, offset: 0 });
    const previous = Array.from(lines).findLastIndex((candidate, index) => index < position.lineIndex && !isTabLine(candidate));
    if (previous !== -1) restoreCaret(root, { lineIndex: previous, offset: lineText(lines[previous]!).length });
    return;
  }
  const remaining = walkAndPlaceCaret(
    Array.from(line.childNodes),
    position.offset,
  );
  if (remaining === -1) return;
  const range = document.createRange();
  range.selectNodeContents(line);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

interface NativeCaretPoint {
  node: Node;
  offset: number;
}

/** Finds the lyric row a passive click belongs to. Annotation rows live inside the same `.line`
    wrapper as their lyrics; clicks in the inter-line gutter instead go to the visually closest
    lyric row. */
function lyricLineForClick(
  root: HTMLElement,
  target: EventTarget | null,
  clientY: number,
): HTMLElement | null {
  const targetElement =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  const ownedLine = targetElement?.closest(".line");
  const lyricLine = ownedLine?.querySelector<HTMLElement>("[data-lyrics-line]");
  if (lyricLine && root.contains(lyricLine)) return lyricLine;

  const lyricLines = Array.from(
    root.querySelectorAll<HTMLElement>("[data-lyrics-line]"),
  );
  return lyricLines.reduce<HTMLElement | null>((closest, line) => {
    if (!closest) return line;
    const distanceTo = (rect: DOMRect) =>
      clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
    return distanceTo(line.getBoundingClientRect()) < distanceTo(closest.getBoundingClientRect())
      ? line
      : closest;
  }, null);
}

/** Browser APIs return a DOM boundary for a screen point. Keep the legacy Chromium API as a
    fallback: it is the one available in the desktop browser the editor currently supports. */
function nativeCaretPointAt(clientX: number, clientY: number): NativeCaretPoint | null {
  const caretDocument = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) =>
      | { offsetNode: Node; offset: number }
      | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const position = caretDocument.caretPositionFromPoint?.(clientX, clientY);
  if (position) return { node: position.offsetNode, offset: position.offset };
  const range = caretDocument.caretRangeFromPoint?.(clientX, clientY);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

/** Resolves a click on non-editable editor chrome (annotation whitespace, edge drop zones, and
    gutters) to a real lyric insertion point. The Y coordinate chooses the lyric line; sampling
    at that row's vertical centre lets the browser accurately resolve its X coordinate even when
    the original click was in a taller annotation row. */
function caretForClick(
  root: HTMLElement,
  target: EventTarget | null,
  clientX: number,
  clientY: number,
): CaretPosition | null {
  const line = lyricLineForClick(root, target, clientY);
  if (!line) return null;
  const lines = Array.from(root.querySelectorAll<HTMLElement>("[data-lyrics-line]"));
  const lineIndex = lines.indexOf(line);
  if (lineIndex === -1) return null;

  const rect = line.getBoundingClientRect();
  const x = Math.max(rect.left + 1, Math.min(clientX, rect.right - 1));
  const y = rect.top + rect.height / 2;
  const nativePoint = nativeCaretPointAt(x, y);
  if (nativePoint) {
    const nativeLine =
      (nativePoint.node instanceof Element
        ? nativePoint.node
        : nativePoint.node.parentElement)?.closest<HTMLElement>("[data-lyrics-line]");
    const position = positionForNode(root, nativePoint.node, nativePoint.offset);
    if (nativeLine === line && position?.lineIndex === lineIndex) return position;
  }

  // Old browsers occasionally report no point in empty flex-row space. The useful, predictable
  // fallback is the nearer end of the chosen lyric line; in particular, its trailing dead zone
  // receives the end-of-line caret requested by authors.
  return { lineIndex, offset: clientX <= rect.left + rect.width / 2 ? 0 : lineText(line).length };
}

/** Annotation wrappers and the invisible line-edge drop targets deliberately opt out of native
    editing. They need our caret/selection handling; ordinary lyric text must keep the browser's
    native click and drag behavior. */
function isPassiveCaretSurface(root: HTMLElement, target: EventTarget | null): boolean {
  const element =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  // A tab block's grid takes its own clicks.
  if (element?.closest("[data-tab-block]")) return false;
  return (
    element === root ||
    (element !== null && root.contains(element) && element.closest('[contenteditable="false"]') !== null)
  );
}

// These insertion types provide their replacement text through `InputEvent.data`. They still go
// through the document model: even a one-character native edit can mutate a syllable text node
// that React later reuses, leaving the DOM and model out of sync.
const NATIVE_FAST_PATH_TYPES = new Set([
  "insertText",
  "insertCompositionText",
  "insertReplacementText",
]);

export function SongView({
  song,
  lyricsText,
  bisGroups,
  merges,
  tracks,
  cells,
  chordVariants,
  pitchDirections,
  showUnderline,
  verseAnnotations,
  youtubeUrl,
  footer,
  showHelp = true,
  helpShowsReharmonization = false,
  placeholder,
  canEdit,
  reharmonization = false,
  canMoveChords = false,
  songKey: savedKey = null,
  onChangeSongKey,
  autoFocus = false,
  onCaretLineChange,
  onSetCellText,
  onSetChordVariant,
  onToggleMerge,
  onMoveCellText,
  onDragPitchDirection,
  onReconcileLyricsText,
  onToggleBis,
  onPasteText,
  tabs = NO_TABS,
  showTabs = true,
  showChordDiagrams = false,
  onInsertTabBlock,
  onSetTabBlock,
  onSetTabSpacing,
  onRemoveTabBlock,
}: SongViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  useRhymeTips(rootRef);
  const pendingCaret = useRef<CaretPosition | null>(null);
  const selectionGesture = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
    managed: boolean;
    anchor: { node: Node; offset: number } | null;
  } | null>(null);
  // Some browsers still mutate the DOM themselves after `beforeinput`'s `preventDefault()` —
  // notably Chromium deleting a selection that spans one of the non-editable syllable-gap
  // buttons — firing a native `input` event on top of it. `handleBeforeInput` has already applied
  // that edit through the document model by then, so letting `onInput`'s `commitNativeEdit()` run again
  // would re-read a DOM the browser just corrupted and re-apply the same edit on top of it,
  // producing duplicated text. Skip exactly the one `input` event that follows a handled
  // `beforeinput`.
  const suppressNextInput = useRef(false);
  // Phone keyboards type through IME composition, whose `beforeinput` events can't be cancelled:
  // the browser writes the composed text into the DOM itself. Those edits are read back from the
  // DOM once the composition ends (see `commitNativeEdit`). Where the selection stood when it
  // began, so a multi-line insertion (a keyboard's clipboard paste) can be parsed as a chord sheet.
  const composing = useRef(false);
  const compositionStart = useRef<{ text: string; start: number; end: number } | null>(null);
  // After the browser edited the DOM itself, the lines it left out of step with the state are
  // rebuilt from it: any stray nodes it left behind would otherwise stay on screen as duplicated
  // text. Only those lines, by id — or all of them when the lines themselves are broken. Rebuilding
  // the lines a keyboard is still working near makes it restart its composition, and a whole-song
  // rebuild on every word was felt as the text flickering and the caret jumping around.
  const [domGeneration, setDomGeneration] = useState(0);
  const [lineGenerations, setLineGenerations] = useState<Record<string, number>>({});
  const nativeEditPending = useRef(false);
  const hasVisibleAnnotations = tracks.some(
    (track) => track.visible && track.id !== "chordNotes",
  );
  const lyricLines = lyricsText.split("\n");
  const bisStyles = bisLineStyles(lyricLines, bisGroups);

  // Chrome does not reliably paint its native caret on an empty lyric line inside this flex
  // layout — the very bug this file has chased through several attempts. Rather than continue to
  // coax the native caret into showing there, track the caret's line ourselves and render an
  // explicit blinking indicator on that one (empty) line while the document has focus.
  const [isFocused, setIsFocused] = useState(false);
  const [caretLineIndex, setCaretLineIndex] = useState<number | null>(null);

  useEffect(() => {
    function handleSelectionChange() {
      const root = rootRef.current;
      if (!root || document.activeElement !== root) return;
      const selection = window.getSelection();
      // Chrome may normalize a collapsed host boundary into a nearby text node. The virtual
      // position remains authoritative until the author clicks, navigates away or selects a range.
      if (tabCaretRef.current && selection && !selection.isCollapsed) setTabCaret(null);
      setCaretLineIndex(captureCaret(root)?.lineIndex ?? null);
    }
    document.addEventListener("selectionchange", handleSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", handleSelectionChange);
  }, []);

  useEffect(() => {
    const id = caretLineIndex === null ? undefined : song[caretLineIndex]?.id;
    if (id) onCaretLineChange?.(id);
  }, [caretLineIndex, song, onCaretLineChange]);

  // A `TAB` typed on a line of its own becomes a tab block once its author leaves that line (Enter
  // included) or the document, so the word stays editable while it might still grow into "TABLA".
  // Only the line just left: a `TAB` that undo brought back elsewhere stays lyrics, or converting
  // it again would wipe the redo history. Mobile never inserts a block.
  const isMobile = useIsMobile();
  const [tabCaret, setTabCaretState] = useState<TabCaret | null>(null);
  const tabCaretRef = useRef<TabCaret | null>(null);
  function setTabCaret(caret: TabCaret | null) {
    tabCaretRef.current = caret;
    setTabCaretState(caret);
  }

  useLayoutEffect(() => {
    if (tabCaretRef.current && (!canEdit || isMobile || !showTabs || !song.some(line => line.tab && line.id === tabCaretRef.current?.lineId))) {
      setTabCaret(null);
    }
  }, [canEdit, isMobile, showTabs, song]);

  function focusTabSide(lineId: string, side: TabSide) {
    if (!canEdit || isMobile || !showTabs) return;
    const index = song.findIndex(line => line.id === lineId);
    if (index < 0) return;
    const next = song[index + 1];
    const caret: TabCaret = side === "after" && next?.tab
      ? { lineId: next.id, side: "before" }
      : { lineId, side };
    setTabCaret(caret);
    const root = rootRef.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    // A host boundary gives the keyboard an editing target without selecting the TAB marker.
    const wrapperIndex = Array.from(root.children).findIndex(child =>
      child.querySelector("[data-tab-id]")?.getAttribute("data-tab-id") === caret.lineId);
    if (wrapperIndex >= 0) placeCaretAt(root, wrapperIndex + (caret.side === "after" ? 1 : 0));
    setCaretLineIndex(null);
  }

  function insertAtTabSide(value: string, pasted = false) {
    const caret = tabCaretRef.current;
    if (!caret || !canEdit || isMobile) return;
    if (pasted && !value) return;
    const index = song.findIndex(line => line.id === caret.lineId);
    if (index < 0) return;
    const start = lineStarts(lyricLines)[index]! + (caret.side === "after" ? TAB_MARKER.length : 0);
    if (pasted) {
      setTabCaret(null);
      insertChordSheet(lyricsText, start, start, value, caret.side);
      return;
    }
    const replacement = value === "\n" ? "\n" : caret.side === "before" ? `${value}\n` : `\n${value}`;
    if (value !== "\n" || caret.side === "after") setTabCaret(null);
    replaceRange(start, start, replacement);
    if (value === "\n" && caret.side === "before") pendingCaret.current = null;
    else if (caret.side === "before") placeCaretAfterEdit(lyricsText.slice(0, start) + replacement + lyricsText.slice(start), start + value.length);
  }

  function moveFromTabSide(forward: boolean) {
    const caret = tabCaretRef.current;
    const root = rootRef.current;
    if (!caret || !root) return;
    const index = song.findIndex(line => line.id === caret.lineId);
    if (index < 0) return;
    if (forward && caret.side === "before") return focusTabSide(caret.lineId, "after");
    if (!forward && caret.side === "after") return focusTabSide(caret.lineId, "before");
    const targetIndex = index + (forward ? 1 : -1);
    const target = song[targetIndex];
    if (!target) return;
    if (target.tab) return focusTabSide(target.id, forward ? "after" : "before");
    setTabCaret(null);
    restoreCaret(root, { lineIndex: targetIndex, offset: forward ? 0 : lyricLines[targetIndex]!.length });
    setCaretLineIndex(targetIndex);
  }
  const typingLineRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const typingLine = isFocused && caretLineIndex !== null ? caretLineIndex : undefined;
    const left = typingLineRef.current;
    typingLineRef.current = typingLine;
    if (!canEdit || isMobile || left === undefined || left === typingLine) return;
    if (song[left]?.tab || !isTabLineText(lyricLines[left] ?? "")) return;
    onReconcileLyricsText(
      lyricsText,
      reconcileOptions(tabLinesAfterReplace(song, lyricsText, 0, 0, ""), (lineIndex) => lineIndex !== left),
    );
    onInsertTabBlock?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit, isMobile, isFocused, caretLineIndex]);

  // Free-text markers show only while the caret is inside their block (never when read-only).
  const freeTextActiveLines = new Set<number>();
  if (canEdit && isFocused && caretLineIndex !== null) {
    const roles = freeTextBlockRoles(lyricLines);
    let start = caretLineIndex;
    let end = caretLineIndex;
    if (roles[start] !== null) {
      while (roles[start - 1] === "inside") start--;
      while (roles[end] === "inside") end++;
    }
    for (let i = start; i <= end; i++) freeTextActiveLines.add(i);
  }

  // Flattened in song order (not per line) so a chord at the start of one line can still be
  // compared against the last chord of the previous line.
  const chordSlotOrder = song.flatMap((line) =>
    getLineCellSlots(line, merges, cells),
  );
  const previousChordNotes = previousChordNotesBySlot(
    chordSlotOrder,
    (slotId) => getCell(cells, "chords", slotId),
  );

  // Reharmonization: the slot whose popup is open, and what the popup needs about its neighbours.
  const [reharmonizationSlot, setReharmonizationSlot] = useState<string | null>(null);
  // The chord cell the popup is anchored to.
  const [reharmonizationAnchor, setReharmonizationAnchor] = useState<HTMLElement | null>(null);
  const reharmonizationContext = useMemo(() => {
    const chordOf = (slotId: string) => getCell(cells, "chords", slotId).trim();
    const noteOf = (slotId: string) => getCell(cells, "vocalNotes", slotId).trim();
    const written = chordSlotOrder.map(chordOf).filter((text) => text !== "");
    const melody = chordSlotOrder.map(noteOf).filter((text) => text !== "");
    // A key an admin fixed for the song replaces the inferred one.
    const fixedKey = parseKey(savedKey);
    const inferred = fixedKey ? { key: fixedKey } : inferKey(melody, written);
    const index = reharmonizationSlot ? chordSlotOrder.indexOf(reharmonizationSlot) : -1;
    if (index === -1 || !inferred) return null;
    const before = chordSlotOrder.slice(0, index).reverse().findIndex((id) => chordOf(id) !== "");
    const after = chordSlotOrder.slice(index + 1).findIndex((id) => chordOf(id) !== "");
    const previousIndex = before === -1 ? -1 : index - 1 - before;
    const nextIndex = after === -1 ? -1 : index + 1 + after;
    const from = previousIndex + 1;
    const to = nextIndex === -1 ? chordSlotOrder.length : nextIndex;
    const syllablesBetween = chordSlotOrder
      .slice(from, to)
      .filter((id) => parseMelodyNote(noteOf(id)) !== null).length;
    return {
      key: inferred.key,
      keyIsFixed: fixedKey !== null,
      written,
      previous: previousIndex === -1 ? null : chordOf(chordSlotOrder[previousIndex]!),
      next: nextIndex === -1 ? null : chordOf(chordSlotOrder[nextIndex]!),
      syllablesBetween,
      noteText: noteOf(reharmonizationSlot!),
      current: chordOf(reharmonizationSlot!),
    };
  }, [cells, chordSlotOrder, reharmonizationSlot, savedKey]);
  const reharmonizationNote = reharmonizationContext
    ? parseMelodyNote(reharmonizationContext.noteText)
    : null;

  // Drag state lives here, above every line, so a chord chip can be dragged from one line's
  // track row and dropped onto a slot in a different line — not just within the same line.
  const [dragSource, setDragSource] = useState<DragCell | null>(null);
  const [dropTarget, setDropTarget] = useState<DragCell | null>(null);

  // A drag that ends without having moved its note is, for a vocal note, the gesture that sets
  // its pitch direction indicator (see pitchDirectionFromDrag).
  const movedByDropRef = useRef(false);

  function handleDragStartCell(trackId: TrackId, slotId: string) {
    movedByDropRef.current = false;
    setDragSource({ trackId, slotId });
  }

  function handleDragEndCell(trackId: TrackId, slotId: string, delta: DragDelta | null) {
    const moved = movedByDropRef.current;
    movedByDropRef.current = false;
    setDragSource(null);
    setDropTarget(null);
    if (moved || trackId !== "vocalNotes" || !delta) return;
    const direction = pitchDirectionFromDrag(delta);
    if (direction) onDragPitchDirection(slotId, direction);
  }

  function handleDragEnterCell(trackId: TrackId, slotId: string) {
    if (!dragSource || dragSource.trackId !== trackId) return;
    setDropTarget({ trackId, slotId });
  }

  function handleDragLeaveCell(trackId: TrackId, slotId: string) {
    setDropTarget((current) =>
      current && current.trackId === trackId && current.slotId === slotId
        ? null
        : current,
    );
  }

  function handleDropCell(trackId: TrackId, slotId: string) {
    if (
      dragSource &&
      dragSource.trackId === trackId &&
      dragSource.slotId !== slotId
    ) {
      onMoveCellText(trackId, dragSource.slotId, slotId);
      movedByDropRef.current = true;
    }
    setDragSource(null);
    setDropTarget(null);
  }

  /** Reads back an edit the browser made to the DOM on its own, then rebuilds the lines from the
      resulting state. */
  function commitNativeEdit() {
    const root = rootRef.current;
    if (!root) return;
    const text = readDocument(root);
    // A keyboard ends compositions it changed nothing in (it picks up the word by the caret on its
    // own). Re-rendering for those would move the caret under it and start the cycle over.
    if (text === lyricsText) return;
    pendingCaret.current = captureCaret(root);
    nativeEditPending.current = true;
    // Typed `TAB`s stay lyrics: the line the caret leaves is converted on its own (see the effect).
    onReconcileLyricsText(text, {
      textLineIndexes: text.split("\n").flatMap((line, index) => (isTabLineText(line) && !song[index]?.tab ? [index] : [])),
    });
  }

  /** Splits an edit's `TAB` lines into blocks (by id, see `ReconcileOptions.tabIds`) and lyrics:
      a new one stays lyrics when `keepAsText` says so. */
  function reconcileOptions(lines: TabLineAfterEdit[], keepAsText: (lineIndex: number) => boolean): ReconcileOptions {
    const textLineIndexes = lines.filter((line) => line.id === null && keepAsText(line.lineIndex)).map((line) => line.lineIndex);
    return {
      textLineIndexes,
      tabIds: lines.filter((line) => !textLineIndexes.includes(line.lineIndex)).map((line) => line.id),
    };
  }

  /** Drops a line of the document, for a Partitura banner's remove button. */
  function removeLyricLine(index: number) {
    onReconcileLyricsText(lyricLines.filter((_, lineIndex) => lineIndex !== index).join("\n"));
  }

  /** How to rebuild the document after replacing `[start, end)` of `text`. A pasted `TAB` becomes
      a block at once; a typed one waits until its author leaves the line, and mobile makes none. */
  function editOptions(text: string, start: number, end: number, replacement: string, { typed }: { typed: boolean }) {
    return reconcileOptions(tabLinesAfterReplace(song, text, start, end, replacement), () => typed || isMobile);
  }

  /** Turns the current standalone `TAB` into its block without first adding the key that
      confirmed it. This keeps Space from changing it into `TAB `, and lets Tab remain the block
      shortcut instead of the BIS shortcut. */
  function confirmTypedTab(lineIndex: number): boolean {
    if (!canEdit || isMobile || song[lineIndex]?.tab || !isTabLineText(lyricLines[lineIndex] ?? "")) return false;
    onReconcileLyricsText(
      lyricsText,
      reconcileOptions(tabLinesAfterReplace(song, lyricsText, 0, 0, ""), (index) => index !== lineIndex),
    );
    onInsertTabBlock?.();
    return true;
  }

  function confirmTypedTabAtCaret(): boolean {
    const root = rootRef.current;
    const range = root ? captureSelectionRange(root) : null;
    if (!range || range.start.lineIndex !== range.end.lineIndex || range.start.offset !== range.end.offset) return false;
    return confirmTypedTab(range.start.lineIndex);
  }

  /** Puts the caret at `offset` of the edited text once it renders. Its line is known now, not at
      the next selectionchange, so leaving a typed `TAB`'s line converts it in this same render. */
  function placeCaretAfterEdit(newText: string, offset: number) {
    const caret = positionFromFlatOffset(newText.split("\n"), offset);
    pendingCaret.current = caret;
    setCaretLineIndex(caret.lineIndex);
  }

  /** A tab block's content as the ASCII ascii-tabs copies, or `null` when it isn't shown. */
  function tabText(lineId: string): string | null {
    const library = loadedAsciiTabs();
    const block = tabs[lineId];
    if (!showTabs || !library || !block) return null;
    return block.tabs.map((tab) => library.format(tab, { spacing: block.spacing })).join("\n\n");
  }

  /** The current selection as `[start, end)` offsets into the document text. */
  function selectedRange(root: HTMLElement) {
    const range = captureSelectionRange(root);
    if (!range) return null;
    const text = readDocument(root);
    const lines = text.split("\n");
    let start = flatOffset(lines, range.start);
    let end = flatOffset(lines, range.end);
    if (start > end) [start, end] = [end, start];
    return { text, start, end };
  }

  /** Replaces `[start, end)` of `text` with pasted text. Chords written on their own line above
      a lyric line become chords over its syllables. */
  function insertChordSheet(text: string, start: number, end: number, pasted: string, side?: TabSide) {
    const sheet = pasted.replace(/\r\n?/g, "\n");
    // Mobile never inserts a tab block: a pasted tablature stays text there.
    const segments = isMobile ? [] : splitAsciiTabs(sheet);
    if (segments.some((segment) => segment.kind === "tab")) {
      void loadAsciiTabs().then(({ parse }) => insertWithTabs(text, start, end, segments, parse, side));
      return;
    }
    const parsed = parseChordSheet(sheet, isLyricLineText);
    const inserted = side === "before" ? `${parsed.lyricsText}\n` : side === "after" ? `\n${parsed.lyricsText}` : parsed.lyricsText;
    const placements = side === "after" ? parsed.placements.map(placement => ({ ...placement, lineIndex: placement.lineIndex + 1 })) : parsed.placements;
    const newText = text.slice(0, start) + inserted + text.slice(end);
    placeCaretAfterEdit(newText, start + inserted.length - (side === "before" ? 1 : 0));
    const options = editOptions(text, start, end, inserted, { typed: false });
    if (placements.length > 0) {
      const startPosition = positionFromFlatOffset(newText.split("\n"), start);
      onPasteText(newText, startPosition.lineIndex, startPosition.offset, placements, options);
    } else {
      onReconcileLyricsText(newText, options);
    }
  }

  /** Pastes text that holds ASCII tablature: each run of staves becomes a tab block in its place,
      and the text around them is read as a chord sheet, as any other paste. */
  function insertWithTabs(
    text: string,
    start: number,
    end: number,
    segments: PasteSegment[],
    parse: (ascii: string) => TabBlockContent["tabs"][number],
    side?: TabSide,
  ) {
    const pieces: string[] = [];
    const placements: ChordPlacement[] = [];
    const blocks: { lineOffset: number; block: TabBlockContent }[] = [];
    let lineCount = 0;
    for (const segment of segments) {
      if (segment.kind === "tab") {
        blocks.push({ lineOffset: lineCount, block: { tabs: [parse(segment.ascii)] } });
        pieces.push(TAB_MARKER);
        lineCount += 1;
        continue;
      }
      const sheet = parseChordSheet(segment.text, isLyricLineText);
      for (const placement of sheet.placements) {
        placements.push({ ...placement, lineIndex: placement.lineIndex + lineCount });
      }
      pieces.push(sheet.lyricsText);
      lineCount += sheet.lyricsText.split("\n").length;
    }

    // A block takes a line of its own, even when pasted into the middle of one.
    let inserted = pieces.join("\n");
    const leadingBreak = side === "after" || (segments[0]!.kind === "tab" && text.slice(lineStartBoundary(text, start), start) !== "");
    if (leadingBreak) inserted = `\n${inserted}`;
    if (side === "before" || (segments.at(-1)!.kind === "tab" && text.slice(end, lineEndBoundary(text, end)) !== "")) inserted += "\n";

    const newText = text.slice(0, start) + inserted + text.slice(end);
    placeCaretAfterEdit(newText, start + inserted.length - (side === "before" ? 1 : 0));
    const startPosition = positionFromFlatOffset(newText.split("\n"), start);
    onPasteText(
      newText,
      startPosition.lineIndex,
      startPosition.offset,
      leadingBreak ? placements.map((placement) => ({ ...placement, lineIndex: placement.lineIndex + 1 })) : placements,
      editOptions(text, start, end, inserted, { typed: false }),
      blocks.map(({ lineOffset, block }) => ({
        lineIndex: startPosition.lineIndex + (leadingBreak ? 1 : 0) + lineOffset,
        block,
      })),
    );
  }

  /** A click on the document's empty space can leave the browser selection on the editing host
      itself (or outside it), rather than inside a lyric line. Give that click a real insertion
      point, so an empty document shows its caret and is immediately ready for typing. */
  function focusDocument() {
    const root = rootRef.current;
    if (!root) return;
    if (tabCaretRef.current) return;
    // Chrome fabricates a default selection anchored on the editing host itself as a side effect
    // of `.focus()`, with no real user intent behind it. Only trust the current selection when the
    // document was already focused before this call (e.g. as part of the very click that's
    // triggering this handler) — otherwise that fabricated default would stand in for a real caret
    // and the document would look focused without ever showing one.
    const wasAlreadyFocused = document.activeElement === root;
    root.focus({ preventScroll: true });
    if (wasAlreadyFocused && captureCaret(root)) return;
    restoreCaret(root, { lineIndex: 0, offset: 0 });
  }

  function isDocumentControl(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return false;
    const control = target.closest("button, input, select, textarea, a[href]");
    return control !== null && !control.hasAttribute("data-caret-surface");
  }

  /** Replaces `[start, end)` of the document text with `replacement`, entirely through our own
      text model, then hands the caret's target position to the post-render restore effect. */
  function replaceRange(start: number, end: number, replacement: string) {
    const root = rootRef.current;
    if (!root) return;
    const text = readDocument(root);
    const newText = text.slice(0, start) + replacement + text.slice(end);
    placeCaretAfterEdit(newText, start + replacement.length);
    onReconcileLyricsText(newText, editOptions(text, start, end, replacement, { typed: true }));
  }

  /** Whether deleting `[start, end)` of `text` would take part of a tab block, or the line break
      that keeps it on a line of its own. */
  function touchesTabBlock(text: string, start: number, end: number): boolean {
    const lines = text.split("\n");
    const starts = lineStarts(lines);
    return lines.some((line, index) => {
      const from = starts[index]!;
      return Boolean(song[index]?.tab) && start < from + line.length + 1 && end > from - 1;
    });
  }

  // A lyric row mixes React-owned structural elements (syllable spans, non-editable gap buttons)
  // with the browser's native contentEditable text editing. Letting the browser perform anything
  // beyond a single-character edit (deleting a selection, pressing Enter, select-all + Delete,
  // dragging text, undo/redo...) removes or rearranges those elements in the DOM directly; when
  // React then re-renders from updated state, it tries to clean up nodes the browser already
  // touched and crashes with "removeChild: not a child of this node". So every input type except a
  // single collapsed character insertion is intercepted here, its default action is cancelled, and
  // we rewrite the text ourselves — the DOM stays untouched until React re-renders it from the new
  // state, keeping the two in sync.
  function handleBeforeInput(event: InputEvent) {
    if (!canEdit) return;
    if ((event.target as HTMLElement).closest("[data-track]")) return;
    if (!event.cancelable || event.isComposing || event.inputType === "insertCompositionText") return;
    if (tabCaretRef.current) {
      event.preventDefault();
      if (event.inputType === "insertParagraph" || event.inputType === "insertLineBreak") insertAtTabSide("\n");
      else if (NATIVE_FAST_PATH_TYPES.has(event.inputType) && event.data) insertAtTabSide(event.data, /[\r\n]/.test(event.data));
      else if (event.inputType === "insertFromPaste" || event.inputType === "insertFromDrop") {
        insertAtTabSide(event.dataTransfer?.getData("text/plain") ?? "", true);
      }
      return;
    }
    const inputType = event.inputType;
    // A composing keyboard's text, or anything else the browser won't let us cancel, is left to
    // the browser; `commitNativeEdit` reads it back afterwards. Writing it ourselves as well
    // would type it twice (and a composition's `data` is the whole word so far, not one key).
    if (
      !event.cancelable ||
      event.isComposing ||
      inputType === "insertCompositionText"
    )
      return;

    const root = rootRef.current;
    if (!root) return;
    const selection = window.getSelection();
    const selected = selectedRange(root);
    if (!selection || !selected) return;

    event.preventDefault();

    const { text } = selected;
    let { start, end } = selected;

    // Phone keyboards paste their clipboard as typed text, not as a paste event. More than one
    // line is a paste all the same, chords included.
    const inserted =
      inputType === "insertFromPaste" || inputType === "insertFromDrop"
        ? (event.dataTransfer?.getData("text/plain") ?? "")
        : NATIVE_FAST_PATH_TYPES.has(inputType)
          ? (event.data ?? event.dataTransfer?.getData("text/plain") ?? "")
          : "";
    if (/[\r\n]/.test(inserted)) {
      suppressNextInput.current = true;
      insertChordSheet(text, start, end, inserted);
      return;
    }

    if (start === end) {
      // Collapsed selection: only a handful of input types tell us anything can be deleted or
      // inserted at the caret. Anything else (formatting commands, undo/redo, a drop with nothing
      // selected, ...) isn't something we can emulate safely, so it's swallowed as a no-op.
      switch (inputType) {
        case "deleteContentBackward":
          if (start === 0) return;
          start -= 1;
          break;
        case "deleteContentForward":
          if (end >= text.length) return;
          end += 1;
          break;
        case "deleteWordBackward":
          if (start === 0) return;
          start = wordBoundaryBackward(text, start);
          break;
        case "deleteWordForward":
          if (end >= text.length) return;
          end = wordBoundaryForward(text, end);
          break;
        case "deleteSoftLineBackward":
        case "deleteHardLineBackward":
          if (start === 0) return;
          start = lineStartBoundary(text, start);
          break;
        case "deleteSoftLineForward":
        case "deleteHardLineForward":
        case "deleteEntireSoftLine":
          if (end >= text.length) return;
          end = lineEndBoundary(text, end);
          break;
        case "insertParagraph":
        case "insertLineBreak":
        case "insertText":
        case "insertReplacementText":
        case "insertFromPaste":
        case "insertFromDrop":
          break;
        default:
          return;
      }
      // Backspace or Delete next to a tab block leaves it alone: deleting one takes selecting it.
      if (start !== end && touchesTabBlock(text, start, end)) return;
    }

    const replacement =
      inputType === "insertParagraph" || inputType === "insertLineBreak"
        ? "\n"
        : NATIVE_FAST_PATH_TYPES.has(inputType) ||
          inputType === "insertFromPaste" ||
          inputType === "insertFromDrop"
        ? inserted
        : "";
    suppressNextInput.current = true;
    replaceRange(start, end, replacement);
  }

  // Each lyric row is a flex layout sprinkled with non-editable `<button>` gap widgets (see
  // LineView), and browsers can't natively navigate the caret through that: ArrowLeft/Right first
  // "select" the atomic button before a second press moves past it (showing an oversized,
  // misplaced caret in between), and ArrowUp/Down have no real line boxes to walk so they drift
  // sideways instead. We sidestep all of that by driving the caret ourselves from the same
  // text-offset model commitNativeEdit()/restoreCaret already use, rather than letting the browser traverse
  // the DOM.
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    // This runs in the capture phase, before a tab block's grid sees the key: its arrows, Enter
    // and Tab move between frets, and moving the lyrics caret here would take the focus from it.
    if ((event.target as HTMLElement).closest("[data-tab-block]")) return;
    if (tabCaretRef.current && (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) && event.key !== "Enter") {
      if (event.key.startsWith("Arrow") || event.key.toLowerCase() === "a") setTabCaret(null);
    }
    if (tabCaretRef.current && event.key === "Tab") return;
    if (tabCaretRef.current && (event.key === "Backspace" || event.key === "Delete")) {
      event.preventDefault();
      return;
    }
    if (tabCaretRef.current && event.key.startsWith("Arrow") && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      moveFromTabSide(event.key === "ArrowRight" || event.key === "ArrowDown");
      return;
    }
    if (tabCaretRef.current && event.key === "Enter" && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      insertAtTabSide("\n");
      return;
    }

    // A standalone TAB becomes a block as soon as its author confirms it with any of the usual
    // line-leaving keys. Enter is handled below through the normal newline path; Tab and Space
    // must be intercepted before they turn into a BIS command or trailing whitespace.
    if (event.key === "Tab" || event.key === " ") {
      if (!event.nativeEvent.isComposing && !event.metaKey && !event.ctrlKey && !event.altKey && confirmTypedTabAtCaret()) {
        event.preventDefault();
        return;
      }
    }

    if (event.key === "Tab") {
      if (!canEdit || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey)
        return;
      if ((event.target as HTMLElement).closest("[data-track]")) return;
      const root = rootRef.current;
      const range = root ? captureSelectionRange(root) : null;
      if (!range) return;
      const lines = readDocument(root!).split("\n");
      let { start, end } = range;
      if (flatOffset(lines, start) > flatOffset(lines, end)) [start, end] = [end, start];
      event.preventDefault();
      onToggleBis(
        start.lineIndex,
        end.lineIndex,
        event.shiftKey,
      );
      return;
    }

    // Some Chromium keyboard paths don't emit a cancellable `beforeinput` event for Enter in a
    // contentEditable host. Handle the key itself as a fallback so it follows the same document
    // model route as the `insertParagraph` branch below.
    if (event.key === "Enter") {
      if (
        !canEdit ||
        event.nativeEvent.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if ((event.target as HTMLElement).closest("[data-track]")) return;

      const root = rootRef.current;
      if (!root) return;
      const range = captureSelectionRange(root);
      if (!range) return;

      const lines = readDocument(root).split("\n");
      let start = flatOffset(lines, range.start);
      let end = flatOffset(lines, range.end);
      if (start > end) [start, end] = [end, start];

      event.preventDefault();
      replaceRange(start, end, "\n");
      return;
    }

    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown"
    ) {
      return;
    }
    if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
      return;
    if ((event.target as HTMLElement).closest("[data-track]")) return;

    const root = rootRef.current;
    if (!root) return;
    const selection = window.getSelection();
    if (!selection || !selection.isCollapsed) return;

    const caret = captureCaret(root);
    if (!caret) return;

    const lines = Array.from(
      root.querySelectorAll<HTMLElement>("[data-lyrics-line]"),
    );
    const currentText = lineText(lines[caret.lineIndex]);

    let lineIndex = caret.lineIndex;
    let offset = caret.offset;

    if (event.key === "ArrowLeft") {
      if (offset > 0) offset -= 1;
      else if (lineIndex > 0) {
        lineIndex -= 1;
        offset = lineText(lines[lineIndex]).length;
      } else return;
    } else if (event.key === "ArrowRight") {
      if (offset < currentText.length) offset += 1;
      else if (lineIndex < lines.length - 1) {
        lineIndex += 1;
        offset = 0;
      } else return;
    } else if (event.key === "ArrowUp") {
      if (lineIndex === 0) return;
      lineIndex -= 1;
      offset = Math.min(offset, lineText(lines[lineIndex]).length);
    } else {
      if (lineIndex >= lines.length - 1) return;
      lineIndex += 1;
      offset = Math.min(offset, lineText(lines[lineIndex]).length);
    }

    if (isTabLine(lines[lineIndex]!) && canEdit && !isMobile && showTabs) {
      event.preventDefault();
      focusTabSide(song[lineIndex]!.id, event.key === "ArrowLeft" || event.key === "ArrowUp" ? "after" : "before");
      return;
    }
    // Hidden or read-only blocks retain the existing text-only navigation.
    const step = lineIndex < caret.lineIndex ? -1 : 1;
    while (lines[lineIndex] && isTabLine(lines[lineIndex]!)) lineIndex += step;
    const target = lines[lineIndex];
    if (!target) {
      event.preventDefault();
      return;
    }
    if (lineIndex !== caret.lineIndex && event.key === "ArrowLeft") offset = lineText(target).length;
    else if (lineIndex !== caret.lineIndex && event.key === "ArrowRight") offset = 0;
    else offset = Math.min(offset, lineText(target).length);

    event.preventDefault();
    restoreCaret(root, { lineIndex, offset });
  }

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (root && nativeEditPending.current) {
      nativeEditPending.current = false;
      const stale = staleLyricLines(root, lyricsText);
      if (stale === "all") {
        setDomGeneration((generation) => generation + 1);
        return;
      }
      if (stale.length > 0) {
        setLineGenerations((generations) => {
          const next = { ...generations };
          for (const index of stale) {
            const id = song[index]?.id;
            if (id) next[id] = (next[id] ?? 0) + 1;
          }
          return next;
        });
        return;
      }
    }
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    const virtualCaret = tabCaretRef.current;
    if (root && virtualCaret) {
      // Reanchor after an insertion or undo so modified native selections start at the same
      // boundary as the visible cursor, even when the block moved to another line.
      focusTabSide(virtualCaret.lineId, virtualCaret.side);
      return;
    }
    if (!root || !caret) return;
    // Setting the selection again, even to where it already is, makes a phone keyboard drop the
    // word it was working on.
    const current = captureCaret(root);
    if (current?.lineIndex === caret.lineIndex && current.offset === caret.offset) return;
    restoreCaret(root, caret);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song, domGeneration, lineGenerations]);

  // Land the caret in the editor as soon as the page loads, so a new user can start typing
  // immediately instead of having to click into the document first.
  useLayoutEffect(() => {
    if (autoFocus) focusDocument();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React's synthetic `onBeforeInput` does not receive native deletion events in every browser
  // (including Chromium's deleteContentBackward for a Cmd/Ctrl+A selection). Listening on the
  // editing host itself guarantees that cancelling the event happens before the browser removes
  // React-managed elements from the DOM.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.addEventListener("beforeinput", handleBeforeInput);
    return () => root.removeEventListener("beforeinput", handleBeforeInput);
  });

  return (
    <div className="song-wrapper">
      {showChordDiagrams && <SongChordDiagrams song={song} cells={cells} merges={merges} />}
      <div
        ref={rootRef}
        className={
          "song" +
          (song.length === 0 ? " song--empty" : "") +
          (!hasVisibleAnnotations ? " song--annotations-hidden" : "") +
          (isFocused && tabCaret ? " song--tab-caret" : "") +
          (!showUnderline ? " song--underline-hidden" : "")
        }
        contentEditable={canEdit}
        suppressContentEditableWarning
        spellCheck={false}
        // Only an editing host is a text field. When reading, the lyrics are plain text, and an
        // aria-label on a role-less div is ignored by screen readers (and flagged by audits).
        role={canEdit ? "textbox" : undefined}
        aria-multiline={canEdit ? true : undefined}
        aria-label={canEdit ? "Letra de la canción" : undefined}
        tabIndex={canEdit ? 0 : undefined}
        onFocus={(event) => {
          // React focus events bubble from chord/note inputs too; only the editing host itself
          // should establish a lyric caret.
          if (event.target !== event.currentTarget) return;
          // A pointerdown on a passive annotation surface has already chosen an exact lyric
          // position. Do not briefly manufacture the default first-line caret before restoring it.
          // Nor while a press is under way at all: a phone focuses the document before it places
          // the caret where the finger is, and the caret the press didn't place yet would be put
          // at the start of the song. The click that ends the press settles it (see `onClick`).
          if (!selectionGesture.current) focusDocument();
          setIsFocused(true);
          setCaretLineIndex(
            captureCaret(event.currentTarget)?.lineIndex ?? null,
          );
        }}
        onBlur={(event) => {
          if (event.target === event.currentTarget) {
            setIsFocused(false);
            setTabCaret(null);
          }
        }}
        onPointerDownCapture={(event) => {
          if ((event.target as HTMLElement).closest("[data-tab-side]")) return;
          setTabCaret(null);
          if (event.button !== 0) return;
          const root = rootRef.current;
          const managed =
            canEdit &&
            root !== null &&
            !isDocumentControl(event.target) &&
            isPassiveCaretSurface(root, event.target);
          const gesture: NonNullable<typeof selectionGesture.current> = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            moved: false,
            managed,
            anchor: null,
          };
          selectionGesture.current = gesture;
          if (!managed || !root) return;

          const position = caretForClick(root, event.target, event.clientX, event.clientY);
          if (!position) return;
          // Prevent Chrome from painting its transient first-line caret, then immediately place
          // the intended one. Pointer capture lets an edge-zone drag keep extending selection
          // even when the pointer travels diagonally out of that tiny target.
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          root.focus({ preventScroll: true });
          restoreCaret(root, position);
          const selection = window.getSelection();
          if (selection?.anchorNode) {
            gesture.anchor = {
              node: selection.anchorNode,
              offset: selection.anchorOffset,
            };
          }
          setCaretLineIndex(position.lineIndex);
        }}
        onPointerMoveCapture={(event) => {
          const gesture = selectionGesture.current;
          if (!gesture || gesture.pointerId !== event.pointerId) return;
          // A small threshold ignores pointer jitter on a normal click while reliably recognizing
          // a drag that produced a text range.
          if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 2) {
            gesture.moved = true;
          }
          if (!gesture.managed || !gesture.moved || !gesture.anchor) return;
          const root = rootRef.current;
          if (!root) return;
          event.preventDefault();
          const position = caretForClick(root, root, event.clientX, event.clientY);
          if (!position) return;
          restoreCaret(root, position);
          const selection = window.getSelection();
          if (selection?.anchorNode) {
            selection.setBaseAndExtent(
              gesture.anchor.node,
              gesture.anchor.offset,
              selection.anchorNode,
              selection.anchorOffset,
            );
          }
        }}
        onPointerCancelCapture={() => {
          selectionGesture.current = null;
        }}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("[data-tab-side]")) return;
          setTabCaret(null);
          const gesture = selectionGesture.current;
          const pointerMoved = gesture?.moved ?? false;
          selectionGesture.current = null;
          if (event.detail >= 3) {
            const line = (event.target as HTMLElement).closest(
              "[data-lyrics-line]",
            );
            const root = rootRef.current;
            if (line && root) {
              const lineIndex = Array.from(
                root.querySelectorAll<HTMLElement>("[data-lyrics-line]"),
              ).indexOf(line as HTMLElement);
              if (lineIndex !== -1) {
                selectLine(root, lineIndex);
                return;
              }
            }
          }
          if (isDocumentControl(event.target)) return;
          const root = rootRef.current;
          // Pointerdown already placed the caret, or extended a selection, for passive editor
          // chrome. Running the old click-time correction again would cause a visible jump.
          if (gesture?.managed) return;
          if (
            event.detail === 1 &&
            shouldPreserveTextSelection(
              window.getSelection(),
              pointerMoved,
              event.shiftKey,
            )
          ) {
            return;
          }
          if (
            event.detail === 1 &&
            canEdit &&
            root &&
            isPassiveCaretSurface(root, event.target)
          ) {
            const position = caretForClick(
              root,
              event.target,
              event.clientX,
              event.clientY,
            );
            if (position) {
              root.focus({ preventScroll: true });
              restoreCaret(root, position);
              setCaretLineIndex(position.lineIndex);
              return;
            }
          }
          focusDocument();
        }}
        onInput={(event) => {
          if (!canEdit) return;
          if ((event.target as HTMLElement).closest("[data-track]")) return;
          if (suppressNextInput.current) {
            suppressNextInput.current = false;
            return;
          }
          // Re-rendering mid-composition would pull the word out from under the keyboard.
          if ((event.nativeEvent as InputEvent).isComposing || composing.current)
            return;
          commitNativeEdit();
        }}
        onCompositionStart={(event) => {
          if (!canEdit) return;
          if ((event.target as HTMLElement).closest("[data-track]")) return;
          // IME input is not cancellable. Give it a real lyric row before it begins writing,
          // then let the existing native composition flow keep the in-progress word intact.
          if (tabCaretRef.current) flushSync(() => insertAtTabSide(""));
          const root = rootRef.current;
          composing.current = true;
          compositionStart.current = root ? selectedRange(root) : null;
        }}
        onCompositionEnd={(event) => {
          if (!canEdit) return;
          if ((event.target as HTMLElement).closest("[data-track]")) return;
          const before = compositionStart.current;
          composing.current = false;
          compositionStart.current = null;
          if (before && /[\r\n]/.test(event.data)) {
            insertChordSheet(before.text, before.start, before.end, event.data);
            setDomGeneration((generation) => generation + 1);
            return;
          }
          commitNativeEdit();
        }}
        onKeyDownCapture={handleKeyDown}
        onCopy={(event) => {
          if ((event.target as HTMLElement).closest("[data-track]")) return;
          const root = rootRef.current;
          if (!root) return;
          const range = captureSelectionRange(root);
          if (!range) return;
          const lines = readDocument(root).split("\n");
          let { start, end } = range;
          if (flatOffset(lines, start) > flatOffset(lines, end))
            [start, end] = [end, start];
          event.clipboardData.setData(
            "text/plain",
            clipboardTextForRange(song, cells, merges, lines, start, end, tabText),
          );
          event.preventDefault();
        }}
        onCut={(event) => {
          if ((event.target as HTMLElement).closest("[data-track]")) return;
          const root = rootRef.current;
          if (!root) return;
          const range = captureSelectionRange(root);
          if (!range) return;
          const lines = readDocument(root).split("\n");
          let { start, end } = range;
          let startFlat = flatOffset(lines, start);
          let endFlat = flatOffset(lines, end);
          if (startFlat > endFlat) {
            [start, end] = [end, start];
            [startFlat, endFlat] = [endFlat, startFlat];
          }
          event.clipboardData.setData(
            "text/plain",
            clipboardTextForRange(song, cells, merges, lines, start, end, tabText),
          );
          event.preventDefault();
          if (!canEdit) return;
          replaceRange(startFlat, endFlat, "");
        }}
        onPaste={(event) => {
          if ((event.target as HTMLElement).closest("[data-track]")) return;
          if (!canEdit) return;
          event.preventDefault();
          if (tabCaretRef.current) {
            insertAtTabSide(event.clipboardData.getData("text/plain"), true);
            return;
          }
          const root = rootRef.current;
          if (!root) return;
          const selected = selectedRange(root);
          if (!selected) return;
          insertChordSheet(
            selected.text,
            selected.start,
            selected.end,
            event.clipboardData.getData("text/plain"),
          );
        }}
      >
        <Fragment key={domGeneration}>
        {song.length === 0 ? (
          <div className="syllable-row document-empty-line" data-lyrics-line>
            <br data-empty-line-caret />
            {isFocused ? (
              <span className="lyric-caret" contentEditable={false} aria-hidden="true" />
            ) : null}
          </div>
        ) : null}
        {song.map((line, index) =>
          line.tab ? (
            <TabLineView
              key={line.id}
              lineId={line.id}
              block={tabs[line.id] ?? EMPTY_TAB_BLOCK}
              visible={showTabs}
              readOnly={!canEdit}
              caretSide={isFocused && tabCaret?.lineId === line.id ? tabCaret.side : null}
              onFocusSide={canEdit && !isMobile ? side => focusTabSide(line.id, side) : undefined}
              onSetTabBlock={onSetTabBlock}
              onSetTabSpacing={onSetTabSpacing}
              onRemoveTabBlock={onRemoveTabBlock}
            />
          ) : (
          <LineView
            key={`${line.id}:${lineGenerations[line.id] ?? 0}`}
            line={line}
            lineNumber={index + 1}
            verseAnnotation={verseAnnotations?.get(line.id)}
            bisRule={bisStyles.get(index)}
            bisMarker={BIS_AT_LINE_END.test(lyricLines[index] ?? "")}
            tabCandidate={canEdit && !isMobile && isTabLineText(lyricLines[index] ?? "")}
            freeTextActive={freeTextActiveLines.has(index)}
            onRemovePartituraLink={canEdit && !isMobile ? () => removeLyricLine(index) : undefined}
            trailingWhitespace={lyricLines[index]?.match(/\s+$/)?.[0] ?? ""}
            merges={merges}
            showUnderline={showUnderline}
            tracks={tracks}
            cells={cells}
            chordVariants={chordVariants}
            pitchDirections={pitchDirections}
            previousChordNotes={previousChordNotes}
            onSetCellText={onSetCellText}
            onSetChordVariant={onSetChordVariant}
            onToggleMerge={onToggleMerge}
            readOnly={!canEdit}
            chordsDraggable={canMoveChords && !isMobile}
            onSelectReharmonizationSlot={
              reharmonization
                ? (slotId, anchor) => {
                    setReharmonizationSlot(slotId);
                    setReharmonizationAnchor(anchor);
                  }
                : undefined
            }
            showEmptyCaret={isFocused && caretLineIndex === index}
            dragSource={dragSource}
            dropTarget={dropTarget}
            onDragStartCell={handleDragStartCell}
            onDragEndCell={handleDragEndCell}
            onDragEnterCell={handleDragEnterCell}
            onDragLeaveCell={handleDragLeaveCell}
            onDropCell={handleDropCell}
          />
          ),
        )}
        </Fragment>
      </div>
      {song.length === 0 && placeholder ? (
        <div className="song-placeholder" aria-hidden="true">
          {placeholder}
        </div>
      ) : null}
      {reharmonization && reharmonizationContext && reharmonizationNote !== null && reharmonizationAnchor ? (
        <ReharmonizationPopup
          anchor={reharmonizationAnchor}
          onClose={() => setReharmonizationSlot(null)}
          noteText={reharmonizationContext.noteText}
          notePitchClass={reharmonizationNote}
          songKey={reharmonizationContext.key}
          keyIsFixed={reharmonizationContext.keyIsFixed}
          onChangeKey={onChangeSongKey ? (key) => onChangeSongKey(key ? serializeKey(key) : null) : undefined}
          previous={reharmonizationContext.previous}
          next={reharmonizationContext.next}
          syllablesBetween={reharmonizationContext.syllablesBetween}
          writtenChords={reharmonizationContext.written}
          currentChord={reharmonizationContext.current}
          onWriteChord={(text) => onSetCellText("chords", reharmonizationSlot!, text)}
        />
      ) : null}
      {youtubeUrl ? <YoutubeEmbed url={youtubeUrl} /> : null}
      {footer}
      {showHelp ? <EditorHelp showReharmonization={helpShowsReharmonization} /> : null}
    </div>
  );
}

interface TabLineViewProps {
  caretSide: TabSide | null;
  onFocusSide?: (side: TabSide) => void;
  lineId: string;
  block: TabBlockContent;
  /** Hidden, the line stays in the document (its `TAB` marker keeps every line index in step)
      but draws nothing, and ascii-tabs isn't loaded for it. */
  visible: boolean;
  readOnly: boolean;
  onSetTabBlock?: (lineId: string, block: TabBlockContent) => void;
  onSetTabSpacing?: (lineId: string, spacing: number) => void;
  onRemoveTabBlock?: (lineId: string) => void;
}

/** A tab block's line: a non-editable island in the lyrics, read back as its `TAB` marker. */
function TabLineView({
  lineId,
  block,
  visible,
  readOnly,
  caretSide,
  onFocusSide,
  onSetTabBlock,
  onSetTabSpacing,
  onRemoveTabBlock,
}: TabLineViewProps) {
  // Mobile is read-only for tab blocks too, even in an editor that lets a phone edit lyrics.
  const isMobile = useIsMobile();
  const focusSide = visible && !readOnly && !isMobile ? onFocusSide : undefined;
  return (
    <div className="line line--tab" hidden={!visible}>
      <div className="tab-line" data-lyrics-line data-tab-line data-tab-id={lineId} contentEditable={false}>
        <TabSideButton side="before" selected={caretSide === "before"} onFocusSide={focusSide} />
        {visible ? (
          <TabBlock
            block={block}
            readOnly={readOnly || isMobile}
            onChange={(tabs) => onSetTabBlock?.(lineId, { ...block, tabs })}
            onSpacingChange={(spacing) => onSetTabSpacing?.(lineId, spacing)}
            onRemove={() => onRemoveTabBlock?.(lineId)}
            onExit={!readOnly && !isMobile ? onFocusSide : undefined}
          />
        ) : null}
        <TabSideButton side="after" selected={caretSide === "after"} onFocusSide={focusSide} />
      </div>
    </div>
  );
}

function TabSideButton({ side, selected, onFocusSide }: {
  side: TabSide;
  selected: boolean;
  onFocusSide?: (side: TabSide) => void;
}) {
  if (!onFocusSide) return null;
  return (
    <button
      type="button"
      className={`tab-side tab-side--${side}`}
      data-tab-side={side}
      aria-label={side === "before" ? "Antes de la tablatura" : "Después de la tablatura"}
      aria-pressed={selected}
      onPointerDown={event => event.preventDefault()}
      onClick={() => onFocusSide(side)}
    >
      {selected ? <span className="lyric-caret" aria-hidden="true" /> : null}
    </button>
  );
}
