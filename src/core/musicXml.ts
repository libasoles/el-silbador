import { SaxesParser } from "saxes";
import { isChordSymbol } from "./chordSheet";

interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  text: string;
}

export interface MusicXmlScore {
  title: string;
  author: string;
  selection: { part: string; voice: string; verse: string };
  lyrics: { text: string; syllabic: string; start: number; end: number; note: string; pitch: number; endsLine: boolean; endsParagraph: boolean }[];
  chords: { symbol: string; time: number; measure: string }[];
  warnings: string[];
}

type Selection = Partial<MusicXmlScore["selection"]>;
const steps: Record<string, [string, number]> = {
  C: ["do", 0], D: ["re", 2], E: ["mi", 4], F: ["fa", 5],
  G: ["sol", 7], A: ["la", 9], B: ["si", 11],
};
const chordKinds: Record<string, string> = {
  major: "", minor: "m", augmented: "aug", diminished: "dim",
  dominant: "7", "major-seventh": "maj7", "minor-seventh": "m7",
  "diminished-seventh": "dim7", "augmented-seventh": "aug7", "half-diminished": "m7b5",
  "major-sixth": "6", "minor-sixth": "m6", "dominant-ninth": "9",
  "major-ninth": "maj9", "minor-ninth": "m9", "dominant-11th": "11",
  "major-11th": "maj11", "minor-11th": "m11", "dominant-13th": "13",
  "major-13th": "maj13", "minor-13th": "m13", "suspended-second": "sus2",
  "suspended-fourth": "sus4", power: "5",
};

function readXml(xml: string): XmlElement {
  const document: XmlElement = { name: "", attrs: {}, children: [], text: "" };
  const stack = [document];
  const parser = new SaxesParser({ xmlns: true });
  parser.on("doctype", (declaration) => {
    // Saxes does not load external DTDs. Accept the standard declaration on MusicXML exports.
    if (declaration.includes("[")) throw new Error("El MusicXML contiene un DTD interno.");
  });
  parser.on("opentag", ({ local, attributes }) => {
    if (stack.length >= 64) throw new Error("La estructura del MusicXML es demasiado profunda.");
    const attrs = Object.fromEntries(Object.values(attributes).map(({ name, value }) => [name, value]));
    const node: XmlElement = { name: local, attrs, children: [], text: "" };
    stack.at(-1)!.children.push(node);
    stack.push(node);
  });
  const append = (text: string) => { stack.at(-1)!.text += text; };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => { stack.pop(); });
  try {
    parser.write(xml).close();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("El MusicXML")) throw error;
    throw new Error("No se pudo leer el MusicXML. Revisá que el archivo sea válido.");
  }
  return document.children[0]!;
}

const children = (node: XmlElement | undefined, name: string) => node?.children.filter((child) => child.name === name) ?? [];
const child = (node: XmlElement | undefined, name: string) => node?.children.find((element) => element.name === name);
const value = (node: XmlElement | undefined, name: string) => child(node, name)?.text.trim() ?? "";
const voiceOf = (note: XmlElement) => value(note, "voice") || "1";
const verseOf = (lyric: XmlElement) => lyric.attrs.number || "1";

function duration(node: XmlElement, name: string): number {
  const number = Number(value(node, name));
  if (!Number.isSafeInteger(number) || Math.abs(number) > 1_000_000_000 || (name !== "offset" && number < 0)) {
    throw new Error("El MusicXML contiene una duración inválida.");
  }
  return number;
}

function accidental(node: XmlElement | undefined, name: string): string | undefined {
  const alteration = Number(value(node, name));
  return { "-2": "bb", "-1": "b", "0": "", "1": "#", "2": "##" }[alteration];
}

function harmonySymbol(harmony: XmlElement): string | undefined {
  const kind = child(harmony, "kind");
  if (kind?.text.trim() === "none") return "N.C.";
  const root = child(harmony, "root");
  const bass = child(harmony, "bass");
  const rootStep = value(root, "root-step");
  const rootAlter = accidental(root, "root-alter");
  const bassStep = value(bass, "bass-step");
  const bassAlter = accidental(bass, "bass-alter");
  const quality = kind?.text.trim() ?? "";
  if (!Object.hasOwn(steps, rootStep) || rootAlter === undefined ||
    (bass && (!Object.hasOwn(steps, bassStep) || bassAlter === undefined))) return;
  const rootName = rootStep + rootAlter;
  const bassName = bass ? "/" + bassStep + bassAlter : "";
  const suffix = chordKinds[quality];
  const degrees = children(harmony, "degree");
  const custom = kind?.attrs.text?.trim().replaceAll("♯", "#").replaceAll("♭", "b");
  if (!degrees.length && custom && isChordSymbol(rootName + custom + bassName)) {
    return rootName + custom + bassName;
  }
  if (!Object.hasOwn(chordKinds, quality)) return;
  const modifiers = degrees.map((degree) => {
    const type = value(degree, "degree-type");
    const alteration = accidental(degree, "degree-alter");
    const interval = value(degree, "degree-value");
    if (!/^[1-9]\d?$/.test(interval) || alteration === undefined) return null;
    if (type === "add") return (alteration ? "" : "add") + alteration + interval;
    if (type === "alter") return alteration + interval;
    if (type === "subtract") return "no" + interval;
    return null;
  });
  if (modifiers.includes(null)) return;
  return rootName + suffix + modifiers.join("") + bassName;
}

interface Measure {
  number: string;
  elements: XmlElement[];
}

function measuresByPart(root: XmlElement): Map<string, Measure[]> {
  const parts = new Map<string, Measure[]>();
  if (root.name === "score-partwise") {
    for (const part of children(root, "part")) {
      parts.set(part.attrs.id, children(part, "measure").map((measure, index) => ({
        number: measure.attrs.number ?? String(index + 1), elements: measure.children,
      })));
    }
  } else if (root.name === "score-timewise") {
    for (const [index, measure] of children(root, "measure").entries()) {
      for (const part of children(measure, "part")) {
        const measures = parts.get(part.attrs.id) ?? [];
        measures.push({ number: measure.attrs.number ?? String(index + 1), elements: part.children });
        parts.set(part.attrs.id, measures);
      }
    }
  }
  return parts;
}

function lyricText(lyric: XmlElement): string {
  return lyric.children.map((element) => {
    if (element.name === "text") return element.text;
    return element.name === "elision" ? "‿" : "";
  }).join("").trim();
}

export function parseMusicXml(xml: string, requested: Selection = {}): MusicXmlScore {
  const root = readXml(xml);
  const parts = measuresByPart(root);
  const selection = [...parts].flatMap(([part, measures]) => measures.flatMap(({ elements }) =>
    elements.flatMap((note) => {
      if (note.name !== "note" || !child(note, "pitch")) return [];
      return children(note, "lyric").filter(lyricText).map((lyric) => ({
        part, voice: voiceOf(note), verse: verseOf(lyric),
      }));
    }),
  )).find(({ part, voice, verse }) =>
    (!requested.part || requested.part === part) &&
    (!requested.voice || requested.voice === voice) &&
    (!requested.verse || requested.verse === verse));
  if (!selection) throw new Error("No se encontró una voz cantada con letra en el MusicXML.");

  const score: MusicXmlScore = {
    title: value(child(root, "work"), "work-title") || value(root, "movement-title") || "Canción sin título",
    author: children(child(root, "identification"), "creator")
      .filter((creator) => !creator.attrs.type || ["composer", "lyricist", "poet"].includes(creator.attrs.type))
      .map((creator) => creator.text.trim()).filter(Boolean).join(" y "),
    selection, lyrics: [], chords: [], warnings: [],
  };
  let measureStart = 0;
  let divisions = 1;
  let unsupportedHarmony = 0;
  let unassignedNotes = 0;
  let unsupportedPitch = 0;
  let activeTie: MusicXmlScore["lyrics"][number] | undefined;
  for (const measure of parts.get(selection.part)!) {
    let cursor = 0;
    let extent = 0;
    const measureChords = new Map<number, string>();
    for (const element of measure.elements) {
      if (element.name === "attributes" && child(element, "divisions")) {
        divisions = duration(element, "divisions");
        if (!divisions) throw new Error("El MusicXML contiene divisiones inválidas.");
      }
      if (element.name === "backup" || element.name === "forward") {
        cursor += duration(element, "duration") / divisions * (element.name === "backup" ? -1 : 1);
        extent = Math.max(extent, cursor);
      }
      if (element.name === "harmony" || element.name === "direction") {
        const structured = element.name === "harmony";
        const words = value(child(element, "direction-type"), "words").replaceAll("♯", "#").replaceAll("♭", "b");
        const symbol = structured ? harmonySymbol(element) : words.length <= 32 && isChordSymbol(words) ? words : undefined;
        const time = Math.round((measureStart + cursor + duration(element, "offset") / divisions) * 1e8) / 1e8;
        if (symbol && (structured || !measureChords.has(time))) measureChords.set(time, symbol);
        if (structured && !symbol) unsupportedHarmony++;
      }
      if (element.name !== "note" || child(element, "chord") || child(element, "grace")) continue;
      const start = measureStart + cursor;
      cursor += duration(element, "duration") / divisions;
      extent = Math.max(extent, cursor);
      if (voiceOf(element) !== selection.voice || !child(element, "pitch")) continue;
      const lyric = children(element, "lyric").find((candidate) => verseOf(candidate) === selection.verse);
      const text = lyric ? lyricText(lyric) : "";
      const pitch = child(element, "pitch");
      const step = value(pitch, "step");
      const alter = Number(value(pitch, "alter"));
      const octave = Number(value(pitch, "octave"));
      const note = Object.hasOwn(steps, step) ? steps[step] : undefined;
      const ties = children(element, "tie");
      const tiedFromPrevious = ties.some((tie) => tie.attrs.type === "stop");
      const tiesForward = ties.some((tie) => tie.attrs.type === "start");
      if (!note || !Number.isInteger(alter) || Math.abs(alter) > 2 || !/^\d$/.test(value(pitch, "octave"))) {
        if (text) unsupportedPitch++;
        activeTie = undefined;
        continue;
      }
      const midiPitch = 12 * (octave + 1) + note[1] + alter;
      const end = measureStart + cursor;
      if (text) {
        const sung = {
          text, syllabic: value(lyric, "syllabic") || "single", start, end,
          note: note[0] + (accidental(pitch, "alter") ?? ""), pitch: midiPitch,
          endsLine: !!child(lyric, "end-line"), endsParagraph: !!child(lyric, "end-paragraph"),
        };
        score.lyrics.push(sung);
        activeTie = tiesForward ? sung : undefined;
      } else if (tiedFromPrevious && activeTie?.pitch === midiPitch) {
        activeTie.end = end;
        if (!tiesForward) activeTie = undefined;
      } else {
        unassignedNotes++;
        activeTie = undefined;
      }
    }
    for (const [time, symbol] of measureChords) score.chords.push({ symbol, time, measure: measure.number });
    measureStart += extent;
  }
  score.lyrics.sort((a, b) => a.start - b.start);
  score.chords.sort((a, b) => a.time - b.time);
  if (!score.lyrics.length) throw new Error("La voz elegida no tiene notas cantadas compatibles.");
  if (unsupportedPitch) score.warnings.push(`${unsupportedPitch} notas con letra tienen alturas no compatibles.`);
  if (unassignedNotes) score.warnings.push(`${unassignedNotes} notas de la voz elegida no tienen sílaba propia.`);
  if (unsupportedHarmony) score.warnings.push(`${unsupportedHarmony} cifrados no se pudieron interpretar.`);
  return score;
}
