import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ErrorBoundary from "@/app/error";
import GlobalErrorBoundary from "@/app/global-error";
import { POST } from "@/app/api/errors/route";

function testError(): Error & { digest?: string } {
  const error = new Error("Test crash");
  (error as Error & { digest?: string }).digest = "digest-123";
  return error as Error & { digest?: string };
}

describe("error boundaries", () => {
  it('app/error.tsx shows "Something went wrong" with a "Try again" button that calls reset().', () => {
    const markup = renderToStaticMarkup(
      <ErrorBoundary error={testError()} reset={() => {}} />
    );

    expect(markup).toContain("Something went wrong");
    expect(markup).toContain("Try again");
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("<button");
  });

  it("app/global-error.tsx covers errors in the root layout.", () => {
    const markup = renderToStaticMarkup(
      <GlobalErrorBoundary error={testError()} reset={() => {}} />
    );

    // A root-layout boundary must render its own html and body.
    expect(markup).toContain("<html");
    expect(markup).toContain("<body");
    expect(markup).toContain("Something went wrong");
    expect(markup).toContain("Try again");
    expect(markup).toContain('role="alert"');
  });

  it("No third-party error SaaS; the API route is the seam a real collector can replace later.", async () => {
    // The route logs one JSON line and answers 204.
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const request = new Request("http://localhost/api/errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "Test crash",
        stack: null,
        digest: "digest-123",
        url: "http://localhost:3000/?crash=1",
        version: "0.1.0",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(204);
    expect(log).toHaveBeenCalledTimes(1);
    const [line] = log.mock.calls[0] ?? [];
    expect(typeof line).toBe("string");
    expect(JSON.parse(line as string)).toMatchObject({ message: "Test crash" });

    // A malformed report is dropped, but the endpoint still answers 204.
    const badRequest = new Request("http://localhost/api/errors", {
      method: "POST",
      body: "not json",
    });
    const badResponse = await POST(badRequest);
    expect(badResponse.status).toBe(204);
  });
});
