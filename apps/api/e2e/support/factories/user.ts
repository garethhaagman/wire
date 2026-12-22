let counter = 0;

/** Unique per process, not just per millisecond, so tests firing concurrently never collide. */
export function uniqueEmail(label = "e2e"): string {
  // biome-ignore lint/style/noIncrementDecrement: plain counter, test-only
  counter++;
  return `${label}-${Date.now()}-${counter}-${Math.random().toString(36).slice(2, 8)}@wire-e2e.test`;
}
