import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  getInitials,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@wire/ui";
import type { ThemeMode } from "@wire/ui-config";
import { THEME_MODE_LABELS, THEME_MODES } from "@wire/ui-config";
import { Link } from "react-router-dom";
import { useMe } from "@/features/members/hooks.js";
import { useWorkspaceShell } from "@/features/workspace-shell/workspace-shell-context.js";
import { useSession } from "@/lib/auth-client.js";
import { useUiConfig } from "@/lib/ui-config/config-provider.js";
import { useIcon } from "@/lib/ui-config/icon-pack.js";
import { useSidebarState } from "@/lib/ui-config/sidebar-state.js";
import {
  NAV_COLLAPSED_WIDTH_CLASS,
  NAV_EXPANDED_WIDTH_CLASS,
  TOOLTIP_DELAY_MS,
} from "../shell-layout.js";
import type { SlotProps } from "../slot-types.js";
import { WorkspaceSwitcherDefault } from "./workspace-switcher.js";

export function NavPrimaryDefault(_props: SlotProps): React.JSX.Element {
  const Icon = useIcon();
  const { workspaceId, openSearch, openSettings } = useWorkspaceShell();
  const { collapsed, toggleCollapsed } = useSidebarState();

  return (
    <TooltipProvider delayDuration={TOOLTIP_DELAY_MS}>
      <div
        className={cn(
          "border-border bg-muted flex h-full flex-col gap-3 border-r py-3 transition-[width]",
          collapsed
            ? `${NAV_COLLAPSED_WIDTH_CLASS} items-center px-2`
            : `${NAV_EXPANDED_WIDTH_CLASS} px-3`
        )}
      >
        <NestedWorkspaceSwitcher />

        <div className="text-muted-foreground mt-2 flex flex-col gap-1">
          <NavItem
            collapsed={collapsed}
            icon={<Icon className="h-5 w-5 shrink-0" name="message-square" />}
            label="Messages"
            to={`/workspaces/${workspaceId}`}
          />
          <NavItem
            collapsed={collapsed}
            icon={<Icon className="h-5 w-5 shrink-0" name="search" />}
            label="Search"
            onClick={openSearch}
          />
          <NavItem
            collapsed={collapsed}
            icon={<Icon className="h-5 w-5 shrink-0" name="settings" />}
            label="Settings"
            onClick={openSettings}
          />
        </div>

        <div className="flex-1" />

        <NavItem
          collapsed={collapsed}
          icon={
            <Icon
              className="h-4 w-4 shrink-0"
              name={collapsed ? "chevron-right" : "chevron-left"}
            />
          }
          label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={toggleCollapsed}
        />

        <UserMenu collapsed={collapsed} workspaceId={workspaceId} />
      </div>
    </TooltipProvider>
  );
}

function NestedWorkspaceSwitcher(): React.JSX.Element | null {
  const { config } = useUiConfig();
  const layout = config.layouts.find((l) => l.id === config.activeLayoutId);
  const slot = layout?.slots["nav.workspaceSwitcher"];
  if (!slot || slot.placement === "hidden") {
    return null;
  }
  // "nav.workspaceSwitcher" registers only a "default" variant (see
  // slot-registry.tsx), so resolving by variant here would just return
  // WorkspaceSwitcherDefault - importing it directly avoids a module cycle
  // with slot-registry.tsx (which imports NavPrimaryDefault).
  return <WorkspaceSwitcherDefault props={slot.props} />;
}

function NavItem({
  collapsed,
  icon,
  label,
  to,
  onClick,
}: {
  collapsed: boolean;
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  to?: string;
}): React.JSX.Element {
  const className = cn(
    collapsed ? "w-8 justify-center px-0" : "w-full justify-start"
  );

  const content = to ? (
    <Button
      aria-label={collapsed ? label : undefined}
      asChild
      className={className}
      size="sm"
      variant="ghost"
    >
      <Link to={to}>
        {icon}
        {collapsed ? null : <span className="truncate">{label}</span>}
      </Link>
    </Button>
  ) : (
    <Button
      aria-label={collapsed ? label : undefined}
      className={className}
      onClick={onClick}
      size="sm"
      type="button"
      variant="ghost"
    >
      {icon}
      {collapsed ? null : <span className="truncate">{label}</span>}
    </Button>
  );

  if (!collapsed) {
    return content;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{content}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function UserMenu({
  collapsed,
  workspaceId,
}: {
  collapsed: boolean;
  workspaceId: string;
}): React.JSX.Element {
  const { data: session } = useSession();
  const { data: me } = useMe(workspaceId);
  const { config, setThemeMode } = useUiConfig();
  const { openSettings } = useWorkspaceShell();

  const displayName = me?.displayName ?? session?.user?.email ?? "";
  const avatarUrl =
    typeof session?.user === "object" &&
    session.user !== null &&
    "image" in session.user &&
    typeof session.user.image === "string"
      ? session.user.image
      : undefined;

  const trigger = (
    <DropdownMenuTrigger asChild>
      <Button
        aria-label="Account menu"
        className={cn(
          collapsed ? "w-8 justify-center px-0" : "w-full justify-start px-1"
        )}
        size="sm"
        type="button"
        variant="ghost"
      >
        <Avatar className="h-7 w-7 shrink-0">
          {avatarUrl ? <AvatarImage alt={displayName} src={avatarUrl} /> : null}
          <AvatarFallback className="text-xs">
            {getInitials(displayName || "?")}
          </AvatarFallback>
        </Avatar>
        {collapsed ? null : (
          <span className="truncate text-sm">{displayName || "Account"}</span>
        )}
      </Button>
    </DropdownMenuTrigger>
  );

  return (
    <DropdownMenu>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right">
            {displayName || "Account"}
          </TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent align="start" className="w-56" side="top">
        <DropdownMenuLabel>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-foreground truncate text-sm font-medium">
              {displayName || "Account"}
            </span>
            {me?.email ? (
              <span className="text-muted-foreground truncate text-xs font-normal">
                {me.email}
              </span>
            ) : null}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => openSettings()}>
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          onValueChange={(value) => setThemeMode(value as ThemeMode)}
          value={config.theme.mode}
        >
          {THEME_MODES.map((mode) => (
            <DropdownMenuRadioItem key={mode} value={mode}>
              {THEME_MODE_LABELS[mode]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
