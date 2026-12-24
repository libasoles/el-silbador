import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import userEvent from "@testing-library/user-event";
import type { Session } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listFavorites, listMySongs } from "../../data/songs";
import type { SongSummary } from "../../data/types";
import { mockMatchMedia } from "../../test/matchMedia";
import { AuthRequiredContext } from "../authRequiredContext";
import { ToastContext } from "../toastContext";
import { Library } from "./Library";
import type { LibrarySong } from "./librarySongs";

vi.mock("../../data/songs", () => ({
  deleteSong: vi.fn(),
  listFavorites: vi.fn(async () => []),
  listMySongs: vi.fn(async () => []),
  listPublicSongs: vi.fn(() => new Promise(() => {})),
  toggleFavorite: vi.fn(),
}));
vi.mock("../../data/auth", () => ({ signOut: vi.fn() }));

const PUBLIC_SONGS: LibrarySong[] = [
  { id: "1", slug: "gracias-a-la-vida", title: "Gracias a la vida", author: "Violeta Parra", performers: ["Mercedes Sosa"], isPublic: true, category: "Folklore" },
  { id: "2", slug: "cancion-con-todos", title: "Canción con todos", author: "Armando Tejada Gómez", performers: [], isPublic: true, category: "Folklore" },
  { id: "3", slug: "zamba-para-violeta", title: "Zamba para Violeta", author: "Atahualpa Yupanqui", performers: ["Violeta Parra"], isPublic: true, category: "Folklore" },
  { id: "4", slug: "volver-a-los-17", title: "Volver a los 17", author: "Violeta Parra", performers: [], isPublic: true, category: "Folklore" },
  { id: "5", slug: "zamba-de-amor-en-vuelo", title: "Zamba de amor en vuelo", author: "Jorge Milikota", performers: ["Tamara Castro", "Soledad"], isPublic: true, category: "Folklore" },
  { id: "6", slug: "zamba-para-soledad", title: "Zamba para Soledad", author: "Anónimo", performers: ["Soledad"], isPublic: true, category: "Folklore" },
  { id: "7", slug: "mi-tierra", title: "Mi tierra", author: "Soledad Pastorutti", performers: ["Soledad"], isPublic: true, category: "Folklore" },
];

function renderLibrary(
  onNewSong?: () => void,
  searchProps: Pick<ComponentProps<typeof Library>, "initialQuery" | "onQueryChange"> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthRequiredContext.Provider value={{ session: null, requireAuthentication: vi.fn() }}>
        <ToastContext.Provider value={{ showToast: vi.fn(), showTutorial: vi.fn() }}>
          <Library appVersion="0.0.0" initialPublicSongs={PUBLIC_SONGS} onNewSong={onNewSong} {...searchProps} />
        </ToastContext.Provider>
      </AuthRequiredContext.Provider>
    </QueryClientProvider>,
  );
}

async function search(text: string) {
  await userEvent.type(screen.getByLabelText("Buscar canciones o autores"), text);
}

function rowTitles(): string[] {
  return screen
    .getAllByRole("listitem")
    .map((row) => row.querySelector(".library-row__title-text")?.textContent ?? "");
}

function performerLines(): string[] {
  return screen
    .getAllByRole("listitem")
    .flatMap((row) => row.textContent?.match(/Interpretada por:.*/) ?? []);
}

function highlights(): string[] {
  return Array.from(document.querySelectorAll("mark"), (mark) => mark.textContent ?? "");
}

describe("Library search", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([false, true])("links every public song to its read-only page (mobile: %s)", (isMobile) => {
    mockMatchMedia(isMobile);
    renderLibrary();

    for (const song of PUBLIC_SONGS) {
      expect(screen.getByRole("link", { name: `${song.title}${song.author}` })).toHaveAttribute("href", `/cancion/${song.slug}`);
    }
  });

  it("finds an accented title with a query without accents and marks the original text", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("cancion");

    expect(rowTitles()).toEqual(["Canción con todos"]);
    expect(highlights()).toEqual(["Canción"]);
  });

  it("finds an unaccented title with a query with accents", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("Grácias");

    expect(rowTitles()).toEqual(["Gracias a la vida"]);
    expect(highlights()).toEqual(["Gracias"]);
  });

  it("finds an accented author and marks it in the row", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("gomez");

    const [row] = screen.getAllByRole("listitem");
    expect(within(row).getByText("Gómez").tagName).toBe("MARK");
  });

  it("lists title matches before songs that only match by author", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("violeta");

    expect(rowTitles()).toEqual(["Zamba para Violeta", "Gracias a la vida", "Volver a los 17"]);
    expect(highlights()).toEqual(["Violeta", "Violeta", "Violeta"]);
  });

  it("finds a song by its performer and lists only the matching performers, highlighted", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("tamara");

    expect(rowTitles()).toEqual(["Zamba de amor en vuelo"]);
    const [row] = screen.getAllByRole("listitem");
    expect(row).toHaveTextContent("Interpretada por: Tamara Castro");
    expect(row).not.toHaveTextContent("Soledad");
    expect(highlights()).toEqual(["Tamara"]);
  });

  it("finds a performer with accents in the query", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("mercédes");

    expect(rowTitles()).toEqual(["Gracias a la vida"]);
    expect(screen.getByRole("listitem")).toHaveTextContent("Interpretada por: Mercedes Sosa");
    expect(highlights()).toEqual(["Mercedes"]);
  });

  it("lists title, then author, then performer matches, naming performers only on the last", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("soledad");

    expect(rowTitles()).toEqual(["Zamba para Soledad", "Mi tierra", "Zamba de amor en vuelo"]);
    expect(performerLines()).toEqual(["Interpretada por: Soledad"]);
    expect(highlights()).toEqual(["Soledad", "Soledad", "Soledad"]);
  });

  it("does not name performers for songs found by title or author", async () => {
    mockMatchMedia(false);
    renderLibrary();

    await search("violeta");

    expect(screen.queryByText(/Interpretada por/)).not.toBeInTheDocument();
  });

  it("starts filtered by the query it is opened with, e.g. a performer from a song's page", () => {
    mockMatchMedia(false);
    renderLibrary(undefined, { initialQuery: "Tamara Castro" });

    expect(screen.getByLabelText("Buscar canciones o autores")).toHaveValue("Tamara Castro");
    expect(rowTitles()).toEqual(["Zamba de amor en vuelo"]);
  });

  it("reports every change to the query, including clearing it", async () => {
    mockMatchMedia(false);
    const onQueryChange = vi.fn();
    renderLibrary(undefined, { initialQuery: "so", onQueryChange });

    await search("l");
    expect(onQueryChange).toHaveBeenLastCalledWith("sol");
    await userEvent.clear(screen.getByLabelText("Buscar canciones o autores"));
    expect(onQueryChange).toHaveBeenLastCalledWith("");
  });

  it("offers a clear button only while there is a query, and it empties the search", async () => {
    mockMatchMedia(false);
    const onQueryChange = vi.fn();
    renderLibrary(undefined, { onQueryChange });
    const input = screen.getByLabelText("Buscar canciones o autores");

    expect(screen.queryByRole("button", { name: "Borrar búsqueda" })).not.toBeInTheDocument();

    await search("tamara");
    await userEvent.click(screen.getByRole("button", { name: "Borrar búsqueda" }));

    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(onQueryChange).toHaveBeenLastCalledWith("");
    expect(rowTitles()).toHaveLength(PUBLIC_SONGS.length);
    expect(screen.queryByRole("button", { name: "Borrar búsqueda" })).not.toBeInTheDocument();
  });
});

describe("Library new song button", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a song on desktop", async () => {
    mockMatchMedia(false);
    const onNewSong = vi.fn();
    renderLibrary(onNewSong);

    await userEvent.click(screen.getByRole("button", { name: "Nueva canción" }));

    expect(onNewSong).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("on mobile, explains the editor is desktop-only instead of creating a song", async () => {
    mockMatchMedia(true);
    const onNewSong = vi.fn();
    renderLibrary(onNewSong);

    await userEvent.click(screen.getByRole("button", { name: "Nueva canción" }));

    expect(onNewSong).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Probalo en una computadora" });
    expect(within(dialog).getByText(/no está disponible para el celular/)).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Mover un acorde a otra sílaba",
      "Ascensos y descensos melódicos",
      "Una nota para varias sílabas",
      "BIS presionando Tab",
    ]);

    expect(within(dialog).getByRole("link", { name: "acá" })).toHaveAttribute("href", "/articulos");

    await userEvent.click(within(dialog).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

const MY_SONG: SongSummary = {
  id: "mine-1",
  slug: "mi-cancion",
  title: "Mi canción",
  author: "Yo",
  ownerId: "me",
  isPublic: false,
  isListed: false,
  youtubeUrl: null,
  category: null,
  performers: [],
};

function renderSignedInLibrary(
  handlers: {
    onEditSong?: (song: LibrarySong) => void;
  },
  favorites: SongSummary[] = [
    { ...MY_SONG, id: "fav-1", slug: "favorita", title: "Favorita", ownerId: "other" },
  ],
  mine: SongSummary[] = [MY_SONG],
) {
  vi.mocked(listMySongs).mockResolvedValue(mine);
  vi.mocked(listFavorites).mockResolvedValue(favorites);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const session = { user: { id: "me" } } as unknown as Session;
  render(
    <QueryClientProvider client={queryClient}>
      <AuthRequiredContext.Provider value={{ session, requireAuthentication: vi.fn() }}>
        <ToastContext.Provider value={{ showToast: vi.fn(), showTutorial: vi.fn() }}>
          <Library appVersion="0.0.0" initialPublicSongs={PUBLIC_SONGS} {...handlers} />
        </ToastContext.Provider>
      </AuthRequiredContext.Provider>
    </QueryClientProvider>,
  );
}

describe("Library categories", () => {
  it("shows one section per category found in the songs, the biggest first", async () => {
    mockMatchMedia(false);
    const pop = (id: string, title: string): LibrarySong => ({
      id, slug: id, title, author: null, performers: [], isPublic: true, category: "Pop",
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthRequiredContext.Provider value={{ session: null, requireAuthentication: vi.fn() }}>
          <ToastContext.Provider value={{ showToast: vi.fn(), showTutorial: vi.fn() }}>
            <Library appVersion="0.0.0" initialPublicSongs={[pop("p1", "Balada uno"), ...PUBLIC_SONGS]} />
          </ToastContext.Provider>
        </AuthRequiredContext.Provider>
      </QueryClientProvider>,
    );

    const titles = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(titles.slice(0, 3)).toEqual(["Folklore", "Pop", "Estudio"]);
    const popSection = screen.getByRole("heading", { name: "Pop" }).closest("section")!;
    expect(within(popSection).getByText("Balada uno")).toBeInTheDocument();
    expect(within(popSection).queryByText("Mi tierra")).not.toBeInTheDocument();
  });
});

describe("Library own songs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(listMySongs).mockResolvedValue([]);
    vi.mocked(listFavorites).mockResolvedValue([]);
  });

  it("opens an own song read-only from its title and in the editor only from the pencil", async () => {
    mockMatchMedia(false);
    const onEditSong = vi.fn();
    renderSignedInLibrary({ onEditSong });

    const row = (await screen.findByText("Mi canción")).closest("li")!;
    expect(within(row).getByRole("link", { name: /Mi canción/ })).toHaveAttribute("href", "/cancion/mi-cancion");
    expect(onEditSong).not.toHaveBeenCalled();

    await userEvent.click(within(row).getByRole("button", { name: "Editar canción" }));
    expect(onEditSong).toHaveBeenCalledWith(expect.objectContaining({ slug: "mi-cancion" }));
  });

  it("shows the pencil only next to own songs, not public ones", async () => {
    mockMatchMedia(false);
    renderSignedInLibrary({});

    await screen.findByText("Mi canción");
    const pencils = screen.getAllByRole("button", { name: "Editar canción" });
    expect(pencils).toHaveLength(1);
    expect(pencils[0].closest("li")).toHaveTextContent("Mi canción");
  });

  it("has no favorites section; the star filter is off by default and narrows the public list", async () => {
    mockMatchMedia(false);
    renderSignedInLibrary({}, [
      { ...MY_SONG, id: "pub-fav", slug: "x", title: "x", ownerId: "other" },
    ]);

    await screen.findByText("Mi canción");
    expect(screen.queryByRole("heading", { name: "Favoritas" })).not.toBeInTheDocument();
    const filter = screen.getByRole("button", { name: "Filtrar por favoritas" });
    expect(filter).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(filter);
    expect(filter).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Ninguna canción pública coincide/)).toBeInTheDocument();

    await userEvent.click(filter);
    expect(filter).toHaveAttribute("aria-pressed", "false");
  });

  it("lists unpublished songs under Borradores and puts the pencil on the user's public songs", async () => {
    mockMatchMedia(false);
    const onEditSong = vi.fn();
    renderSignedInLibrary({ onEditSong }, [], [
      MY_SONG,
      { ...MY_SONG, id: "1", slug: "gracias-a-la-vida", title: "Gracias a la vida", isPublic: true },
    ]);

    await screen.findByText("Mi canción");
    const drafts = screen.getByRole("heading", { name: "Borradores" }).closest("section")!;
    expect(within(drafts).getByText("Mi canción")).toBeInTheDocument();
    expect(within(drafts).queryByText("Gracias a la vida")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Tuyas" })).not.toBeInTheDocument();

    const folklore = screen.getByRole("heading", { name: "Folklore" }).closest("section")!;
    const pencils = within(folklore).getAllByRole("button", { name: "Editar canción" });
    expect(pencils).toHaveLength(1);
    expect(pencils[0].closest("li")).toHaveTextContent("Gracias a la vida");
    await userEvent.click(pencils[0]);
    expect(onEditSong).toHaveBeenCalledWith(expect.objectContaining({ slug: "gracias-a-la-vida" }));
  });

  it("hides the pencil on mobile, where editing is not allowed", async () => {
    mockMatchMedia(true);
    renderSignedInLibrary({});

    await userEvent.click(await screen.findByRole("button", { name: "Borradores" }));
    expect(await screen.findByRole("link", { name: /Mi canción/ })).toHaveAttribute("href", "/cancion/mi-cancion");
    expect(screen.queryByRole("button", { name: "Editar canción" })).not.toBeInTheDocument();
  });

  it("shows Borradores as a collapsed dropdown on mobile and expands it on tap", async () => {
    mockMatchMedia(true);
    renderSignedInLibrary({});

    const toggle = await screen.findByRole("button", { name: "Borradores" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /Mi canción/ })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /Mi canción/ })).toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps Borradores always open on desktop, with no toggle", async () => {
    mockMatchMedia(false);
    renderSignedInLibrary({});

    await screen.findByText("Mi canción");
    expect(screen.getByRole("heading", { name: "Borradores" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Borradores" })).not.toBeInTheDocument();
  });

  it("folds Borradores on mobile when the favorites filter is turned on", async () => {
    mockMatchMedia(true);
    renderSignedInLibrary({});

    const toggle = await screen.findByRole("button", { name: "Borradores" });
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "Filtrar por favoritas" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });
});
