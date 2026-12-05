interface MetricWord {
  word: string;
  index: number;
  syllables: string[];
}

interface MetricReading {
  words: MetricWord[];
  groups: { text: string; wi: number; si: number }[][];
  count: number;
}

export function scan(text: string): MetricReading;
export function detectVerses(text: string): {
  count: number;
  letter: string;
  kind: "" | "asonante" | "consonante";
  rhymeTonic: { start: number; end: number } | null;
}[];
