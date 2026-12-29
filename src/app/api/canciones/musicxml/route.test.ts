import { describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("../../../../data/serverSongAccess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../data/serverSongAccess")>()),
  // Only "valid-token" is a live session; any other token, or none, is anonymous.
  userIdOfAccessToken: async (token: string) => (token === "valid-token" ? "user-1" : null),
}));
import { buildSong, beforeSlotId, startSlotId } from "../../../../core/model";
import type { MusicXmlScore } from "../../../../core/musicXml";
import { lyricsFromMusicXml, prepareMusicXmlSong } from "../../../../core/musicXmlSong";

const url = "http://localhost/api/canciones/musicxml";
const fixture = `<?xml version="1.0"?>
<!DOCTYPE score-partwise SYSTEM "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise>
  <work><work-title>Canción de prueba</work-title></work>
  <identification><creator type="composer">Autora</creator></identification>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions></attributes>
      <direction><direction-type><words>F</words></direction-type></direction>
      <note><rest/><duration>2</duration><voice>1</voice></note>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice>
        <lyric><syllabic>begin</syllabic><text>Can</text></lyric></note>
      <harmony><root><root-step>B</root-step><root-alter>-1</root-alter></root><kind>dominant</kind></harmony>
      <note><pitch><step>B</step><alter>-1</alter><octave>3</octave></pitch><duration>2</duration><tie type="start"/><voice>1</voice>
        <lyric><syllabic>end</syllabic><text>to</text></lyric></note>
      <backup><duration>6</duration></backup>
      <note><pitch><step>F</step><octave>3</octave></pitch><duration>6</duration><voice>2</voice></note>
    </measure>
    <measure number="2">
      <note><pitch><step>B</step><alter>-1</alter><octave>3</octave></pitch><duration>2</duration><tie type="stop"/><voice>1</voice></note>
      <direction><direction-type><words>C7</words></direction-type><offset>1</offset></direction>
      <note><rest/><duration>1</duration><voice>1</voice></note>
      <note><pitch><step>A</step><octave>3</octave></pitch><duration>2</duration><voice>1</voice>
        <lyric><text>de</text><elision/><text>amor</text></lyric></note>
    </measure>
  </part>
</score-partwise>`;

function upload(xml: string, fields: Record<string, string> = {}) {
  const body = new FormData();
  body.set("file", new File([xml], "cancion.musicxml"));
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return new Request(url, { method: "POST", body, headers: { authorization: "Bearer valid-token" } });
}

describe("POST /api/canciones/musicxml", () => {
  it("extracts the sung voice, extends ties, and resolves the times of written and structured chords", async () => {
    const response = await POST(upload(fixture));
    expect(response.status).toBe(200);
    const score: MusicXmlScore = await response.json();
    expect(score).toMatchObject({
      title: "Canción de prueba", author: "Autora", selection: { part: "P1", voice: "1", verse: "1" },
      lyrics: [
        { text: "Can", note: "do", start: 1, end: 2 },
        { text: "to", note: "sib", start: 2, end: 4 },
        { text: "de‿amor", note: "la", start: 4.5, end: 5.5 },
      ],
      chords: [
        { symbol: "F", time: 0 }, { symbol: "Bb7", time: 2 }, { symbol: "C7", time: 4.5 },
      ],
    });

    const lyrics = lyricsFromMusicXml(score);
    expect(lyrics).toBe("Canto de amor");
    const { content } = prepareMusicXmlSong(score, lyrics);
    const line = content.song[0]!;
    const [canto, de, amor] = line.words;
    expect(content.merges).toEqual(new Set([`${de!.syllables[0]!.id}|${amor!.syllables[0]!.id}`]));
    expect(content.cells.vocalNotes).toEqual({
      [beforeSlotId(canto!.syllables[0]!.id)]: "do",
      [beforeSlotId(canto!.syllables[1]!.id)]: "sib",
      [beforeSlotId(de!.syllables[0]!.id)]: "la",
    });
    expect(content.cells.chords).toEqual({
      [startSlotId(line.id)]: "F",
      [beforeSlotId(canto!.syllables[1]!.id)]: "Bb7",
      [beforeSlotId(de!.syllables[0]!.id)]: "C7",
    });

    const original = {
      title: "Título existente", author: "Autor existente", song: buildSong(lyrics), lyricsText: lyrics,
      merges: new Set<string>(), cells: { chords: { original: "G" } }, chordVariants: {}, pitchDirections: {},
    };
    const copy = prepareMusicXmlSong(score, lyrics, original);
    expect(copy.content).toMatchObject({ title: original.title, lyricsText: original.lyricsText, song: original.song });
    expect(copy.content.merges.size).toBe(2);
    expect(original.merges.size).toBe(0);
    expect(original.cells.chords).toEqual({ original: "G" });
    expect(copy.content.cells.chords).not.toHaveProperty("original");
  });

  it("refuses anonymous callers and invalid sessions before reading the file", async () => {
    const anonymous = new Request(url, { method: "POST", body: new FormData() });
    expect((await POST(anonymous)).status).toBe(401);
    const forged = upload(fixture);
    forged.headers.set("authorization", "Bearer forged-token");
    expect((await POST(forged)).status).toBe(401);
  });

  it("rejects missing files, oversized bodies and invalid or unsupported scores", async () => {
    const empty = new Request(url, { method: "POST", body: new FormData(), headers: { authorization: "Bearer valid-token" } });
    expect((await POST(empty)).status).toBe(400);
    expect((await POST(upload(" ".repeat(1024 * 1024 + 1)))).status).toBe(413);
    expect((await POST(upload("<invalid>"))).status).toBe(422);
    expect((await POST(upload('<!DOCTYPE score-partwise [<!ENTITY x "x">]><score-partwise/>'))).status).toBe(422);
    expect((await POST(upload(fixture, { voice: "2" }))).status).toBe(422);
  });
});
