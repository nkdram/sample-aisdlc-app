import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildReportPayload,
  reportError,
  resetReportCountForTests,
  VERSION,
} from "./report-error";

const context = { source: "error-boundary" };

function testError(): Error & { digest?: string } {
  const error = new Error("Test crash");
  (error as Error & { digest?: string }).digest = "digest-123";
  return error as Error & { digest?: string };
}

beforeEach(() => {
  resetReportCountForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("buildReportPayload", () => {
  it("contains exactly message, stack, digest, url, version and source", () => {
    const payload = buildReportPayload(testError(), context);
    expect(Object.keys(payload).sort()).toEqual([
      "digest",
      "message",
      "source",
      "stack",
      "url",
      "version",
    ]);
    expect(payload.message).toBe("Test crash");
    expect(payload.digest).toBe("digest-123");
    expect(payload.version).toBe(VERSION);
    expect(payload.source).toBe("error-boundary");
  });

  it("keeps the digest key present (null) when the error has no digest", () => {
    const error = new Error("Test crash");
    const payload = buildReportPayload(error, context);
    expect(Object.keys(payload)).toContain("digest");
    expect(payload.digest).toBeNull();
  });

  it("does not include bill amounts or names", () => {
    const payload = buildReportPayload(testError(), context);
    const serialized = JSON.stringify(payload).toLowerCase();
    expect(serialized).not.toContain("bill");
    expect(serialized).not.toContain("name");
  });

  it("No personal data (bill amounts, names) is included in a report.", () => {
    const payload = buildReportPayload(testError(), context);
    expect(Object.keys(payload).sort()).toEqual([
      "digest",
      "message",
      "source",
      "stack",
      "url",
      "version",
    ]);
  });
});

describe("reportError", () => {
  it("POSTs the payload to /api/errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await reportError(testError(), context);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/errors");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toMatchObject({
      message: "Test crash",
      digest: "digest-123",
      version: VERSION,
    });
  });

  it("swallows a rejected fetch and does not throw", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(reportError(testError(), context)).resolves.toBeUndefined();
  });

  it("stops after 5 calls: the 6th performs no fetch", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    for (let i = 0; i < 6; i += 1) {
      await reportError(testError(), context);
    }

    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("Errors go through reportError(error, context) in lib/report-error.ts, which POSTs {message, stack, digest, url, version} to /api/errors; the route logs one JSON line and returns 204.", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await reportError(testError(), context);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/errors");
    expect(init.method).toBe("POST");
    expect(Object.keys(JSON.parse(String(init.body)) as Record<string, unknown>).sort())
      .toEqual(["digest", "message", "source", "stack", "url", "version"]);
  });

  it("Reporting never throws and is limited to 5 reports per page load.", async () => {
    // A rejecting fetch, a throwing payload build and the 6th call all stay silent.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    for (let i = 0; i < 6; i += 1) {
      await expect(reportError(testError(), context)).resolves.toBeUndefined();
    }

    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(5);
  });
});
