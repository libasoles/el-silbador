import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockMatchMedia } from "../../test/matchMedia";
import { SongCategorySelect } from "./SongCategorySelect";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SongCategorySelect", () => {
  it("shows the song's category to an admin on desktop", () => {
    mockMatchMedia(false);
    render(<SongCategorySelect category="Folklore" viewerIsAdmin onChange={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Categoría" })).toHaveTextContent("Folklore");
  });

  it("offers Folklore and Pop, and reports the one picked", async () => {
    mockMatchMedia(false);
    const onChange = vi.fn();
    render(<SongCategorySelect category="Folklore" viewerIsAdmin onChange={onChange} />);

    await userEvent.click(screen.getByRole("combobox", { name: "Categoría" }));
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Folklore",
      "Pop",
    ]);
    await userEvent.click(screen.getByRole("option", { name: "Pop" }));
    expect(onChange).toHaveBeenCalledWith("Pop");
  });

  it("says so when the song has no category", () => {
    mockMatchMedia(false);
    render(<SongCategorySelect category={null} viewerIsAdmin onChange={() => {}} />);
    expect(screen.getByRole("combobox", { name: "Categoría" })).toHaveTextContent("Sin categoría");
  });

  it("is not shown to anyone who is not an admin", () => {
    mockMatchMedia(false);
    render(<SongCategorySelect category="Folklore" viewerIsAdmin={false} onChange={() => {}} />);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("is not shown on mobile, even to an admin", () => {
    mockMatchMedia(true);
    render(<SongCategorySelect category="Folklore" viewerIsAdmin onChange={() => {}} />);
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});
