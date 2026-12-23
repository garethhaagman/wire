# UiConfig storage and code map

The public schema is in [documentation/ui/config-schema.md](../../documentation/ui/config-schema.md).

## Code map

- `@wire/ui-config` (`packages/ui-config/src/`): zod schema, following the same convention `@wire/config` uses for env parsing (`packages/config/src/api-env.ts`).
- Full definitions: `packages/ui-config/src/primitives.ts` (colors, typography, icon packs, branding, motion), `packages/ui-config/src/slots.ts` (layouts/slots), `packages/ui-config/src/schema.ts` (the top-level shape), `packages/ui-config/src/base-config.ts` (`baseUiConfig`), `packages/ui-config/src/resolve.ts` (`resolveUiConfig()`), `packages/ui-config/src/locks.ts` (`Lock`, `applyLocks()`).
- Server resolution: `apps/api/src/ui-config/`; validation via `parseOrThrow` in `ui-config.service.ts`. Warnings are `UiConfigResource.warnings` in `@wire/types`.
- Lock permissions: `PermissionSubject` gains `"UiConfig"` in `apps/api/src/permissions/permission.types.ts`, rules in `ability.factory.ts`. No new permission action was needed.

## Storage

The org layer lives on `workspaces.ui_config` (jsonb) with `locks` on `workspaces.ui_config_locks` (jsonb array); the user layer on `members.ui_config_override` (jsonb), migration `1700000000001-CreateMessagingSchema`. `UiConfigService` validates layers on write and re-validates on read, so a schema change can't make a stored layer crash resolution (an invalid stored layer is skipped and logged).
