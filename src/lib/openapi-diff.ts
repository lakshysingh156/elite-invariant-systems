export type Severity = "breaking" | "risky" | "safe";
export type Kind = "added" | "removed" | "modified";
type Direction = "request" | "response";
type UnknownRecord = Record<string, unknown>;

export interface ContractChangeDraft {
  severity: Severity;
  kind: Kind;
  endpoint_path: string;
  method: string | null;
  target: string;
  summary: string;
  before_snippet: string | null;
  after_snippet: string | null;
}

export type JsonSchema = UnknownRecord & {
  type?: string | string[];
  required?: string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  enum?: unknown[];
};

export type OpenApiParameter = UnknownRecord & {
  name: string;
  in: string;
  required?: boolean;
  schema?: JsonSchema;
  content?: Record<string, MediaType>;
};

type MediaType = { schema?: JsonSchema };
type Header = { schema?: JsonSchema; content?: Record<string, MediaType>; required?: boolean };
type ResponseObject = {
  description?: string;
  headers?: Record<string, Header>;
  content?: Record<string, MediaType>;
};
type RequestBody = { required?: boolean; content?: Record<string, MediaType> };
type SecurityRequirement = Record<string, string[]>;

export type Operation = UnknownRecord & {
  operationId?: string;
  parameters?: OpenApiParameter[];
  requestBody?: RequestBody;
  responses?: Record<string, ResponseObject>;
  security?: SecurityRequirement[];
};

export type PathItem = UnknownRecord & {
  parameters?: OpenApiParameter[];
};

export type OpenApiSpec = UnknownRecord & {
  openapi?: string;
  swagger?: string;
  paths?: Record<string, PathItem>;
  components?: UnknownRecord & {
    schemas?: Record<string, JsonSchema>;
    parameters?: Record<string, OpenApiParameter>;
    requestBodies?: Record<string, RequestBody>;
    responses?: Record<string, ResponseObject>;
    securitySchemes?: UnknownRecord;
  };
  security?: SecurityRequirement[];
};

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

function record(value: unknown): UnknownRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : undefined;
}

function snippet(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const object = record(value);
  if (!object) return JSON.stringify(value) ?? String(value);
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
    .join(",")}}`;
}

function resolvePointer(root: OpenApiSpec, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  return ref
    .slice(2)
    .split("/")
    .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"))
    .reduce<unknown>((current, part) => record(current)?.[part], root);
}

function dereference<T>(
  value: T | undefined,
  root: OpenApiSpec,
  seen = new Set<string>(),
): T | undefined {
  const object = record(value);
  const ref = object?.["$ref"];
  if (typeof ref !== "string") return value;
  if (seen.has(ref)) return value;
  const target = resolvePointer(root, ref);
  if (target === undefined) return value;
  const resolved = dereference(target as T, root, new Set([...seen, ref]));
  if (resolved === undefined) return value;
  const siblings = { ...object };
  delete siblings["$ref"];
  return Object.keys(siblings).length ? ({ ...record(resolved), ...siblings } as T) : resolved;
}

function mergeSchemas(base: JsonSchema | undefined, override: JsonSchema | undefined): JsonSchema {
  const left = base ?? {};
  const right = override ?? {};
  const merged: JsonSchema = { ...left, ...right };
  if (left.properties || right.properties) {
    merged.properties = { ...left.properties, ...right.properties };
  }
  if (left.required || right.required) {
    merged.required = [...new Set([...(left.required ?? []), ...(right.required ?? [])])];
  }
  if (left.enum || right.enum) {
    const rightValues = right.enum ? new Set(right.enum.map(stableStringify)) : null;
    merged.enum = rightValues
      ? (left.enum ?? right.enum)!.filter((value) => rightValues.has(stableStringify(value)))
      : left.enum;
  }
  return merged;
}

function materializeSchema(
  schema: JsonSchema | undefined,
  root: OpenApiSpec,
  seen = new Set<string>(),
): JsonSchema | undefined {
  if (!schema) return undefined;
  const ref = schema["$ref"];
  if (typeof ref === "string") {
    if (seen.has(ref)) return { $ref: ref };
    const target = resolvePointer(root, ref);
    const resolved = materializeSchema(
      target as JsonSchema | undefined,
      root,
      new Set([...seen, ref]),
    );
    const siblings = { ...schema };
    delete siblings["$ref"];
    return mergeSchemas(resolved, siblings);
  }

  let merged = { ...schema };
  if (Array.isArray(schema["allOf"])) {
    delete merged["allOf"];
    for (const part of schema["allOf"]) {
      merged = mergeSchemas(merged, materializeSchema(part as JsonSchema, root, seen));
    }
  }
  return merged;
}

function typeSet(schema: JsonSchema): Set<string> {
  return new Set(Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : []);
}

function addedSeverity(required: boolean, direction: Direction): Severity {
  if (direction === "request") return required ? "breaking" : "safe";
  return required ? "risky" : "safe";
}

function removedSeverity(direction: Direction): Severity {
  return direction === "response" ? "breaking" : "breaking";
}

function requiredFlipSeverity(
  wasRequired: boolean,
  isRequired: boolean,
  direction: Direction,
): Severity {
  if (direction === "request") return isRequired ? "breaking" : "risky";
  return isRequired ? "safe" : "risky";
}

function pushChange(
  out: ContractChangeDraft[],
  change: Omit<ContractChangeDraft, "endpoint_path" | "method">,
  endpointPath: string,
  method: string,
) {
  out.push({ ...change, endpoint_path: endpointPath, method });
}

function diffSchema(
  beforeInput: JsonSchema | undefined,
  afterInput: JsonSchema | undefined,
  path: string,
  endpointPath: string,
  method: string,
  direction: Direction,
  beforeRoot: OpenApiSpec,
  afterRoot: OpenApiSpec,
  out: ContractChangeDraft[],
  ancestry = new Set<string>(),
) {
  const refPair = [beforeInput?.["$ref"], afterInput?.["$ref"]]
    .filter((value): value is string => typeof value === "string")
    .join("|");
  if (refPair && ancestry.has(refPair)) return;
  const nextAncestry = refPair ? new Set([...ancestry, refPair]) : ancestry;
  const before = materializeSchema(beforeInput, beforeRoot);
  const after = materializeSchema(afterInput, afterRoot);
  if (!before && !after) return;

  if (before && !after) {
    pushChange(
      out,
      {
        severity: removedSeverity(direction),
        kind: "removed",
        target: path,
        summary: `Field "${path}" was removed from the ${direction} schema.`,
        before_snippet: snippet(before),
        after_snippet: null,
      },
      endpointPath,
      method,
    );
    return;
  }
  if (!before && after) {
    const required = Array.isArray(after.required) && after.required.length > 0;
    pushChange(
      out,
      {
        severity: addedSeverity(required, direction),
        kind: "added",
        target: path,
        summary: `Field "${path}" was added to the ${direction} schema.`,
        before_snippet: null,
        after_snippet: snippet(after),
      },
      endpointPath,
      method,
    );
    return;
  }

  const beforeTypes = typeSet(before!);
  const afterTypes = typeSet(after!);
  if (
    beforeTypes.size &&
    afterTypes.size &&
    (beforeTypes.size !== afterTypes.size || [...beforeTypes].some((type) => !afterTypes.has(type)))
  ) {
    pushChange(
      out,
      {
        severity: "breaking",
        kind: "modified",
        target: path,
        summary: `Type of "${path}" changed from ${[...beforeTypes].join("|")} to ${[...afterTypes].join("|")}.`,
        before_snippet: snippet(before!.type),
        after_snippet: snippet(after!.type),
      },
      endpointPath,
      method,
    );
  }

  if (before!.enum || after!.enum) {
    const beforeValues = before!.enum ?? [];
    const afterValues = after!.enum ?? [];
    const beforeSet = new Set(beforeValues.map(stableStringify));
    const afterSet = new Set(afterValues.map(stableStringify));
    const removedValues = beforeValues.filter((value) => !afterSet.has(stableStringify(value)));
    const addedValues = afterValues.filter((value) => !beforeSet.has(stableStringify(value)));
    if (removedValues.length) {
      pushChange(
        out,
        {
          severity: direction === "request" ? "breaking" : "risky",
          kind: "modified",
          target: path,
          summary: `Enum values removed from ${direction} field "${path}": ${removedValues.join(", ")}.`,
          before_snippet: snippet(before!.enum),
          after_snippet: snippet(after!.enum),
        },
        endpointPath,
        method,
      );
    }
    if (addedValues.length) {
      pushChange(
        out,
        {
          severity: direction === "request" ? "safe" : "risky",
          kind: "modified",
          target: path,
          summary: `Enum values added to ${direction} field "${path}": ${addedValues.join(", ")}.`,
          before_snippet: snippet(before!.enum),
          after_snippet: snippet(after!.enum),
        },
        endpointPath,
        method,
      );
    }
  }

  for (const keyword of ["anyOf", "oneOf", "not"] as const) {
    if (stableStringify(before![keyword]) !== stableStringify(after![keyword])) {
      pushChange(
        out,
        {
          severity: direction === "request" ? "breaking" : "risky",
          kind: "modified",
          target: `${path}.${keyword}`,
          summary: `Schema composition "${keyword}" changed for "${path}".`,
          before_snippet: snippet(before![keyword]),
          after_snippet: snippet(after![keyword]),
        },
        endpointPath,
        method,
      );
    }
  }

  const constraints = [
    "format",
    "nullable",
    "additionalProperties",
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "multipleOf",
    "minLength",
    "maxLength",
    "pattern",
    "minItems",
    "maxItems",
    "uniqueItems",
    "default",
  ] as const;
  for (const keyword of constraints) {
    if (stableStringify(before![keyword]) === stableStringify(after![keyword])) continue;
    const severity: Severity =
      keyword === "default" ? "risky" : direction === "request" ? "breaking" : "risky";
    pushChange(
      out,
      {
        severity,
        kind: "modified",
        target: `${path}.${keyword}`,
        summary: `Constraint "${keyword}" changed for "${path}".`,
        before_snippet: snippet(before![keyword]),
        after_snippet: snippet(after![keyword]),
      },
      endpointPath,
      method,
    );
  }

  const beforeRequired = new Set(before!.required ?? []);
  const afterRequired = new Set(after!.required ?? []);
  const beforeProps = before!.properties ?? {};
  const afterProps = after!.properties ?? {};
  const allKeys = new Set([...Object.keys(beforeProps), ...Object.keys(afterProps)]);

  for (const key of allKeys) {
    const childPath = `${path}.${key}`;
    const wasRequired = beforeRequired.has(key);
    const isRequired = afterRequired.has(key);
    if (!(key in beforeProps) && key in afterProps) {
      pushChange(
        out,
        {
          severity: addedSeverity(isRequired, direction),
          kind: "added",
          target: childPath,
          summary: `${isRequired ? "Required" : "Optional"} ${direction} field "${childPath}" was added.`,
          before_snippet: null,
          after_snippet: snippet(afterProps[key]),
        },
        endpointPath,
        method,
      );
      continue;
    }
    if (key in beforeProps && !(key in afterProps)) {
      pushChange(
        out,
        {
          severity: removedSeverity(direction),
          kind: "removed",
          target: childPath,
          summary: `${direction === "response" ? "Response" : "Request"} field "${childPath}" was removed.`,
          before_snippet: snippet(beforeProps[key]),
          after_snippet: null,
        },
        endpointPath,
        method,
      );
      continue;
    }
    if (wasRequired !== isRequired) {
      pushChange(
        out,
        {
          severity: requiredFlipSeverity(wasRequired, isRequired, direction),
          kind: "modified",
          target: childPath,
          summary: `${direction === "response" ? "Response" : "Request"} field "${childPath}" changed from ${wasRequired ? "required" : "optional"} to ${isRequired ? "required" : "optional"}.`,
          before_snippet: null,
          after_snippet: null,
        },
        endpointPath,
        method,
      );
    }
    diffSchema(
      beforeProps[key],
      afterProps[key],
      childPath,
      endpointPath,
      method,
      direction,
      beforeRoot,
      afterRoot,
      out,
      nextAncestry,
    );
  }

  if (before!.items || after!.items) {
    diffSchema(
      before!.items,
      after!.items,
      `${path}[]`,
      endpointPath,
      method,
      direction,
      beforeRoot,
      afterRoot,
      out,
      nextAncestry,
    );
  }
}

function parameterMap(parameters: OpenApiParameter[] | undefined, root: OpenApiSpec) {
  const map = new Map<string, OpenApiParameter>();
  for (const input of parameters ?? []) {
    const parameter = dereference(input, root);
    if (parameter?.name && parameter.in) map.set(`${parameter.in}:${parameter.name}`, parameter);
  }
  return map;
}

function diffParameters(
  before: Operation | undefined,
  after: Operation | undefined,
  beforePath: PathItem | undefined,
  afterPath: PathItem | undefined,
  endpointPath: string,
  method: string,
  beforeRoot: OpenApiSpec,
  afterRoot: OpenApiSpec,
  out: ContractChangeDraft[],
) {
  const beforeParams = parameterMap(
    [...(beforePath?.parameters ?? []), ...(before?.parameters ?? [])],
    beforeRoot,
  );
  const afterParams = parameterMap(
    [...(afterPath?.parameters ?? []), ...(after?.parameters ?? [])],
    afterRoot,
  );
  const keys = new Set([...beforeParams.keys(), ...afterParams.keys()]);

  for (const key of keys) {
    const b = beforeParams.get(key);
    const a = afterParams.get(key);
    const target = `parameter.${key.replace(":", ".")}`;
    if (b && !a) {
      pushChange(
        out,
        {
          severity: b.required ? "breaking" : "risky",
          kind: "removed",
          target,
          summary: `Parameter "${key}" was removed.`,
          before_snippet: snippet(b),
          after_snippet: null,
        },
        endpointPath,
        method,
      );
    } else if (!b && a) {
      pushChange(
        out,
        {
          severity: a.required ? "breaking" : "safe",
          kind: "added",
          target,
          summary: `${a.required ? "Required" : "Optional"} parameter "${key}" was added.`,
          before_snippet: null,
          after_snippet: snippet(a),
        },
        endpointPath,
        method,
      );
    } else if (b && a) {
      if (!b.required && a.required) {
        pushChange(
          out,
          {
            severity: "breaking",
            kind: "modified",
            target,
            summary: `Parameter "${key}" changed from optional to required.`,
            before_snippet: null,
            after_snippet: null,
          },
          endpointPath,
          method,
        );
      } else if (b.required && !a.required) {
        pushChange(
          out,
          {
            severity: "risky",
            kind: "modified",
            target,
            summary: `Parameter "${key}" changed from required to optional.`,
            before_snippet: null,
            after_snippet: null,
          },
          endpointPath,
          method,
        );
      }
      const bSchema = b.schema ?? Object.values(b.content ?? {})[0]?.schema;
      const aSchema = a.schema ?? Object.values(a.content ?? {})[0]?.schema;
      diffSchema(
        bSchema,
        aSchema,
        target,
        endpointPath,
        method,
        "request",
        beforeRoot,
        afterRoot,
        out,
      );
    }
  }
}

function diffContent(
  before: Record<string, MediaType> | undefined,
  after: Record<string, MediaType> | undefined,
  target: string,
  endpointPath: string,
  method: string,
  direction: Direction,
  beforeRoot: OpenApiSpec,
  afterRoot: OpenApiSpec,
  out: ContractChangeDraft[],
) {
  const beforeContent = before ?? {};
  const afterContent = after ?? {};
  const mediaTypes = new Set([...Object.keys(beforeContent), ...Object.keys(afterContent)]);
  for (const mediaType of mediaTypes) {
    const b = beforeContent[mediaType];
    const a = afterContent[mediaType];
    const mediaTarget = `${target}.${mediaType}`;
    if (b && !a) {
      pushChange(
        out,
        {
          severity: "breaking",
          kind: "removed",
          target: mediaTarget,
          summary: `Media type "${mediaType}" was removed from ${target}.`,
          before_snippet: snippet(b),
          after_snippet: null,
        },
        endpointPath,
        method,
      );
    } else if (!b && a) {
      pushChange(
        out,
        {
          severity: "safe",
          kind: "added",
          target: mediaTarget,
          summary: `Media type "${mediaType}" was added to ${target}.`,
          before_snippet: null,
          after_snippet: snippet(a),
        },
        endpointPath,
        method,
      );
    } else if (b && a) {
      diffSchema(
        b.schema,
        a.schema,
        mediaTarget,
        endpointPath,
        method,
        direction,
        beforeRoot,
        afterRoot,
        out,
      );
    }
  }
}

function effectiveSecurity(
  operation: Operation | undefined,
  root: OpenApiSpec,
): SecurityRequirement[] {
  return operation?.security ?? root.security ?? [];
}

function diffSecurity(
  before: Operation | undefined,
  after: Operation | undefined,
  beforeRoot: OpenApiSpec,
  afterRoot: OpenApiSpec,
  endpointPath: string,
  method: string,
  out: ContractChangeDraft[],
) {
  const beforeSecurity = effectiveSecurity(before, beforeRoot);
  const afterSecurity = effectiveSecurity(after, afterRoot);
  if (stableStringify(beforeSecurity) === stableStringify(afterSecurity)) return;
  const severity: Severity =
    !beforeSecurity.length && afterSecurity.length
      ? "breaking"
      : !afterSecurity.length && beforeSecurity.length
        ? "risky"
        : "risky";
  pushChange(
    out,
    {
      severity,
      kind: "modified",
      target: "security",
      summary: !afterSecurity.length
        ? "Authentication requirement was removed."
        : !beforeSecurity.length
          ? "Authentication is now required."
          : "Authentication requirements or scopes changed.",
      before_snippet: snippet(beforeSecurity),
      after_snippet: snippet(afterSecurity),
    },
    endpointPath,
    method,
  );
}

function diffOperation(
  beforeInput: Operation | undefined,
  afterInput: Operation | undefined,
  beforePath: PathItem | undefined,
  afterPath: PathItem | undefined,
  endpointPath: string,
  method: string,
  beforeRoot: OpenApiSpec,
  afterRoot: OpenApiSpec,
  out: ContractChangeDraft[],
) {
  const before = dereference(beforeInput, beforeRoot);
  const after = dereference(afterInput, afterRoot);
  if (before && !after) {
    pushChange(
      out,
      {
        severity: "breaking",
        kind: "removed",
        target: "operation",
        summary: `Operation ${method.toUpperCase()} ${endpointPath} was removed entirely.`,
        before_snippet: snippet(before),
        after_snippet: null,
      },
      endpointPath,
      method,
    );
    return;
  }
  if (!before && after) {
    pushChange(
      out,
      {
        severity: "safe",
        kind: "added",
        target: "operation",
        summary: `New operation ${method.toUpperCase()} ${endpointPath} was added.`,
        before_snippet: null,
        after_snippet: snippet(after),
      },
      endpointPath,
      method,
    );
    return;
  }
  if (!before || !after) return;

  diffSecurity(before, after, beforeRoot, afterRoot, endpointPath, method, out);
  diffParameters(
    before,
    after,
    beforePath,
    afterPath,
    endpointPath,
    method,
    beforeRoot,
    afterRoot,
    out,
  );

  const beforeBody = dereference(before.requestBody, beforeRoot);
  const afterBody = dereference(after.requestBody, afterRoot);
  if (!beforeBody?.required && afterBody?.required) {
    pushChange(
      out,
      {
        severity: "breaking",
        kind: "modified",
        target: "requestBody.required",
        summary: "Request body changed from optional to required.",
        before_snippet: snippet(beforeBody?.required ?? false),
        after_snippet: "true",
      },
      endpointPath,
      method,
    );
  } else if (beforeBody?.required && !afterBody?.required) {
    pushChange(
      out,
      {
        severity: "risky",
        kind: "modified",
        target: "requestBody.required",
        summary: "Request body changed from required to optional.",
        before_snippet: "true",
        after_snippet: "false",
      },
      endpointPath,
      method,
    );
  }
  diffContent(
    beforeBody?.content,
    afterBody?.content,
    "requestBody",
    endpointPath,
    method,
    "request",
    beforeRoot,
    afterRoot,
    out,
  );

  const beforeResponses = before.responses ?? {};
  const afterResponses = after.responses ?? {};
  const statusCodes = new Set([...Object.keys(beforeResponses), ...Object.keys(afterResponses)]);
  for (const status of statusCodes) {
    const b = dereference(beforeResponses[status], beforeRoot);
    const a = dereference(afterResponses[status], afterRoot);
    const target = `response.${status}`;
    if (b && !a) {
      pushChange(
        out,
        {
          severity: status.startsWith("2") ? "breaking" : "risky",
          kind: "removed",
          target,
          summary: `Response ${status} was removed.`,
          before_snippet: snippet(b),
          after_snippet: null,
        },
        endpointPath,
        method,
      );
      continue;
    }
    if (!b && a) {
      pushChange(
        out,
        {
          severity: "safe",
          kind: "added",
          target,
          summary: `Response ${status} was added.`,
          before_snippet: null,
          after_snippet: snippet(a),
        },
        endpointPath,
        method,
      );
      continue;
    }
    if (!b || !a) continue;

    diffContent(
      b.content,
      a.content,
      target,
      endpointPath,
      method,
      "response",
      beforeRoot,
      afterRoot,
      out,
    );
    const beforeHeaders = b.headers ?? {};
    const afterHeaders = a.headers ?? {};
    const headerNames = new Set([...Object.keys(beforeHeaders), ...Object.keys(afterHeaders)]);
    for (const name of headerNames) {
      const bh = dereference(beforeHeaders[name], beforeRoot);
      const ah = dereference(afterHeaders[name], afterRoot);
      const headerTarget = `${target}.header.${name}`;
      if (bh && !ah) {
        pushChange(
          out,
          {
            severity: "breaking",
            kind: "removed",
            target: headerTarget,
            summary: `Response header "${name}" was removed.`,
            before_snippet: snippet(bh),
            after_snippet: null,
          },
          endpointPath,
          method,
        );
      } else if (!bh && ah) {
        pushChange(
          out,
          {
            severity: "safe",
            kind: "added",
            target: headerTarget,
            summary: `Response header "${name}" was added.`,
            before_snippet: null,
            after_snippet: snippet(ah),
          },
          endpointPath,
          method,
        );
      } else if (bh && ah) {
        diffSchema(
          bh.schema ?? Object.values(bh.content ?? {})[0]?.schema,
          ah.schema ?? Object.values(ah.content ?? {})[0]?.schema,
          headerTarget,
          endpointPath,
          method,
          "response",
          beforeRoot,
          afterRoot,
          out,
        );
      }
    }
  }
}

export function diffOpenApiSpecs(before: OpenApiSpec, after: OpenApiSpec): ContractChangeDraft[] {
  const out: ContractChangeDraft[] = [];
  const beforePaths = before.paths ?? {};
  const afterPaths = after.paths ?? {};
  const allPaths = new Set([...Object.keys(beforePaths), ...Object.keys(afterPaths)]);

  for (const path of allPaths) {
    const beforePath = dereference(beforePaths[path], before);
    const afterPath = dereference(afterPaths[path], after);
    const beforeOps = beforePath ?? {};
    const afterOps = afterPath ?? {};
    const methods = new Set(
      [...Object.keys(beforeOps), ...Object.keys(afterOps)].filter((method) =>
        HTTP_METHODS.includes(method as (typeof HTTP_METHODS)[number]),
      ),
    );
    for (const method of methods) {
      diffOperation(
        beforeOps[method] as Operation | undefined,
        afterOps[method] as Operation | undefined,
        beforePath,
        afterPath,
        path,
        method,
        before,
        after,
        out,
      );
    }
  }
  return out;
}

export function summarizeSeverity(changes: ContractChangeDraft[]) {
  return {
    breaking: changes.filter((change) => change.severity === "breaking").length,
    risky: changes.filter((change) => change.severity === "risky").length,
    safe: changes.filter((change) => change.severity === "safe").length,
  };
}
