import { describe, expect, it } from "vitest";
import {
  diffOpenApiSpecs,
  summarizeSeverity,
  type OpenApiSpec,
  type Operation,
} from "@/lib/openapi-diff";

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

function refSpec(): OpenApiSpec {
  return {
    openapi: "3.0.0",
    paths: {
      "/items": {
        get: {
          responses: {
            "200": {
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/Item" } },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        Item: { type: "object", properties: { id: { type: "string" } } },
      },
    },
  };
}

describe("diffOpenApiSpecs", () => {
  it("reports no changes when specs are identical", () => {
    expect(diffOpenApiSpecs(baseSpec, baseSpec)).toHaveLength(0);
  });

  it("treats a new required response field as risky rather than breaking", () => {
    const after = structuredClone(baseSpec);
    const schema =
      after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema;
    schema.required.push("risk_score");
    const properties = schema.properties as Record<string, { type: string }>;
    properties.risk_score = { type: "number" };
    const hit = diffOpenApiSpecs(baseSpec, after).find((change) =>
      change.target.includes("risk_score"),
    );
    expect(hit?.severity).toBe("risky");
    expect(hit?.kind).toBe("added");
  });

  it("flags a removed response field as breaking", () => {
    const after = structuredClone(baseSpec);
    Reflect.deleteProperty(
      after.paths["/v1/charges"].post.responses["200"].content["application/json"].schema.properties
        .outcome.properties,
      "seller_message",
    );
    const hit = diffOpenApiSpecs(baseSpec, after).find((change) =>
      change.target.includes("seller_message"),
    );
    expect(hit?.severity).toBe("breaking");
    expect(hit?.kind).toBe("removed");
  });

  it("flags a field type change as breaking", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content[
      "application/json"
    ].schema.properties.amount.type = "string";
    const hit = diffOpenApiSpecs(baseSpec, after).find((change) =>
      change.target.endsWith(".amount"),
    );
    expect(hit?.severity).toBe("breaking");
  });

  it("treats response enum growth and shrink as risky", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content[
      "application/json"
    ].schema.properties.outcome.properties.network_status.enum = [
      "approved_by_network",
      "declined_by_network",
      "manual_review",
    ];
    let hit = diffOpenApiSpecs(baseSpec, after).find((change) =>
      change.target.includes("network_status"),
    );
    expect(hit?.severity).toBe("risky");

    const shrunk = structuredClone(baseSpec);
    shrunk.paths["/v1/charges"].post.responses["200"].content[
      "application/json"
    ].schema.properties.outcome.properties.network_status.enum = ["approved_by_network"];
    hit = diffOpenApiSpecs(baseSpec, shrunk).find((change) =>
      change.target.includes("network_status"),
    );
    expect(hit?.severity).toBe("risky");
  });

  it("flags a new required parameter as breaking and a new optional parameter as safe", () => {
    const withRequiredParam = structuredClone(baseSpec);
    withRequiredParam.paths["/v1/charges"].post.parameters.push({
      name: "risk_level",
      in: "query",
      required: true,
    });
    let hit = diffOpenApiSpecs(baseSpec, withRequiredParam).find((change) =>
      change.target.includes("risk_level"),
    );
    expect(hit?.severity).toBe("breaking");

    const withOptionalParam = structuredClone(baseSpec);
    withOptionalParam.paths["/v1/charges"].post.parameters.push({
      name: "trace_id",
      in: "query",
      required: false,
    });
    hit = diffOpenApiSpecs(baseSpec, withOptionalParam).find((change) =>
      change.target.includes("trace_id"),
    );
    expect(hit?.severity).toBe("safe");
  });

  it("flags a removed endpoint as breaking", () => {
    const hit = diffOpenApiSpecs(baseSpec, { paths: {} }).find(
      (change) => change.target === "operation",
    );
    expect(hit?.severity).toBe("breaking");
    expect(hit?.kind).toBe("removed");
  });

  it("flags a new endpoint as safe/additive", () => {
    const after = structuredClone(baseSpec);
    Object.assign(after.paths, { "/v1/refunds": { get: { responses: { "200": {} } } } });
    const hit = diffOpenApiSpecs(baseSpec, after).find(
      (change) => change.endpoint_path === "/v1/refunds",
    );
    expect(hit?.severity).toBe("safe");
    expect(hit?.kind).toBe("added");
  });

  it("summarizes severity across a mixed change set", () => {
    const after = structuredClone(baseSpec);
    after.paths["/v1/charges"].post.responses["200"].content[
      "application/json"
    ].schema.properties.amount.type = "string";
    Object.assign(after.paths, { "/v1/refunds": { get: { responses: { "200": {} } } } });
    const summary = summarizeSeverity(diffOpenApiSpecs(baseSpec, after));
    expect(summary.breaking).toBeGreaterThanOrEqual(1);
    expect(summary.safe).toBeGreaterThanOrEqual(1);
  });

  it("resolves local refs against each spec independently", () => {
    const before = refSpec();
    const after = structuredClone(before);
    after.components!.schemas!.Item!.properties!.id!.type = "integer";
    const hit = diffOpenApiSpecs(before, after).find((change) => change.target.includes(".id"));
    expect(hit?.severity).toBe("breaking");
    expect(hit?.summary).toContain("string to integer");
  });

  it("reports no changes for equivalent unresolved circular refs", () => {
    const before = refSpec();
    before.components!.schemas!.Item!.properties!.parent = { $ref: "#/components/schemas/Item" };
    const after = structuredClone(before);
    expect(diffOpenApiSpecs(before, after)).toHaveLength(0);
  });

  it("includes path-level parameters and operation overrides", () => {
    const before: OpenApiSpec = {
      paths: {
        "/items/{id}": {
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          get: { responses: { "200": {} } },
        },
      },
    };
    const after = structuredClone(before);
    after.paths!["/items/{id}"]!.parameters![0]!.schema!.type = "integer";
    const hit = diffOpenApiSpecs(before, after).find((change) =>
      change.target.includes("parameter.path.id"),
    );
    expect(hit?.severity).toBe("breaking");
  });

  it("distinguishes required request fields from response fields", () => {
    const before: OpenApiSpec = {
      paths: {
        "/items": {
          post: {
            requestBody: {
              content: {
                "application/json": {
                  schema: { type: "object", properties: { mode: { type: "string" } } },
                },
              },
            },
            responses: {
              "200": { content: { "application/json": { schema: { type: "object" } } } },
            },
          },
        },
      },
    };
    const after = structuredClone(before);
    const operation = after.paths!["/items"]!.post as Operation;
    operation.requestBody!.content!["application/json"]!.schema!.required = ["mode"];
    operation.responses!["200"]!.content!["application/json"]!.schema!.required = ["mode"];
    operation.responses!["200"]!.content!["application/json"]!.schema!.properties = {
      mode: { type: "string" },
    };
    const changes = diffOpenApiSpecs(before, after);
    expect(
      changes.find((change) => change.target === "requestBody.application/json.mode")?.severity,
    ).toBe("breaking");
    expect(
      changes.find((change) => change.target === "response.200.application/json.mode")?.severity,
    ).toBe("risky");
  });

  it("detects authentication changes", () => {
    const before: OpenApiSpec = { paths: { "/items": { get: { responses: { "200": {} } } } } };
    const after = structuredClone(before);
    const operation = after.paths!["/items"]!.get as Operation;
    operation.security = [{ bearer: [] }];
    expect(
      diffOpenApiSpecs(before, after).find((change) => change.target === "security")?.severity,
    ).toBe("breaking");
    expect(
      diffOpenApiSpecs(after, before).find((change) => change.target === "security")?.severity,
    ).toBe("risky");
  });

  it("detects non-JSON media type replacement and response header removal", () => {
    const before: OpenApiSpec = {
      paths: {
        "/items": {
          get: {
            responses: {
              "200": {
                headers: { "x-request-id": { schema: { type: "string" } } },
                content: { "application/json": { schema: { type: "object" } } },
              },
            },
          },
        },
      },
    };
    const after = structuredClone(before);
    const response = (after.paths!["/items"]!.get as Operation).responses!["200"]!;
    delete response.headers!["x-request-id"];
    response.content = { "text/plain": { schema: { type: "string" } } };
    const changes = diffOpenApiSpecs(before, after);
    expect(
      changes.some(
        (change) => change.target.includes("header.x-request-id") && change.severity === "breaking",
      ),
    ).toBe(true);
    expect(
      changes.some(
        (change) => change.target.includes("application/json") && change.kind === "removed",
      ),
    ).toBe(true);
  });

  it("flattens allOf composition before comparing fields", () => {
    const before = refSpec();
    before.components!.schemas!.Item = {
      allOf: [{ type: "object", properties: { id: { type: "string" } } }],
    };
    const after = structuredClone(before);
    after.components!.schemas!.Item = {
      allOf: [{ type: "object", properties: { id: { type: "integer" } } }],
    };
    expect(diffOpenApiSpecs(before, after).some((change) => change.target.includes(".id"))).toBe(
      true,
    );
  });

  it("uses consumer-safe severity for request enum changes", () => {
    const before: OpenApiSpec = {
      paths: {
        "/items": {
          post: {
            requestBody: {
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { state: { type: "string", enum: ["a", "b"] } },
                  },
                },
              },
            },
            responses: { "200": {} },
          },
        },
      },
    };
    const after = structuredClone(before);
    const operation = after.paths!["/items"]!.post as Operation;
    operation.requestBody!.content!["application/json"]!.schema!.properties!.state!.enum = [
      "a",
      "c",
    ];
    const changes = diffOpenApiSpecs(before, after).filter((change) =>
      change.target.includes(".state"),
    );
    expect(changes.find((change) => change.summary.includes("removed"))?.severity).toBe("breaking");
    expect(changes.find((change) => change.summary.includes("added"))?.severity).toBe("safe");
  });
});
