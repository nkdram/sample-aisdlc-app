/** App version attached to every error report. */
export const VERSION = "0.1.0";

/** Where the report came from, e.g. "error-boundary" or "global-error". */
export interface ReportContext {
  readonly source: string;
}

/** The only fields a report may carry: no bill amounts, no names. */
export interface ReportPayload {
  readonly message: string;
  readonly stack: string | null;
  readonly digest: string | null;
  readonly url: string | null;
  readonly version: string;
  /** Which boundary sent the report, e.g. "error-boundary" or "global-error". */
  readonly source: string;
}

/** Most reports sent per page load; the rest are dropped. */
const MAX_REPORTS_PER_PAGE = 5;

let reportCount = 0;

/**
 * Builds the report payload from Error fields, the page URL and the app version.
 * Deliberately reads nothing else, so bill amounts and names can never leak in.
 */
export function buildReportPayload(
  error: Error & { digest?: string },
  context: ReportContext
): ReportPayload {
  return {
    message: error.message,
    stack: error.stack ?? null,
    digest: error.digest ?? null,
    url: typeof window === "undefined" ? null : window.location.href,
    version: VERSION,
    source: context.source,
  };
}

/**
 * POSTs the error to /api/errors. Never throws: reporting must not break the
 * page further. Limited to MAX_REPORTS_PER_PAGE calls per page load.
 */
export async function reportError(
  error: Error & { digest?: string },
  context: ReportContext
): Promise<void> {
  if (reportCount >= MAX_REPORTS_PER_PAGE) return;
  reportCount += 1;

  try {
    const payload = buildReportPayload(error, context);
    await fetch("/api/errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Reporting is best-effort; a failed report must never surface to the user.
  }
}

/** Test helper: resets the per-page-load counter between unit tests. */
export function resetReportCountForTests(): void {
  reportCount = 0;
}
