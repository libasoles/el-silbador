import { beforeEach, describe, expect, it, vi } from "vitest";
import { isSlugInUse, readOwnedSong } from "./serverSongAccess";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Answers the two endpoints the module talks to and records every request. */
function stubFetch(handlers: { user?: Response; songs?: Response }) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/auth/v1/user")) return handlers.user ?? json({ message: "no" }, 401);
    if (url.includes("/rest/v1/songs")) return handlers.songs ?? json([]);
    throw new Error(`Unexpected request: ${url}`);
  }) as unknown as typeof fetch;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
});

describe("readOwnedSong", () => {
  it("returns the song's slug and visibility for its owner", async () => {
    const fetchStub = stubFetch({
      user: json({ id: "owner", aud: "authenticated" }),
      songs: json({ slug: "mi-cancion-1a2b3", is_public: true, owner_id: "owner" }),
    });
    await expect(readOwnedSong("jwt", "song-1", fetchStub)).resolves.toEqual({
      slug: "mi-cancion-1a2b3",
      isPublic: true,
    });
    const restCall = vi.mocked(fetchStub).mock.calls.find(([url]) => String(url).includes("/rest/v1/"));
    expect(new Headers(restCall?.[1]?.headers).get("authorization")).toBe("Bearer jwt");
  });

  it("returns null when the token is not a valid session", async () => {
    const fetchStub = stubFetch({ songs: json({ slug: "x", is_public: true, owner_id: "owner" }) });
    await expect(readOwnedSong("bad", "song-1", fetchStub)).resolves.toBeNull();
  });

  it("returns null for a song someone else owns, even a public one", async () => {
    const fetchStub = stubFetch({
      user: json({ id: "visitor", aud: "authenticated" }),
      songs: json({ slug: "x", is_public: true, owner_id: "owner" }),
    });
    await expect(readOwnedSong("jwt", "song-1", fetchStub)).resolves.toBeNull();
  });

  it("returns null when the song does not exist", async () => {
    const fetchStub = stubFetch({ user: json({ id: "owner", aud: "authenticated" }), songs: json(null, 406) });
    await expect(readOwnedSong("jwt", "missing", fetchStub)).resolves.toBeNull();
  });
});

describe("isSlugInUse", () => {
  it("is true when a visible song has the slug", async () => {
    await expect(isSlugInUse("jwt", "taken", stubFetch({ songs: json([{ id: "1" }]) }))).resolves.toBe(true);
  });

  it("is false when no visible song has it", async () => {
    await expect(isSlugInUse("jwt", "free", stubFetch({ songs: json([]) }))).resolves.toBe(false);
  });

  it("assumes in use when the lookup fails, so nothing gets purged", async () => {
    await expect(isSlugInUse("jwt", "x", stubFetch({ songs: json({ message: "boom" }, 500) }))).resolves.toBe(true);
  });
});
