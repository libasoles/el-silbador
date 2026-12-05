import { useState, useSyncExternalStore } from "react";

const PREFERENCES_CHANGED = "el-silbador:stanza-preferences-changed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(PREFERENCES_CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PREFERENCES_CHANGED, onChange);
  };
}

function readSwitch(storageKey: string) {
  try {
    return window.localStorage.getItem(storageKey) === "true";
  } catch {
    return false;
  }
}

function useAnalysisSwitch(storageKey: string) {
  const stored = useSyncExternalStore(subscribe, () => readSwitch(storageKey), () => false);
  const [temporary, setTemporary] = useState<boolean | null>(null);
  const enabled = temporary ?? stored;

  function toggle() {
    const next = !enabled;
    try {
      window.localStorage.setItem(storageKey, String(next));
      setTemporary(null);
      window.dispatchEvent(new Event(PREFERENCES_CHANGED));
    } catch {
      // Keep the switch usable for this visit if storage is unavailable.
      setTemporary(next);
    }
  }

  return [enabled, toggle] as const;
}

export function useStanzaAnalysisPreferences() {
  const [showSyllableCounts, toggleSyllableCounts] = useAnalysisSwitch("el-silbador:stanza-syllable-counts");
  const [showRhymes, toggleRhymes] = useAnalysisSwitch("el-silbador:stanza-rhymes");
  return { showSyllableCounts, toggleSyllableCounts, showRhymes, toggleRhymes };
}
