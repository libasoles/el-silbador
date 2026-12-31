// The first two stanzas of "Tonada de un viejo amor", as published on El Silbador.
export const TITLE = "Tonada de un viejo amor";
export const AUTHOR = "Eduardo Falú y Jaime Dávalos";

export const VERSES = [
  "Ya nunca te he de olvidar",
  "en la arena me escribías",
  "El viento lo fue borrando",
  "y estoy mas solo mirando el mar",
  "",
  "Que lindo cuando una vez",
  "bajo el sol del mediodía",
  "se abrió tu boca en el beso",
  "como un damasco lleno de miel",
];

// One entry per metric syllable that carries an annotation: [verse index, text the syllable
// starts with, which occurrence of it in the verse, value].
export const CHORDS = [
  [0, "nun", 0, "A"],
  [0, "de", 0, "A7"],
  [0, "dar", 0, "D"],
  [1, "re", 0, "E7"],
  [1, "bí", 0, "A"],
  [2, "fue", 0, "A7"],
  [2, "rran", 0, "D"],
  [3, "toy", 0, "B7"],
  [3, "so", 0, "E7"],
  [3, "mar", 0, "A"],
];

export const SECOND_STANZA_CHORDS = [
  [5, "lin", 0, "A"],
  [5, "do", 1, "A7"],
  [5, "vez", 0, "D"],
  [6, "sol", 0, "E7"],
  [6, "a", 0, "A"],
  [7, "bo", 0, "A7"],
  [7, "be", 0, "D"],
  [8, "mas", 0, "E7"],
  [8, "miel", 0, "A"],
];

export const MELODY = [
  [0, "Ya", 0, "do#"], [0, "nun", 0, "mi"], [0, "ca", 0, "mi"], [0, "te", 0, "do#"],
  [0, "de", 0, "mi"], [0, "vi", 0, "la"], [0, "dar", 0, "fa#"],
  [1, "en", 0, "si"], [1, "la", 0, "do#"], [1, "re", 0, "re"], [1, "na", 0, "re"],
  [1, "me", 0, "do#"], [1, "cri", 0, "re"], [1, "bí", 0, "fa#"], [1, "as", 0, "mi"],
  [2, "El", 0, "do#"], [2, "vien", 0, "do#"], [2, "to", 0, "do#"], [2, "lo", 0, "do#"],
  [2, "fue", 0, "do#"], [2, "bo", 0, "do#"], [2, "rran", 0, "re"], [2, "do", 0, "re"],
  [3, "y", 0, "re"], [3, "toy", 0, "re"], [3, "mas", 0, "re#"], [3, "so", 0, "mi"],
  [3, "lo", 0, "mi"], [3, "mi", 0, "mi"], [3, "ran", 0, "mi"], [3, "do", 0, "re"],
  [3, "mar", 0, "do#"],
];

// Syllables sung on a single note.
export const MERGES = [
  [0, "te", "he"], [0, "de", "ol"], [1, "la", "a"], [1, "me", "es"], [3, "y", "es"], [3, "do", "el"],
];
