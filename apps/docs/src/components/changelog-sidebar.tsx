import { groupByMonth } from "@/lib/changelog.js";
import { useChangelog } from "@/lib/content-queries.js";
import {
  Sidebar,
  SidebarLink,
  SidebarMessage,
  SidebarSection,
} from "./sidebar.js";

export const ChangelogSidebar = (): React.JSX.Element => {
  const { data: entries, isPending } = useChangelog();
  return (
    <Sidebar label="Changelog">
      <ul>
        <SidebarLink to="/changelog">All changes</SidebarLink>
      </ul>
      {groupByMonth(entries ?? []).map((month) => (
        <SidebarSection key={month.id} title={month.label}>
          {month.entries.map(({ path, title }) => (
            <SidebarLink key={path} to={path}>
              {title}
            </SidebarLink>
          ))}
        </SidebarSection>
      ))}
      {isPending ? <SidebarMessage>Loading…</SidebarMessage> : null}
    </Sidebar>
  );
};
