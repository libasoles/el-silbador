import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeSlotId, buildSong, flattenSyllables, getLineCellSlots } from "../core/model";
import { createInitialState } from "../core/state";
import type { SongDetail } from "../data/types";
import { profileQueryKeys, songQueryKeys } from "../data/queryKeys";
import { mockMatchMedia } from "../test/matchMedia";
import App from "./App";

const mocks = vi.hoisted(() => ({ admin: vi.fn() }));
vi.mock("../data", () => ({
  isCurrentUserAdmin: mocks.admin,
  listArtistNames: vi.fn().mockResolvedValue([]),
  setSongKey: vi.fn().mockResolvedValue({ songKey: null }),
}));
vi.mock("./revalidateSongPages", () => ({ revalidateSongPages: vi.fn(async () => {}) }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("./authRequiredContext", () => ({
  useAuthRequired: () => ({ session: { user: { id: "owner" } }, requireAuthentication: vi.fn() }),
}));
vi.mock("./toastContext", () => ({
  useToast: () => ({ showToast: vi.fn(), showTutorial: vi.fn() }),
}));
vi.mock("./useAutosave", () => ({
  useAutosave: () => ({ status: "saved", retry: vi.fn() }),
}));
vi.mock("./usePendingSongResume", () => ({ usePendingSongResume: () => vi.fn() }));

const initial = createInitialState();
initial.lyricsText = "Una canción";
initial.song = buildSong(initial.lyricsText);
const slots = getLineCellSlots(initial.song[0]!, initial.merges);
const firstSyllable = flattenSyllables(initial.song[0]!)[0]!;
initial.cells.chords = { [slots[0]!]: "Am" };
initial.cells.vocalNotes = { [beforeSlotId(firstSyllable.id)]: "do" };
const song: SongDetail = {
  id: "song", slug: "song", title: "Canción", author: "Autor", ownerId: "owner",
  isPublic: false, isListed: false, youtubeUrl: null, category: null,
  forkedFrom: null, createdAt: "", updatedAt: "", performers: [],
  content: { ...initial, title: "Canción", author: "Autor" },
};

async function renderSong(admin: boolean, { mobile = false, readOnly = false, detail = song } = {}) {
  mockMatchMedia(mobile);
  mocks.admin.mockResolvedValue(admin);
  const client = new QueryClient();
  client.setQueryData(songQueryKeys.bySlug(detail.slug), detail);
  render(
    <QueryClientProvider client={client}>
      <App songSlug={detail.slug} initialSong={detail} readOnly={readOnly} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.getQueryData(profileQueryKeys.role("owner"))).toBe(admin));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("reharmonization and the chords tool", () => {
  it("are exclusive: turning one on turns the other off, and written chords stay shown", async () => {
    await renderSong(true);
    const chords = screen.getByRole("button", { name: "Acordes" });
    const reharmonization = await screen.findByRole("button", { name: "Rearmonización" });
    expect(chords).toHaveAttribute("aria-pressed", "true");
    expect(reharmonization).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(reharmonization);
    expect(reharmonization).toHaveAttribute("aria-pressed", "true");
    expect(chords).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Am")).toBeInTheDocument();
    // The chords tool is off: its cells are not editable, but syllables with a note are clickable.
    expect(document.querySelectorAll("[data-reharmonizable]")).toHaveLength(1);

    fireEvent.click(chords);
    expect(chords).toHaveAttribute("aria-pressed", "true");
    expect(reharmonization).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Am")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-reharmonizable]")).toHaveLength(0);
  });

  it("turns the chords tool back on when reharmonization is switched off", async () => {
    await renderSong(true);
    const reharmonization = await screen.findByRole("button", { name: "Rearmonización" });
    fireEvent.click(reharmonization);
    fireEvent.click(reharmonization);
    expect(screen.getByRole("button", { name: "Acordes" })).toHaveAttribute("aria-pressed", "true");
  });

  it("is not offered to non-admins", async () => {
    await renderSong(false);
    expect(screen.queryByRole("button", { name: "Rearmonización" })).toBeNull();
  });
});

describe("harmonization in the editor help", () => {
  it.each([false, true])("is explained to those who have the button (mobile=%s)", async (mobile) => {
    await renderSong(true, { mobile });
    fireEvent.click(screen.getByRole("button", { name: "Ayuda" }));
    const help = screen.getByRole("dialog", { name: "Ayuda del editor" });
    await within(help).findByText(/Sirve para sugerir acordes/);
    expect(within(help).getAllByRole("listitem").at(-1)).toHaveTextContent(
      "Sirve para sugerir acordes. Funciona solo si escribiste las notas de la melodía.",
    );
  });

  it("is not explained to those who do not have the button", async () => {
    await renderSong(false);
    fireEvent.click(screen.getByRole("button", { name: "Ayuda" }));
    expect(screen.queryByText(/Sirve para sugerir acordes/)).toBeNull();
  });
});

describe("admin stanza tools", () => {
  const lyricsText = "Canta la luna\nBrilla el sol\n\nVuela a la cuna,\nSuena el tambor\n\nCruza la bruma";
  const stanzaSong = buildSong(lyricsText);
  const slot = (line: number, syllable = 0) => beforeSlotId(flattenSyllables(stanzaSong[line]!)[syllable]!.id);
  const detail = {
    ...song,
    content: {
      ...song.content,
      lyricsText,
      song: stanzaSong,
      cells: { chords: { [slot(0)]: "Am", [slot(3)]: "G" }, vocalNotes: { [slot(0)]: "do" } },
    },
  };

  const analysisLyrics = "Canta la luna\nCanto al mar\nSueña la laguna\nVoy a navegar\n\nVuela a la cuna,\nSuena el tambor\nBrilla la fortuna\nCanta el corazón\n\nCruza la bruma";
  const analysisDetail = {
    ...detail,
    content: { ...detail.content, lyricsText: analysisLyrics, song: buildSong(analysisLyrics), cells: {} },
  };

  it("shows independent analysis switches and restarts rhyme letters in each stanza", async () => {
    await renderSong(true, { detail: analysisDetail });
    const syllables = await screen.findByRole("switch", { name: "Contar sílabas métricas" });
    const rhymes = screen.getByRole("switch", { name: "Detectar rimas" });
    const verse = screen.getByRole("group", { name: "Renglón 6 de la letra" });
    fireEvent.click(syllables);
    expect(within(verse).getByText("6")).toBeInTheDocument();
    fireEvent.click(rhymes);
    const badge = within(verse).getByRole("img", { name: "Rima a, consonante" });
    expect(badge).toHaveAttribute("data-rhyme-letter", "a");
    expect(badge).toHaveClass("rhyme-badge", "fam-a");
    const lastWord = verse.querySelector(".verse-rhyme-anchor");
    expect(lastWord).toContainElement(badge);
    expect(lastWord).toHaveTextContent(/^cuna,$/);
    expect(verse.querySelectorAll(".verse-rhyme-tonic")).toHaveLength(1);
    expect(verse.querySelector(".verse-rhyme-tonic")).toHaveTextContent(/^cu$/);
    const firstBadge = within(screen.getByRole("group", { name: "Renglón 1 de la letra" }))
      .getByRole("img", { name: "Rima a, consonante" });
    fireEvent.click(firstBadge);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Este verso deberá rimar con otros de tipo a");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Renglón 2 de la letra" }))
      .getByRole("img", { name: "Rima b, consonante" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Renglón 7 de la letra" }))
      .getByRole("img", { name: "Rima b, asonante" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Renglón 11 de la letra" }))
      .queryByRole("img", { name: /Rima/ })).toBeNull();
    fireEvent.click(syllables);
    expect(within(verse).queryByText("5")).toBeNull();
    expect(badge).toBeInTheDocument();
    fireEvent.click(rhymes);
    expect(badge).not.toBeInTheDocument();
    expect(verse.querySelector(".verse-rhyme-tonic")).toBeNull();
  });

  it("remembers both analysis switches when another song opens", async () => {
    await renderSong(true, { detail: analysisDetail });
    fireEvent.click(await screen.findByRole("switch", { name: "Contar sílabas métricas" }));
    fireEvent.click(screen.getByRole("switch", { name: "Detectar rimas" }));
    cleanup();

    await renderSong(true, { detail: { ...analysisDetail, slug: "otra-cancion" } });
    expect(await screen.findByRole("switch", { name: "Contar sílabas métricas", checked: true })).toBeInTheDocument();
    const rhymes = screen.getByRole("switch", { name: "Detectar rimas", checked: true });
    expect(screen.getAllByRole("img", { name: "Rima a, consonante" })).toHaveLength(4);

    fireEvent.click(rhymes);
    cleanup();
    await renderSong(true, { detail: analysisDetail });
    expect(await screen.findByRole("switch", { name: "Detectar rimas", checked: false })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Contar sílabas métricas", checked: true })).toBeInTheDocument();
  });

  it("copies a selected stanza and undoes each track in a separate step", async () => {
    await renderSong(true, { detail });
    const destination = screen.getByRole("group", { name: "Renglón 4 de la letra" }).parentElement!;
    fireEvent.click(await screen.findByRole("button", { name: "Copiar acordes de la estrofa actual" }));
    fireEvent.click(screen.getByRole("button", { name: /^Estrofa 2/ }));
    expect(within(destination).getByText("Am")).toBeInTheDocument();
    expect(within(destination).queryByText("G")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Copiar melodía de la estrofa actual" }));
    fireEvent.click(screen.getByRole("button", { name: /^Estrofa 3/ }));
    const third = screen.getByRole("group", { name: "Renglón 7 de la letra" }).parentElement!;
    expect(third.querySelector('[data-track="vocalNotes"]')).toHaveTextContent("do");

    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(third.querySelector('[data-track="vocalNotes"]')).not.toHaveTextContent("do");
    expect(within(destination).getByText("Am")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "z", metaKey: true });
    expect(within(destination).getByText("G")).toBeInTheDocument();
  });

  it("lists the other stanzas with their first verse and copies from the one the caret is in", async () => {
    await renderSong(true, { detail });
    fireEvent.click(await screen.findByRole("button", { name: "Copiar acordes de la estrofa actual" }));
    expect(screen.getByText("Copiar acordes")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Estrofa 2\s*Vuela a la cuna.*…$/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^Estrofa 1\s*Canta la luna/ })).toBeDisabled();
  });

  it("says in the popup title whether chords or the melody are being copied", async () => {
    await renderSong(true, { detail });
    fireEvent.click(await screen.findByRole("button", { name: "Copiar melodía de la estrofa actual" }));
    expect(screen.getByText("Copiar melodía")).toBeInTheDocument();
    expect(screen.queryByText("Copiar acordes")).toBeNull();
  });

  it("keeps analysis in desktop reading mode and hides the copy actions", async () => {
    await renderSong(true, { detail, readOnly: true });
    expect(await screen.findByRole("switch", { name: "Detectar rimas" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Copiar acordes de la estrofa actual" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Copiar melodía de la estrofa actual" })).toBeNull();
  });

  it.each([true, false])("keeps the toolbar unmounted on mobile (admin=%s)", async (admin) => {
    await renderSong(admin, { detail, mobile: true });
    expect(screen.queryByRole("complementary", { name: "Herramientas de estrofas" })).toBeNull();
  });

  it("gives non-admins the analysis switches and the copy actions on desktop", async () => {
    await renderSong(false, { detail });
    expect(await screen.findByRole("switch", { name: "Contar sílabas métricas" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Detectar rimas" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar acordes de la estrofa actual" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Copiar melodía de la estrofa actual" })).toBeEnabled();
  });
});
