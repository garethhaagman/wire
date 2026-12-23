import { HOME_ITEM, NAV_SECTIONS } from "@/lib/nav.js";
import { Sidebar, SidebarLink, SidebarSection } from "./sidebar.js";

export const InternalSidebar = (): React.JSX.Element => (
  <Sidebar label="Documentation">
    <ul>
      <SidebarLink to={HOME_ITEM.path}>{HOME_ITEM.label}</SidebarLink>
    </ul>
    {NAV_SECTIONS.map((section) => (
      <SidebarSection key={section.title} title={section.title}>
        {section.items.map((item) => (
          <SidebarLink key={item.path} to={item.path}>
            {item.label}
          </SidebarLink>
        ))}
      </SidebarSection>
    ))}
  </Sidebar>
);
