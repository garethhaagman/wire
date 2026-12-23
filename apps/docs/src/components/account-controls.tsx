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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  getInitials,
} from "@wire/ui";
import { signOut, useSession } from "@/lib/auth-client.js";
import { queryKeys } from "@/lib/query-keys.js";
import { AppearanceMenu, AppearanceMenuItems } from "./appearance-menu.js";
import { SignInDialog } from "./sign-in-dialog.js";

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
  const displayName = name || email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Account menu"
          className="group size-8 rounded-full p-0 focus-visible:ring-0 focus-visible:ring-offset-0"
          size="sm"
          variant="ghost"
        >
          <Avatar className="size-8">
            {image ? <AvatarImage alt="" src={image} /> : null}
            <AvatarFallback className="bg-primary/15 text-primary group-hover:bg-primary/25 group-focus-visible:bg-primary/25 group-data-[state=open]:bg-primary/25 text-xs font-medium">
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
        <AppearanceMenuItems />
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
        <AppearanceMenu />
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
