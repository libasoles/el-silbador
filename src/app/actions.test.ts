import { beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { isSlugInUse, readOwnedSong } from "../data/serverSongAccess";
import { revalidateSongPages } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../data/serverSongAccess", () => ({ readOwnedSong: vi.fn(), isSlugInUse: vi.fn() }));

const purged = () => vi.mocked(revalidatePath).mock.calls.map(([path]) => path);
const input = { accessToken: "token", songId: "song-1" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isSlugInUse).mockResolvedValue(false);
});

describe("revalidateSongPages", () => {
  it("purges only the edited public song's page, the index and the sitemap", async () => {
    vi.mocked(readOwnedSong).mockResolvedValue({ slug: "mi-cancion-1a2b3", isPublic: true });
    await revalidateSongPages(input);
    expect(purged()).toEqual(["/cancion/mi-cancion-1a2b3", "/", "/sitemap.xml"]);
    // Never the route pattern, which would cold-start every song page.
    expect(vi.mocked(revalidatePath).mock.calls.every(([, type]) => type === undefined)).toBe(true);
  });

  it("purges nothing for a private song that did not change visibility", async () => {
    vi.mocked(readOwnedSong).mockResolvedValue({ slug: "privada-1a2b3", isPublic: false });
    await revalidateSongPages({ ...input, previousSlug: "otra-9z9z9" });
    expect(purged()).toEqual([]);
  });

  it("purges a song that just went private, so it leaves the listings", async () => {
    vi.mocked(readOwnedSong).mockResolvedValue({ slug: "privada-1a2b3", isPublic: false });
    await revalidateSongPages({ ...input, visibilityChanged: true });
    expect(purged()).toEqual(["/cancion/privada-1a2b3", "/", "/sitemap.xml"]);
  });

  it("does nothing when the caller is not the owner or the session is invalid", async () => {
    vi.mocked(readOwnedSong).mockResolvedValue(null);
    await revalidateSongPages({ ...input, visibilityChanged: true, previousSlug: "ajena-1a2b3" });
    expect(purged()).toEqual([]);
    expect(isSlugInUse).not.toHaveBeenCalled();
  });

  it("does nothing without a token or a song id", async () => {
    await revalidateSongPages({ accessToken: "", songId: "song-1" });
    await revalidateSongPages({ accessToken: "token", songId: "" });
    expect(readOwnedSong).not.toHaveBeenCalled();
  });

  it("also purges the old URL of a renamed song once nobody uses that slug", async () => {
    vi.mocked(readOwnedSong).mockResolvedValue({ slug: "nuevo-titulo-1a2b3", isPublic: true });
    await revalidateSongPages({ ...input, previousSlug: "viejo-titulo-1a2b3" });
    expect(purged()).toContain("/cancion/viejo-titulo-1a2b3");
  });

  it("never purges a previous slug that another song holds", async () => {
    vi.mocked(readOwnedSong).mockResolvedValue({ slug: "mia-1a2b3", isPublic: true });
    vi.mocked(isSlugInUse).mockResolvedValue(true);
    await revalidateSongPages({ ...input, previousSlug: "de-otro-9z9z9" });
    expect(purged()).not.toContain("/cancion/de-otro-9z9z9");
  });

  it.each(["../admin", "A B", "x".repeat(300), "a/b"])(
    "ignores a malformed previous slug (%s)",
    async (previousSlug) => {
      vi.mocked(readOwnedSong).mockResolvedValue({ slug: "mia-1a2b3", isPublic: true });
      await revalidateSongPages({ ...input, previousSlug });
      expect(purged()).toEqual(["/cancion/mia-1a2b3", "/", "/sitemap.xml"]);
    },
  );
});
