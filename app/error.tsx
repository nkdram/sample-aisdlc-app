"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/** Boundary for errors in the page segment: friendly message plus a retry. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void reportError(error, { source: "error-boundary" });
  }, [error]);

  return (
    <main className="page">
      <div className="card" role="alert">
        <h1>Something went wrong</h1>
        <p className="lead">The page hit an unexpected error. You can try again.</p>
        <button className="copy-summary" type="button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}