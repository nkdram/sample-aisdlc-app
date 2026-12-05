"use client";

/**
 * Test-only crash trigger for the e2e error-boundary spec (?crash=1).
 * Never active in production, and throws at most once per page load so the
 * boundary's "Try again" can recover the page instead of re-throwing.
 */
let hasCrashedThisLoad = false;

export function CrashTrigger(): null {
  if (
    process.env.NODE_ENV !== "production" &&
    !hasCrashedThisLoad &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("crash") === "1"
  ) {
    hasCrashedThisLoad = true;
    throw new Error("Test crash");
  }
  return null;
}

/** Test helper: resets the once-per-page-load guard between unit tests. */
export function resetCrashTriggerForTests(): void {
  hasCrashedThisLoad = false;
}
