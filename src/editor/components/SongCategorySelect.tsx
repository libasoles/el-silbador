import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { SONG_CATEGORIES } from "../../data/songCategories";
import { useIsMobile } from "../useIsMobile";
import "./SongCategorySelect.css";

interface SongCategorySelectProps {
  /** `null` when the song has no category yet. */
  category: string | null;
  viewerIsAdmin: boolean;
  onChange: (category: string) => void;
}

/**
 * Admin-only picker for the song's category, at the foot of the song under its performers.
 * Readers never see it. Changing a category is authoring, so, per AGENTS.md, it is also withheld on
 * mobile with a render-level `useIsMobile` check rather than CSS.
 */
export function SongCategorySelect({ category, viewerIsAdmin, onChange }: SongCategorySelectProps) {
  const isMobile = useIsMobile();
  if (!viewerIsAdmin || isMobile) return null;

  // A category outside the usual ones (set straight in the database) stays selectable as itself.
  const options =
    category && !(SONG_CATEGORIES as readonly string[]).includes(category)
      ? [...SONG_CATEGORIES, category]
      : SONG_CATEGORIES;

  return (
    <div className="song-category">
      <span id="song-category-label" className="song-category__label">
        Categoría
      </span>
      <Select.Root value={category ?? undefined} onValueChange={onChange}>
        <Select.Trigger className="song-category__trigger" aria-labelledby="song-category-label">
          <Select.Value placeholder="Sin categoría" />
          <Select.Icon>
            <ChevronDown size={14} aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content className="song-category__menu" position="popper" sideOffset={4}>
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item key={option} value={option} className="song-category__item">
                  <Select.ItemText>{option}</Select.ItemText>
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
  );
}
