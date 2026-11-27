import { describe, expect, it } from "vitest";
import { fingerprintSpec, isDue, parseSpecText } from "../src/lib/apply-spec-diff.server";

describe("spec fingerprinting", () => {
  it("is stable across object key ordering", () => {
    const first = { openapi: "3.1.0", paths: {}, info: { title: "Orders", version: "1" } };
    const second = { info: { version: "1", title: "Orders" }, paths: {}, openapi: "3.1.0" };
    expect(fingerprintSpec(first)).toBe(fingerprintSpec(second));
  });

  it("changes when a meaningful array value changes", () => {
    const first = { openapi: "3.1.0", paths: {}, servers: [{ url: "https://a.example" }] };
    const second = { openapi: "3.1.0", paths: {}, servers: [{ url: "https://b.example" }] };
    expect(fingerprintSpec(first)).not.toBe(fingerprintSpec(second));
  });

  it("produces a SHA-256 fingerprint", () => {
    expect(fingerprintSpec({ openapi: "3.1.0", paths: {} })).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("spec validation", () => {
  it("rejects malformed JSON", () => {
    expect(() => parseSpecText("{nope")).toThrow("valid JSON OpenAPI");
  });

  it("rejects non-object documents", () => {
    expect(() => parseSpecText("[]")).toThrow("JSON object");
  });

  it("rejects documents without OpenAPI and paths", () => {
    expect(() => parseSpecText(JSON.stringify({ info: { title: "Orders" } }))).toThrow(
      "missing openapi/paths",
    );
  });
});

describe("monitor scheduling", () => {
  it("checks APIs that have never been checked", () => {
    expect(isDue("15m", null)).toBe(true);
  });

  it("respects the configured interval", () => {
    const now = Date.now();
    expect(isDue("1h", new Date(now - 61 * 60_000).toISOString())).toBe(true);
    expect(isDue("1h", new Date(now - 59 * 60_000).toISOString())).toBe(false);
  });

  it("falls back to fifteen minutes for unknown intervals", () => {
    const now = Date.now();
    expect(isDue("unknown", new Date(now - 16 * 60_000).toISOString())).toBe(true);
  });
});
