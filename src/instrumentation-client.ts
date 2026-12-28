// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/
// The lazy init itself lives in clientSentry.ts so error boundaries can share it.

import type * as SentryNamespace from "@sentry/nextjs";
import { bufferError, loadSentry, sentryIfRequested } from "./clientSentry";
import { runWhenIdleOrInteracted } from "./deferThirdParty";

type RouterTransitionArgs = Parameters<(typeof SentryNamespace)["captureRouterTransitionStart"]>;

if (typeof window !== "undefined") {
  window.addEventListener("error", bufferError);
  window.addEventListener("unhandledrejection", bufferError);
  runWhenIdleOrInteracted(() => void loadSentry());
}

export const onRouterTransitionStart = (...args: RouterTransitionArgs) => {
  // Only forward transitions once Sentry has loaded; earlier ones aren't worth forcing it in.
  sentryIfRequested()?.then((Sentry) => Sentry.captureRouterTransitionStart(...args));
};
