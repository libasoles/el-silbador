import * as Popover from "@radix-ui/react-popover";
import { AudioLines, Copy, ListOrdered, Music, type LucideIcon } from "lucide-react";
import type { StanzaTrack } from "../../core/stanzaTools";
import { IconButtonTooltip } from "./IconButtonTooltip";

interface StanzaToolbarProps {
  syllables: boolean;
  rhymes: boolean;
  onToggleSyllables: () => void;
  onToggleRhymes: () => void;
  stanzaCount: number;
  canCopyChords: boolean;
  canCopyMelody: boolean;
  canEdit: boolean;
  onCopy: (track: StanzaTrack, targetIndex: number) => void;
}

function AnalysisSwitch({ label, icon: Icon, checked, onToggle }: {
  label: string;
  icon: LucideIcon;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <IconButtonTooltip tooltip={label} side="right">
      <button type="button" className="track-toolbar__toggle stanza-toolbar__switch"
        role="switch" aria-label={label} aria-checked={checked} onClick={onToggle}>
        <Icon size={20} />
      </button>
    </IconButtonTooltip>
  );
}

function CopyTrack({ label, icon: Icon, unavailable, stanzaCount, onCopy }: {
  label: string;
  icon: LucideIcon;
  unavailable?: string;
  stanzaCount: number;
  onCopy: (targetIndex: number) => void;
}) {
  return (
    <Popover.Root>
      <IconButtonTooltip tooltip={unavailable ?? label} side="right">
        <Popover.Trigger asChild>
          <button type="button" className="action-toolbar__button" disabled={Boolean(unavailable)} aria-label={label}>
            <Icon size={20} />
          </button>
        </Popover.Trigger>
      </IconButtonTooltip>
      <Popover.Portal>
        <Popover.Content className="stanza-toolbar__destinations" side="right" align="start" sideOffset={8}
          aria-label={label}>
          <p>Copiar de la primera estrofa a…</p>
          {Array.from({ length: Math.max(0, stanzaCount - 1) }, (_, index) => (
            <Popover.Close key={index} asChild>
              <button type="button" onClick={() => onCopy(index + 1)}>Estrofa {index + 2}</button>
            </Popover.Close>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function StanzaToolbar({
  syllables, rhymes, onToggleSyllables, onToggleRhymes, stanzaCount,
  canCopyChords, canCopyMelody, canEdit, onCopy,
}: StanzaToolbarProps) {
  const unavailable = !canEdit ? "Disponible en modo edición"
    : stanzaCount < 2 ? "Se necesitan al menos dos estrofas" : undefined;
  return (
    <aside className="stanza-toolbar" aria-label="Herramientas de estrofas">
      <AnalysisSwitch label="Contar sílabas métricas" icon={ListOrdered} checked={syllables} onToggle={onToggleSyllables} />
      <AnalysisSwitch label="Detectar rimas" icon={AudioLines} checked={rhymes} onToggle={onToggleRhymes} />
      <CopyTrack label="Copiar acordes de la primera estrofa" icon={Copy} stanzaCount={stanzaCount}
        unavailable={unavailable ?? (canCopyChords ? undefined : "La primera estrofa no tiene acordes")}
        onCopy={(index) => onCopy("chords", index)} />
      <CopyTrack label="Copiar melodía de la primera estrofa" icon={Music} stanzaCount={stanzaCount}
        unavailable={unavailable ?? (canCopyMelody ? undefined : "La primera estrofa no tiene notas de melodía")}
        onCopy={(index) => onCopy("vocalNotes", index)} />
    </aside>
  );
}
