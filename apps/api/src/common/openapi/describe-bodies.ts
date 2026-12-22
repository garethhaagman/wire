import type { OpenAPIObject } from "@nestjs/swagger";
import { API_VERSION } from "@wire/config";
import type {
  ApiCursorPagination,
  ApiMeta,
  ApiPagination,
  ApiResponse,
} from "@wire/types";
import { exampleForSchema, type SpecSchema } from "./schema-example.js";

const HTTP_METHODS = ["get", "put", "post", "delete", "patch"] as const;
const JSON_MEDIA_TYPE = "application/json";
const SUCCESS_STATUS = /^2\d\d$/u;

type Operation = NonNullable<
  OpenAPIObject["paths"][string][(typeof HTTP_METHODS)[number]]
>;
type Paging = "cursor" | "none" | "pages";

const PAGINATION_EXAMPLE: ApiPagination = {
  page: 1,
  per_page: 20,
  total: 1,
  total_pages: 1,
};

const CURSOR_EXAMPLE: ApiCursorPagination = {
  has_more: true,
  next_cursor: "Yjo0ODAwMA",
  per_page: 50,
};

export const META_EXAMPLE: ApiMeta = {
  request_id: "req_7c9e6679-7425-40de-944b-e07fc1f90ae7",
  api_version: API_VERSION,
};

/** Mirrors ApiMeta, ApiPagination and ApiCursorPagination in @wire/types. */
const ENVELOPE_SCHEMAS: Record<string, SpecSchema> = {
  ApiMeta: {
    type: "object",
    required: ["request_id", "api_version"],
    properties: {
      request_id: {
        type: "string",
        description: "Identifies this request in logs. Quote it in support.",
        example: META_EXAMPLE.request_id,
      },
      api_version: { type: "string", example: META_EXAMPLE.api_version },
    },
  },
  ApiPagination: {
    type: "object",
    required: ["page", "per_page", "total", "total_pages"],
    properties: {
      page: { type: "number", example: PAGINATION_EXAMPLE.page },
      per_page: { type: "number", example: PAGINATION_EXAMPLE.per_page },
      total: { type: "number", example: PAGINATION_EXAMPLE.total },
      total_pages: { type: "number", example: PAGINATION_EXAMPLE.total_pages },
    },
  },
  ApiCursorPagination: {
    type: "object",
    required: ["has_more", "next_cursor", "per_page"],
    properties: {
      has_more: { type: "boolean", example: CURSOR_EXAMPLE.has_more },
      next_cursor: {
        type: "string",
        nullable: true,
        description: "Pass back as `cursor` to fetch the next page.",
        example: CURSOR_EXAMPLE.next_cursor,
      },
      per_page: { type: "number", example: CURSOR_EXAMPLE.per_page },
    },
  },
};

const schemaRef = (name: string): SpecSchema => ({
  $ref: `#/components/schemas/${name}`,
});

const META_SCHEMAS: Record<Paging, SpecSchema> = {
  none: schemaRef("ApiMeta"),
  pages: {
    allOf: [schemaRef("ApiMeta")],
    type: "object",
    required: ["pagination"],
    properties: { pagination: schemaRef("ApiPagination") },
  },
  cursor: {
    allOf: [schemaRef("ApiMeta")],
    type: "object",
    required: ["cursor"],
    properties: { cursor: schemaRef("ApiCursorPagination") },
  },
};

const META_EXAMPLES: Record<Paging, ApiMeta> = {
  none: META_EXAMPLE,
  pages: { ...META_EXAMPLE, pagination: PAGINATION_EXAMPLE },
  cursor: { ...META_EXAMPLE, cursor: CURSOR_EXAMPLE },
};

/** Collections declare their paging style through the query DTO they accept. */
const pagingOf = (operation: Operation): Paging => {
  const names = new Set(
    (operation.parameters ?? []).flatMap((param) =>
      "in" in param && param.in === "query" ? [param.name] : []
    )
  );
  if (names.has("cursor")) {
    return "cursor";
  }
  return names.has("page") ? "pages" : "none";
};

const envelopeSchema = (data: SpecSchema, paging: Paging): SpecSchema => ({
  type: "object",
  required: ["success", "data", "error", "meta"],
  properties: {
    success: { type: "boolean", example: true },
    data,
    error: {
      type: "object",
      nullable: true,
      description: "Always null on success.",
    },
    meta: META_SCHEMAS[paging],
  },
});

const addRequestExample = (
  { requestBody }: Operation,
  schemas: Record<string, SpecSchema>
): void => {
  if (!(requestBody && "content" in requestBody)) {
    return;
  }
  const json = requestBody.content[JSON_MEDIA_TYPE];
  if (json?.schema) {
    json.example = exampleForSchema(json.schema, schemas);
  }
};

const wrapSuccessResponses = (
  operation: Operation,
  schemas: Record<string, SpecSchema>
): void => {
  const paging = pagingOf(operation);
  for (const [status, response] of Object.entries(operation.responses)) {
    const json =
      response && "content" in response && SUCCESS_STATUS.test(status)
        ? response.content?.[JSON_MEDIA_TYPE]
        : undefined;
    if (json?.schema) {
      const example: ApiResponse<unknown> = {
        success: true,
        data: exampleForSchema(json.schema, schemas) ?? null,
        error: null,
        meta: META_EXAMPLES[paging],
      };
      json.schema = envelopeSchema(json.schema, paging);
      json.example = example;
    }
  }
};

/**
 * Makes the documented bodies match what is on the wire. @nestjs/swagger only
 * sees what a controller returns, so this wraps each JSON success response in
 * the envelope ResponseEnvelopeInterceptor adds, and gives every JSON request
 * and response an example built from the examples on its DTO fields.
 */
export const describeBodies = (document: OpenAPIObject): OpenAPIObject => {
  const schemas = { ...document.components?.schemas, ...ENVELOPE_SCHEMAS };
  document.components = { ...document.components, schemas };

  for (const item of Object.values(document.paths)) {
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (operation) {
        addRequestExample(operation, schemas);
        wrapSuccessResponses(operation, schemas);
      }
    }
  }
  return document;
};
