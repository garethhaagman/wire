/** One key factory per resource, same shape as apps/web's queryKeys. */
export const queryKeys = {
  apiSpec: {
    detail: () => ["api-spec"] as const,
  },
  docs: {
    detail: (pagePath: string) => ["docs", pagePath] as const,
  },
} as const;
