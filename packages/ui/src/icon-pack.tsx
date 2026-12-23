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
  | "chevron-down"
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
  | "copy"
  | "archive"
  | "sun"
  | "moon"
  | "github"
  | "external-link"
  | "menu";

/** Lucide dropped brand logos, so this is its last GitHub mark, drawn in the same style. */
const GithubIcon = Lucide.createLucideIcon("Github", [
  [
    "path",
    {
      d: "M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4",
      key: "body",
    },
  ],
  ["path", { d: "M9 18c-4.51 2-5-2-7-2", key: "tail" }],
]);

const lucideIcons: Record<IconName, LucideIcon> = {
  hash: Lucide.Hash,
  lock: Lucide.Lock,
  search: Lucide.Search,
  plus: Lucide.Plus,
  settings: Lucide.Settings,
  send: Lucide.Send,
  "chevron-down": Lucide.ChevronDown,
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
  copy: Lucide.Copy,
  archive: Lucide.Archive,
  sun: Lucide.Sun,
  moon: Lucide.Moon,
  github: GithubIcon,
  "external-link": Lucide.ExternalLink,
  menu: Lucide.Menu,
};

export const ICON_NAMES = Object.keys(lucideIcons) as IconName[];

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

interface IconRegistry {
  Icon: (props: { name: IconName; className?: string }) => React.JSX.Element;
}

export function createIconRegistry(pack: IconPack): IconRegistry {
  if (pack.kind === "custom") {
    return {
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
