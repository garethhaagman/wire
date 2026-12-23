import type { OpenAPIObject } from "@nestjs/swagger";
import type { ApiError, ApiErrorCode, ApiResponse } from "@wire/types";
import { META_EXAMPLE } from "./describe-bodies.js";
import type { SpecSchema } from "./schema-example.js";

type Operation = NonNullable<OpenAPIObject["paths"][string]["get"]>;

interface DocumentedError {
  applies: (operation: Operation) => boolean;
  description: string;
  error: ApiError;
  /** Key under `components.responses`. */
  name: string;
}

const takesParameter = (operation: Operation, location: string): boolean =>
  (operation.parameters ?? []).some(
    (parameter) => "in" in parameter && parameter.in === location
  );

const needsSession = ({ security = [] }: Operation): boolean =>
  security.length > 0;

const VALIDATION_ERROR: ApiError = {
  code: "VALIDATION_ERROR",
  message: "The request contains invalid fields.",
  details: [
    { field: "name", code: "ISNOTEMPTY", message: "name should not be empty" },
  ],
};

const always = (): boolean => true;

/**
 * Errors the guards, pipes, middleware and exception filter return for a whole
 * class of endpoints. Conflicts depend on one endpoint's own rules, so they are
 * not here.
 */
const DOCUMENTED_ERRORS: Record<string, DocumentedError> = {
  "401": {
    name: "AuthenticationError",
    description: "There is no valid session.",
    error: {
      code: "AUTHENTICATION_ERROR",
      message: "No active session",
    },
    applies: needsSession,
  },
  "403": {
    name: "PermissionDenied",
    description: "The signed-in user is not allowed to do this.",
    error: {
      code: "PERMISSION_DENIED",
      message: "Role 'member' cannot update Workspace.",
    },
    applies: needsSession,
  },
  "404": {
    name: "ResourceNotFound",
    description: "Nothing the user can see has an id from the path.",
    error: {
      code: "RESOURCE_NOT_FOUND",
      message: "The requested resource does not exist.",
    },
    applies: (operation) => takesParameter(operation, "path"),
  },
  "422": {
    name: "ValidationError",
    description: "A field in the body or query string is not valid.",
    error: VALIDATION_ERROR,
    applies: (operation) =>
      operation.requestBody !== undefined || takesParameter(operation, "query"),
  },
  "429": {
    name: "RateLimitExceeded",
    description:
      "Too many requests. Wait for the seconds in the Retry-After header.",
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests. Retry after the window resets.",
    },
    applies: always,
  },
  "500": {
    name: "InternalError",
    description: "Something failed on the server.",
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
    applies: always,
  },
};

const errorExample = (error: ApiError): ApiResponse<null> => ({
  success: false,
  data: null,
  error,
  meta: META_EXAMPLE,
});

export const VALIDATION_ERROR_EXAMPLE = errorExample(VALIDATION_ERROR);

/** A record so a code added to ApiErrorCode fails the typecheck until it is listed. */
const ERROR_CODES: Record<ApiErrorCode, true> = {
  VALIDATION_ERROR: true,
  AUTHENTICATION_ERROR: true,
  PERMISSION_DENIED: true,
  RESOURCE_NOT_FOUND: true,
  RESOURCE_CONFLICT: true,
  RATE_LIMIT_EXCEEDED: true,
  INTERNAL_ERROR: true,
  SERVICE_UNAVAILABLE: true,
};

/** Mirrors the failure half of ApiResponse in @wire/types. */
const ERROR_SCHEMA: SpecSchema = {
  type: "object",
  required: ["success", "data", "error", "meta"],
  properties: {
    success: { type: "boolean", example: false },
    data: {
      type: "object",
      nullable: true,
      description: "Always null on failure.",
    },
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", enum: Object.keys(ERROR_CODES) },
        message: {
          type: "string",
          description: "For people to read. The wording can change.",
        },
        details: {
          type: "array",
          description: "Each invalid field, on validation errors.",
          items: {
            type: "object",
            required: ["code", "message"],
            properties: {
              field: { type: "string" },
              code: { type: "string" },
              message: { type: "string" },
            },
          },
        },
      },
    },
    meta: { $ref: "#/components/schemas/ApiMeta" },
  },
};

const HTTP_METHODS = ["get", "put", "post", "delete", "patch"] as const;

/** Adds the shared error responses to every operation that can return them. */
export const describeErrors = (document: OpenAPIObject): OpenAPIObject => {
  document.components = {
    ...document.components,
    schemas: {
      ...document.components?.schemas,
      ApiErrorResponse: ERROR_SCHEMA,
    },
    responses: Object.fromEntries(
      Object.values(DOCUMENTED_ERRORS).map(({ description, error, name }) => [
        name,
        {
          description,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              example: errorExample(error),
            },
          },
        },
      ])
    ),
  };

  const operations = Object.values(document.paths).flatMap((item) =>
    HTTP_METHODS.flatMap((method) => item[method] ?? [])
  );
  for (const operation of operations) {
    for (const [status, { applies, name }] of Object.entries(
      DOCUMENTED_ERRORS
    )) {
      if (applies(operation)) {
        operation.responses[status] ??= {
          $ref: `#/components/responses/${name}`,
        };
      }
    }
  }
  return document;
};
