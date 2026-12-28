// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

const init = vi.fn();
const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({ init, captureException, getClient: () => undefined }));
vi.mock("./sentry-lazy-replay", () => ({ startReplay: vi.fn() }));

describe("reportClientError", () => {
  it("loads and initializes Sentry before reporting an error caught at load", async () => {
    const { reportClientError } = await import("./clientSentry");
    const error = new Error("boom");

    reportClientError(error);
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledWith(error));

    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.invocationCallOrder[0]).toBeLessThan(captureException.mock.invocationCallOrder[0]!);
  });
});
