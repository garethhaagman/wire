import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@wire/ui";
import { signOut, useSession } from "@/lib/auth-client.js";
import { queryKeys } from "@/lib/query-keys.js";
import { SignInDialog } from "./sign-in-dialog.js";

export const AccountControls = (): React.JSX.Element | null => {
  const queryClient = useQueryClient();
  const { data: session, isPending } = useSession();

  if (isPending) {
    return null;
  }
  if (!session) {
    return (
      <SignInDialog>
        <Button size="sm" variant="outline">
          Sign in
        </Button>
      </SignInDialog>
    );
  }
  const handleSignOut = async (): Promise<void> => {
    await signOut();
    // The next account must not be offered this one's workspaces and channels.
    queryClient.removeQueries({ queryKey: queryKeys.records.all() });
  };
  return (
    <>
      <span className="text-muted-foreground hidden max-w-56 truncate text-xs md:block">
        {session.user.email}
      </span>
      <Button onClick={() => void handleSignOut()} size="sm" variant="outline">
        Sign out
      </Button>
    </>
  );
};
