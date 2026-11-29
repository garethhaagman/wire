import { EmptyState } from "@wire/ui";
import { Link } from "react-router-dom";
import { CenteredCardLayout } from "@/components/layouts/centered-card-layout.js";
import { WorkspaceMark } from "@/components/shell/workspace-mark.js";
import { useWorkspaces } from "@/features/workspaces/hooks.js";
import { useIcon } from "@/lib/ui-config/icon-pack.js";

function WorkspaceList({
  workspaces,
}: {
  workspaces: { id: string; name: string }[];
}): React.JSX.Element {
  const Icon = useIcon();

  return (
    <ul className="border-border divide-border divide-y overflow-hidden rounded-md border">
      {workspaces.map((ws) => (
        <li key={ws.id}>
          <Link
            className="hover:bg-accent focus-visible:bg-accent focus-visible:ring-ring flex items-center gap-3 px-4 py-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
            to={`/workspaces/${ws.id}`}
          >
            <WorkspaceMark name={ws.name} size="lg" />
            <span className="text-foreground min-w-0 flex-1 truncate text-sm font-medium">
              {ws.name}
            </span>
            <Icon
              className="text-muted-foreground h-4 w-4 shrink-0"
              name="chevron-right"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function WorkspacesRoute(): React.JSX.Element {
  const { data, isLoading, isError, error } = useWorkspaces({ per_page: 100 });
  const workspaces = data?.items;

  let content: React.JSX.Element;
  if (isLoading) {
    content = (
      <div
        aria-busy="true"
        aria-live="polite"
        className="border-border overflow-hidden rounded-md border"
      >
        {[0, 1, 2].map((i) => (
          <div
            className="border-border flex items-center gap-3 border-b px-4 py-3.5 last:border-b-0"
            key={i}
          >
            <div className="bg-muted h-9 w-9 shrink-0 rounded-md" />
            <div className="bg-muted h-3.5 w-32 rounded-sm" />
          </div>
        ))}
      </div>
    );
  } else if (isError) {
    content = (
      <p
        className="border-destructive/20 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
        role="alert"
      >
        {error.message}
      </p>
    );
  } else if (workspaces?.length) {
    content = <WorkspaceList workspaces={workspaces} />;
  } else {
    content = (
      <EmptyState
        className="py-6"
        description="Ask an admin to invite you, or create one when that ships."
        title="No workspaces yet"
      />
    );
  }

  return (
    <CenteredCardLayout
      description="Pick a workspace to open."
      title="Workspaces"
    >
      {content}
    </CenteredCardLayout>
  );
}
