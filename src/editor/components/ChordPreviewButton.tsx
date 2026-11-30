import * as Popover from "@radix-ui/react-popover";
import { createLucideIcon } from "lucide-react";
import { findChordShape } from "../../core/findChordShape";
import { getChordPositions } from "../../core/chordPositions";
import { ChordDiagram } from "./ChordDiagram";

/** lucide's `guitar-electric`, which the installed lucide-react release doesn't ship yet. */
const GuitarElectric = createLucideIcon("guitar-electric", [
  ["path", { d: "m12.172 11.828 4.242-4.242", key: "a" }],
  [
    "path",
    {
      d: "M16.414 7.586A2 2 0 0017 6.172V5a2 2 0 011.177-1.823L20.59 2.09a1 1 0 011.32 1.32l-1.088 2.412A2 2 0 0119 7h-1a2 2 0 00-1.586.586",
      key: "b",
    },
  ],
  ["path", { d: "m6 16 2 2", key: "c" }],
  [
    "path",
    {
      d: "M8.23 9.85a3 3 0 011.28-1.454 1 1 0 011.496.815 4 4 0 003.783 3.783 1 1 0 01.815 1.496 3 3 0 01-1.454 1.28l-.92.38A2 2 0 0012 18a4 4 0 01-4 4 6 6 0 01-6-6 4 4 0 014-4 2 2 0 001.85-1.23z",
      key: "d",
    },
  ],
]);

/** An icon button that opens a small popover with the chord's diagram, without closing the popup it sits in.
 *  Renders nothing for chords with no known fingering. */
export function ChordPreviewButton({ chord, className }: { chord: string; className?: string }) {
  const shape = findChordShape(chord);
  if (!shape) return null;
  const [first] = getChordPositions(shape);
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        className={`preview-icon-button${className ? ` ${className}` : ""}`}
        aria-label={`Ver diagrama de ${chord}`}
      >
        <GuitarElectric size={16} className="preview-icon" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="chord-preview"
          side="right"
          align="center"
          sideOffset={8}
          collisionPadding={12}
          aria-label={`Diagrama del acorde ${chord}`}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <figure className="chord-preview__figure">
            <figcaption>{chord}</figcaption>
            <ChordDiagram shape={first ?? shape} />
          </figure>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
