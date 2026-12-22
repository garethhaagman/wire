import type { ApiResponse } from "@wire/types";

/** @public Return type of every TestClient call, inferred at call sites rather than named. */
export interface TestResponse<T> {
  body: ApiResponse<T>;
  headers: Headers;
  status: number;
}

/** @public */
export interface RequestOptions {
  cookie?: string | undefined;
  headers?: Record<string, string> | undefined;
}

/**
 * A single, never-throwing HTTP call. Scenarios assert on `status`/`body`
 * directly, including 4xx/5xx paths, which is why this does not mirror
 * apps/web's apiFetch (that one throws on !success, which is right for a UI
 * but wrong for a test that is often specifically asserting a failure
 * shape). Every scenario's precondition setup goes through fixtures
 * instead; this is only ever called for the behavior actually under test.
 */
async function request<T>(
  baseUrl: string,
  method: string,
  path: string,
  options: RequestOptions & { json?: unknown } = {}
): Promise<TestResponse<T>> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(options.cookie ? { Cookie: options.cookie } : {}),
      ...options.headers,
    },
    ...(options.json === undefined
      ? {}
      : { body: JSON.stringify(options.json) }),
  });
  const body = (await res.json().catch(() => ({
    success: false,
    data: null,
    error: { code: "INTERNAL_ERROR", message: "Non-JSON response body" },
    meta: { request_id: "unknown", api_version: "v1" },
  }))) as ApiResponse<T>;
  return { status: res.status, body, headers: res.headers };
}

export class TestClient {
  constructor(private readonly baseUrl: string) {}

  get<T>(path: string, options?: RequestOptions): Promise<TestResponse<T>> {
    return request<T>(this.baseUrl, "GET", path, options);
  }

  post<T>(
    path: string,
    json?: unknown,
    options?: RequestOptions
  ): Promise<TestResponse<T>> {
    return request<T>(this.baseUrl, "POST", path, { ...options, json });
  }

  patch<T>(
    path: string,
    json?: unknown,
    options?: RequestOptions
  ): Promise<TestResponse<T>> {
    return request<T>(this.baseUrl, "PATCH", path, { ...options, json });
  }

  put<T>(
    path: string,
    json?: unknown,
    options?: RequestOptions
  ): Promise<TestResponse<T>> {
    return request<T>(this.baseUrl, "PUT", path, { ...options, json });
  }

  delete<T>(path: string, options?: RequestOptions): Promise<TestResponse<T>> {
    return request<T>(this.baseUrl, "DELETE", path, options);
  }
}

const SESSION_TOKEN_PATTERN = /better-auth\.session_token=[^;]+/u;

/** Pulls just the `better-auth.session_token=...` pair out of a Set-Cookie header. */
export function sessionCookieFrom(headers: Headers): string {
  const setCookie = headers.get("set-cookie");
  if (!setCookie) {
    throw new Error("Response carried no Set-Cookie header.");
  }
  const match = SESSION_TOKEN_PATTERN.exec(setCookie);
  if (!match) {
    throw new Error("Set-Cookie header had no session_token.");
  }
  return match[0];
}
