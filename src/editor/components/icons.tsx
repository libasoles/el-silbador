/** Minimal line icons for the lateral track toolbar, sized to inherit color/currentColor. */

/** Icons sourced from lucide-react instead of hand-drawn here, kept behind this module so every
 *  other component still imports icons from a single place. */
export { Trash2 as TrashIcon } from "lucide-react";
export { Pencil as EditIcon } from "lucide-react";
export { CheckCircle2 as CheckCircleIcon } from "lucide-react";
export { Info as InfoIcon } from "lucide-react";
export { Lock as PrivacyLockedIcon } from "lucide-react";
export { ChevronLeft as ChevronLeftIcon } from "lucide-react";
export { ChevronRight as ChevronRightIcon } from "lucide-react";
export { Mail as MailIcon } from "lucide-react";
export { Menu as MenuIcon } from "lucide-react";
export { ArrowUp as ArrowUpIcon } from "lucide-react";
export { ArrowDown as ArrowDownIcon } from "lucide-react";
export { LockKeyhole as PrivacyIcon } from "lucide-react";
export { X as RemoveIcon } from "lucide-react";
export { ExternalLink as ExternalLinkIcon } from "lucide-react";
export { Link as LinkIcon } from "lucide-react";

/** A deliberately detached shackle makes the public-state lock unmistakably open at toolbar size. */
export function PrivacyUnlockedIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V6a4 4 0 0 1 7.2-2.4" />
    </svg>
  );
}

/** The Silbador mark: a singer with the sound of their voice. */
export function SilbadorIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {/* Opaque silhouette behind the strokes, same colour as the page background, so content
          scrolling under the fixed logo doesn't show through the hollow drawing. */}
      <g style={{ fill: "var(--bg)" }} stroke="none">
        <path d="M13.5 27C12.6 22.2 13.8 17.3 17.1 13.8C20.2 10.5 24.9 8.8 30.1 9.1C35.2 9.4 39.1 12.2 44.4 13.6C47.5 14.4 50.6 14.6 53.3 13.9C52.3 16.2 50.2 18.1 47.4 19.3C42.3 21.5 35.1 20.5 29.1 17.6C27.1 21.9 22.8 25.7 17.5 27.4" />
        <path d="M16.5 26.7C13.2 25.8 10.7 27.6 10.8 31C10.9 34.5 13.7 36.5 17.2 35.6" />
        <path d="M17.4 27.2C17.6 33.5 19.8 38.6 23.8 41.6C27.2 44.1 31.7 45.1 35.9 44.1C43.3 42.4 47.8 36.3 48.1 27.8L48.1 20" />
        <path d="M17.5 27.4L29.1 17.6L47.4 19.3L48.1 27.8Z" />
        <path d="M48 23.2H59.2V38H48Z" />
      </g>
      <path d="M13.5 27C12.6 22.2 13.8 17.3 17.1 13.8C20.2 10.5 24.9 8.8 30.1 9.1C35.2 9.4 39.1 12.2 44.4 13.6C47.5 14.4 50.6 14.6 53.3 13.9C52.3 16.2 50.2 18.1 47.4 19.3C42.3 21.5 35.1 20.5 29.1 17.6C27.1 21.9 22.8 25.7 17.5 27.4" />
      <path d="M16.5 26.7C13.2 25.8 10.7 27.6 10.8 31C10.9 34.5 13.7 36.5 17.2 35.6" />
      <path d="M17.4 27.2C17.6 33.5 19.8 38.6 23.8 41.6C27.2 44.1 31.7 45.1 35.9 44.1C43.3 42.4 47.8 36.3 48.1 27.8L48.1 20" />
      <path d="M23.4 30.4C24.3 28.7 26.7 28.7 27.7 30.4" />
      <path d="M36.5 30.4C37.5 28.7 39.9 28.7 40.8 30.4" />
      <path
        strokeWidth="1.75"
        d="M38.8 35.3C40.1 34.7 41.2 35.2 41.2 36.1C41.2 36.8 40.6 37.2 39.9 37.3C40.7 37.4 41.3 37.9 41.3 38.6C41.3 39.5 40.1 40 38.9 39.5"
      />
      <g strokeWidth="1.75">
        <ellipse cx="53.2" cy="29.1" rx="1.45" ry="1.05" />
        <path d="M54.5 28.6V23.9L57.1 25.7" />
        <ellipse cx="52.7" cy="36.4" rx="1.35" ry="1" />
        <ellipse cx="57.1" cy="35.1" rx="1.35" ry="1" />
        <path d="M54 36V31.4L58.4 30.1V34.7" />
        <path d="M54 31.4L58.4 30.1" />
      </g>
    </svg>
  );
}

/** Instagram's camera, hand-drawn like the Silbador mark: uneven outlines whose ends overshoot.
 *  Lucide no longer ships brand icons. */
export function InstagramIcon() {
  return (
    <svg
      viewBox="0 0 64 64"
      width="32"
      height="32"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {/* Filled so content scrolling under the fixed icon doesn't show through. */}
      <path
        fill="#fff"
        d="M20.5 8.6C28.4 7.5 37.2 7.7 44.6 8.5C51.6 9.2 55.3 13.1 55.8 19.8C56.4 27.6 56.2 36.4 55.4 44.2C54.7 51.2 50.9 55 44 55.5C36 56.2 27.4 56.3 19.8 55.4C12.9 54.6 9 51 8.5 44.3C7.8 36.5 7.9 27.4 8.8 19.6C9.6 12.6 13.8 8.9 22.8 7.4"
      />
      <path d="M33.6 20.4C26.4 19.6 20.6 24.7 20.3 31.6C20 38.7 25.2 43.9 32.1 43.8C39 43.7 44 38.5 43.7 31.7C43.4 25.2 38.6 20.6 30.7 21.2" />
      <path d="M45.6 17.2C46.5 16.7 47.6 17.4 47.4 18.4C47.2 19.4 45.8 19.5 45.4 18.6" />
    </svg>
  );
}

/** Same illustration as src/assets/03-neutral.svg (used by NotFound), inlined so it can inherit
 *  currentColor like the other empty-state marks — an <img>'s SVG content can't do that. */
export function NeutralIllustrationIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M13.5 27C12.6 22.2 13.8 17.3 17.1 13.8C20.2 10.5 24.9 8.8 30.1 9.1C35.2 9.4 39.1 12.2 44.4 13.6C47.5 14.4 50.6 14.6 53.3 13.9C52.3 16.2 50.2 18.1 47.4 19.3C42.3 21.5 35.1 20.5 29.1 17.6C27.1 21.9 22.8 25.7 17.5 27.4" />
      <path d="M16.5 26.7C13.2 25.8 10.7 27.6 10.8 31C10.9 34.5 13.7 36.5 17.2 35.6" />
      <path d="M17.4 27.2C17.6 33.5 19.8 38.6 23.8 41.6C27.2 44.1 31.7 45.1 35.9 44.1C43.3 42.4 47.8 36.3 48.1 27.8L48.1 20" />
      <circle cx="25.5" cy="31.1" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="39.1" cy="31.1" r="1.15" fill="currentColor" stroke="none" />
      <path d="M29.7 37.9H34.9" />
    </svg>
  );
}

export function ChordIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m11.9 12.1 4.514-4.514" />
      <path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z" />
      <path d="m6 16 2 2" />
      <path d="M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z" />
    </svg>
  );
}

/** The words "sol", "mi", "do" stacked top to bottom — the same order the notes track itself
 *  shows a chord's notes in. */
export function NoteStackIcon({ boldNotes }: { boldNotes?: readonly string[] } = {}) {
  const isBold = (note: string) => boldNotes?.includes(note) ?? true;
  return (
    <svg viewBox="0 0 24 36" width="24" height="36" aria-hidden="true" focusable="false">
      <text
        x="12"
        y="5"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="12"
        fontWeight={isBold("sol") ? "700" : "500"}
        letterSpacing="-0.5"
        fill="currentColor"
      >
        sol
      </text>
      <text
        x="12"
        y="18"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="12"
        fontWeight={isBold("mi") ? "700" : "500"}
        fill="currentColor"
      >
        mi
      </text>
      <text
        x="12"
        y="31"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="12"
        fontWeight={isBold("do") ? "700" : "500"}
        fill="currentColor"
      >
        do
      </text>
    </svg>
  );
}

/** The word "TAB", the same word an author types to insert a tab block. Like `NoteStackIcon`, a
 *  text icon rather than a lucide one. */
export function TabsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <text
        x="12"
        y="12"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="10"
        fontWeight="700"
        letterSpacing="-0.3"
        fill="currentColor"
      >
        TAB
      </text>
    </svg>
  );
}

/** A pair of eighth notes — the sung melody, as opposed to the chord shape (ChordIcon) or the
 *  chord's constituent note names (NoteStackIcon). */
export function MelodyNoteIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M9 18V5l10-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="16" cy="16" r="3" />
    </svg>
  );
}

export function UnderlineIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 3v7a6 6 0 0 0 12 0V3" />
      <line x1="4" y1="21" x2="20" y2="21" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 15V3" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

export function SaveIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </svg>
  );
}

/** A rotating arc, spun by the `.spinner-icon` CSS animation while a save is in flight. */
export function ForkIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M16 3h5v5" />
      <path d="M8 3H3v5" />
      <path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3" />
      <path d="m15 9 6-6" />
    </svg>
  );
}

export function SpinnerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      className="spinner-icon"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.8-4.8" />
    </svg>
  );
}

export function StarIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 3.2 14.7 9l6.3.6-4.7 4.2 1.4 6.2L12 16.9 6.3 20l1.4-6.2-4.7-4.2L9.3 9z" />
    </svg>
  );
}

export function PlusIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function XIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function YoutubeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5A2.7 2.7 0 0 0 2.4 7.2 28 28 0 0 0 2 12a28 28 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 22 12a28 28 0 0 0-.4-4.8Z" />
      <path d="m10 9.5 5 2.5-5 2.5Z" />
    </svg>
  );
}

export function LogInIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m10 17 5-5-5-5" />
      <path d="M15 12H3" />
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    </svg>
  );
}

export function LogOutIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    </svg>
  );
}

export function AlertCircleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  );
}

export function DotIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

const ICONS_BY_TRACK: Record<string, typeof ChordIcon> = {
  chords: ChordIcon,
  chordNotes: NoteStackIcon,
  vocalNotes: MelodyNoteIcon,
};

export function TrackIcon({ trackId }: { trackId: string }) {
  const Icon = ICONS_BY_TRACK[trackId] ?? DotIcon;
  return <Icon />;
}
