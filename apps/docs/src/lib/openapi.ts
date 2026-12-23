import type { NavItem } from "./nav.js";

export type HttpMethod = "delete" | "get" | "patch" | "post" | "put";

const HTTP_METHODS: readonly HttpMethod[] = [
  "get",
  "post",
  "put",
  "patch",
  "delete",
];

export interface SchemaObject {
  $ref?: string;
  additionalProperties?: SchemaObject | boolean;
  allOf?: SchemaObject[];
  default?: unknown;
  description?: string;
  enum?: unknown[];
  example?: unknown;
  items?: SchemaObject;
  maximum?: number;
  minimum?: number;
  nullable?: boolean;
  oneOf?: SchemaObject[];
  properties?: Record<string, SchemaObject>;
  required?: string[];
  type?: string;
}

export interface ParameterObject {
  description?: string;
  in: string;
  name: string;
  required?: boolean;
  schema?: SchemaObject;
}

type JsonContent = Record<string, { example?: unknown; schema?: SchemaObject }>;

interface SecurityScheme {
  description?: string;
  in?: string;
  name?: string;
  type: string;
}

interface ResponseObject {
  $ref?: string;
  content?: JsonContent;
  description?: string;
}

interface OperationObject {
  operationId: string;
  parameters?: ParameterObject[];
  requestBody?: { content: JsonContent; required?: boolean };
  responses: Record<string, ResponseObject>;
  security?: Record<string, string[]>[];
  summary?: string;
  tags?: string[];
}

interface OpenApiDocument {
  components: {
    responses?: Record<string, ResponseObject>;
    schemas: Record<string, SchemaObject>;
    securitySchemes?: Record<string, SecurityScheme>;
  };
  info: { description?: string; title: string; version: string };
  paths: Record<string, Partial<Record<HttpMethod, OperationObject>>>;
}

/** A failure the endpoint can answer with. Every one has the same body shape. */
export interface ApiError {
  code: string;
  description: string;
  status: string;
}

export interface ApiResponse {
  description: string;
  example: unknown;
  schema: SchemaObject | undefined;
  status: string;
}

export interface ApiOperation {
  errors: ApiError[];
  id: string;
  method: HttpMethod;
  parameters: ParameterObject[];
  path: string;
  requestBody:
    | { example: unknown; required: boolean; schema: SchemaObject }
    | undefined;
  requiresAuth: boolean;
  responses: ApiResponse[];
  summary: string;
  tag: string;
  title: string;
}

export interface ApiTagGroup {
  operations: ApiOperation[];
  tag: string;
}

export interface ApiSpec {
  /** Markdown, shown as the overview page. */
  description: string;
  groups: ApiTagGroup[];
  schemas: Record<string, SchemaObject>;
  /** The cookie that carries the session, when the spec declares one. */
  sessionCookie: { description: string; name: string } | undefined;
  title: string;
  version: string;
}

const JSON_MEDIA_TYPE = "application/json";
const RESPONSE_REF_PREFIX = "#/components/responses/";
const SCHEMA_REF_PREFIX = "#/components/schemas/";
const SUCCESS_STATUS = /^2/u;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isOpenApiDocument = (value: unknown): value is OpenApiDocument =>
  isRecord(value) &&
  isRecord(value.info) &&
  isRecord(value.paths) &&
  isRecord(value.components) &&
  isRecord(value.components.schemas);

/** `list_channel_members` -> `List channel members`. */
const titleFromOperationId = (operationId: string): string => {
  const words = operationId.replaceAll("_", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};

const errorCodeOf = (example: unknown): string =>
  isRecord(example) && isRecord(example.error)
    ? String(example.error.code ?? "")
    : "";

const toApiOperation = (
  components: OpenApiDocument["components"],
  path: string,
  method: HttpMethod,
  operation: OperationObject
): ApiOperation => {
  const body = operation.requestBody?.content[JSON_MEDIA_TYPE];
  const responses = Object.entries(operation.responses).map(
    ([status, response]) => {
      const { content, description = "" } = response.$ref
        ? (components.responses?.[
            response.$ref.replace(RESPONSE_REF_PREFIX, "")
          ] ?? {})
        : response;
      const { example, schema } = content?.[JSON_MEDIA_TYPE] ?? {};
      return { description, example, schema, status };
    }
  );
  return {
    errors: responses
      .filter(({ status }) => !SUCCESS_STATUS.test(status))
      .map(({ description, example, status }) => ({
        code: errorCodeOf(example),
        description,
        status,
      })),
    id: operation.operationId,
    method,
    parameters: operation.parameters ?? [],
    path,
    requestBody: body?.schema
      ? {
          example: body.example,
          required: operation.requestBody?.required ?? false,
          schema: body.schema,
        }
      : undefined,
    requiresAuth: (operation.security ?? []).length > 0,
    responses: responses.filter(({ status }) => SUCCESS_STATUS.test(status)),
    summary: operation.summary ?? "",
    tag: operation.tags?.[0] ?? "Other",
    title: titleFromOperationId(operation.operationId),
  };
};

const toApiSpec = (document: OpenApiDocument): ApiSpec => {
  const operationsByTag = new Map<string, ApiOperation[]>();
  for (const [path, pathItem] of Object.entries(document.paths)) {
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (!operation) {
        continue;
      }
      const apiOperation = toApiOperation(
        document.components,
        path,
        method,
        operation
      );
      const group = operationsByTag.get(apiOperation.tag) ?? [];
      group.push(apiOperation);
      operationsByTag.set(apiOperation.tag, group);
    }
  }
  const cookieScheme = Object.values(
    document.components.securitySchemes ?? {}
  ).find((scheme) => scheme.type === "apiKey" && scheme.in === "cookie");
  return {
    description: document.info.description ?? "",
    groups: [...operationsByTag]
      .map(([tag, operations]) => ({ tag, operations }))
      .sort((a, b) => a.tag.localeCompare(b.tag)),
    schemas: document.components.schemas,
    sessionCookie: cookieScheme?.name
      ? {
          description: cookieScheme.description ?? "",
          name: cookieScheme.name,
        }
      : undefined,
    title: document.info.title,
    version: document.info.version,
  };
};

export const parseApiSpec = async (source: string): Promise<ApiSpec> => {
  // Loaded on demand so readers of the documentation never download the parser.
  const { parse } = await import("yaml");
  // The generated spec reuses anchors for tags and security on every
  // operation, which trips the parser's default alias limit.
  const document: unknown = parse(source, { maxAliasCount: -1 });
  if (!isOpenApiDocument(document)) {
    throw new Error("openapi.yaml is not a valid OpenAPI document");
  }
  return toApiSpec(document);
};

/** The page an operation is documented on. */
export const operationPath = (operationId: string): string =>
  `/api/${operationId}`;

/** Every API reference page in reading order. */
export const apiPages = (spec: ApiSpec): NavItem[] => [
  { label: "Overview", path: "/api" },
  ...spec.groups.flatMap(({ operations }) =>
    operations.map(({ id, title }) => ({
      label: title,
      path: operationPath(id),
    }))
  ),
];

export const findOperation = (
  spec: ApiSpec,
  operationId: string | undefined
): ApiOperation | undefined => {
  for (const { operations } of spec.groups) {
    const match = operations.find((operation) => operation.id === operationId);
    if (match) {
      return match;
    }
  }
};

/** Matches on tag too, so "channels" keeps the whole Channels group. */
export const filterApiGroups = (
  groups: ApiTagGroup[],
  query: string
): ApiTagGroup[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return groups;
  }
  return groups.flatMap((group) => {
    if (group.tag.toLowerCase().includes(needle)) {
      return [group];
    }
    const operations = group.operations.filter(
      ({ id, method, path, summary, title }) =>
        `${method} ${path} ${id} ${title} ${summary}`
          .toLowerCase()
          .includes(needle)
    );
    return operations.length > 0 ? [{ ...group, operations }] : [];
  });
};

const refName = (ref: string): string => ref.replace(SCHEMA_REF_PREFIX, "");

const DTO_SUFFIX = /Dto$/u;

/** Schema names come from the API's DTO classes, a suffix readers do not need. */
const typeName = (ref: string): string => refName(ref).replace(DTO_SUFFIX, "");

/**
 * Follows `$ref` and merges `allOf` one level, keeping what the referencing
 * schema says (description, nullable, example) over what it points at. Nested
 * properties stay unresolved, so a schema that contains itself is safe.
 */
export const resolveSchema = (
  schema: SchemaObject,
  schemas: Record<string, SchemaObject>
): SchemaObject => {
  const { $ref, allOf, ...own } = schema;
  const parents = [
    ...($ref ? [schemas[refName($ref)] ?? {}] : []),
    ...(allOf ?? []),
  ];
  if (parents.length === 0) {
    return own;
  }
  const merged: SchemaObject = {};
  const required = new Set(own.required);
  let properties = {};
  for (const parent of parents) {
    const resolved = resolveSchema(parent, schemas);
    Object.assign(merged, resolved);
    properties = { ...properties, ...resolved.properties };
    for (const name of resolved.required ?? []) {
      required.add(name);
    }
  }
  return {
    ...merged,
    ...own,
    properties: { ...properties, ...own.properties },
    required: [...required],
  };
};

/** A short, readable type: `Channel[]`, `"public" | "private"`, `string | null`. */
export const describeType = (schema: SchemaObject): string => {
  const suffix = schema.nullable ? " | null" : "";
  if (schema.$ref) {
    return `${typeName(schema.$ref)}${suffix}`;
  }
  if (schema.allOf) {
    return `${schema.allOf.map(describeType).join(" & ")}${suffix}`;
  }
  if (schema.oneOf) {
    return `${schema.oneOf.map(describeType).join(" | ")}${suffix}`;
  }
  if (schema.type === "array") {
    const item = schema.items ? describeType(schema.items) : "any";
    return `${item.includes(" ") ? `(${item})` : item}[]${suffix}`;
  }
  if (schema.enum) {
    return `${schema.enum.map((value) => JSON.stringify(value)).join(" | ")}${suffix}`;
  }
  if (isRecord(schema.additionalProperties)) {
    return `map of ${describeType(schema.additionalProperties)}${suffix}`;
  }
  return `${schema.type ?? "any"}${suffix}`;
};

interface NestedSchema {
  name: string;
  schema: SchemaObject;
}

/** The object schemas a reader can expand under `schema`: array items, map values, and each `oneOf` variant. */
export const nestedObjectSchemas = (
  schema: SchemaObject,
  schemas: Record<string, SchemaObject>
): NestedSchema[] => {
  if (schema.items) {
    return nestedObjectSchemas(schema.items, schemas);
  }
  if (schema.oneOf) {
    return schema.oneOf.flatMap((variant) =>
      nestedObjectSchemas(variant, schemas)
    );
  }
  const resolved = resolveSchema(schema, schemas);
  if (Object.keys(resolved.properties ?? {}).length > 0) {
    return [
      { name: describeType({ ...schema, nullable: false }), schema: resolved },
    ];
  }
  if (isRecord(resolved.additionalProperties)) {
    return nestedObjectSchemas(resolved.additionalProperties, schemas);
  }
  // A $ref can point at an array or union rather than an object.
  return schema.$ref && (resolved.items || resolved.oneOf)
    ? nestedObjectSchemas(resolved, schemas)
    : [];
};
