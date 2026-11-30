import * as Popover from "@radix-ui/react-popover";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { readReharmonizationModes, saveReharmonizationModes } from "../reharmonizationStorage";
import {
  ALL_KEYS,
  keyName,
  parseKey,
  serializeKey,
  suggestChords,
  type Suggestion,
  type SongKey,
  type SuggestionMode,
} from "../../core/reharmonization";
import { ChordPreviewButton } from "./ChordPreviewButton";
import { InfoPopover } from "./InfoPopover";
import { TrashIcon, XIcon } from "./icons";
import "./ReharmonizationPopup.css";

const MODES: { mode: SuggestionMode; label: string }[] = [
  { mode: 1, label: "Triadas" },
  { mode: 2, label: "Extensión armónica por melodía" },
  { mode: 3, label: "Extensión armónica por acordes" },
  { mode: 4, label: "Progresión II-V-I" },
];

export interface ReharmonizationPopupProps {
  /** The chord cell the popup hangs from. */
  anchor: HTMLElement;
  onClose: () => void;
  /** The vocal note of the selected syllable, as written (e.g. "fa#"), and its pitch class. */
  noteText: string;
  notePitchClass: number;
  songKey: SongKey;
  previous: string | null;
  next: string | null;
  /** Metric syllables with a note between the previous and next chord. */
  syllablesBetween: number;
  writtenChords: readonly string[];
  /** The chord currently written on the selected syllable ("" when none). */
  currentChord: string;
  /** Writes (or, with "", removes) the chord on the selected syllable. */
  onWriteChord: (text: string) => void;
  /** The key was fixed by an admin (saved with the song) rather than inferred. */
  keyIsFixed?: boolean;
  /** Fixes the key (or, with null, goes back to inferring it). Admins only; omitted otherwise. */
  onChangeKey?: (key: SongKey | null) => void;
}

/** The popup opened by clicking the chord slot of a syllable that has a vocal note while reharmonization is on, anchored to that slot. */
export function ReharmonizationPopup({
  anchor,
  onClose,
  noteText,
  notePitchClass,
  songKey,
  previous,
  next,
  syllablesBetween,
  writtenChords,
  currentChord,
  onWriteChord,
  keyIsFixed = false,
  onChangeKey,
}: ReharmonizationPopupProps) {
  const [activeModes, setActiveModes] = useState<SuggestionMode[]>(readReharmonizationModes);

  const base = { key: songKey, note: notePitchClass, previous, next, syllablesBetween, writtenChords };
  const modes = MODES.map(({ mode, label }) => ({
    mode,
    label,
    suggestions: suggestChords({ ...base, mode }),
  }));

  // Choosing a chord applies it and closes the popup.
  const write = (text: string) => {
    onWriteChord(text);
    onClose();
  };

  const note = <strong>{noteText}</strong>;
  const suggestionsLabels = {
    1: <>Acordes que contienen {note}</>,
    2: "Acordes extendibles con la nota de la melodía",
    3: <>Acordes no triádicos que contienen {note}</>,
    4: "Acordes sugeridos",
  };
  const hintOf = (suggestion: Suggestion): string =>
    [
      suggestion.chordTone ? `Contiene ${noteText} en la ${suggestion.chordTone}` : null,
      suggestion.extendedForm ? `forma ${suggestion.extendedForm}` : null,
      suggestion.outOfKey ? "fuera de la tonalidad" : null,
    ]
      .filter(Boolean)
      .join(" · ");

  const AUTO = "auto";

  return (
    <Popover.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Popover.Anchor virtualRef={{ current: anchor }} />
      <Popover.Portal>
        <Popover.Content
          className="reharmonization"
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label="Rearmonización"
          // Clicking the slot the popup hangs from keeps it open instead of closing and reopening.
          onInteractOutside={(event) => {
            if (event.target instanceof Node && anchor.contains(event.target)) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <Popover.Close className="dialog__close reharmonization__close" aria-label="Cerrar">
            <XIcon size={16} />
          </Popover.Close>
          <h2 className="dialog__title reharmonization__title">Rearmonización</h2>
          {onChangeKey ? (
            <div className="reharmonization__key">
              <span id="reharmonization-key-label">Tonalidad</span>
              <Select.Root
                value={keyIsFixed ? serializeKey(songKey) : AUTO}
                onValueChange={(value) => onChangeKey(value === AUTO ? null : parseKey(value))}
              >
                <Select.Trigger className="reharmonization__select" aria-labelledby="reharmonization-key-label">
                  <Select.Value />
                  <Select.Icon>
                    <ChevronDown size={14} aria-hidden="true" />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Content className="reharmonization__select-menu" position="popper" sideOffset={4}>
                    <Select.Viewport>
                      <Select.Item value={AUTO} className="reharmonization__select-item">
                        <Select.ItemText>{`Automática (${keyName(songKey)})`}</Select.ItemText>
                        <Select.ItemIndicator>
                          <Check size={14} aria-hidden="true" />
                        </Select.ItemIndicator>
                      </Select.Item>
                      {ALL_KEYS.map((key) => (
                        <Select.Item
                          key={serializeKey(key)}
                          value={serializeKey(key)}
                          className="reharmonization__select-item"
                        >
                          <Select.ItemText>{keyName(key)}</Select.ItemText>
                          <Select.ItemIndicator>
                            <Check size={14} aria-hidden="true" />
                          </Select.ItemIndicator>
                        </Select.Item>
                      ))}
                    </Select.Viewport>
                  </Select.Content>
                </Select.Portal>
              </Select.Root>
            </div>
          ) : (
            <p className="reharmonization__key">
              <span>Tonalidad</span>
              <strong>{keyName(songKey)}</strong>
            </p>
          )}
          <p className="reharmonization__label">
            Nota de la melodía: {note}
          </p>
          <div className="reharmonization__modes" role="group" aria-label="Modos de sugerencia">
            {modes.map(({ mode, label, suggestions }) => {
              const active = activeModes.includes(mode);
              const available = suggestions.length > 0;
              return (
                <button
                  key={mode}
                  type="button"
                  className="reharmonization__mode"
                  title={available ? label : mode === 4 ? "Escribe al menos un acorde" : `${label} (sin sugerencias)`}
                  disabled={!available && !active}
                  aria-label={`${mode}. ${label}`}
                  aria-pressed={active}
                  onClick={() => {
                    const next = active ? activeModes.filter((value) => value !== mode) : [...activeModes, mode];
                    setActiveModes(next);
                    saveReharmonizationModes(next);
                  }}
                >
                  {mode}
                </button>
              );
            })}
          </div>
          {modes.filter(({ mode }) => activeModes.includes(mode)).map(({ mode, label, suggestions }) => (
            <section key={mode} className="reharmonization__section">
              <h3 className="reharmonization__scope">
                {label}
                {suggestions.length > 0 ? (
                  <InfoPopover label={`Descripción: ${label}`}>{suggestionsLabels[mode]}</InfoPopover>
                ) : null}
              </h3>
              {suggestions.length === 0 ? (
                <p className="reharmonization__label">
                  {mode === 4 ? "Escribe al menos un acorde" : "Sin sugerencias"}
                </p>
              ) : (
                <>
                  <ul
                    className={`reharmonization__list${mode === 4 ? " reharmonization__list--progression" : ""}`}
                    aria-label={label}
                  >
                    {suggestions.map((suggestion) => {
                      const hint = mode === 4 ? "" : hintOf(suggestion);
                      return (
                        <li key={suggestion.chord + (suggestion.degree ?? "")}>
                          <button
                            type="button"
                            className="reharmonization__chord"
                            aria-current={suggestion.chord === currentChord ? "true" : undefined}
                            onClick={() => write(suggestion.chord)}
                          >
                            <span className="reharmonization__degree">{suggestion.degree ?? ""}</span>
                            <span className="reharmonization__name">{suggestion.chord}</span>
                            {hint ? <span className="reharmonization__outside">{hint}</span> : null}
                          </button>
                          <ChordPreviewButton chord={suggestion.chord} className="reharmonization__preview" />
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          ))}
          <div className="reharmonization__actions">
            <button
              type="button"
              className="reharmonization__delete"
              disabled={currentChord === ""}
              onClick={() => write("")}
            >
              <TrashIcon size={16} aria-hidden="true" />
              Eliminar acorde
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
