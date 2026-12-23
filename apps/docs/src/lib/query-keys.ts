import type { ApiOperation } from "./openapi.js";
import type { FormField } from "./record-options.js";
import type { RequestValues } from "./request-fields.js";

/** One key factory per resource, same shape as apps/web's queryKeys. */
export const queryKeys = {
  apiSpec: {
    detail: () => ["api-spec"] as const,
  },
  changelog: {
    list: () => ["changelog"] as const,
  },
  code: {
    highlighted: (language: string, code: string) =>
      ["code", language, code] as const,
  },
  docs: {
    detail: (pagePath: string) => ["docs", pagePath] as const,
  },
  records: {
    all: () => ["records"] as const,
    list: (url: string) => ["records", "list", url] as const,
    resolved: (
      apiUrl: string,
      operation: ApiOperation,
      fields: FormField[],
      edits: RequestValues
    ) => ["records", "resolved", apiUrl, operation, fields, edits] as const,
  },
} as const;
