import { Navigate } from "react-router-dom";
import { useSession } from "@/lib/auth-client.js";

export default function HomeRoute(): React.JSX.Element {
  const { data: session, isPending } = useSession();

  if (isPending) {
    // Blank single frame while the redirect target resolves - no page content
    // to lay out yet, so neither standard layout applies.
    // eslint-disable-next-line wire-ui/require-standard-layout
    return <div className="bg-background min-h-dvh" />;
  }
  return <Navigate replace to={session?.user ? "/workspaces" : "/login"} />;
}
