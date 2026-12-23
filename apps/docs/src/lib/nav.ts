export interface NavItem {
  label: string;
  path: string;
}

interface NavSection {
  items: NavItem[];
  title: string;
}

export const HOME_ITEM: NavItem = { label: "Home", path: "/" };

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Product",
    items: [
      { label: "Vision", path: "/documentation/product/01-vision.md" },
      {
        label: "Core concepts",
        path: "/documentation/product/02-core-concepts.md",
      },
      { label: "Agents", path: "/documentation/product/03-agents.md" },
      {
        label: "Feature parity",
        path: "/documentation/product/05-feature-parity.md",
      },
    ],
  },
  {
    title: "API",
    items: [
      { label: "Overview", path: "/documentation/api/README.md" },
      {
        label: "Versioning & deprecation",
        path: "/documentation/api/versioning.md",
      },
      {
        label: "Naming & verbs",
        path: "/documentation/api/naming-and-verbs.md",
      },
      { label: "Response envelope", path: "/documentation/api/responses.md" },
      { label: "Error codes", path: "/documentation/api/errors.md" },
      { label: "Headers", path: "/documentation/api/headers.md" },
      { label: "Pagination", path: "/documentation/api/pagination.md" },
      { label: "Numeric data", path: "/documentation/api/numeric-data.md" },
      {
        label: "Permissions (RBAC)",
        path: "/documentation/api/permissions.md",
      },
      {
        label: "SDK architecture",
        path: "/documentation/api/sdk-architecture.md",
      },
      { label: "Auth & tenancy", path: "/documentation/api/auth-tenancy.md" },
      {
        label: "Events & webhooks",
        path: "/documentation/api/events-webhooks.md",
      },
    ],
  },
  {
    title: "Retrieval",
    items: [
      {
        label: "Search & context packs",
        path: "/documentation/retrieval/retrieval.md",
      },
    ],
  },
  {
    title: "Harnesses",
    items: [
      {
        label: "Model/provider binding",
        path: "/documentation/harnesses/harnesses.md",
      },
    ],
  },
  {
    title: "Automations",
    items: [
      { label: "Overview", path: "/documentation/automations/README.md" },
      {
        label: "Automations",
        path: "/documentation/automations/automations.md",
      },
      {
        label: "Triggers & actions",
        path: "/documentation/automations/triggers-actions.md",
      },
    ],
  },
  {
    title: "MCP",
    items: [
      { label: "Overview", path: "/documentation/mcp/README.md" },
      { label: "MCP design", path: "/documentation/mcp/mcp.md" },
      { label: "Tools", path: "/documentation/mcp/tools.md" },
      { label: "Resources", path: "/documentation/mcp/resources.md" },
    ],
  },
  {
    title: "Import",
    items: [
      { label: "Overview", path: "/documentation/import/README.md" },
      {
        label: "Workspace import",
        path: "/documentation/import/workspace-import.md",
      },
      {
        label: "Slack admin export",
        path: "/documentation/import/slack-admin-export.md",
      },
      { label: "Claim flow", path: "/documentation/import/claim-flow.md" },
    ],
  },
  {
    title: "Data model",
    items: [
      {
        label: "Entities & relationships",
        path: "/documentation/data-model/data-model.md",
      },
    ],
  },
  {
    title: "SDKs",
    items: [{ label: "Overview", path: "/documentation/sdks/README.md" }],
  },
  {
    title: "Stack & technology",
    items: [
      { label: "Overview", path: "/documentation/stack/README.md" },
      { label: "Architecture", path: "/documentation/stack/architecture.md" },
      { label: "Self-hosting", path: "/documentation/stack/self-hosting.md" },
    ],
  },
  {
    title: "UI & theming",
    items: [
      { label: "Overview", path: "/documentation/ui/README.md" },
      { label: "Config schema", path: "/documentation/ui/config-schema.md" },
      {
        label: "Theming & layout",
        path: "/documentation/ui/theming-and-layout.md",
      },
      { label: "Admin policy", path: "/documentation/ui/admin-policy.md" },
    ],
  },
  {
    title: "Security & compliance",
    items: [
      {
        label: "Overview",
        path: "/documentation/security-compliance/README.md",
      },
      {
        label: "Data residency",
        path: "/documentation/security-compliance/data-residency.md",
      },
    ],
  },
];

/** Every internal page in reading order. */
export const INTERNAL_PAGES: NavItem[] = [
  HOME_ITEM,
  ...NAV_SECTIONS.flatMap((section) => section.items),
];
const ITEMS_BY_PATH = new Map(INTERNAL_PAGES.map((item) => [item.path, item]));

export const findNavItem = (path: string): NavItem | undefined =>
  ITEMS_BY_PATH.get(path);

/** The section a page is listed under. The home page has none. */
export const findNavSection = (path: string): NavSection | undefined =>
  NAV_SECTIONS.find(({ items }) => items.some((item) => item.path === path));

export interface AdjacentPages {
  next: NavItem | undefined;
  previous: NavItem | undefined;
}

/** The pages before and after `path` in a reading order. */
export const adjacentPages = (
  path: string,
  pages: NavItem[] = INTERNAL_PAGES
): AdjacentPages => {
  const index = pages.findIndex((page) => page.path === path);
  return {
    next: index === -1 ? undefined : pages[index + 1],
    previous: pages[index - 1],
  };
};

/** Matches on section title too, so "mcp" keeps the whole MCP section. */
export const filterNavSections = (query: string): NavSection[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return NAV_SECTIONS;
  }
  return NAV_SECTIONS.flatMap((section) => {
    if (section.title.toLowerCase().includes(needle)) {
      return [section];
    }
    const items = section.items.filter((item) =>
      item.label.toLowerCase().includes(needle)
    );
    return items.length > 0 ? [{ ...section, items }] : [];
  });
};
