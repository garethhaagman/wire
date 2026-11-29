import type { IconPack } from "@wire/ui-config";
import type { LucideIcon } from "lucide-react";
import * as Lucide from "lucide-react";
import { createContext, useContext } from "react";

/**
 * Icon packs are referenced by id in config (see @wire/ui-config primitives.ts
 * iconPackSchema), never bundled inside the config document itself. This
 * registry is the other half of that contract: it maps a pack id to an
 * actual set of icon components. Adding a new installable pack (e.g.
 * Phosphor) means adding one entry here - no schema change required, which
 * is the point of keeping "which pack" (config) and "what the pack contains"
 * (code) separate. `custom` packs resolve to a generic <img>-based renderer
 * against the org's sprite sheet instead of a bundled component set.
 */
export type IconName =
  | "hash"
  | "lock"
  | "search"
  | "plus"
  | "settings"
  | "send"
  | "chevron-right"
  | "chevron-left"
  | "message-square"
  | "reply"
  | "pin"
  | "bookmark"
  | "smile"
  | "paperclip"
  | "x"
  | "pencil"
  | "trash"
  | "more-horizontal"
  | "users"
  | "webhook"
  | "bot"
  | "shield"
  | "loader"
  | "download"
  | "file"
  | "check"
  | "archive"
  | "sun"
  | "moon";

const lucideIcons: Record<IconName, LucideIcon> = {
  hash: Lucide.Hash,
  lock: Lucide.Lock,
  search: Lucide.Search,
  plus: Lucide.Plus,
  settings: Lucide.Settings,
  send: Lucide.Send,
  "chevron-right": Lucide.ChevronRight,
  "chevron-left": Lucide.ChevronLeft,
  "message-square": Lucide.MessageSquare,
  reply: Lucide.Reply,
  pin: Lucide.Pin,
  bookmark: Lucide.Bookmark,
  smile: Lucide.Smile,
  paperclip: Lucide.Paperclip,
  x: Lucide.X,
  pencil: Lucide.Pencil,
  trash: Lucide.Trash2,
  "more-horizontal": Lucide.MoreHorizontal,
  users: Lucide.Users,
  webhook: Lucide.Webhook,
  bot: Lucide.Bot,
  shield: Lucide.Shield,
  loader: Lucide.Loader2,
  download: Lucide.Download,
  file: Lucide.File,
  check: Lucide.Check,
  archive: Lucide.Archive,
  sun: Lucide.Sun,
  moon: Lucide.Moon,
};

function CustomSpriteIcon({
  name,
  spriteUrl,
  className,
}: {
  name: IconName;
  spriteUrl: string;
  className: string;
}): React.JSX.Element {
  return (
    <svg aria-hidden="true" className={className}>
      <use href={`${spriteUrl}#${name}`} />
    </svg>
  );
}

export interface IconRegistry {
  Icon: (props: { name: IconName; className?: string }) => React.JSX.Element;
}

export function createIconRegistry(pack: IconPack): IconRegistry {
  if (pack.kind === "custom") {
    return {
      // biome-ignore lint/correctness/noComponentHookFactories: createIconRegistry is called once per config change via useMemo in config-provider.tsx, not per-render
      Icon: ({ name, className = "" }) => (
        <CustomSpriteIcon
          className={className}
          name={name}
          spriteUrl={pack.spriteUrl}
        />
      ),
    };
  }

  // lucide and phosphor both resolve to the lucide set today - phosphor's
  // bundled set is a follow-up registration here, not a schema change.
  return {
    // biome-ignore lint/correctness/noComponentHookFactories: createIconRegistry is called once per config change via useMemo in config-provider.tsx, not per-render
    Icon: ({ name, className = "" }) => {
      const Component = lucideIcons[name];
      return <Component className={className} />;
    },
  };
}

// Default matches baseUiConfig's lucide pack so pre-workspace routes (and any
// surface that forgets a provider) still render instead of crashing. Workspace
// UiConfigProvider nests a resolved registry that overrides this.
const fallbackRegistry = createIconRegistry({ kind: "lucide" });

const IconRegistryContext = createContext<IconRegistry>(fallbackRegistry);

export const IconRegistryProvider = IconRegistryContext.Provider;

export function useIcon(): IconRegistry["Icon"] {
  return useContext(IconRegistryContext).Icon;
}
