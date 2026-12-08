import {
  diffOpenApiSpecs,
  stableStringify,
  summarizeSeverity,
  type OpenApiSpec,
} from "@/lib/openapi-diff";
import { dependencyMatchesChange } from "@/lib/migration-plan";
import {
  detectRuntimeDrift,
  summarizeRuntimeMetrics,
  type RuntimeMetricRow,
} from "@/lib/runtime-metrics";
import type { GraphEdge, GraphNode } from "@/types";

const randomUUID = () => crypto.randomUUID();

export type DemoApiStatus = "stable" | "drifting" | "breaking" | "analyzing";

export type DemoApi = {
  id: string;
  org_id: string;
  name: string;
  base_url: string;
  spec_url: string | null;
  github_repo: string | null;
  kind: "internal" | "third-party";
  tags: string[];
  owning_team: string | null;
  monitor_interval: string;
  status: DemoApiStatus;
  genome: number;
  current_version_id: string | null;
  last_checked: string | null;
  last_check_error: string | null;
  created_at: string;
  updated_at: string;
  runtime_token_last4: string | null;
  runtime_token_created_at: string | null;
  runtime_ingest_enabled: boolean;
};

export type DemoVersion = {
  id: string;
  api_id: string;
  version: string;
  source: "upload" | "monitor";
  endpoint_count: number;
  change_count: number;
  breaking_count: number;
  is_current: boolean;
  created_at: string;
  spec: OpenApiSpec;
};

export type DemoChange = {
  id: string;
  api_id: string;
  to_version_id: string;
  from_version_id: string | null;
  severity: "breaking" | "risky" | "safe";
  kind: "added" | "removed" | "modified";
  endpoint_path: string | null;
  method: string | null;
  target: string;
  summary: string;
  before_snippet: string | null;
  after_snippet: string | null;
  created_at: string;
};

export type DemoEndpoint = {
  id: string;
  api_id: string;
  version_id: string;
  method: string;
  path: string;
  operation_id: string | null;
};

export type DemoIncident = {
  id: string;
  org_id: string;
  api_id: string | null;
  code: string;
  title: string;
  severity: "critical" | "high" | "medium" | "low";
  status: "detected" | "analyzing" | "identified" | "mitigating" | "resolved";
  summary: string | null;
  root_cause: string | null;
  assignee: string | null;
  affected_services: number;
  affected_endpoints: number;
  opened_at: string;
  updated_at: string;
  last_version_id: string | null;
  github_pr_url: string | null;
  github_pr_number: number | null;
};

export type DemoEvent = {
  id: string;
  incident_id: string;
  at: string;
  kind: string;
  label: string;
  detail: string | null;
};

export type DemoDependency = {
  id: string;
  org_id: string;
  source_service: string;
  target_api_id: string;
  endpoint_path: string | null;
  method: string | null;
  weight: number;
  repository: string | null;
  notes: string | null;
  created_at: string;
};

export type DemoMember = {
  id: string;
  org_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  created_at: string;
};

export type DemoCopilotTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Array<{ kind: string; label: string; ref: string }> | null;
  created_at: string;
};

type DemoState = {
  org: { id: string; name: string; slug: string; owner_id: string; created_at: string };
  members: DemoMember[];
  apis: DemoApi[];
  versions: DemoVersion[];
  changes: DemoChange[];
  endpoints: DemoEndpoint[];
  incidents: DemoIncident[];
  events: DemoEvent[];
  dependencies: DemoDependency[];
  runtime: RuntimeMetricRow[];
  copilot: Map<string, DemoCopilotTurn[]>;
};

const ORG_ID = "0f000000-0000-4000-8000-000000000001";
const USER_ID = "10000000-0000-4000-8000-000000000001";
const USER_EMAIL = "demo@invariant.dev";

const ORDERS_ID = "a1000000-0000-4000-8000-000000000001";
const CHECKOUT_ID = "a1000000-0000-4000-8000-000000000002";
const STRIPE_ID = "a1000000-0000-4000-8000-000000000003";
const INVENTORY_ID = "a1000000-0000-4000-8000-000000000004";
const TWILIO_ID = "a1000000-0000-4000-8000-000000000005";

const ORDERS_V240 = "b1000000-0000-4000-8000-000000000001";
const ORDERS_V230 = "b1000000-0000-4000-8000-000000000002";
const ORDERS_V220 = "b1000000-0000-4000-8000-000000000003";
const CHECKOUT_V52 = "b1000000-0000-4000-8000-000000000011";
const CHECKOUT_V51 = "b1000000-0000-4000-8000-000000000012";
const STRIPE_V15 = "b1000000-0000-4000-8000-000000000021";
const STRIPE_V01 = "b1000000-0000-4000-8000-000000000022";
const INVENTORY_V31 = "b1000000-0000-4000-8000-000000000031";
const INVENTORY_V30 = "b1000000-0000-4000-8000-000000000032";
const TWILIO_V19 = "b1000000-0000-4000-8000-000000000041";
const TWILIO_V18 = "b1000000-0000-4000-8000-000000000042";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function times() {
  const now = Date.now();
  return {
    now,
    at: (ago: number) => new Date(now - ago).toISOString(),
  };
}

/* ------------------------------------------------------------------ specs */

const ordersSpec: OpenApiSpec = {
  openapi: "3.1.0",
  info: { title: "Orders API", version: "2.4.0" },
  paths: {
    "/orders": {
      get: {
        operationId: "listOrders",
        parameters: [{ name: "status", in: "query", schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Order page",
            content: {
              "application/json": { schema: { type: "array", items: { type: "object" } } },
            },
          },
        },
      },
      post: {
        operationId: "createOrder",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/OrderInput" } },
          },
        },
        responses: {
          "201": {
            description: "Created",
            headers: {
              "X-Request-Id": { schema: { type: "string" }, required: true },
            },
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/Order" } },
            },
          },
        },
      },
    },
    "/orders/{id}": {
      get: {
        operationId: "getOrder",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Order",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/Order" } },
            },
          },
        },
      },
      patch: {
        operationId: "updateOrder",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/OrderInput" } },
          },
        },
        responses: { "200": { description: "Updated" } },
      },
    },
    "/orders/{id}/timeline": {
      get: {
        operationId: "getOrderTimeline",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Timeline events",
            content: {
              "application/json": { schema: { type: "array", items: { type: "object" } } },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Order: {
        type: "object",
        required: ["id", "status", "currency"],
        properties: {
          id: { type: "string" },
          status: {
            type: "string",
            enum: ["pending", "paid", "fulfilled", "cancelled"],
          },
          currency: { type: "string" },
          total: { type: "number" },
          created_at: { type: "string", format: "date-time" },
        },
      },
      OrderInput: {
        type: "object",
        required: ["currency", "items"],
        properties: {
          currency: { type: "string" },
          items: {
            type: "array",
            items: {
              type: "object",
              properties: { sku: { type: "string" }, qty: { type: "integer" } },
            },
          },
          notes: { type: "string", maxLength: 280 },
        },
      },
    },
  },
};

const checkoutSpec: OpenApiSpec = {
  openapi: "3.1.0",
  info: { title: "Checkout API", version: "5.2.0" },
  paths: {
    "/checkout/session": {
      post: {
        operationId: "createCheckoutSession",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["idempotency_key", "currency", "line_items"],
                properties: {
                  idempotency_key: { type: "string" },
                  currency: { type: "string" },
                  line_items: { type: "array", items: { type: "object" } },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Session created" } },
      },
    },
    "/checkout/session/{id}": {
      get: {
        operationId: "getCheckoutSession",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Session" } },
      },
      post: {
        operationId: "completeCheckoutSession",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Completed" } },
      },
    },
  },
};

const stripeSpec: OpenApiSpec = {
  openapi: "3.1.0",
  info: { title: "Stripe Payments", version: "2026-11-15" },
  paths: {
    "/v1/payment_intents": {
      post: {
        operationId: "createPaymentIntent",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/PaymentIntentInput" } },
          },
        },
        responses: {
          "200": {
            description: "PaymentIntent",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/PaymentIntent" } },
            },
          },
          "402": {
            description: "Card error",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/PaymentError" } },
            },
          },
        },
      },
    },
    "/v1/payment_intents/{id}": {
      get: {
        operationId: "getPaymentIntent",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "PaymentIntent",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/PaymentIntent" } },
            },
          },
        },
      },
    },
    "/v1/setup_intents/{id}/confirm": {
      post: {
        operationId: "confirmSetupIntent",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "SetupIntent" } },
      },
    },
  },
  components: {
    schemas: {
      PaymentIntent: {
        type: "object",
        required: ["id", "status", "amount"],
        properties: {
          id: { type: "string" },
          status: { type: "string", enum: ["requires_payment_method", "succeeded", "canceled"] },
          amount: { type: "integer" },
          currency: { type: "string" },
        },
      },
      PaymentIntentInput: {
        type: "object",
        required: ["amount", "currency"],
        properties: {
          amount: { type: "integer" },
          currency: { type: "string" },
          payment_method_options: { type: "object" },
        },
      },
      PaymentError: {
        type: "object",
        required: ["type", "message"],
        properties: {
          type: {
            type: "string",
            enum: ["api_error", "authentication_error", "invalid_request_error"],
          },
          message: { type: "string" },
        },
      },
    },
  },
};

const inventorySpec: OpenApiSpec = {
  openapi: "3.1.0",
  info: { title: "Inventory Service", version: "3.1.0" },
  paths: {
    "/inventory/items/{sku}": {
      get: {
        operationId: "getInventoryItem",
        parameters: [{ name: "sku", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Item" } },
      },
    },
    "/inventory/reservations": {
      post: {
        operationId: "reserveInventory",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["sku", "quantity"],
                properties: { sku: { type: "string" }, quantity: { type: "integer" } },
              },
            },
          },
        },
        responses: { "201": { description: "Reserved" } },
      },
    },
  },
  components: {
    schemas: {
      Reservation: {
        type: "object",
        properties: {
          id: { type: "string" },
          status: { type: "string", enum: ["reserved", "released", "expired"] },
        },
      },
    },
  },
};

const twilioSpec: OpenApiSpec = {
  openapi: "3.1.0",
  info: { title: "Twilio Messaging", version: "1.9.0" },
  paths: {
    "/v1/messages": {
      post: {
        operationId: "sendMessage",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["to", "body"],
                properties: { to: { type: "string" }, body: { type: "string" } },
              },
            },
          },
        },
        responses: { "201": { description: "Message queued" } },
      },
    },
    "/v1/messages/{sid}": {
      get: {
        operationId: "getMessage",
        parameters: [{ name: "sid", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Message" } },
      },
    },
    "/v1/messages/{sid}/feedback": {
      post: {
        operationId: "submitMessageFeedback",
        parameters: [{ name: "sid", in: "path", required: true, schema: { type: "string" } }],
        responses: { "202": { description: "Accepted" } },
      },
    },
  },
};

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

function endpointsFromSpec(apiId: string, versionId: string, spec: OpenApiSpec): DemoEndpoint[] {
  const rows: DemoEndpoint[] = [];
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    const pathItem = item as Record<string, unknown>;
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (!operation || typeof operation !== "object") continue;
      const operationId = (operation as { operationId?: unknown }).operationId;
      rows.push({
        id: randomUUID(),
        api_id: apiId,
        version_id: versionId,
        method: method.toUpperCase(),
        path,
        operation_id: typeof operationId === "string" ? operationId : null,
      });
    }
  }
  return rows.sort((a, b) => a.path.localeCompare(b.path));
}

function latencyBuckets(requests: number, p95: number): Record<string, number> {
  const buckets: Array<[string, number]> = [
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
  return Object.fromEntries(
    buckets.map(([key, ceiling]) => [
      key,
      ceiling >= p95 ? requests : Math.max(0, Math.round(requests * 0.7)),
    ]),
  );
}

function metricRow(
  apiId: string,
  bucketStart: string,
  method: string,
  path: string,
  requests: number,
  errors: number,
  p95: number,
): RuntimeMetricRow {
  return {
    api_id: apiId,
    bucket_start: bucketStart,
    method,
    endpoint_path: path,
    request_count: requests,
    error_count: errors,
    client_error_count: Math.round(errors * 0.25),
    total_latency_ms: Math.round(requests * p95 * 0.4),
    max_latency_ms: Math.round(p95 * 1.6),
    ...latencyBuckets(requests, p95),
  } as unknown as RuntimeMetricRow;
}

type RuntimeShape = {
  method: string;
  path: string;
  recent: { requests: number; errors: number; p95: number };
  baseline: { requests: number; errors: number; p95: number };
};

function buildRuntimeRows(apiId: string, shapes: RuntimeShape[], now: number): RuntimeMetricRow[] {
  const rows: RuntimeMetricRow[] = [];
  for (const shape of shapes) {
    for (const offset of [10 * MINUTE, 50 * MINUTE]) {
      rows.push(
        metricRow(
          apiId,
          new Date(now - offset).toISOString(),
          shape.method,
          shape.path,
          Math.round(shape.recent.requests / 2),
          Math.round(shape.recent.errors / 2),
          shape.recent.p95,
        ),
      );
    }
    for (let hour = 2; hour < 24; hour += 1) {
      rows.push(
        metricRow(
          apiId,
          new Date(now - hour * HOUR).toISOString(),
          shape.method,
          shape.path,
          Math.round(shape.baseline.requests / 22),
          Math.round(shape.baseline.errors / 22),
          shape.baseline.p95,
        ),
      );
    }
  }
  return rows;
}

function createInitialState(): DemoState {
  const { now, at } = times();

  const apis: DemoApi[] = [
    {
      id: ORDERS_ID,
      org_id: ORG_ID,
      name: "Orders API",
      base_url: "https://orders.internal.acme",
      spec_url: "https://orders.internal.acme/openapi.json",
      github_repo: "acme/orders-api",
      kind: "internal",
      tags: ["internal", "core", "commerce"],
      owning_team: "Commerce",
      monitor_interval: "15m",
      status: "breaking",
      genome: 71,
      current_version_id: ORDERS_V240,
      last_checked: at(2 * HOUR),
      last_check_error: null,
      created_at: at(180 * DAY),
      updated_at: at(2 * HOUR),
      runtime_token_last4: "7f3a",
      runtime_token_created_at: at(9 * DAY),
      runtime_ingest_enabled: true,
    },
    {
      id: CHECKOUT_ID,
      org_id: ORG_ID,
      name: "Checkout API",
      base_url: "https://checkout.internal.acme",
      spec_url: "https://checkout.internal.acme/openapi.json",
      github_repo: "acme/checkout",
      kind: "internal",
      tags: ["internal", "commerce", "critical"],
      owning_team: "Commerce",
      monitor_interval: "15m",
      status: "drifting",
      genome: 84,
      current_version_id: CHECKOUT_V52,
      last_checked: at(8 * HOUR),
      last_check_error: null,
      created_at: at(150 * DAY),
      updated_at: at(8 * HOUR),
      runtime_token_last4: "1c9d",
      runtime_token_created_at: at(21 * DAY),
      runtime_ingest_enabled: true,
    },
    {
      id: STRIPE_ID,
      org_id: ORG_ID,
      name: "Stripe Payments",
      base_url: "https://api.stripe.com/v1",
      spec_url: "https://raw.githubusercontent.com/stripe/openapi/master/openapi/spec3.json",
      github_repo: "acme/payments-docs",
      kind: "third-party",
      tags: ["payments", "vendor", "critical"],
      owning_team: "Payments",
      monitor_interval: "1h",
      status: "breaking",
      genome: 63,
      current_version_id: STRIPE_V15,
      last_checked: at(5 * HOUR),
      last_check_error: null,
      created_at: at(210 * DAY),
      updated_at: at(5 * HOUR),
      runtime_token_last4: "b204",
      runtime_token_created_at: at(30 * DAY),
      runtime_ingest_enabled: true,
    },
    {
      id: INVENTORY_ID,
      org_id: ORG_ID,
      name: "Inventory Service",
      base_url: "https://inventory.internal.acme",
      spec_url: "https://inventory.internal.acme/openapi.json",
      github_repo: "acme/inventory",
      kind: "internal",
      tags: ["internal", "fulfilment"],
      owning_team: "Fulfilment",
      monitor_interval: "1h",
      status: "stable",
      genome: 96,
      current_version_id: INVENTORY_V31,
      last_checked: at(6 * DAY),
      last_check_error: null,
      created_at: at(120 * DAY),
      updated_at: at(6 * DAY),
      runtime_token_last4: "8e11",
      runtime_token_created_at: at(40 * DAY),
      runtime_ingest_enabled: true,
    },
    {
      id: TWILIO_ID,
      org_id: ORG_ID,
      name: "Twilio Messaging",
      base_url: "https://api.twilio.com",
      spec_url: null,
      github_repo: null,
      kind: "third-party",
      tags: ["comms", "vendor"],
      owning_team: "Notifications",
      monitor_interval: "6h",
      status: "stable",
      genome: 94,
      current_version_id: TWILIO_V19,
      last_checked: at(12 * HOUR),
      last_check_error: null,
      created_at: at(95 * DAY),
      updated_at: at(12 * HOUR),
      runtime_token_last4: null,
      runtime_token_created_at: null,
      runtime_ingest_enabled: false,
    },
  ];

  const versions: DemoVersion[] = [
    {
      id: ORDERS_V240,
      api_id: ORDERS_ID,
      version: "2.4.0",
      source: "upload",
      endpoint_count: 5,
      change_count: 6,
      breaking_count: 3,
      is_current: true,
      created_at: at(2 * HOUR),
      spec: ordersSpec,
    },
    {
      id: ORDERS_V230,
      api_id: ORDERS_ID,
      version: "2.3.0",
      source: "upload",
      endpoint_count: 5,
      change_count: 2,
      breaking_count: 0,
      is_current: false,
      created_at: at(35 * DAY),
      spec: ordersSpec,
    },
    {
      id: ORDERS_V220,
      api_id: ORDERS_ID,
      version: "2.2.0",
      source: "monitor",
      endpoint_count: 4,
      change_count: 0,
      breaking_count: 0,
      is_current: false,
      created_at: at(72 * DAY),
      spec: ordersSpec,
    },
    {
      id: CHECKOUT_V52,
      api_id: CHECKOUT_ID,
      version: "5.2.0",
      source: "upload",
      endpoint_count: 3,
      change_count: 2,
      breaking_count: 0,
      is_current: true,
      created_at: at(8 * HOUR),
      spec: checkoutSpec,
    },
    {
      id: CHECKOUT_V51,
      api_id: CHECKOUT_ID,
      version: "5.1.0",
      source: "monitor",
      endpoint_count: 2,
      change_count: 0,
      breaking_count: 0,
      is_current: false,
      created_at: at(40 * DAY),
      spec: checkoutSpec,
    },
    {
      id: STRIPE_V15,
      api_id: STRIPE_ID,
      version: "2026-11-15",
      source: "monitor",
      endpoint_count: 3,
      change_count: 3,
      breaking_count: 1,
      is_current: true,
      created_at: at(5 * HOUR),
      spec: stripeSpec,
    },
    {
      id: STRIPE_V01,
      api_id: STRIPE_ID,
      version: "2026-10-01",
      source: "monitor",
      endpoint_count: 2,
      change_count: 1,
      breaking_count: 0,
      is_current: false,
      created_at: at(38 * DAY),
      spec: stripeSpec,
    },
    {
      id: INVENTORY_V31,
      api_id: INVENTORY_ID,
      version: "3.1.0",
      source: "upload",
      endpoint_count: 2,
      change_count: 2,
      breaking_count: 0,
      is_current: true,
      created_at: at(6 * DAY),
      spec: inventorySpec,
    },
    {
      id: INVENTORY_V30,
      api_id: INVENTORY_ID,
      version: "3.0.0",
      source: "upload",
      endpoint_count: 1,
      change_count: 0,
      breaking_count: 0,
      is_current: false,
      created_at: at(64 * DAY),
      spec: inventorySpec,
    },
    {
      id: TWILIO_V19,
      api_id: TWILIO_ID,
      version: "1.9.0",
      source: "monitor",
      endpoint_count: 3,
      change_count: 1,
      breaking_count: 0,
      is_current: true,
      created_at: at(12 * DAY),
      spec: twilioSpec,
    },
    {
      id: TWILIO_V18,
      api_id: TWILIO_ID,
      version: "1.8.0",
      source: "monitor",
      endpoint_count: 2,
      change_count: 0,
      breaking_count: 0,
      is_current: false,
      created_at: at(58 * DAY),
      spec: twilioSpec,
    },
  ];

  let changeSequence = 0;
  const change = (
    apiId: string,
    toVersionId: string,
    fromVersionId: string | null,
    createdAgo: number,
    value: Omit<DemoChange, "id" | "api_id" | "to_version_id" | "from_version_id" | "created_at">,
  ): DemoChange => {
    changeSequence += 1;
    return {
      id: `e1000000-0000-4000-8000-${String(changeSequence).padStart(12, "0")}`,
      api_id: apiId,
      to_version_id: toVersionId,
      from_version_id: fromVersionId,
      created_at: at(createdAgo),
      ...value,
    };
  };

  const changes: DemoChange[] = [
    change(ORDERS_ID, ORDERS_V240, ORDERS_V230, 2 * HOUR, {
      severity: "breaking",
      kind: "removed",
      endpoint_path: "/orders",
      method: "POST",
      target: "POST /orders › response.order.discount",
      summary: "Response field `discount` was removed from the order success schema.",
      before_snippet:
        '"discount": {\n  "type": "object",\n  "properties": {\n    "code": { "type": "string" },\n    "amount": { "type": "number" }\n  }\n}',
      after_snippet: null,
    }),
    change(ORDERS_ID, ORDERS_V240, ORDERS_V230, 2 * HOUR + 4 * MINUTE, {
      severity: "breaking",
      kind: "modified",
      endpoint_path: "/orders",
      method: "POST",
      target: "POST /orders › request.currency",
      summary: "Request field `currency` is now required; callers that omit it will be rejected.",
      before_snippet: '"required": ["items"]',
      after_snippet: '"required": ["currency", "items"]',
    }),
    change(ORDERS_ID, ORDERS_V240, ORDERS_V230, 3 * HOUR, {
      severity: "breaking",
      kind: "removed",
      endpoint_path: "/orders/{id}/legacy",
      method: "DELETE",
      target: "DELETE /orders/{id}/legacy",
      summary: "Endpoint `DELETE /orders/{id}/legacy` was removed.",
      before_snippet:
        '"/orders/{id}/legacy": {\n  "delete": { "operationId": "deleteLegacyOrder" }\n}',
      after_snippet: null,
    }),
    change(ORDERS_ID, ORDERS_V240, ORDERS_V230, 1 * DAY, {
      severity: "risky",
      kind: "modified",
      endpoint_path: "/orders/{id}",
      method: "GET",
      target: "GET /orders/{id} › response.order.status",
      summary: "Enum values removed from `order.status`: `partially_refunded`.",
      before_snippet: '"enum": ["pending", "paid", "partially_refunded", "fulfilled", "cancelled"]',
      after_snippet: '"enum": ["pending", "paid", "fulfilled", "cancelled"]',
    }),
    change(ORDERS_ID, ORDERS_V240, ORDERS_V230, 2 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/orders/{id}/timeline",
      method: "GET",
      target: "GET /orders/{id}/timeline",
      summary: "Endpoint `GET /orders/{id}/timeline` was added.",
      before_snippet: null,
      after_snippet:
        '"/orders/{id}/timeline": {\n  "get": { "operationId": "getOrderTimeline" }\n}',
    }),
    change(ORDERS_ID, ORDERS_V240, ORDERS_V230, 2 * DAY + HOUR, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/orders",
      method: "POST",
      target: "POST /orders › response.header.X-Request-Id",
      summary: "Response header `X-Request-Id` was added.",
      before_snippet: null,
      after_snippet: '"X-Request-Id": { "required": true, "schema": { "type": "string" } }',
    }),
    change(ORDERS_ID, ORDERS_V230, ORDERS_V220, 35 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/orders/{id}",
      method: "PATCH",
      target: "PATCH /orders/{id}",
      summary: "Endpoint `PATCH /orders/{id}` was added.",
      before_snippet: null,
      after_snippet: '"patch": { "operationId": "updateOrder" }',
    }),
    change(ORDERS_ID, ORDERS_V230, ORDERS_V220, 36 * DAY, {
      severity: "risky",
      kind: "modified",
      endpoint_path: "/orders",
      method: "POST",
      target: "POST /orders › request.notes.maxLength",
      summary: "Constraint added: `notes.maxLength` is now 280.",
      before_snippet: '"notes": { "type": "string" }',
      after_snippet: '"notes": { "type": "string", "maxLength": 280 }',
    }),
    change(STRIPE_ID, STRIPE_V15, STRIPE_V01, 5 * HOUR, {
      severity: "breaking",
      kind: "modified",
      endpoint_path: "/v1/payment_intents",
      method: "POST",
      target: "POST /v1/payment_intents › response.error.type",
      summary:
        "Enum values removed from `error.type`: `card_declined`, `expired_card`. Switch on API error codes instead of decline reasons.",
      before_snippet:
        '"enum": ["api_error", "card_declined", "expired_card", "authentication_error", "invalid_request_error"]',
      after_snippet: '"enum": ["api_error", "authentication_error", "invalid_request_error"]',
    }),
    change(STRIPE_ID, STRIPE_V15, STRIPE_V01, 1 * DAY, {
      severity: "risky",
      kind: "modified",
      endpoint_path: "/v1/payment_intents",
      method: "POST",
      target: "POST /v1/payment_intents › request.payment_method_options",
      summary: "Type of `payment_method_options` changed from `string` to `object`.",
      before_snippet: '"payment_method_options": { "type": "string" }',
      after_snippet: '"payment_method_options": { "type": "object" }',
    }),
    change(STRIPE_ID, STRIPE_V15, STRIPE_V01, 2 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/v1/setup_intents/{id}/confirm",
      method: "POST",
      target: "POST /v1/setup_intents/{id}/confirm",
      summary: "Endpoint `POST /v1/setup_intents/{id}/confirm` was added.",
      before_snippet: null,
      after_snippet: '"post": { "operationId": "confirmSetupIntent" }',
    }),
    change(STRIPE_ID, STRIPE_V01, null, 38 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/v1/payment_intents/{id}",
      method: "GET",
      target: "GET /v1/payment_intents/{id}",
      summary: "Endpoint `GET /v1/payment_intents/{id}` was added.",
      before_snippet: null,
      after_snippet: '"get": { "operationId": "getPaymentIntent" }',
    }),
    change(CHECKOUT_ID, CHECKOUT_V52, CHECKOUT_V51, 8 * HOUR, {
      severity: "risky",
      kind: "modified",
      endpoint_path: "/checkout/session",
      method: "POST",
      target: "POST /checkout/session › request.idempotency_key",
      summary: "Request field `idempotency_key` is now required.",
      before_snippet: '"required": ["currency", "line_items"]',
      after_snippet: '"required": ["idempotency_key", "currency", "line_items"]',
    }),
    change(CHECKOUT_ID, CHECKOUT_V52, CHECKOUT_V51, 3 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/checkout/session/{id}",
      method: "GET",
      target: "GET /checkout/session/{id}",
      summary: "Endpoint `GET /checkout/session/{id}` was added.",
      before_snippet: null,
      after_snippet: '"get": { "operationId": "getCheckoutSession" }',
    }),
    change(INVENTORY_ID, INVENTORY_V31, INVENTORY_V30, 6 * DAY, {
      severity: "safe",
      kind: "modified",
      endpoint_path: "/inventory/items/{sku}",
      method: "GET",
      target: "GET /inventory/items/{sku} › response.status",
      summary: "Enum value `reserved` was added to `reservation.status`.",
      before_snippet: '"enum": ["available", "allocated"]',
      after_snippet: '"enum": ["available", "allocated", "reserved"]',
    }),
    change(INVENTORY_ID, INVENTORY_V31, INVENTORY_V30, 7 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/inventory/reservations",
      method: "POST",
      target: "POST /inventory/reservations",
      summary: "Endpoint `POST /inventory/reservations` was added.",
      before_snippet: null,
      after_snippet: '"post": { "operationId": "reserveInventory" }',
    }),
    change(TWILIO_ID, TWILIO_V19, TWILIO_V18, 12 * DAY, {
      severity: "safe",
      kind: "added",
      endpoint_path: "/v1/messages/{sid}/feedback",
      method: "POST",
      target: "POST /v1/messages/{sid}/feedback",
      summary: "Endpoint `POST /v1/messages/{sid}/feedback` was added.",
      before_snippet: null,
      after_snippet: '"post": { "operationId": "submitMessageFeedback" }',
    }),
  ];

  const endpoints: DemoEndpoint[] = [];
  for (const version of versions) {
    endpoints.push(...endpointsFromSpec(version.api_id, version.id, version.spec));
  }

  const incidents: DemoIncident[] = [
    {
      id: "c1000000-0000-4000-8000-000000000001",
      org_id: ORG_ID,
      api_id: ORDERS_ID,
      code: "INV-231",
      title: "Orders v2.4.0 removed the discount field used by checkout",
      severity: "critical",
      status: "mitigating",
      summary:
        "Orders API v2.4.0 removed `order.discount`, made `currency` required, and retired the legacy delete endpoint. Four mapped consumers still read the removed field on the create-order response.",
      root_cause:
        "The v2.4.0 release removed `discount` from the response schema while Checkout API and Partner Portal still deserialize it. Review the migration plan before deploying the Orders rollout.",
      assignee: "Mei Chen",
      affected_services: 4,
      affected_endpoints: 3,
      opened_at: at(2 * HOUR),
      updated_at: at(40 * MINUTE),
      last_version_id: ORDERS_V240,
      github_pr_url: "https://github.com/acme/orders-api/pull/418",
      github_pr_number: 418,
    },
    {
      id: "c1000000-0000-4000-8000-000000000002",
      org_id: ORG_ID,
      api_id: STRIPE_ID,
      code: "INV-228",
      title: "Stripe error type enum no longer returns card_declined",
      severity: "high",
      status: "mitigating",
      summary:
        "The Stripe 2026-11-15 API version removed `card_declined` and `expired_card` from `error.type`. Billing Worker still branches on those values, so declines will be misclassified.",
      root_cause:
        "Stripe consolidated decline reasons under `api_error`. Billing Worker must inspect `decline_code` instead of `error.type`.",
      assignee: "Sam Okafor",
      affected_services: 2,
      affected_endpoints: 1,
      opened_at: at(5 * HOUR),
      updated_at: at(1 * HOUR),
      last_version_id: STRIPE_V15,
      github_pr_url: "https://github.com/acme/payments-docs/pull/77",
      github_pr_number: 77,
    },
    {
      id: "c1000000-0000-4000-8000-000000000003",
      org_id: ORG_ID,
      api_id: CHECKOUT_ID,
      code: "INV-224",
      title: "Checkout now requires idempotency_key on session creation",
      severity: "medium",
      status: "identified",
      summary:
        "Checkout API 5.2.0 made `idempotency_key` mandatory. Storefront and Support Tool still create sessions without it, producing 400 responses.",
      root_cause:
        "The shared checkout client predates the idempotency rollout. Upgrade the client and pass a stable key.",
      assignee: null,
      affected_services: 2,
      affected_endpoints: 1,
      opened_at: at(8 * HOUR),
      updated_at: at(2 * HOUR),
      last_version_id: CHECKOUT_V52,
      github_pr_url: null,
      github_pr_number: null,
    },
    {
      id: "c1000000-0000-4000-8000-000000000004",
      org_id: ORG_ID,
      api_id: INVENTORY_ID,
      code: "INV-219",
      title: "Inventory reservation status added the reserved value",
      severity: "low",
      status: "resolved",
      summary:
        "Inventory Service 3.1.0 added `reserved` to the reservation status enum. Fulfilment handles unknown values and needed no change.",
      root_cause: "Additive enum change. Fulfilment already defaults unknown statuses safely.",
      assignee: "Priya Nair",
      affected_services: 1,
      affected_endpoints: 1,
      opened_at: at(6 * DAY),
      updated_at: at(5 * DAY),
      last_version_id: INVENTORY_V31,
      github_pr_url: null,
      github_pr_number: null,
    },
    {
      id: "c1000000-0000-4000-8000-000000000005",
      org_id: ORG_ID,
      api_id: ORDERS_ID,
      code: "INV-211",
      title: "Orders notes field length limit shortened",
      severity: "medium",
      status: "resolved",
      summary:
        "Orders 2.3.0 capped `notes` at 280 characters. The three callers that could exceed the limit were corrected.",
      root_cause: "Constraint added without a coordinated client change.",
      assignee: "Mei Chen",
      affected_services: 3,
      affected_endpoints: 1,
      opened_at: at(36 * DAY),
      updated_at: at(35 * DAY),
      last_version_id: ORDERS_V230,
      github_pr_url: null,
      github_pr_number: null,
    },
  ];

  const event = (
    incidentId: string,
    ago: number,
    kind: string,
    label: string,
    detail: string | null = null,
  ): DemoEvent => ({
    id: randomUUID(),
    incident_id: incidentId,
    at: at(ago),
    kind,
    label,
    detail,
  });

  const incidentsById = Object.fromEntries(
    incidents.map((incident) => [incident.code, incident.id]),
  );

  const events: DemoEvent[] = [
    event(
      incidentsById["INV-231"],
      2 * HOUR,
      "breaking",
      "Breaking change detected",
      "3 breaking changes in Orders API v2.4.0",
    ),
    event(
      incidentsById["INV-231"],
      1 * HOUR + 50 * MINUTE,
      "analyzing",
      "Consumers resolved",
      "4 services mapped to affected operations",
    ),
    event(
      incidentsById["INV-231"],
      1 * HOUR + 20 * MINUTE,
      "analyzing",
      "Migration plan generated",
      "Evidence linked to Orders v2.4.0",
    ),
    event(
      incidentsById["INV-231"],
      40 * MINUTE,
      "drift",
      "Status → mitigating",
      "Checkout adapter patch opened",
    ),
    event(
      incidentsById["INV-228"],
      5 * HOUR,
      "breaking",
      "Breaking change detected",
      "1 breaking change in Stripe 2026-11-15",
    ),
    event(
      incidentsById["INV-228"],
      4 * HOUR,
      "analyzing",
      "Consumers resolved",
      "Billing Worker and Admin Console mapped",
    ),
    event(incidentsById["INV-228"], 2 * HOUR, "analyzing", "Migration plan generated", null),
    event(
      incidentsById["INV-228"],
      1 * HOUR,
      "drift",
      "Status → mitigating",
      "Decline-code fallback deployed to staging",
    ),
    event(
      incidentsById["INV-224"],
      8 * HOUR,
      "drift",
      "Risky change detected",
      "Required request field added",
    ),
    event(
      incidentsById["INV-224"],
      6 * HOUR,
      "analyzing",
      "Consumers resolved",
      "Storefront and Support Tool mapped",
    ),
    event(incidentsById["INV-224"], 2 * HOUR, "analyzing", "Status → identified", null),
    event(incidentsById["INV-219"], 6 * DAY, "stable", "Change detected", "Additive enum value"),
    event(incidentsById["INV-219"], 5 * DAY + 10 * HOUR, "analyzing", "Status → identified", null),
    event(
      incidentsById["INV-219"],
      5 * DAY,
      "stable",
      "Status → resolved",
      "No consumer changes required",
    ),
    event(incidentsById["INV-211"], 36 * DAY, "drift", "Change detected", "Constraint added"),
    event(incidentsById["INV-211"], 35 * DAY, "stable", "Status → resolved", "All callers updated"),
  ];

  const dependencies: DemoDependency[] = [
    {
      id: "d1000000-0000-4000-8000-000000000001",
      org_id: ORG_ID,
      source_service: "Checkout API",
      target_api_id: ORDERS_ID,
      endpoint_path: "/orders",
      method: "POST",
      weight: 5,
      repository: "acme/checkout",
      notes: "Critical checkout path",
      created_at: at(120 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000002",
      org_id: ORG_ID,
      source_service: "Mobile BFF",
      target_api_id: ORDERS_ID,
      endpoint_path: "/orders",
      method: "POST",
      weight: 4,
      repository: "acme/mobile-bff",
      notes: "iOS and Android order placement",
      created_at: at(110 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000003",
      org_id: ORG_ID,
      source_service: "Partner Portal",
      target_api_id: ORDERS_ID,
      endpoint_path: "/orders/{id}",
      method: "GET",
      weight: 3,
      repository: "acme/partner-portal",
      notes: "Reseller order tracking",
      created_at: at(98 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000004",
      org_id: ORG_ID,
      source_service: "Analytics ETL",
      target_api_id: ORDERS_ID,
      endpoint_path: null,
      method: null,
      weight: 1,
      repository: "acme/analytics",
      notes: "Nightly order warehouse sync",
      created_at: at(90 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000005",
      org_id: ORG_ID,
      source_service: "Billing Worker",
      target_api_id: STRIPE_ID,
      endpoint_path: "/v1/payment_intents",
      method: "POST",
      weight: 5,
      repository: "acme/billing",
      notes: "Card capture and retries",
      created_at: at(88 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000006",
      org_id: ORG_ID,
      source_service: "Admin Console",
      target_api_id: STRIPE_ID,
      endpoint_path: null,
      method: null,
      weight: 2,
      repository: "acme/admin",
      notes: "Refunds and dispute review",
      created_at: at(80 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000007",
      org_id: ORG_ID,
      source_service: "Notifications",
      target_api_id: TWILIO_ID,
      endpoint_path: "/v1/messages",
      method: "POST",
      weight: 3,
      repository: "acme/notifications",
      notes: "Order and delivery SMS",
      created_at: at(70 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000008",
      org_id: ORG_ID,
      source_service: "Fulfilment",
      target_api_id: INVENTORY_ID,
      endpoint_path: "/inventory/reservations",
      method: "POST",
      weight: 4,
      repository: "acme/fulfilment",
      notes: "Warehouse stock reservation",
      created_at: at(66 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000009",
      org_id: ORG_ID,
      source_service: "Storefront",
      target_api_id: CHECKOUT_ID,
      endpoint_path: "/checkout/session",
      method: "POST",
      weight: 4,
      repository: "acme/storefront",
      notes: "Customer-facing checkout",
      created_at: at(60 * DAY),
    },
    {
      id: "d1000000-0000-4000-8000-000000000010",
      org_id: ORG_ID,
      source_service: "Support Tool",
      target_api_id: INVENTORY_ID,
      endpoint_path: "/inventory/items/{sku}",
      method: "GET",
      weight: 1,
      repository: "acme/support",
      notes: "Agent stock lookup",
      created_at: at(50 * DAY),
    },
  ];

  const runtime: RuntimeMetricRow[] = [
    ...buildRuntimeRows(
      ORDERS_ID,
      [
        {
          method: "POST",
          path: "/orders",
          recent: { requests: 1600, errors: 260, p95: 5000 },
          baseline: { requests: 15_000, errors: 150, p95: 250 },
        },
        {
          method: "GET",
          path: "/orders/{id}",
          recent: { requests: 800, errors: 40, p95: 2500 },
          baseline: { requests: 9000, errors: 45, p95: 250 },
        },
      ],
      now,
    ),
    ...buildRuntimeRows(
      STRIPE_ID,
      [
        {
          method: "POST",
          path: "/v1/payment_intents",
          recent: { requests: 1400, errors: 92, p95: 1000 },
          baseline: { requests: 12_000, errors: 120, p95: 250 },
        },
      ],
      now,
    ),
    ...buildRuntimeRows(
      INVENTORY_ID,
      [
        {
          method: "GET",
          path: "/inventory/items/{sku}",
          recent: { requests: 800, errors: 4, p95: 100 },
          baseline: { requests: 8000, errors: 9, p95: 100 },
        },
      ],
      now,
    ),
    ...buildRuntimeRows(
      TWILIO_ID,
      [
        {
          method: "POST",
          path: "/v1/messages",
          recent: { requests: 600, errors: 1, p95: 250 },
          baseline: { requests: 5000, errors: 4, p95: 250 },
        },
      ],
      now,
    ),
  ];

  const members: DemoMember[] = [
    {
      id: "f1000000-0000-4000-8000-000000000001",
      org_id: ORG_ID,
      user_id: USER_ID,
      role: "owner",
      created_at: at(180 * DAY),
    },
    {
      id: "f1000000-0000-4000-8000-000000000002",
      org_id: ORG_ID,
      user_id: "10000000-0000-4000-8000-000000000002",
      role: "admin",
      created_at: at(150 * DAY),
    },
    {
      id: "f1000000-0000-4000-8000-000000000003",
      org_id: ORG_ID,
      user_id: "10000000-0000-4000-8000-000000000003",
      role: "member",
      created_at: at(120 * DAY),
    },
  ];

  return {
    org: {
      id: ORG_ID,
      name: "Northwind Commerce",
      slug: "northwind",
      owner_id: USER_ID,
      created_at: at(180 * DAY),
    },
    members,
    apis,
    versions,
    changes,
    endpoints,
    incidents,
    events,
    dependencies,
    runtime,
    copilot: new Map(),
  };
}

let state: DemoState = createInitialState();

export function resetDemoStore(): void {
  state = createInitialState();
}

export function demoAccount() {
  return { id: USER_ID, email: USER_EMAIL };
}

function apiById(apiId: string): DemoApi | undefined {
  return state.apis.find((api) => api.id === apiId);
}

function versionById(versionId: string): DemoVersion | undefined {
  return state.versions.find((version) => version.id === versionId);
}

function apiName(apiId: string | null): string {
  return state.apis.find((api) => api.id === apiId)?.name ?? "—";
}

function nextIncidentCode(): string {
  const highest = state.incidents.reduce((max, incident) => {
    const value = Number(incident.code.replace("INV-", ""));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 231);
  return `INV-${highest + 1}`;
}

/* ------------------------------------------------------------- read models */

export function listApisDemo() {
  return structuredClone([...state.apis].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
}

export function getCurrentWorkspaceDemo() {
  return structuredClone(state.org);
}

export function getApiDetailDemo(apiId: string) {
  const api = apiById(apiId);
  if (!api) return null;
  const versions = state.versions
    .filter((version) => version.api_id === apiId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const changes = state.changes
    .filter((change) => change.api_id === apiId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 50);
  const endpoints = state.endpoints
    .filter(
      (endpoint) =>
        endpoint.api_id === apiId &&
        endpoint.version_id === (api.current_version_id ?? "00000000-0000-0000-0000-000000000000"),
    )
    .sort((a, b) => a.path.localeCompare(b.path));
  return structuredClone({ api, versions, changes, endpoints });
}

export function getDashboardOverviewDemo() {
  const since30 = Date.now() - 30 * DAY;
  const apis = [...state.apis].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const apiIds = new Set(apis.map((api) => api.id));
  const changes = state.changes.filter((change) => apiIds.has(change.api_id));
  const changes30 = changes.filter((change) => new Date(change.created_at).getTime() >= since30);
  const openIncidents = state.incidents
    .filter((incident) => incident.status !== "resolved")
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at))
    .slice(0, 6);
  const recentIncidents = [...state.incidents]
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at))
    .slice(0, 4);
  const recentChanges = [...changes]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 12)
    .map((change) => ({ ...change, api_name: apiName(change.api_id) }));

  const avgGenome = apis.length
    ? Math.round(apis.reduce((sum, api) => sum + api.genome, 0) / apis.length)
    : 0;

  return structuredClone({
    stats: {
      apiCount: apis.length,
      vendorCount: apis.filter((api) => api.kind === "third-party").length,
      internalCount: apis.filter((api) => api.kind === "internal").length,
      dependencyCount: state.dependencies.length,
      changes30d: changes30.length,
      breaking30d: changes30.filter((change) => change.severity === "breaking").length,
      risky30d: changes30.filter((change) => change.severity === "risky").length,
      totalChanges: changes.length,
      openIncidents: openIncidents.length,
      avgGenome,
      statusCounts: {
        stable: apis.filter((api) => api.status === "stable").length,
        drifting: apis.filter((api) => api.status === "drifting").length,
        breaking: apis.filter((api) => api.status === "breaking").length,
        analyzing: apis.filter((api) => api.status === "analyzing").length,
      },
    },
    apis: apis.map((api) => ({
      id: api.id,
      name: api.name,
      status: api.status,
      genome: api.genome,
      kind: api.kind,
      current_version_id: api.current_version_id,
      last_checked: api.last_checked,
      updated_at: api.updated_at,
    })),
    openIncidents: openIncidents.map((incident) => ({
      id: incident.id,
      code: incident.code,
      title: incident.title,
      severity: incident.severity,
      status: incident.status,
      opened_at: incident.opened_at,
      updated_at: incident.updated_at,
      affected_endpoints: incident.affected_endpoints,
    })),
    recentIncidents: recentIncidents.map((incident) => ({
      id: incident.id,
      code: incident.code,
      title: incident.title,
      severity: incident.severity,
      opened_at: incident.opened_at,
    })),
    recentChanges,
  });
}

export function getContractIntelligenceDemo(apiId?: string) {
  const apis = [...state.apis]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((api) => ({
      id: api.id,
      name: api.name,
      status: api.status,
      current_version_id: api.current_version_id,
    }));
  const selectedId = apiId ?? apis[0]?.id ?? null;
  if (!selectedId) return { apis: [], selectedId: null, versions: [], changes: [] };
  const versions = state.versions
    .filter((version) => version.api_id === selectedId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20)
    .map((version) => ({
      id: version.id,
      version: version.version,
      created_at: version.created_at,
      endpoint_count: version.endpoint_count,
      breaking_count: version.breaking_count,
      change_count: version.change_count,
      is_current: version.is_current,
    }));
  const changes = state.changes
    .filter((change) => change.api_id === selectedId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 200);
  return structuredClone({ apis, selectedId, versions, changes });
}

export function listIncidentsDemo() {
  return structuredClone(
    [...state.incidents]
      .sort((a, b) => b.opened_at.localeCompare(a.opened_at))
      .map((incident) => ({ ...incident, api_name: apiName(incident.api_id) })),
  );
}

export function getIncidentDetailDemo(incidentId: string) {
  const incident = state.incidents.find((item) => item.id === incidentId);
  if (!incident) return null;
  const events = state.events
    .filter((event) => event.incident_id === incidentId)
    .sort((a, b) => a.at.localeCompare(b.at));
  let changes = state.changes.filter((change) => change.api_id === incident.api_id);
  if (incident.last_version_id) {
    changes = changes.filter((change) => change.to_version_id === incident.last_version_id);
  }
  changes = [...changes].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, 100);
  const dependencies = state.dependencies
    .filter((dependency) => dependency.target_api_id === incident.api_id)
    .sort((a, b) => a.source_service.localeCompare(b.source_service));
  const version = incident.last_version_id ? versionById(incident.last_version_id) : null;
  return structuredClone({
    incident: { ...incident, api_name: apiName(incident.api_id) },
    events,
    changes,
    dependencies,
    version: version ? { id: version.id, version: version.version } : null,
  });
}

const STATUS_RANK: Record<DemoApiStatus, number> = {
  stable: 0,
  analyzing: 1,
  drifting: 2,
  breaking: 3,
};

export function getReliabilityGraphDemo() {
  const apis = state.apis;
  const deps = state.dependencies;
  const currentVersionIds = new Set(
    apis.map((api) => api.current_version_id).filter((id): id is string => Boolean(id)),
  );
  const currentChanges = state.changes.filter(
    (change) =>
      change.severity === "breaking" &&
      currentVersionIds.has(change.to_version_id) &&
      apis.some((api) => api.id === change.api_id),
  );

  const apiByIdMap = new Map(apis.map((api) => [api.id, api]));
  const nodes: GraphNode[] = apis.map((api) => ({
    id: api.id,
    label: api.name,
    type: api.kind === "third-party" ? "external" : "api",
    status: api.status,
    health: api.genome,
  }));

  const serviceNames = [...new Set(deps.map((dependency) => dependency.source_service))];
  for (const service of serviceNames) {
    const targets = deps
      .filter((dependency) => dependency.source_service === service)
      .map((dependency) => apiByIdMap.get(dependency.target_api_id))
      .filter((api): api is DemoApi => Boolean(api));
    const worst = targets.reduce<GraphNode["status"]>(
      (current, api) => (STATUS_RANK[api.status] > STATUS_RANK[current] ? api.status : current),
      "stable",
    );
    nodes.push({
      id: `svc:${service}`,
      label: service,
      type: "service",
      status: worst,
      health: targets.length ? Math.min(...targets.map((api) => api.genome)) : 100,
    });
  }

  const edges: GraphEdge[] = deps.map((dependency) => ({
    id: dependency.id,
    source: `svc:${dependency.source_service}`,
    target: dependency.target_api_id,
    weight: dependency.weight,
    endpointPath: dependency.endpoint_path,
    method: dependency.method,
  }));

  const impactedDependencyIds = new Set<string>();
  for (const api of apis.filter(
    (item) => item.status === "breaking" || item.status === "drifting",
  )) {
    const candidates = deps.filter((dependency) => dependency.target_api_id === api.id);
    const changes = currentChanges.filter((change) => change.api_id === api.id);
    const impacted = changes.length
      ? candidates.filter((dependency) =>
          changes.some((change) => dependencyMatchesChange(dependency, change)),
        )
      : candidates;
    for (const dependency of impacted) impactedDependencyIds.add(dependency.id);
  }

  const reverse: Record<string, string[]> = {};
  for (const dependency of deps) {
    if (!impactedDependencyIds.has(dependency.id)) continue;
    const source = `svc:${dependency.source_service}`;
    (reverse[dependency.target_api_id] ??= []).push(source);
  }
  const blast: Record<string, string[]> = {};
  for (const api of apis.filter(
    (item) => item.status === "breaking" || item.status === "drifting",
  )) {
    const seen = new Set<string>([api.id]);
    const queue = [api.id];
    while (queue.length) {
      const current = queue.shift();
      if (!current) continue;
      for (const parent of reverse[current] ?? []) {
        if (!seen.has(parent)) {
          seen.add(parent);
          queue.push(parent);
        }
      }
    }
    blast[api.id] = [...seen];
  }

  return structuredClone({ nodes, edges, blast, dependencies: deps });
}

export function listDependenciesDemo() {
  return structuredClone(
    [...state.dependencies]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((dependency) => ({
        ...dependency,
        api_name: apiName(dependency.target_api_id),
      })),
  );
}

export function getRuntimeSummaryDemo(apiId: string) {
  if (!apiById(apiId)) throw new Error("API not found in this workspace.");
  const rows = state.runtime.filter((row) => row.api_id === apiId);
  const now = new Date();
  const start = new Date(now.getTime() - 24 * HOUR);
  const keys = [...new Set(rows.map((row) => `${row.method} ${row.endpoint_path}`))];
  const endpoints = keys
    .map((key) => {
      const endpointRows = rows.filter((row) => `${row.method} ${row.endpoint_path}` === key);
      const [method, ...path] = key.split(" ");
      return {
        method,
        path: path.join(" "),
        ...summarizeRuntimeMetrics(endpointRows, start, now),
      };
    })
    .sort((left, right) => right.requests - left.requests)
    .slice(0, 20);
  return { drift: detectRuntimeDrift(rows, now), endpoints };
}

export function getRuntimeDriftOverviewDemo() {
  const now = new Date();
  return {
    apis: [...state.apis]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((api) => ({
        id: api.id,
        name: api.name,
        status: api.status,
        runtime: detectRuntimeDrift(
          state.runtime.filter((row) => row.api_id === api.id),
          now,
        ),
      })),
  };
}

export function getWorkspaceSettingsDemo() {
  return structuredClone({
    org: state.org,
    myRole: "owner",
    me: { id: USER_ID, email: USER_EMAIL },
    members: state.members.map((member) => ({
      ...member,
      isMe: member.user_id === USER_ID,
    })),
    stats: { apiCount: state.apis.length, depCount: state.dependencies.length },
  });
}

export function getGithubOverviewDemo() {
  const prs = state.incidents
    .filter((incident) => Boolean(incident.github_pr_url))
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at))
    .map((incident) => ({
      id: incident.id,
      code: incident.code,
      title: incident.title,
      severity: incident.severity,
      status: incident.status,
      opened_at: incident.opened_at,
      github_pr_url: incident.github_pr_url,
      github_pr_number: incident.github_pr_number,
      api_id: incident.api_id,
      api_name: apiName(incident.api_id),
    }));
  return {
    apis: state.apis.map((api) => ({
      id: api.id,
      name: api.name,
      github_repo: api.github_repo,
      status: api.status,
    })),
    connectedRepos: state.apis.filter((api) => api.github_repo).length,
    prCount: prs.length,
    criticalCount: state.incidents.filter((incident) => incident.severity === "critical").length,
    prs: prs.slice(0, 20),
    tokenConfigured: true,
  };
}

/* --------------------------------------------------------------- mutations */

export type CreateApiInput = {
  name: string;
  baseUrl: string;
  specUrl?: string | null;
  githubRepo?: string | null;
  kind?: "internal" | "third-party";
  owningTeam?: string;
  monitorInterval?: string;
  tags?: string[];
};

export function createApiDemo(input: CreateApiInput) {
  if (!input?.name?.trim()) throw new Error("API name is required.");
  if (!input?.baseUrl?.trim()) throw new Error("Base URL is required.");
  const api: DemoApi = {
    id: randomUUID(),
    org_id: ORG_ID,
    name: input.name.trim(),
    base_url: input.baseUrl.trim(),
    spec_url: input.specUrl?.trim() || null,
    github_repo: input.githubRepo?.trim() || null,
    kind: input.kind ?? "internal",
    tags: input.tags ?? [],
    owning_team: input.owningTeam?.trim() || null,
    monitor_interval: input.monitorInterval ?? "15m",
    status: "analyzing",
    genome: 100,
    current_version_id: null,
    last_checked: null,
    last_check_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    runtime_token_last4: null,
    runtime_token_created_at: null,
    runtime_ingest_enabled: false,
  };
  state.apis.unshift(api);
  return { id: api.id };
}

export function updateApiSettingsDemo(input: {
  apiId: string;
  specUrl: string | null;
  githubRepo?: string | null;
}) {
  const api = apiById(input.apiId);
  if (!api) throw new Error("API not found in this workspace.");
  api.spec_url = input.specUrl?.trim() || null;
  if (input.githubRepo !== undefined) api.github_repo = input.githubRepo?.trim() || null;
  api.updated_at = new Date().toISOString();
  return { ok: true };
}

export function parseSpecTextClient(specText: string): OpenApiSpec {
  let parsed: unknown;
  try {
    parsed = JSON.parse(specText);
  } catch {
    throw new Error("Unable to parse spec — please provide valid JSON OpenAPI.");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Spec must be a JSON object.");
  }
  const value = parsed as Record<string, unknown>;
  const hasVersion = typeof value.openapi === "string" || typeof value.swagger === "string";
  const hasPaths = value.paths !== null && typeof value.paths === "object";
  if (!hasVersion || !hasPaths) {
    throw new Error("Doesn't look like a valid OpenAPI spec (missing openapi/paths).");
  }
  return value as OpenApiSpec;
}

/**
 * Produces a realistic next-version spec from the current one so a visitor can
 * exercise the semantic diff without authoring OpenAPI by hand.
 */
export function buildExampleSpec(apiId: string): string {
  const api = apiById(apiId);
  const current = api?.current_version_id ? versionById(api.current_version_id) : undefined;
  const base = current?.spec ?? {
    openapi: "3.1.0",
    info: { title: api?.name ?? "Example API", version: "1.0.0" },
    paths: {
      "/widgets": {
        get: { operationId: "listWidgets", responses: { "200": { description: "OK" } } },
      },
    },
  };
  const next = structuredClone(base) as OpenApiSpec;
  const paths = (next.paths ?? {}) as Record<string, Record<string, unknown>>;
  const pathKeys = Object.keys(paths);
  if (pathKeys.length > 1) {
    delete paths[pathKeys[pathKeys.length - 1]];
  }
  const firstPath = Object.keys(paths)[0];
  const firstItem = firstPath ? paths[firstPath] : undefined;
  if (firstItem) {
    const method = HTTP_METHODS.find((candidate) => firstItem[candidate]);
    const operation = method
      ? (firstItem[method] as { parameters?: Array<Record<string, unknown>> })
      : undefined;
    if (operation) {
      operation.parameters = [
        ...(operation.parameters ?? []),
        {
          name: "X-Client-Version",
          in: "header",
          required: true,
          schema: { type: "string" },
        },
      ];
    }
  }
  const schemas = next.components?.schemas ?? {};
  for (const schema of Object.values(schemas)) {
    for (const property of Object.values(schema.properties ?? {})) {
      if (Array.isArray(property.enum) && property.enum.length > 1) {
        property.enum = property.enum.slice(0, -1);
        break;
      }
    }
  }
  const version = (next.info as { version?: string } | undefined)?.version;
  if (next.info) {
    (next.info as Record<string, unknown>).version =
      typeof version === "string" ? `${version}-next` : "next";
  }
  return JSON.stringify(next, null, 2);
}

export function submitSpecVersionDemo(input: {
  apiId: string;
  specText: string;
  versionLabel?: string;
}) {
  const api = apiById(input.apiId);
  if (!api) throw new Error("API not found or you don't have access to it.");
  const spec = parseSpecTextClient(input.specText);
  const current = api.current_version_id ? versionById(api.current_version_id) : undefined;
  const previousSpec = current?.spec ?? {};
  const unchanged = Boolean(current) && stableStringify(current?.spec) === stableStringify(spec);
  if (unchanged && current) {
    return {
      versionId: current.id,
      versionLabel: current.version,
      endpointCount: current.endpoint_count,
      summary: { breaking: 0, risky: 0, safe: 0, total: 0 },
      status: api.status,
      genome: api.genome,
      incidentId: null as string | null,
      unchanged: true,
    };
  }

  const changes = diffOpenApiSpecs(previousSpec as OpenApiSpec, spec);
  const counts = summarizeSeverity(changes);
  const summary = { ...counts, total: changes.length };
  const created = new Date().toISOString();
  const label =
    input.versionLabel?.trim() ||
    (typeof (spec.info as { version?: unknown } | undefined)?.version === "string"
      ? ((spec.info as { version: string }).version as string)
      : created.slice(0, 10));
  const versionId = randomUUID();
  const endpointRows = endpointsFromSpec(api.id, versionId, spec);

  for (const version of state.versions) {
    if (version.api_id === api.id) version.is_current = false;
  }
  state.versions.push({
    id: versionId,
    api_id: api.id,
    version: label,
    source: "upload",
    endpoint_count: endpointRows.length,
    change_count: changes.length,
    breaking_count: summary.breaking,
    is_current: true,
    created_at: created,
    spec,
  });
  state.endpoints = state.endpoints.filter(
    (endpoint) => !(endpoint.api_id === api.id && endpoint.version_id === versionId),
  );
  state.endpoints.push(...endpointRows);

  const newChanges: DemoChange[] = changes.map((change) => ({
    id: randomUUID(),
    api_id: api.id,
    to_version_id: versionId,
    from_version_id: current?.id ?? null,
    created_at: created,
    severity: change.severity,
    kind: change.kind,
    endpoint_path: change.endpoint_path || null,
    method: change.method,
    target: change.target,
    summary: change.summary,
    before_snippet: change.before_snippet,
    after_snippet: change.after_snippet,
  }));
  state.changes.push(...newChanges);

  api.current_version_id = versionId;
  api.status = summary.breaking ? "breaking" : summary.risky ? "drifting" : "stable";
  api.genome = Math.max(20, Math.min(100, 100 - summary.breaking * 9 - summary.risky * 3));
  api.last_checked = created;
  api.updated_at = created;

  let incidentId: string | null = null;
  if (summary.breaking > 0) {
    const breakingChanges = newChanges.filter((change) => change.severity === "breaking");
    incidentId = randomUUID();
    const code = nextIncidentCode();
    const affectedEndpoints = new Set(
      breakingChanges.map((change) => change.endpoint_path).filter(Boolean),
    ).size;
    const affectedServices = state.dependencies.filter(
      (dependency) => dependency.target_api_id === api.id,
    ).length;
    state.incidents.unshift({
      id: incidentId,
      org_id: ORG_ID,
      api_id: api.id,
      code,
      title: `${api.name} ${label} contains ${breakingChanges.length} breaking change${
        breakingChanges.length === 1 ? "" : "s"
      }`,
      severity: breakingChanges.length >= 3 ? "critical" : "high",
      status: "detected",
      summary: breakingChanges
        .slice(0, 3)
        .map((change) => change.summary)
        .join(" "),
      root_cause: null,
      assignee: null,
      affected_services: affectedServices,
      affected_endpoints: affectedEndpoints,
      opened_at: created,
      updated_at: created,
      last_version_id: versionId,
      github_pr_url: null,
      github_pr_number: null,
    });
    state.events.push(
      {
        id: randomUUID(),
        incident_id: incidentId,
        at: created,
        kind: "breaking",
        label: "Breaking change detected",
        detail: `${breakingChanges.length} breaking change${
          breakingChanges.length === 1 ? "" : "s"
        } in ${api.name} ${label}`,
      },
      {
        id: randomUUID(),
        incident_id: incidentId,
        at: created,
        kind: "analyzing",
        label: "Consumers resolved",
        detail: `${affectedServices} service${
          affectedServices === 1 ? "" : "s"
        } mapped to this API`,
      },
    );
  }

  return {
    versionId,
    versionLabel: label,
    endpointCount: endpointRows.length,
    summary,
    status: api.status,
    genome: api.genome,
    incidentId,
    unchanged: false,
  };
}

export function updateIncidentStatusDemo(input: {
  incidentId: string;
  status: DemoIncident["status"];
}) {
  const incident = state.incidents.find((item) => item.id === input.incidentId);
  if (!incident) throw new Error("Incident not found in this workspace.");
  incident.status = input.status;
  incident.updated_at = new Date().toISOString();
  state.events.push({
    id: randomUUID(),
    incident_id: incident.id,
    at: incident.updated_at,
    kind: input.status === "resolved" ? "stable" : "analyzing",
    label: `Status → ${input.status}`,
    detail: null,
  });
  return { ok: true };
}

export function upsertDependencyDemo(input: {
  dependencyId?: string;
  sourceService: string;
  targetApiId: string;
  endpointPath?: string | null;
  method?: string | null;
  weight?: number;
  repository?: string | null;
  notes?: string | null;
}) {
  if (!input.sourceService?.trim()) throw new Error("Consumer service is required.");
  if (!apiById(input.targetApiId)) throw new Error("Target API not found in this workspace.");
  if (input.dependencyId) {
    const existing = state.dependencies.find((dependency) => dependency.id === input.dependencyId);
    if (!existing) throw new Error("Dependency not found in this workspace.");
    existing.source_service = input.sourceService.trim();
    existing.target_api_id = input.targetApiId;
    existing.endpoint_path = input.endpointPath?.trim() || null;
    existing.method = input.method || null;
    existing.weight = input.weight ?? 1;
    existing.repository = input.repository?.trim() || null;
    existing.notes = input.notes?.trim() || null;
    return { id: existing.id };
  }
  const dependency: DemoDependency = {
    id: randomUUID(),
    org_id: ORG_ID,
    source_service: input.sourceService.trim(),
    target_api_id: input.targetApiId,
    endpoint_path: input.endpointPath?.trim() || null,
    method: input.method || null,
    weight: input.weight ?? 1,
    repository: input.repository?.trim() || null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };
  state.dependencies.push(dependency);
  return { id: dependency.id };
}

export function deleteDependencyDemo(dependencyId: string) {
  const index = state.dependencies.findIndex((dependency) => dependency.id === dependencyId);
  if (index === -1) throw new Error("Dependency not found in this workspace.");
  state.dependencies.splice(index, 1);
  return { ok: true };
}

export function issueRuntimeTokenDemo(apiId: string) {
  const api = apiById(apiId);
  if (!api) throw new Error("API not found in this workspace.");
  const token = `inv_demo_${randomUUID().replace(/-/g, "")}`;
  const createdAt = new Date().toISOString();
  api.runtime_token_last4 = token.slice(-4);
  api.runtime_token_created_at = createdAt;
  api.runtime_ingest_enabled = true;
  return { token, last4: api.runtime_token_last4, createdAt };
}

export function revokeRuntimeTokenDemo(apiId: string) {
  const api = apiById(apiId);
  if (!api) throw new Error("API not found in this workspace.");
  api.runtime_token_last4 = null;
  api.runtime_token_created_at = null;
  api.runtime_ingest_enabled = false;
  return { ok: true };
}

export function setRuntimeIngestionDemo(apiId: string, enabled: boolean) {
  const api = apiById(apiId);
  if (!api) throw new Error("API not found in this workspace.");
  api.runtime_ingest_enabled = enabled;
  return { ok: true };
}

export function renameWorkspaceDemo(name: string) {
  if (!name?.trim() || name.trim().length < 2) {
    throw new Error("Workspace name must be at least 2 characters.");
  }
  state.org.name = name.trim();
  return { ok: true };
}

export function seedDemoWorkspaceDemo() {
  return {
    skipped: true,
    message: "This preview workspace already contains a realistic sample fleet.",
  };
}

export function listCopilotThreadDemo(threadId: string) {
  return structuredClone(state.copilot.get(threadId) ?? []);
}

function copilotContext() {
  const open = state.incidents.filter((incident) => incident.status !== "resolved");
  const breaking = state.changes.filter(
    (change) =>
      change.severity === "breaking" &&
      new Date(change.created_at).getTime() >= Date.now() - 30 * DAY,
  );
  return { open, breaking };
}

export function askCopilotDemo(input: { threadId: string; question: string }) {
  const turns = state.copilot.get(input.threadId) ?? [];
  const createdAt = new Date().toISOString();
  turns.push({
    id: randomUUID(),
    role: "user",
    content: input.question,
    citations: null,
    created_at: createdAt,
  });

  const question = input.question.toLowerCase();
  const { open, breaking } = copilotContext();
  let answer: string;
  let citations: Array<{ kind: string; label: string; ref: string }> = [];

  const incidentMatch = input.question.match(/INV-\d+/i);
  if (incidentMatch) {
    const incident = state.incidents.find(
      (item) => item.code.toLowerCase() === incidentMatch[0].toLowerCase(),
    );
    if (incident) {
      const api = incident.api_id ? apiById(incident.api_id) : undefined;
      answer = [
        `${incident.code} — ${incident.title}.`,
        `Severity ${incident.severity}, status ${incident.status}, owning API ${api?.name ?? "unknown"}.`,
        incident.summary ?? "",
        incident.root_cause
          ? `Root cause: ${incident.root_cause}`
          : "Root cause is still being confirmed.",
        `Next step: review the evidence-linked migration plan, update the ${incident.affected_services} mapped consumer service${
          incident.affected_services === 1 ? "" : "s"
        }, then move the incident to resolved.`,
      ]
        .filter(Boolean)
        .join("\n\n");
      citations = [
        { kind: "incident", label: `${incident.code} · ${incident.title}`, ref: incident.severity },
        ...state.changes
          .filter(
            (change) =>
              change.api_id === incident.api_id &&
              change.to_version_id === incident.last_version_id &&
              change.severity === "breaking",
          )
          .slice(0, 2)
          .map((change) => ({ kind: "change", label: change.target, ref: change.severity })),
      ];
    } else {
      answer = `I can't find an incident with code ${incidentMatch[0]} in this workspace. Open the Incident Center to see the recorded incidents.`;
    }
  } else if (/(blast|biggest|exposed|radius)/.test(question)) {
    const graph = getReliabilityGraphDemo();
    const ordersServices = (graph.blast[ORDERS_ID] ?? []).filter((id) => id.startsWith("svc:"));
    answer = [
      `Orders API currently has the largest exposed surface: ${ordersServices.length} consumer services are reachable from its breaking changes.`,
      `They are ${ordersServices.map((id) => id.replace("svc:", "")).join(", ")}.`,
      "Stripe Payments exposes Billing Worker and Admin Console, while Checkout API exposes Storefront and Support Tool.",
      "Use the Reliability Graph blast-radius trace to review each path before rolling out the Orders version.",
    ].join("\n\n");
    citations = [
      {
        kind: "incident",
        label: "INV-231 · Orders v2.4.0 removed the discount field",
        ref: "critical",
      },
      { kind: "drift", label: "Orders API blast radius", ref: "graph" },
    ];
  } else if (/(breaking|last 30|shipped|contract)/.test(question)) {
    answer = [
      `There are ${breaking.length} breaking contract changes in the last 30 days.`,
      ...breaking.slice(0, 4).map((change) => `• ${apiName(change.api_id)} — ${change.summary}`),
      "Two incidents are still open: INV-231 (Orders) and INV-228 (Stripe). The Orders change has the widest consumer impact.",
    ].join("\n");
    citations = breaking.slice(0, 3).map((change) => ({
      kind: "change",
      label: change.target,
      ref: change.severity,
    }));
  } else if (/(health|fleet|summary|summary of|overview|status)/.test(question)) {
    const counts = {
      stable: state.apis.filter((api) => api.status === "stable").length,
      drifting: state.apis.filter((api) => api.status === "drifting").length,
      breaking: state.apis.filter((api) => api.status === "breaking").length,
    };
    answer = [
      `The workspace tracks ${state.apis.length} APIs: ${counts.stable} stable, ${counts.drifting} drifting, ${counts.breaking} breaking.`,
      `Average genome is ${Math.round(
        state.apis.reduce((sum, api) => sum + api.genome, 0) / state.apis.length,
      )}.`,
      `Orders API and Stripe Payments are the two breaking APIs. Orders has live runtime errors above 12% and P95 latency near 5s on POST /orders.`,
      `${open.length} incident${open.length === 1 ? " is" : "s are"} open. Start with INV-231 because it touches four consumer services.`,
    ].join("\n\n");
    citations = [
      {
        kind: "incident",
        label: open[0] ? `${open[0].code} · ${open[0].title}` : "No open incidents",
        ref: "summary",
      },
      { kind: "endpoint", label: "POST /orders", ref: "runtime" },
    ];
  } else if (/(get started|how do i|data|useful|set up|setup)/.test(question)) {
    answer = [
      "To get value from Invariant: register each API, upload its OpenAPI JSON, and map the services that call it in the Reliability Graph.",
      "Every new upload is diffed semantically against the current version. Breaking changes open an incident with a migration plan.",
      "Optionally issue a runtime token from the API detail page and send request samples so contract drift can be compared with live latency and error behavior.",
      "In this preview you can upload a real OpenAPI file — the sample fleet is in memory and resets on reload.",
    ].join("\n\n");
    citations = [{ kind: "change", label: "In-memory preview workspace", ref: "demo" }];
  } else if (/(detect|how.*work|semantic|diff)/.test(question)) {
    answer = [
      "Invariant parses both OpenAPI documents, resolves $refs, and compares operations, parameters, request and response schemas, enums, constraints, media types, headers, and security.",
      "Each change is classified as breaking, risky, or safe. A removed response field or a new required request field is breaking; an additive enum value is safe.",
      "The diff is stored as evidence, then mapped against consumers to compute blast radius and generate a migration checklist.",
    ].join("\n\n");
    citations = [{ kind: "change", label: "Semantic OpenAPI diff engine", ref: "engine" }];
  } else {
    answer = [
      "I can answer from this workspace's recorded APIs, contract changes, incidents, dependency map, and runtime telemetry.",
      `Right now ${open.length} incidents are open and the fleet averages ${Math.round(
        state.apis.reduce((sum, api) => sum + api.genome, 0) / state.apis.length,
      )} genome.`,
      "Ask me to explain an incident code (for example INV-231), summarise breaking changes, or trace the largest blast radius.",
    ].join("\n\n");
    citations = open.slice(0, 2).map((incident) => ({
      kind: "incident",
      label: `${incident.code} · ${incident.title}`,
      ref: incident.severity,
    }));
  }

  turns.push({
    id: randomUUID(),
    role: "assistant",
    content: answer,
    citations,
    created_at: new Date(Date.now() + 1).toISOString(),
  });
  state.copilot.set(input.threadId, turns);
  return { answer, citations };
}

export const DEMO_IDS = {
  org: ORG_ID,
  user: USER_ID,
  orders: ORDERS_ID,
  checkout: CHECKOUT_ID,
  stripe: STRIPE_ID,
  inventory: INVENTORY_ID,
  twilio: TWILIO_ID,
};
