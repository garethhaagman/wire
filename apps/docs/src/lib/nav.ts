export interface NavItem {
  label: string;
  path: string;
}

export interface NavSection {
  items: NavItem[];
  title: string;
}

export const HOME_ITEM: NavItem = { label: "Home", path: "/" };

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Product",
    items: [
      { label: "Vision", path: "/internal-docs/product/01-vision.md" },
      {
        label: "Core concepts",
        path: "/internal-docs/product/02-core-concepts.md",
      },
      { label: "Agents", path: "/internal-docs/product/03-agents.md" },
      {
        label: "Implementation roadmap",
        path: "/internal-docs/product/04-implementation-roadmap.md",
      },
      {
        label: "Feature parity",
        path: "/internal-docs/product/05-feature-parity.md",
      },
    ],
  },
  {
    title: "API",
    items: [
      { label: "Overview", path: "/internal-docs/api/README.md" },
      {
        label: "Versioning & deprecation",
        path: "/internal-docs/api/versioning.md",
      },
      {
        label: "Naming & verbs",
        path: "/internal-docs/api/naming-and-verbs.md",
      },
      { label: "Response envelope", path: "/internal-docs/api/responses.md" },
      { label: "Error codes", path: "/internal-docs/api/errors.md" },
      { label: "Headers", path: "/internal-docs/api/headers.md" },
      { label: "Pagination", path: "/internal-docs/api/pagination.md" },
      { label: "Numeric data", path: "/internal-docs/api/numeric-data.md" },
      {
        label: "Permissions (RBAC)",
        path: "/internal-docs/api/permissions.md",
      },
      {
        label: "SDK architecture",
        path: "/internal-docs/api/sdk-architecture.md",
      },
      { label: "Auth & tenancy", path: "/internal-docs/api/auth-tenancy.md" },
      {
        label: "Events & webhooks",
        path: "/internal-docs/api/events-webhooks.md",
      },
      { label: "Observability", path: "/internal-docs/api/observability.md" },
    ],
  },
  {
    title: "Retrieval",
    items: [
      {
        label: "Search & context packs",
        path: "/internal-docs/retrieval/retrieval.md",
      },
    ],
  },
  {
    title: "Harnesses",
    items: [
      {
        label: "Model/provider binding",
        path: "/internal-docs/harnesses/harnesses.md",
      },
    ],
  },
  {
    title: "Automations",
    items: [
      { label: "Overview", path: "/internal-docs/automations/README.md" },
      {
        label: "Automations",
        path: "/internal-docs/automations/automations.md",
      },
      {
        label: "Triggers & actions",
        path: "/internal-docs/automations/triggers-actions.md",
      },
    ],
  },
  {
    title: "MCP",
    items: [
      { label: "Overview", path: "/internal-docs/mcp/README.md" },
      { label: "MCP design", path: "/internal-docs/mcp/mcp.md" },
      { label: "Tools", path: "/internal-docs/mcp/tools.md" },
      { label: "Resources", path: "/internal-docs/mcp/resources.md" },
    ],
  },
  {
    title: "Import",
    items: [
      { label: "Overview", path: "/internal-docs/import/README.md" },
      {
        label: "Workspace import",
        path: "/internal-docs/import/workspace-import.md",
      },
      {
        label: "Slack admin export",
        path: "/internal-docs/import/slack-admin-export.md",
      },
      { label: "Claim flow", path: "/internal-docs/import/claim-flow.md" },
    ],
  },
  {
    title: "Data model",
    items: [
      {
        label: "Entities & relationships",
        path: "/internal-docs/data-model/data-model.md",
      },
      { label: "Scaling", path: "/internal-docs/data-model/scaling.md" },
    ],
  },
  {
    title: "SDKs",
    items: [{ label: "Overview", path: "/internal-docs/sdks/README.md" }],
  },
  {
    title: "Stack & technology",
    items: [
      { label: "Overview", path: "/internal-docs/stack/README.md" },
      { label: "Architecture", path: "/internal-docs/stack/architecture.md" },
      {
        label: "Monorepo layout",
        path: "/internal-docs/stack/monorepo-layout.md",
      },
      { label: "Pulumi IaC", path: "/internal-docs/stack/infra-pulumi.md" },
      { label: "Self-hosting", path: "/internal-docs/stack/self-hosting.md" },
    ],
  },
  {
    title: "UI & theming",
    items: [
      { label: "Overview", path: "/internal-docs/ui/README.md" },
      { label: "UI stack", path: "/internal-docs/ui/stack.md" },
      { label: "Config schema", path: "/internal-docs/ui/config-schema.md" },
      {
        label: "Theming & layout",
        path: "/internal-docs/ui/theming-and-layout.md",
      },
      { label: "Admin policy", path: "/internal-docs/ui/admin-policy.md" },
    ],
  },
  {
    title: "GTM & distribution",
    items: [
      { label: "Overview", path: "/internal-docs/gtm/README.md" },
      { label: "Strategy", path: "/internal-docs/gtm/strategy.md" },
      { label: "ICP & wedge", path: "/internal-docs/gtm/icp-wedge.md" },
      {
        label: "Distribution channels",
        path: "/internal-docs/gtm/distribution-channels.md",
      },
      {
        label: "Competitive landscape",
        path: "/internal-docs/gtm/competitive-landscape.md",
      },
    ],
  },
  {
    title: "Pricing & packaging",
    items: [
      { label: "Overview", path: "/internal-docs/pricing/README.md" },
      { label: "Packaging", path: "/internal-docs/pricing/packaging.md" },
      {
        label: "Metering & billing",
        path: "/internal-docs/pricing/metering-billing.md",
      },
    ],
  },
  {
    title: "Security & compliance",
    items: [
      {
        label: "Overview",
        path: "/internal-docs/security-compliance/README.md",
      },
      {
        label: "Threat model",
        path: "/internal-docs/security-compliance/threat-model.md",
      },
      {
        label: "Data residency",
        path: "/internal-docs/security-compliance/data-residency.md",
      },
      {
        label: "Compliance roadmap",
        path: "/internal-docs/security-compliance/compliance-roadmap.md",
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
