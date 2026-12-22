import { useState } from "react";
import { filterNavSections, HOME_ITEM } from "@/lib/nav.js";
import {
  Sidebar,
  SidebarLink,
  SidebarMessage,
  SidebarSection,
} from "./sidebar.js";

export const InternalSidebar = (): React.JSX.Element => {
  const [query, setQuery] = useState("");
  const sections = filterNavSections(query);

  return (
    <Sidebar
      label="Internal docs"
      onQueryChange={setQuery}
      query={query}
      searchLabel="Search pages"
    >
      {query ? null : (
        <ul>
          <SidebarLink to={HOME_ITEM.path}>{HOME_ITEM.label}</SidebarLink>
        </ul>
      )}
      {sections.map((section) => (
        <SidebarSection key={section.title} title={section.title}>
          {section.items.map((item) => (
            <SidebarLink key={item.path} to={item.path}>
              {item.label}
            </SidebarLink>
          ))}
        </SidebarSection>
      ))}
      {sections.length === 0 ? (
        <SidebarMessage>No pages match your search.</SidebarMessage>
      ) : null}
    </Sidebar>
  );
};
