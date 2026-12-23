import { Button, cn, EmptyState, useIcon } from "@wire/ui";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/** Most content arrives within this, so a fast load never flashes a spinner. */
const SPINNER_DELAY_MS = 300;

/** A spinning loader that only appears once loading has taken a moment. */
export const LoadingSpinner = ({
  className,
}: {
  className?: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsVisible(true), SPINNER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className={cn("text-muted-foreground flex justify-center", className)}
      role="status"
    >
      {isVisible ? (
        <Icon
          className="size-5 animate-spin motion-reduce:animate-none"
          name="loader"
        />
      ) : null}
      <span className="sr-only">Loading</span>
    </div>
  );
};

export const PageLoading = (): React.JSX.Element => (
  <LoadingSpinner className="items-center py-32" />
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
    description="It may have moved. Press / to search for it."
    figure="query"
    title="No page at this address"
  />
);
