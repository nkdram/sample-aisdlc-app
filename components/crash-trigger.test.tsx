import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CrashTrigger,
  resetCrashTriggerForTests,
} from "@/components/crash-trigger";

function stubLocation(search: string): void {
  vi.stubGlobal("window", {
    location: { search, href: `http://localhost/${search}` },
  });
}

beforeEach(() => {
  resetCrashTriggerForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CrashTrigger", () => {
  it("Add a test-only trigger (?crash=1, honoured only when NODE_ENV is not production) so e2e can force an error.", () => {
    stubLocation("?crash=1");

    // The first render with ?crash=1 throws, so the error boundary appears.
    expect(() => CrashTrigger()).toThrow("Test crash");

    // It throws only once per page load, so "Try again" can recover the page.
    expect(() => CrashTrigger()).not.toThrow();
  });

  it("does nothing without the crash param", () => {
    stubLocation("");
    expect(() => CrashTrigger()).not.toThrow();
  });
});
