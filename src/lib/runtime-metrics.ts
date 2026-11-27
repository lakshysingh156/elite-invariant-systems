export type RuntimeMetricRow = {
  api_id: string;
  bucket_start: string;
  method: string;
  endpoint_path: string;
  request_count: number;
  error_count: number;
  client_error_count: number;
  total_latency_ms: number;
  max_latency_ms: number;
  latency_le_50: number;
  latency_le_100: number;
  latency_le_250: number;
  latency_le_500: number;
  latency_le_1000: number;
  latency_le_2500: number;
  latency_le_5000: number;
  latency_le_10000: number;
  latency_le_30000: number;
  latency_le_60000: number;
  latency_le_300000: number;
};

export type RuntimeSummary = {
  requests: number;
  errors: number;
  clientErrors: number;
  errorRate: number;
  p95: number;
  avgLatency: number;
  maxLatency: number;
};

export type RuntimeDriftSummary = RuntimeSummary & {
  recent: RuntimeSummary;
  baseline: RuntimeSummary;
  status: "no_data" | "stable" | "drifting" | "breaking";
  reasons: string[];
};

const LATENCY_BUCKETS: Array<[keyof RuntimeMetricRow, number]> = [
  ["latency_le_50", 50],
  ["latency_le_100", 100],
  ["latency_le_250", 250],
  ["latency_le_500", 500],
  ["latency_le_1000", 1000],
  ["latency_le_2500", 2500],
  ["latency_le_5000", 5000],
  ["latency_le_10000", 10000],
  ["latency_le_30000", 30000],
  ["latency_le_60000", 60000],
  ["latency_le_300000", 300000],
];

function percentile95(rows: RuntimeMetricRow[]): number {
  const counts = LATENCY_BUCKETS.map(([key]) =>
    rows.reduce((total, row) => total + Number(row[key] ?? 0), 0),
  );
  const total = counts.at(-1) ?? 0;
  if (!total) return 0;
  const target = Math.ceil(total * 0.95);
  let cumulative = 0;
  for (let index = 0; index < counts.length; index += 1) {
    // Each histogram bucket already includes all lower-latency requests.
    cumulative = Math.max(cumulative, counts[index]);
    if (cumulative >= target) return LATENCY_BUCKETS[index][1];
  }
  return LATENCY_BUCKETS.at(-1)?.[1] ?? 0;
}

export function summarizeRuntimeMetrics(
  rows: RuntimeMetricRow[],
  start: Date,
  end: Date,
): RuntimeSummary {
  const selected = rows.filter((row) => {
    const timestamp = new Date(row.bucket_start).getTime();
    return timestamp >= start.getTime() && timestamp <= end.getTime();
  });
  const requests = selected.reduce((total, row) => total + row.request_count, 0);
  const errors = selected.reduce((total, row) => total + row.error_count, 0);
  const clientErrors = selected.reduce((total, row) => total + row.client_error_count, 0);
  const totalLatency = selected.reduce((total, row) => total + row.total_latency_ms, 0);
  return {
    requests,
    errors,
    clientErrors,
    errorRate: requests ? errors / requests : 0,
    p95: percentile95(selected),
    avgLatency: requests ? totalLatency / requests : 0,
    maxLatency: selected.reduce((maximum, row) => Math.max(maximum, row.max_latency_ms), 0),
  };
}

export function detectRuntimeDrift(
  rows: RuntimeMetricRow[],
  now = new Date(),
): RuntimeDriftSummary {
  const recentStart = new Date(now.getTime() - 60 * 60_000);
  const baselineStart = new Date(now.getTime() - 24 * 60 * 60_000);
  const summary = summarizeRuntimeMetrics(rows, baselineStart, now);
  const recent = summarizeRuntimeMetrics(rows, recentStart, now);
  const baseline = summarizeRuntimeMetrics(rows, baselineStart, recentStart);
  const reasons: string[] = [];

  if (recent.requests < 20) {
    return {
      ...summary,
      recent,
      baseline,
      status: "no_data",
      reasons: ["At least 20 requests in the last hour are required for drift detection."],
    };
  }

  const errorThreshold = Math.max(0.05, baseline.errorRate * 3);
  const latencyThreshold = Math.max(500, baseline.p95 * 2);
  if (baseline.requests >= 20 && recent.errorRate > errorThreshold) {
    reasons.push(
      `Error rate is ${(recent.errorRate * 100).toFixed(1)}%, above the ${(errorThreshold * 100).toFixed(1)}% threshold.`,
    );
  }
  if (baseline.requests >= 20 && recent.p95 > latencyThreshold) {
    reasons.push(`P95 latency is ${recent.p95}ms, above the ${latencyThreshold}ms threshold.`);
  }
  if (baseline.requests < 20) {
    reasons.push("Baseline traffic is still being collected; only absolute thresholds apply.");
    if (recent.errorRate > 0.1) reasons.push("Recent error rate exceeds 10%.");
    if (recent.p95 > 2000) reasons.push("Recent P95 latency exceeds 2000ms.");
  }

  const severeError = recent.errorRate > 0.2;
  const severeLatency =
    baseline.requests >= 20 ? recent.p95 > Math.max(2000, baseline.p95 * 4) : recent.p95 > 5000;
  const status =
    severeError || severeLatency
      ? "breaking"
      : reasons.length && !reasons[0].startsWith("Baseline")
        ? "drifting"
        : reasons.length > 1
          ? "drifting"
          : "stable";

  return { ...summary, recent, baseline, status, reasons };
}
