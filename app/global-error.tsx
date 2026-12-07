"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";
import "./globals.css";

/** Boundary for errors in the root layout; renders its own html and body. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void reportError(error, { source: "global-error" });
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main className="page">
          <div className="card" role="alert">
            <h1>Something went wrong</h1>
            <p className="lead">The app hit an unexpected error. You can try again.</p>
            <button className="copy-summary" type="button" onClick={reset}>
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}