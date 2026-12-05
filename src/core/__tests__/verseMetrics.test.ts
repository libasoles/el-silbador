import { expect, it } from "vitest";
import { scan } from "../verseMetrics";

it("moves a final «y» after a vowel to the next syllable instead of joining the words", () => {
  // Que·vo·ya‿ha·cer·con·mis·ma·nos
  expect(scan("Que voy a hacer con mis manos").count).toBe(8);
  expect(scan("hoy es").count).toBe(3);
});

it("still joins a lone «y» with the next vowel", () => {
  // tu‿y‿e·lla
  expect(scan("tu y ella").groups.length).toBe(2);
});
