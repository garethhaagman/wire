import { Button, EmptyState } from "@wire/ui";
import { Link } from "react-router-dom";

export const PageLoading = (): React.JSX.Element => (
  <p className="text-muted-foreground text-sm" role="status">
    Loading…
  </p>
);

export const PageError = ({
  onRetry,
}: {
  onRetry: () => void;
}): React.JSX.Element => (
  <EmptyState
    action={
      <Button onClick={onRetry} variant="outline">
        Try again
      </Button>
    }
    description="Check that the docs server is running, then try again."
    figure="patch"
    title="This page did not load"
  />
);

export const PageNotFound = ({
  homeLabel,
  homePath,
}: {
  homeLabel: string;
  homePath: string;
}): React.JSX.Element => (
  <EmptyState
    action={
      <Button asChild variant="outline">
        <Link to={homePath}>{homeLabel}</Link>
      </Button>
    }
    description="It may have moved. Search the sidebar to find it."
    figure="query"
    title="No page at this address"
  />
);
