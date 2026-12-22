import { useState } from "react";
import { useApiSpec } from "@/lib/content-queries.js";
import { filterApiGroups } from "@/lib/openapi.js";
import { MethodBadge } from "./method-badge.js";
import {
  Sidebar,
  SidebarLink,
  SidebarMessage,
  SidebarSection,
} from "./sidebar.js";

export const ApiSidebar = (): React.JSX.Element => {
  const [query, setQuery] = useState("");
  const { data: spec, isPending } = useApiSpec();
  const groups = filterApiGroups(spec?.groups ?? [], query);

  return (
    <Sidebar
      label="API reference"
      onQueryChange={setQuery}
      query={query}
      searchLabel="Search endpoints"
    >
      {query ? null : (
        <ul>
          <SidebarLink to="/api">Overview</SidebarLink>
        </ul>
      )}
      {groups.map((group) => (
        <SidebarSection key={group.tag} title={group.tag}>
          {group.operations.map((operation) => (
            <SidebarLink key={operation.id} to={`/api/${operation.id}`}>
              <span className="min-w-0 flex-1">{operation.title}</span>
              <MethodBadge method={operation.method} />
            </SidebarLink>
          ))}
        </SidebarSection>
      ))}
      {isPending ? <SidebarMessage>Loading…</SidebarMessage> : null}
      {spec && groups.length === 0 ? (
        <SidebarMessage>No endpoints match your search.</SidebarMessage>
      ) : null}
    </Sidebar>
  );
};
