import type { INestApplication } from "@nestjs/common";
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from "@nestjs/swagger";
import type { ApiResponse } from "@wire/types";
import { declarePathParameters } from "./declare-path-parameters.js";
import { describeBodies, META_EXAMPLE } from "./describe-bodies.js";
import { describeErrors, VALIDATION_ERROR_EXAMPLE } from "./describe-errors.js";

const SUCCESS_EXAMPLE: ApiResponse<{ id: string; name: string }> = {
  success: true,
  data: { id: "ws_64d9dea525ae84ef6f7bd361", name: "Acme Corp" },
  error: null,
  meta: META_EXAMPLE,
};

const jsonBlock = (value: unknown): string =>
  `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;

/** Markdown. The docs site renders this as the API reference's overview page. */
const DESCRIPTION = `The HTTP API for Wire, the AI-native team messaging platform. The web app, the MCP server and agent harnesses all use this same API.

## Authentication

Endpoints that require sign-in read the \`better-auth.session_token\` cookie. Signing in sets it. Send it with every request. Over HTTPS the cookie's name starts with \`__Secure-\`.

A request without a valid session gets a \`401\` with the code \`AUTHENTICATION_ERROR\`. A signed-in user who is not allowed to do something gets a \`403\` with the code \`PERMISSION_DENIED\`.

## Response format

Every JSON response has the same four fields. The result is in \`data\`.

${jsonBlock(SUCCESS_EXAMPLE)}

## Errors

When a request fails, \`data\` is \`null\` and \`error\` says why. \`error.code\` is stable, so match on it and not on \`error.message\`. Validation errors have the status \`422\` and list each field in \`error.details\`.

${jsonBlock(VALIDATION_ERROR_EXAMPLE)}

## Pagination

Most lists take \`page\` and \`per_page\`, and return totals in \`meta.pagination\`. Messages, thread replies and events take \`cursor\` instead. For the next page, pass back \`meta.cursor.next_cursor\` until \`meta.cursor.has_more\` is \`false\`.
`;

/**
 * The one definition of the OpenAPI document, shared by the export script and
 * the local Swagger UI so they can't describe the API differently.
 */
export const buildOpenApiDocument = (app: INestApplication): OpenAPIObject => {
  const config = new DocumentBuilder()
    .setTitle("Wire API")
    .setDescription(DESCRIPTION)
    .setVersion("0.1.0")
    .addCookieAuth("better-auth.session_token", {
      type: "apiKey",
      in: "cookie",
      description: "Set by signing in. Browsers send it on their own.",
    })
    .build();
  return describeErrors(
    describeBodies(
      declarePathParameters(SwaggerModule.createDocument(app, config))
    )
  );
};
