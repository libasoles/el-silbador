import * as Popover from "@radix-ui/react-popover";
import { ArrowDown, Circle, Copy, Guitar, ListOrdered, Music, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { StanzaInfo, StanzaTrack } from "../../core/stanzaTools";
import { useHeaderToolbar } from "../useIsMobile";
import { IconButtonTooltip } from "./IconButtonTooltip";

interface StanzaToolbarProps {
  syllables: boolean;
  rhymes: boolean;
  onToggleSyllables: () => void;
  onToggleRhymes: () => void;
  stanzas: StanzaInfo[];
  sourceIndex: number;
  canCopyChords: boolean;
  canCopyMelody: boolean;
  canEdit: boolean;
  /** Copy-stanza actions are admin-only; the analysis switches are public. */
  onCopy: (track: StanzaTrack, targetIndex: number) => void;
}

function AnalysisSwitch({ label, icon, checked, onToggle }: {
  label: string;
  icon: ReactNode;
  checked: boolean;
  onToggle: () => void;
}) {
  const side = useHeaderToolbar() ? "bottom" : "right";
  return (
    <IconButtonTooltip tooltip={label} side={side}>
      <button type="button" className="track-toolbar__toggle stanza-toolbar__switch"
        role="switch" aria-label={label} aria-checked={checked} onClick={onToggle}>
        {icon}
      </button>
    </IconButtonTooltip>
  );
}

function CopyTrack({ label, what, icon: Icon, unavailable, stanzas, sourceIndex, onCopy }: {
  label: string;
  /** What gets copied, for the popup title. */
  what: string;
  icon: LucideIcon;
  unavailable?: string;
  stanzas: StanzaInfo[];
  sourceIndex: number;
  onCopy: (targetIndex: number) => void;
}) {
  const inHeader = useHeaderToolbar();
  const side = inHeader ? "bottom" : "right";
  return (
    <Popover.Root>
      <IconButtonTooltip tooltip={unavailable ?? label} side={side}>
        <Popover.Trigger asChild>
          <button type="button" className="action-toolbar__button stanza-toolbar__copy" disabled={Boolean(unavailable)} aria-label={label}>
            <Icon size={20} />
            <ArrowDown size={13} />
          </button>
        </Popover.Trigger>
      </IconButtonTooltip>
      <Popover.Portal>
        <Popover.Content className="stanza-toolbar__destinations" side={side} align={inHeader ? "center" : "start"} sideOffset={8}
          aria-label={label}>
          <p className="stanza-toolbar__title">
            <Copy size={20} aria-hidden="true" />
            Copiar {what} de «{stanzas[sourceIndex]?.name}» a…
          </p>
          {stanzas.map((stanza, index) => (
            <Popover.Close key={stanza.startIndex} asChild>
              <button type="button" disabled={index === sourceIndex} onClick={() => onCopy(index)}>
                <span className="stanza-toolbar__name">{stanza.name}</span>
                <span className="stanza-toolbar__verse">{stanza.firstVerse}…</span>
              </button>
            </Popover.Close>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function StanzaToolbar({
  syllables, rhymes, onToggleSyllables, onToggleRhymes, stanzas, sourceIndex,
  canCopyChords, canCopyMelody, canEdit, onCopy,
}: StanzaToolbarProps) {
  const unavailable = stanzas.length < 2 ? "Se necesitan al menos dos estrofas" : undefined;
  return (
    <aside className="stanza-toolbar" aria-label="Herramientas de estrofas">
      <AnalysisSwitch label="Contar sílabas métricas" icon={<ListOrdered size={22} />} checked={syllables} onToggle={onToggleSyllables} />
      <AnalysisSwitch
        label="Detectar rimas"
        icon={
          <span className="stanza-toolbar__rhyme-icon rhyme-badge fam-a" aria-hidden="true">
            <Circle size={22} />
            <span>a</span>
          </span>
        }
        checked={rhymes}
        onToggle={onToggleRhymes}
      />
      {canEdit && (
        <>
          <CopyTrack label="Copiar acordes de la estrofa actual" what="acordes" icon={Guitar} stanzas={stanzas} sourceIndex={sourceIndex}
            unavailable={unavailable ?? (canCopyChords ? undefined : "Esta estrofa no tiene acordes")}
            onCopy={(index) => onCopy("chords", index)} />
          <CopyTrack label="Copiar melodía de la estrofa actual" what="melodía" icon={Music} stanzas={stanzas} sourceIndex={sourceIndex}
            unavailable={unavailable ?? (canCopyMelody ? undefined : "Esta estrofa no tiene notas de melodía")}
            onCopy={(index) => onCopy("vocalNotes", index)} />
        </>
      )}
    </aside>
  );
}
