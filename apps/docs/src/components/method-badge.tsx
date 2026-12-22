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

export const MethodBadge = ({
  method,
}: {
  method: HttpMethod;
}): React.JSX.Element => (
  <Badge
    className="shrink-0 font-mono uppercase"
    variant={VARIANT_BY_METHOD[method]}
  >
    {method}
  </Badge>
);
