import type { ApiOperation, ApiSpec, HttpMethod } from "./openapi.js";
import type { RequestField, RequestValues } from "./request-fields.js";
import { requestFields } from "./request-fields.js";

export interface ApiRequest {
  body: string | undefined;
  headers: Record<string, string>;
  method: Uppercase<HttpMethod>;
  path: string;
  query: [name: string, value: string][];
}

export interface ApiResult {
  body: string;
  durationMs: number;
  isJson: boolean;
  isOk: boolean;
  status: number;
}

const formatJson = (value: unknown): string => JSON.stringify(value, null, 2);

export const isValidJson = (text: string): boolean => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

/** Puts values in a path's `{placeholders}`. One without a value stays as it is. */
export const fillPath = (
  path: string,
  values: Record<string, string>
): string => {
  let filled = path;
  for (const [name, value] of Object.entries(values)) {
    if (value !== "") {
      filled = filled.replace(`{${name}}`, encodeURIComponent(value));
    }
  }
  return filled;
};

const bodyValue = ({ kind, schema }: RequestField, value: string): unknown => {
  if (kind === "number") {
    return Number(value);
  }
  if (kind === "json" || kind === "choices" || schema.type === "boolean") {
    return JSON.parse(value);
  }
  return value;
};

/** Leaves out empty values. Throws when a JSON field doesn't hold JSON. */
export const buildRequest = (
  operation: ApiOperation,
  fields: RequestField[],
  values: RequestValues
): ApiRequest => {
  const valuesIn = (location: string): [RequestField, string][] =>
    fields.flatMap((field) => {
      const value = values[field.key] ?? "";
      return field.location === location && value !== ""
        ? [[field, value]]
        : [];
    });
  const pairsIn = (location: string): [string, string][] =>
    valuesIn(location).map(([{ name }, value]) => [name, value]);

  const headers = Object.fromEntries(pairsIn("header"));
  if (operation.requestBody) {
    headers["Content-Type"] = "application/json";
  }
  return {
    body: operation.requestBody
      ? formatJson(
          Object.fromEntries(
            valuesIn("body").map(([field, value]) => [
              field.name,
              bodyValue(field, value),
            ])
          )
        )
      : undefined,
    headers,
    method: operation.method.toUpperCase() as Uppercase<HttpMethod>,
    path: fillPath(operation.path, Object.fromEntries(pairsIn("path"))),
    query: pairsIn("query"),
  };
};

/** The request with every example the spec has, optional ones included. */
export const exampleRequest = (
  operation: ApiOperation,
  schemas: ApiSpec["schemas"]
): ApiRequest => {
  const fields = requestFields(operation, schemas);
  return buildRequest(
    operation,
    fields,
    Object.fromEntries(fields.map(({ example, key }) => [key, example]))
  );
};

const quoteForShell = (text: string): string =>
  `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** One option per line, so a long request reads top to bottom. */
export const toCurl = (
  { body, headers, method, path, query }: ApiRequest,
  apiUrl: string,
  sessionCookie: string | undefined
): string =>
  [
    method === "GET" ? "curl" : `curl --request ${method}`,
    `--url "${apiUrl}${path}"`,
    ...(query.length > 0 ? ["--get"] : []),
    ...query.map(
      ([name, value]) => `--data-urlencode ${quoteForShell(`${name}=${value}`)}`
    ),
    ...(sessionCookie ? [`--cookie "${sessionCookie}=$WIRE_SESSION"`] : []),
    ...Object.entries(headers).map(
      ([name, value]) => `--header ${quoteForShell(`${name}: ${value}`)}`
    ),
    ...(body === undefined ? [] : [`--data ${quoteForShell(body)}`]),
  ].join(" \\\n  ");

/** Resolves for any status the API answers with. Rejects only when there is no answer. */
export const sendRequest = async (
  { body, headers, method, path, query }: ApiRequest,
  apiUrl: string
): Promise<ApiResult> => {
  const startedAt = performance.now();
  const search = query.length > 0 ? `?${new URLSearchParams(query)}` : "";
  const response = await fetch(`${apiUrl}${path}${search}`, {
    credentials: "include",
    headers,
    method,
    ...(body === undefined ? {} : { body }),
  });
  const text = await response.text();
  const isJson = isValidJson(text);
  return {
    body: isJson ? formatJson(JSON.parse(text)) : text,
    durationMs: Math.round(performance.now() - startedAt),
    isJson,
    isOk: response.ok,
    status: response.status,
  };
};
