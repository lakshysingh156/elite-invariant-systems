import { describe, it, expect } from "vitest";
import { diffOpenApiSpecs, summarizeSeverity } from "@/lib/openapi-diff";

const baseSpec = {
  paths: {
    "/v1/charges": {
      post: {
        parameters: [{ name: "idempotency_key", in: "header", required: false }],
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["id", "amount", "outcome"],
                  properties: {
                    id: { type: "string" },
                    amount: { type: "integer" },
                    outcome: {
                      type: "object",
                      properties: {
                        seller_message: { type: "string" },
                        network_status: {
                          type: "string",
                          enum: ["approved_by_network", "declined_by_network"],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

describe("diffOpenApiSpecs", () => {
  it("reports no changes when specs are identical", () => {
    const changes = diffOpenApiSpecs(baseSpec, baseSpec);
    expect(changes).toHaveLength(0);
  });

  it("flags a new required response field as breaking", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.required.push("risk_score");
    after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties.risk_score = {
      type: "number",
    };
    const changes = diffOpenApiSpecs(baseSpec, after);
    const hit = changes.find((c) => c.target.includes("risk_score"));
    expect(hit?.severity).toBe("breaking");
    expect(hit?.kind).toBe("added");
  });

  it("flags a removed field as breaking regardless of whether it was required", () => {
    const after = structuredClone(baseSpec);
    delete after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties.outcome
      .properties.seller_message;
    const changes = diffOpenApiSpecs(baseSpec, after);
    const hit = changes.find((c) => c.target.includes("seller_message"));
    expect(hit?.severity).toBe("breaking");
    expect(hit?.kind).toBe("removed");
  });

  it("flags a field type change as breaking", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties.amount.type =
      "string";
    const changes = diffOpenApiSpecs(baseSpec, after);
    const hit = changes.find((c) => c.target.endsWith(".amount"));
    expect(hit?.severity).toBe("breaking");
  });

  it("flags an enum shrink as breaking and enum growth as safe", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties.outcome.properties.network_status.enum =
      ["approved_by_network", "declined_by_network", "manual_review"];
    let changes = diffOpenApiSpecs(baseSpec, after);
    let hit = changes.find((c) => c.target.includes("network_status"));
    expect(hit?.severity).toBe("safe");

    const shrunk = structuredClone(baseSpec);
    shrunk.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties.outcome.properties.network_status.enum =
      ["approved_by_network"];
    changes = diffOpenApiSpecs(baseSpec, shrunk);
    hit = changes.find((c) => c.target.includes("network_status"));
    expect(hit?.severity).toBe("breaking");
  });

  it("flags a new required parameter as breaking, new optional parameter as safe", () => {
    const withRequiredParam = structuredClone(baseSpec);
    withRequiredParam.paths["/v1/charges"].post.parameters.push({
      name: "risk_level",
      in: "query",
      required: true,
    });
    let changes = diffOpenApiSpecs(baseSpec, withRequiredParam);
    let hit = changes.find((c) => c.target.includes("risk_level"));
    expect(hit?.severity).toBe("breaking");

    const withOptionalParam = structuredClone(baseSpec);
    withOptionalParam.paths["/v1/charges"].post.parameters.push({
      name: "trace_id",
      in: "query",
      required: false,
    });
    changes = diffOpenApiSpecs(baseSpec, withOptionalParam);
    hit = changes.find((c) => c.target.includes("trace_id"));
    expect(hit?.severity).toBe("safe");
  });

  it("flags a removed endpoint as breaking", () => {
    const after = { paths: {} };
    const changes = diffOpenApiSpecs(baseSpec, after);
    const hit = changes.find((c) => c.target === "operation");
    expect(hit?.severity).toBe("breaking");
    expect(hit?.kind).toBe("removed");
  });

  it("flags a new endpoint as safe/additive", () => {
    const after = structuredClone(baseSpec);
    (after.paths as any)["/v1/refunds"] = { get: { responses: { "200": {} } } };
    const changes = diffOpenApiSpecs(baseSpec, after);
    const hit = changes.find((c) => c.endpoint_path === "/v1/refunds");
    expect(hit?.severity).toBe("safe");
    expect(hit?.kind).toBe("added");
  });

  it("summarizeSeverity correctly buckets a mixed change set", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties.amount.type =
      "string"; // breaking
    (after.paths as any)["/v1/refunds"] = { get: { responses: { "200": {} } } }; // safe
    const changes = diffOpenApiSpecs(baseSpec, after);
    const summary = summarizeSeverity(changes);
    expect(summary.breaking).toBeGreaterThanOrEqual(1);
    expect(summary.safe).toBeGreaterThanOrEqual(1);
  });
});
