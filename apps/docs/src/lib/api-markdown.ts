import type {
  ApiOperation,
  ApiSpec,
  ParameterObject,
  SchemaObject,
} from "./openapi.js";
import { describeType, nestedObjectSchemas } from "./openapi.js";

type Schemas = Record<string, SchemaObject>;

const jsonBlock = (value: unknown): string =>
  `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;

const fieldLine = (
  name: string,
  schema: SchemaObject,
  isRequired: boolean,
  description = ""
): string =>
  `- \`${name}\` (${describeType(schema)}, ${isRequired ? "required" : "optional"})${description ? `: ${description}` : ""}`;

/** A nested list of fields. `openNames` stops a schema that contains itself. */
const fieldLines = (
  schema: SchemaObject,
  schemas: Schemas,
  openNames: readonly string[] = []
): string[] =>
  nestedObjectSchemas(schema, schemas)
    .filter(({ name }) => name === "object" || !openNames.includes(name))
    .flatMap(({ name, schema: { properties = {}, required = [] } }) =>
      Object.entries(properties).flatMap(([field, property]) => [
        fieldLine(
          field,
          property,
          required.includes(field),
          property.description
        ),
        ...fieldLines(property, schemas, [...openNames, name]).map(
          (line) => `  ${line}`
        ),
      ])
    );

const parameterLine = (parameter: ParameterObject): string =>
  fieldLine(
    parameter.name,
    parameter.schema ?? {},
    parameter.required ?? false,
    [`In ${parameter.in}.`, parameter.description].filter(Boolean).join(" ")
  );

/** The Markdown address of an endpoint's page, for tools that can't run the site. */
export const operationMarkdownUrl = (operationId: string): string =>
  `/content/api/${operationId}.md`;

/** An endpoint's page as Markdown. */
export const operationMarkdown = (
  operation: ApiOperation,
  { schemas, sessionCookie }: ApiSpec
): string => {
  const { errors, method, parameters, path, requestBody, responses } =
    operation;
  const access =
    operation.requiresAuth && sessionCookie
      ? `Requires a session, sent as the \`${sessionCookie.name}\` cookie.`
      : "Public. No session needed.";
  const blocks = [
    `# ${operation.title}`,
    `\`${method.toUpperCase()} ${path}\``,
    operation.summary,
    access,
  ];
  if (parameters.length > 0) {
    blocks.push("## Parameters", parameters.map(parameterLine).join("\n"));
  }
  if (requestBody) {
    blocks.push(
      "## Request body",
      fieldLines(requestBody.schema, schemas).join("\n"),
      jsonBlock(requestBody.example)
    );
  }
  for (const response of responses) {
    blocks.push(`## Response ${response.status}`);
    if (response.schema) {
      blocks.push(
        fieldLines(response.schema, schemas).join("\n"),
        jsonBlock(response.example)
      );
    } else {
      blocks.push(response.description || "This response has no JSON body.");
    }
  }
  if (errors.length > 0) {
    blocks.push(
      "## Errors",
      errors
        .map(
          ({ code, description, status }) =>
            `- ${status} \`${code}\`: ${description}`
        )
        .join("\n")
    );
  }
  return `${blocks.filter((block) => block !== "").join("\n\n")}\n`;
};

export const API_MARKDOWN_URL = "/content/api.md";

/** The API overview: how to call the API, then a link to every endpoint. */
export const apiOverviewMarkdown = ({
  description,
  groups,
  title,
}: ApiSpec): string => {
  const endpoints = groups.map(
    ({ operations, tag }) =>
      `### ${tag}\n\n${operations
        .map(
          ({ id, method, path, title: name }) =>
            `- [${name}](${operationMarkdownUrl(id)}): \`${method.toUpperCase()} ${path}\``
        )
        .join("\n")}`
  );
  return `${[`# ${title}`, description, "## Endpoints", ...endpoints].join("\n\n")}\n`;
};
