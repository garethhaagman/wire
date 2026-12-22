import { useQueryClient } from "@tanstack/react-query";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  getInitials,
} from "@wire/ui";
import { THEME_MODE_LABELS } from "@wire/ui-config";
import { signOut, useSession } from "@/lib/auth-client.js";
import { queryKeys } from "@/lib/query-keys.js";
import type { ThemeMode } from "@/lib/theme.js";
import { setThemeMode, useIsDark } from "@/lib/theme.js";
import { SignInDialog } from "./sign-in-dialog.js";
import { ThemeToggle } from "./theme-toggle.js";

const MODES: ThemeMode[] = ["light", "dark"];

interface AccountUser {
  email: string;
  image?: string | null | undefined;
  name: string;
}

const AccountMenu = ({
  onLogOut,
  user: { email, image, name },
}: {
  onLogOut: () => Promise<void>;
  user: AccountUser;
}): React.JSX.Element => {
  const isDark = useIsDark();
  const displayName = name || email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Account menu"
          className="size-8 rounded-full p-0"
          size="sm"
          variant="ghost"
        >
          <Avatar className="size-8">
            {image ? <AvatarImage alt="" src={image} /> : null}
            <AvatarFallback className="text-xs">
              {getInitials(displayName)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-foreground truncate text-sm">
            {displayName}
          </span>
          {name ? <span className="truncate font-normal">{email}</span> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={isDark ? "dark" : "light"}>
          {MODES.map((mode) => (
            <DropdownMenuRadioItem
              key={mode}
              onSelect={() => setThemeMode(mode)}
              value={mode}
            >
              {THEME_MODE_LABELS[mode]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void onLogOut()}>
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const AccountControls = (): React.JSX.Element | null => {
  const queryClient = useQueryClient();
  const { data: session, isPending } = useSession();

  if (isPending) {
    return null;
  }
  if (!session) {
    return (
      <>
        <SignInDialog>
          <Button size="sm" variant="outline">
            Sign in
          </Button>
        </SignInDialog>
        <ThemeToggle />
      </>
    );
  }
  const handleLogOut = async (): Promise<void> => {
    await signOut();
    // The next account must not be offered this one's workspaces and channels.
    queryClient.removeQueries({ queryKey: queryKeys.records.all() });
  };
  return <AccountMenu onLogOut={handleLogOut} user={session.user} />;
};
