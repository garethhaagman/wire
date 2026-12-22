import type { BadgeProps } from "@wire/ui";
import { Badge } from "@wire/ui";
import type { HttpMethod } from "@/lib/openapi.js";

const VARIANT_BY_METHOD: Record<
  HttpMethod,
  NonNullable<BadgeProps["variant"]>
> = {
  delete: "destructive",
  get: "secondary",
  patch: "outline",
  post: "default",
  put: "outline",
};

/** Every method gets the width of the longest one, so lists of them line up. */
export const MethodBadge = ({
  method,
}: {
  method: HttpMethod;
}): React.JSX.Element => (
  <Badge
    className="w-14 shrink-0 px-0 font-mono text-[0.6875rem] uppercase"
    variant={VARIANT_BY_METHOD[method]}
  >
    {method}
  </Badge>
);
