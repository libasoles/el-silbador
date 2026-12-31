import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { InstagramLink } from "./InstagramLink";

it("opens El Silbador's Instagram in a new window", () => {
  render(<InstagramLink />);

  const link = screen.getByRole("link", { name: /instagram de el silbador/i });
  expect(link.getAttribute("href")).toBe("https://www.instagram.com/el.silbador/");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toContain("noopener");
});
