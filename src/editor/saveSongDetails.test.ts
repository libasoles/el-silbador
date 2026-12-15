import { beforeEach, describe, expect, it, vi } from "vitest";
import { setSongCategory, setSongKey, setSongYoutubeUrl } from "../data";
import { revalidateSongPages } from "./revalidateSongPages";
import { saveSongCategory, saveSongKey, saveSongYoutubeUrl } from "./saveSongDetails";

vi.mock("../data", () => ({
  setSongCategory: vi.fn(),
  setSongKey: vi.fn(),
  setSongYoutubeUrl: vi.fn(),
}));
vi.mock("./revalidateSongPages", () => ({ revalidateSongPages: vi.fn(async () => {}) }));

beforeEach(() => vi.clearAllMocks());

describe("saveSongKey", () => {
  it("writes the key, then purges the song's cached public pages", async () => {
    vi.mocked(setSongKey).mockResolvedValue({ songKey: "Am" } as never);
    await expect(saveSongKey("song-1", "Am")).resolves.toEqual({ songKey: "Am" });
    expect(setSongKey).toHaveBeenCalledWith("song-1", "Am");
    expect(revalidateSongPages).toHaveBeenCalledWith({ songId: "song-1" });
    expect(vi.mocked(setSongKey).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(revalidateSongPages).mock.invocationCallOrder[0],
    );
  });

  it("does not purge anything when the write fails", async () => {
    vi.mocked(setSongKey).mockRejectedValue(new Error("rls"));
    await expect(saveSongKey("song-1", "Am")).rejects.toThrow("rls");
    expect(revalidateSongPages).not.toHaveBeenCalled();
  });

  it("does not wait for the purge before resolving", async () => {
    vi.mocked(setSongKey).mockResolvedValue({ songKey: null } as never);
    vi.mocked(revalidateSongPages).mockReturnValue(new Promise(() => {}));
    await expect(saveSongKey("song-1", null)).resolves.toEqual({ songKey: null });
  });
});

describe("saveSongYoutubeUrl", () => {
  it("writes the link, then purges the song's cached public pages", async () => {
    vi.mocked(setSongYoutubeUrl).mockResolvedValue({ youtubeUrl: "https://youtu.be/x" } as never);
    await expect(saveSongYoutubeUrl("song-1", "https://youtu.be/x")).resolves.toEqual({
      youtubeUrl: "https://youtu.be/x",
    });
    expect(setSongYoutubeUrl).toHaveBeenCalledWith("song-1", "https://youtu.be/x");
    expect(revalidateSongPages).toHaveBeenCalledWith({ songId: "song-1" });
  });

  it("purges when the link is removed too", async () => {
    vi.mocked(setSongYoutubeUrl).mockResolvedValue({ youtubeUrl: null } as never);
    await saveSongYoutubeUrl("song-1", null);
    expect(revalidateSongPages).toHaveBeenCalledWith({ songId: "song-1" });
  });

  it("does not purge anything when the write fails", async () => {
    vi.mocked(setSongYoutubeUrl).mockRejectedValue(new Error("rls"));
    await expect(saveSongYoutubeUrl("song-1", "x")).rejects.toThrow("rls");
    expect(revalidateSongPages).not.toHaveBeenCalled();
  });
});

describe("saveSongCategory", () => {
  it("writes the category, then purges the song's cached public pages", async () => {
    vi.mocked(setSongCategory).mockResolvedValue({ category: "Pop" } as never);
    await expect(saveSongCategory("song-1", "Pop")).resolves.toEqual({ category: "Pop" });
    expect(setSongCategory).toHaveBeenCalledWith("song-1", "Pop");
    expect(revalidateSongPages).toHaveBeenCalledWith({ songId: "song-1" });
  });

  it("does not purge anything when the write fails", async () => {
    vi.mocked(setSongCategory).mockRejectedValue(new Error("rls"));
    await expect(saveSongCategory("song-1", "Pop")).rejects.toThrow("rls");
    expect(revalidateSongPages).not.toHaveBeenCalled();
  });
});
