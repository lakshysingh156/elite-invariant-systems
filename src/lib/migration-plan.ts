export type MigrationChange = {
  id?: string;
  severity: "breaking" | "risky" | "safe";
  kind: "added" | "removed" | "modified";
  endpoint_path: string | null;
  method: string | null;
  target: string;
  summary: string;
  before_snippet: string | null;
  after_snippet: string | null;
};

export type MigrationDependency = {
  source_service: string;
  endpoint_path: string | null;
  method: string | null;
  repository: string | null;
  notes: string | null;
};

export type MigrationPlanInput = {
  incidentCode: string;
  apiName: string;
  incidentSummary: string | null;
  openedAt: string;
  versionId: string | null;
  changes: MigrationChange[];
  dependencies: MigrationDependency[];
};

function line(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function dependencyMatchesChange(
  dependency: MigrationDependency,
  change: MigrationChange,
): boolean {
  if (change.severity !== "breaking") return false;
  if (!change.endpoint_path) return true;
  if (dependency.endpoint_path && dependency.endpoint_path !== change.endpoint_path) return false;
  if (
    dependency.method &&
    change.method &&
    dependency.method.toUpperCase() !== change.method.toUpperCase()
  )
    return false;
  return true;
}

export function affectedDependencies(
  dependencies: MigrationDependency[],
  changes: MigrationChange[],
): MigrationDependency[] {
  return dependencies.filter((dependency) =>
    changes.some((change) => dependencyMatchesChange(dependency, change)),
  );
}

function recommendedAction(change: MigrationChange): string {
  const summary = change.summary.toLowerCase();
  const target = change.target.toLowerCase();
  if (summary.includes("endpoint") && change.kind === "removed") {
    return "Move callers to the replacement endpoint and remove calls to the retired operation.";
  }
  if (summary.includes("authentication") || target === "security") {
    return "Update credentials and required scopes, then verify authorization with a contract test.";
  }
  if (summary.includes("was removed") && summary.includes("response")) {
    return "Make response parsing tolerant of the missing field and remove any hard dependency on it.";
  }
  if (
    summary.includes("required request") ||
    (summary.includes("request field") && summary.includes("required"))
  ) {
    return "Populate the new required request field before sending traffic to the updated API.";
  }
  if (summary.includes("enum values removed")) {
    return "Stop sending or relying on removed enum values and handle unknown values defensively.";
  }
  if (summary.includes("type of")) {
    return "Update serialization and deserialization for the new type and add a compatibility test.";
  }
  if (summary.includes("constraint")) {
    return "Validate payloads against the new constraint and correct values that no longer comply.";
  }
  if (summary.includes("media type") || summary.includes("content type")) {
    return "Update Content-Type or Accept headers and the corresponding payload parser.";
  }
  if (summary.includes("response header")) {
    return "Update response-header handling and add a test for the changed header contract.";
  }
  return "Update the consumer implementation and add a contract test for the recorded change.";
}

function codeBlock(snippet: string | null, label: "Before" | "After"): string[] {
  if (!snippet) return [];
  const fence = snippet.includes("```") ? "~~~" : "```";
  return [`${label}:`, `${fence}json`, snippet, fence, ""];
}

export function generateMigrationPlan(input: MigrationPlanInput): string {
  const materialChanges = input.changes.filter((change) => change.severity !== "safe");
  const impacted = affectedDependencies(input.dependencies, input.changes);
  const output = [
    `# Migration plan — ${line(input.apiName)}`,
    "",
    `Incident: ${line(input.incidentCode)}`,
    `Evidence version: ${input.versionId ?? "not linked"}`,
    `Opened: ${line(input.openedAt)}`,
    "",
    "> Generated from Invariant's recorded contract diff. Review every change before applying it.",
    "",
    "## Summary",
    "",
    line(input.incidentSummary ?? "No incident summary was recorded."),
    "",
    "## Consumer impact",
    "",
  ];

  if (!impacted.length) {
    output.push(
      "No mapped consumers were found. Add service dependencies in the Reliability Graph to improve blast-radius coverage.",
    );
  } else {
    for (const dependency of impacted) {
      const operation =
        [dependency.method, dependency.endpoint_path].filter(Boolean).join(" ") || "all operations";
      const metadata = [
        dependency.repository && `repo: ${line(dependency.repository)}`,
        dependency.notes && `note: ${line(dependency.notes)}`,
      ]
        .filter(Boolean)
        .join("; ");
      output.push(
        `- **${line(dependency.source_service)}** — ${operation}${metadata ? ` (${metadata})` : ""}`,
      );
    }
  }

  output.push("", "## Required changes", "");
  if (!materialChanges.length) {
    output.push("No breaking or risky contract changes are linked to this incident.");
  }
  for (const change of materialChanges) {
    const operation =
      [change.method, change.endpoint_path].filter(Boolean).join(" ") || "API-level";
    output.push(
      `### ${change.severity.toUpperCase()} — ${operation}`,
      "",
      line(change.summary),
      "",
      `Target: \`${line(change.target)}\``,
      "",
      `Action: ${recommendedAction(change)}`,
      "",
      ...codeBlock(change.before_snippet, "Before"),
      ...codeBlock(change.after_snippet, "After"),
    );
  }

  output.push(
    "## Rollout checklist",
    "",
    "- [ ] Confirm the previous API version remains available during migration.",
    "- [ ] Update every mapped consumer or document an approved exception.",
    "- [ ] Add request and response contract tests for each breaking change.",
    "- [ ] Deploy consumer changes behind a canary and monitor errors and latency.",
    "- [ ] Enable the new API version only after consumer verification passes.",
    "",
    "## Rollback",
    "",
    "Keep the previous client adapter and API version available until the canary is stable. Roll back consumer traffic first if compatibility checks fail.",
    "",
  );
  return output.join("\n");
}
