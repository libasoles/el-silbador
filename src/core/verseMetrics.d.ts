interface MetricWord {
  word: string;
  index: number;
  syllables: string[];
  stress: number;
  special: boolean;
}

interface MetricReading {
  words: MetricWord[];
  groups: { text: string; wi: number; si: number }[][];
  count: number;
  adjustment: number;
  last?: MetricWord;
}

export function restoreTilde(text: string): string;
export function scan(text: string): MetricReading;
export function detectVerses(text: string, readLine?: (line: string) => MetricReading): {
  count: number;
  letter: string;
  kind: "" | "asonante" | "consonante";
  rhymeTonic: { start: number; end: number } | null;
}[];
