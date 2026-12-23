import { Badge, cn } from "@wire/ui";
import type { HttpMethod } from "@/lib/openapi.js";

/** Reads like a status: reads are green, creates blue, edits amber, deletes red. */
const TINT_BY_METHOD: Record<HttpMethod, string> = {
  delete: "bg-destructive/15 text-destructive",
  get: "bg-success/15 text-success",
  patch: "bg-warning/15 text-warning",
  post: "bg-info/15 text-info",
  put: "bg-warning/15 text-warning",
};

/** Every method gets the width of the longest one, so lists of them line up. */
export const MethodBadge = ({
  method,
}: {
  method: HttpMethod;
}): React.JSX.Element => (
  <Badge
    className={cn(
      "w-14 shrink-0 rounded-md border-transparent px-0 font-mono text-[0.6875rem] uppercase",
      TINT_BY_METHOD[method]
    )}
    variant="outline"
  >
    {method}
  </Badge>
);
