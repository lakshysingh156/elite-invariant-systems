import { describe, expect, it } from "vitest";
import {
  affectedDependencies,
  generateMigrationPlan,
  type MigrationChange,
  type MigrationDependency,
  type MigrationPlanInput,
} from "../src/lib/migration-plan";

const breakingChange: MigrationChange = {
  severity: "breaking",
  kind: "removed",
  endpoint_path: "/orders",
  method: "GET",
  target: "orders.id",
  summary: 'Response field "orders.id" was removed.',
  before_snippet: '{"type":"string"}',
  after_snippet: null,
};

const dependencies: MigrationDependency[] = [
  {
    source_service: "Checkout",
    endpoint_path: "/orders",
    method: "GET",
    repository: "acme/checkout",
    notes: "critical path",
  },
  {
    source_service: "Reporting",
    endpoint_path: "/reports",
    method: "GET",
    repository: null,
    notes: null,
  },
];

const input: MigrationPlanInput = {
  incidentCode: "INC-1234",
  apiName: "Orders API",
  incidentSummary: "One response field was removed.",
  openedAt: "2026-11-28T00:00:00Z",
  versionId: "version-2",
  changes: [breakingChange],
  dependencies,
};

describe("consumer impact", () => {
  it("matches endpoint and method scoped consumers", () => {
    expect(affectedDependencies(dependencies, [breakingChange])).toEqual([dependencies[0]]);
  });

  it("treats unscoped dependencies as affected", () => {
    const unscoped = { ...dependencies[1], endpoint_path: null, method: null };
    expect(affectedDependencies([unscoped], [breakingChange])).toEqual([unscoped]);
  });

  it("does not map risky changes as breaking impact", () => {
    expect(affectedDependencies(dependencies, [{ ...breakingChange, severity: "risky" }])).toEqual(
      [],
    );
  });

  it("requires a matching method when the dependency specifies one", () => {
    const postConsumer = { ...dependencies[0]!, method: "POST" };
    expect(affectedDependencies([postConsumer], [breakingChange])).toEqual([]);
  });

  it("treats an unspecified dependency method as all methods for that endpoint", () => {
    const anyMethod = { ...dependencies[0]!, method: null };
    expect(affectedDependencies([anyMethod], [breakingChange])).toEqual([anyMethod]);
  });

  it("treats API-level breaking changes as affecting every mapped consumer", () => {
    expect(
      affectedDependencies(dependencies, [{ ...breakingChange, endpoint_path: null }]),
    ).toEqual(dependencies);
  });

  it("compares HTTP methods case-insensitively", () => {
    const lowerCaseMethod = { ...dependencies[0]!, method: "get" };
    expect(affectedDependencies([lowerCaseMethod], [breakingChange])).toEqual([lowerCaseMethod]);
  });
});

describe("migration plan generation", () => {
  it("includes evidence, consumers, actions, and rollback guidance", () => {
    const plan = generateMigrationPlan(input);
    expect(plan).toContain("INC-1234");
    expect(plan).toContain("version-2");
    expect(plan).toContain("Checkout");
    expect(plan).toContain("acme/checkout");
    expect(plan).toContain("Make response parsing tolerant");
    expect(plan).toContain("## Rollback");
    expect(plan).not.toContain("Reporting");
  });

  it("is deterministic for the same evidence", () => {
    expect(generateMigrationPlan(input)).toBe(generateMigrationPlan(input));
  });

  it("calls out missing consumer coverage", () => {
    const plan = generateMigrationPlan({ ...input, dependencies: [] });
    expect(plan).toContain("No mapped consumers were found");
  });

  it("gives an authentication-specific action", () => {
    const plan = generateMigrationPlan({
      ...input,
      changes: [
        {
          ...breakingChange,
          target: "security",
          summary: "Authentication requirements changed.",
        },
      ],
    });
    expect(plan).toContain("Update credentials and required scopes");
  });
});
