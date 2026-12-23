import { useLocation } from "react-router-dom";
import { useApiSpec } from "@/lib/content-queries.js";
import { operationPath } from "@/lib/openapi.js";
import { MethodBadge } from "./method-badge.js";
import { LoadingSpinner } from "./page-states.js";
import {
  Sidebar,
  SidebarGroup,
  SidebarLink,
  SidebarSection,
} from "./sidebar.js";

export const ApiSidebar = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const { data: spec, isPending } = useApiSpec();

  return (
    <Sidebar label="API reference">
      <SidebarSection title="Get started">
        <SidebarLink to="/api">Overview</SidebarLink>
      </SidebarSection>
      {spec ? (
        <SidebarSection title="Endpoints">
          {spec.groups.map(({ operations, tag }) => {
            const isActive = operations.some(
              ({ id }) => operationPath(id) === pathname
            );
            return (
              // The key opens a group when a link or search lands inside it.
              <SidebarGroup
                isInitiallyOpen={isActive}
                key={`${tag}-${isActive}`}
                title={tag}
              >
                {operations.map(({ id, method, title }) => (
                  <SidebarLink key={id} to={operationPath(id)}>
                    <MethodBadge method={method} />
                    <span className="min-w-0 flex-1">{title}</span>
                  </SidebarLink>
                ))}
              </SidebarGroup>
            );
          })}
        </SidebarSection>
      ) : null}
      {isPending ? <LoadingSpinner className="py-6" /> : null}
    </Sidebar>
  );
};
