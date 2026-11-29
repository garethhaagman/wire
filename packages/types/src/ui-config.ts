import type { Lock, UiConfig, UiConfigOverride } from "@wire/ui-config";

/**
 * Mirrors internal-docs/ui/config-schema.md. The deep, versioned shape lives
 * in @wire/ui-config (zod schema + resolver); this file only adds the thin
 * request/response wrappers the HTTP layer needs, following the same split
 * every other resource in this package uses between "domain shape" and
 * "API request/response shape".
 */
export interface UiConfigResource {
  /** Resolved config for the requesting session: base + org + user already merged, locks applied. */
  resolved: UiConfig;
  /** Non-fatal recovery notes from the resolver (invalid layer dropped, slot backfilled, etc). */
  warnings: string[];
  workspaceId: string;
}

export interface UpdateOrgUiConfigRequest {
  locks: Lock[];
  override: UiConfigOverride;
}

export interface UpdateUserUiConfigRequest {
  override: UiConfigOverride;
}

/**
 * The caller's own stored override layer, unresolved. Ordinary PATCH callers
 * send partials and the server merges; this resource is for advanced editors
 * that want to inspect or rewrite the stored layer as-is.
 */
export interface UserUiConfigOverrideResource {
  override: UiConfigOverride;
}
