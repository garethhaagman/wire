import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@wire/ui";
import { Link, useNavigate } from "react-router-dom";
import { useWorkspaceShell } from "@/features/workspace-shell/workspace-shell-context.js";
import { useWorkspaces } from "@/features/workspaces/hooks.js";
import { useUiConfig } from "@/lib/ui-config/config-provider.js";
import { useIcon } from "@/lib/ui-config/icon-pack.js";
import { useSidebarState } from "@/lib/ui-config/sidebar-state.js";
import type { SlotProps } from "../slot-registry.js";
import { WorkspaceMark } from "../workspace-mark.js";

export function WorkspaceSwitcherDefault(_props: SlotProps): React.JSX.Element {
  const { config } = useUiConfig();
  const Icon = useIcon();
  const { workspaceId } = useWorkspaceShell();
  const { collapsed } = useSidebarState();
  const navigate = useNavigate();
  const { data } = useWorkspaces({ per_page: 100 });
  const workspaces = data?.items ?? [];
  const logo = config.branding.logo.mark ?? config.branding.logo.full;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Switch workspace"
          className={cn(
            collapsed ? "w-8 justify-center px-0" : "w-full justify-start px-1"
          )}
          size="sm"
          type="button"
          variant="ghost"
        >
          <WorkspaceMark
            name={config.branding.productName}
            size="md"
            src={logo}
          />
          {collapsed ? null : (
            <>
              <span className="text-foreground min-w-0 flex-1 truncate text-sm font-semibold">
                {config.branding.productName}
              </span>
              <Icon
                className="text-muted-foreground h-4 w-4 shrink-0"
                name="chevron-right"
              />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {workspaces.map((ws) => (
          <DropdownMenuItem
            key={ws.id}
            onSelect={() => navigate(`/workspaces/${ws.id}`)}
          >
            <WorkspaceMark name={ws.name} size="sm" />
            <span className="min-w-0 flex-1 truncate">{ws.name}</span>
            {ws.id === workspaceId ? (
              <Icon className="h-4 w-4 shrink-0" name="check" />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/workspaces">All workspaces</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
