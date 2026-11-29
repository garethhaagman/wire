import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@wire/ui";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/auth/brand-mark.js";

/**
 * One of the two standard page layouts every non-workspace-scoped route must
 * compose (see the design-system skill): a single centered card over the
 * page background, for routes with no workspace/org context yet (the
 * workspace picker, a standalone confirmation screen, an error page). The
 * other standard layout is the workspace shell (AppShell/WorkspaceLayout) -
 * every route must render through one of the two rather than hand-rolling
 * its own top-level `min-h-dvh flex items-center justify-center` scaffold.
 */
export function CenteredCardLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <main className="bg-background flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-md flex-col items-center gap-8">
        <BrandMark />
        <Card className="w-full">
          <CardHeader>
            <CardTitle>{title}</CardTitle>
            {description ? (
              <CardDescription>{description}</CardDescription>
            ) : null}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </main>
  );
}
