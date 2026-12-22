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

type JsonContent = Record<string, { schema?: SchemaObject }>;

interface OperationObject {
  operationId: string;
  parameters?: ParameterObject[];
  requestBody?: { content: JsonContent; required?: boolean };
  responses: Record<string, { content?: JsonContent; description?: string }>;
  security?: Record<string, string[]>[];
  summary?: string;
  tags?: string[];
}

interface OpenApiDocument {
  components: { schemas: Record<string, SchemaObject> };
  info: { title: string; version: string };
  paths: Record<string, Partial<Record<HttpMethod, OperationObject>>>;
}

export interface ApiResponse {
  schema: SchemaObject | undefined;
  status: string;
}

export interface ApiOperation {
  id: string;
  method: HttpMethod;
  parameters: ParameterObject[];
  path: string;
  requestBody: { required: boolean; schema: SchemaObject } | undefined;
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
  groups: ApiTagGroup[];
  schemas: Record<string, SchemaObject>;
  title: string;
  version: string;
}

const JSON_MEDIA_TYPE = "application/json";
const SCHEMA_REF_PREFIX = "#/components/schemas/";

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

const toApiOperation = (
  path: string,
  method: HttpMethod,
  operation: OperationObject
): ApiOperation => {
  const bodySchema = operation.requestBody?.content[JSON_MEDIA_TYPE]?.schema;
  return {
    id: operation.operationId,
    method,
    parameters: operation.parameters ?? [],
    path,
    requestBody: bodySchema
      ? {
          required: operation.requestBody?.required ?? false,
          schema: bodySchema,
        }
      : undefined,
    requiresAuth: (operation.security ?? []).length > 0,
    responses: Object.entries(operation.responses).map(
      ([status, response]) => ({
        status,
        schema: response.content?.[JSON_MEDIA_TYPE]?.schema,
      })
    ),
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
      const apiOperation = toApiOperation(path, method, operation);
      const group = operationsByTag.get(apiOperation.tag) ?? [];
      group.push(apiOperation);
      operationsByTag.set(apiOperation.tag, group);
    }
  }
  return {
    groups: [...operationsByTag]
      .map(([tag, operations]) => ({ tag, operations }))
      .sort((a, b) => a.tag.localeCompare(b.tag)),
    schemas: document.components.schemas,
    title: document.info.title,
    version: document.info.version,
  };
};

export const parseApiSpec = async (source: string): Promise<ApiSpec> => {
  // Loaded on demand so readers of the internal docs never download the parser.
  const { parse } = await import("yaml");
  // The generated spec reuses anchors for tags and security on every
  // operation, which trips the parser's default alias limit.
  const document: unknown = parse(source, { maxAliasCount: -1 });
  if (!isOpenApiDocument(document)) {
    throw new Error("openapi.yaml is not a valid OpenAPI document");
  }
  return toApiSpec(document);
};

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

/** A short, readable type: `ChannelDto[]`, `"public" | "private"`, `string | null`. */
export const describeType = (schema: SchemaObject): string => {
  const suffix = schema.nullable ? " | null" : "";
  if (schema.$ref) {
    return `${refName(schema.$ref)}${suffix}`;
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
