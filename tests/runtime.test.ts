import { describe, expect, it } from "vitest";
import {
  generateRuntimeToken,
  hashRuntimeToken,
  runtimeTokenLast4,
} from "@/lib/runtime-token.server";
import {
  detectRuntimeDrift,
  summarizeRuntimeMetrics,
  type RuntimeMetricRow,
} from "@/lib/runtime-metrics";

const NOW = new Date("2026-11-28T12:00:00.000Z");

function bucket(minutesAgo: number, overrides: Partial<RuntimeMetricRow> = {}): RuntimeMetricRow {
  return {
    api_id: "11111111-1111-4111-8111-111111111111",
    bucket_start: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
    method: "GET",
    endpoint_path: "/orders",
    request_count: 100,
    error_count: 2,
    client_error_count: 5,
    total_latency_ms: 10_000,
    max_latency_ms: 250,
    latency_le_50: 10,
    latency_le_100: 60,
    latency_le_250: 95,
    latency_le_500: 98,
    latency_le_1000: 99,
    latency_le_2500: 100,
    latency_le_5000: 100,
    latency_le_10000: 100,
    latency_le_30000: 100,
    latency_le_60000: 100,
    latency_le_300000: 100,
    ...overrides,
  };
}

describe("runtime token credentials", () => {
  it("generates high-entropy unique credentials without storing plaintext", () => {
    const token = generateRuntimeToken();
    expect(token).toMatch(/^inv_[A-Za-z0-9_-]{43}$/);
    expect(generateRuntimeToken()).not.toBe(token);
    expect(hashRuntimeToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashRuntimeToken(token)).toBe(hashRuntimeToken(token));
    expect(hashRuntimeToken(token)).not.toContain(token);
    expect(runtimeTokenLast4(token)).toBe(token.slice(-4));
  });
});

describe("runtime metrics", () => {
  it("summarizes only buckets within the selected time window", () => {
    const summary = summarizeRuntimeMetrics(
      [bucket(30), bucket(120), bucket(1500)],
      new Date(NOW.getTime() - 60 * 60_000),
      NOW,
    );
    expect(summary.requests).toBe(100);
    expect(summary.errors).toBe(2);
    expect(summary.clientErrors).toBe(5);
    expect(summary.errorRate).toBe(0.02);
    expect(summary.avgLatency).toBe(100);
    expect(summary.p95).toBe(250);
  });

  it("calculates p95 from cumulative histogram counts across buckets", () => {
    const start = new Date(NOW.getTime() - 60 * 60_000);
    const summary = summarizeRuntimeMetrics([bucket(10)], start, NOW);
    expect(summary.p95).toBe(250);
    expect(summarizeRuntimeMetrics([bucket(10, { latency_le_100: 94 })], start, NOW).p95).toBe(250);
    expect(
      summarizeRuntimeMetrics([bucket(10, { latency_le_250: 94, latency_le_500: 95 })], start, NOW)
        .p95,
    ).toBe(500);
  });

  it("reports no data until the recent window has enough traffic", () => {
    const drift = detectRuntimeDrift([bucket(10, { request_count: 19 })], NOW);
    expect(drift.status).toBe("no_data");
    expect(drift.reasons[0]).toContain("20 requests");
  });

  it("detects error-rate and latency drift against the prior baseline", () => {
    const drift = detectRuntimeDrift(
      [
        bucket(120),
        bucket(180),
        bucket(300),
        bucket(10, {
          error_count: 12,
          latency_le_50: 0,
          latency_le_100: 0,
          latency_le_250: 0,
          latency_le_500: 0,
          latency_le_1000: 95,
          latency_le_2500: 100,
        }),
      ],
      NOW,
    );
    expect(drift.status).toBe("drifting");
    expect(drift.reasons.some((reason) => reason.includes("Error rate"))).toBe(true);
    expect(drift.reasons.some((reason) => reason.includes("P95 latency"))).toBe(true);
  });

  it("classifies severe recent errors as breaking even without a mature baseline", () => {
    const drift = detectRuntimeDrift([bucket(10, { request_count: 100, error_count: 21 })], NOW);
    expect(drift.status).toBe("breaking");
    expect(drift.reasons.some((reason) => reason.includes("10%"))).toBe(true);
  });
});
