import { Badge, Card } from "@wire/ui";
import { Link } from "react-router-dom";
import { MethodBadge } from "@/components/method-badge.js";
import { PageError, PageLoading } from "@/components/page-states.js";
import { useApiSpec } from "@/lib/content-queries.js";
import { usePage } from "@/lib/use-page.js";

const ENVELOPE_EXAMPLE = `{
  "success": true,
  "data": { "id": "ws_abc123", "name": "Acme" },
  "error": null,
  "meta": { "request_id": "req_...", "api_version": "v1" }
}`;

export const ApiOverviewPage = (): React.JSX.Element => {
  const { data: spec, isError, refetch } = useApiSpec();
  usePage("API reference", spec !== undefined);

  if (isError) {
    return <PageError onRetry={refetch} />;
  }
  if (!spec) {
    return <PageLoading />;
  }

  return (
    <div className="flex flex-col gap-10">
      <header>
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">
            {spec.title}
          </h1>
          <Badge variant="outline">{spec.version}</Badge>
        </div>
        <p className="text-muted-foreground mt-2 text-sm">
          Every endpoint in the Wire HTTP API, with its parameters, request
          body, and responses.
        </p>
      </header>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">Authentication</h2>
        <p className="mt-2 text-sm leading-7">
          Endpoints marked “Requires sign-in” need the{" "}
          <code className="bg-muted rounded-sm px-1 py-0.5 font-mono text-xs">
            better-auth.session_token
          </code>{" "}
          cookie, which is set when a user signs in.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">
          Response format
        </h2>
        <p className="mt-2 text-sm leading-7">
          Every JSON response has the same outer shape. The response schemas in
          this reference describe what is inside <code>data</code>.
        </p>
        <Card className="mt-3 overflow-x-auto p-4">
          <pre className="font-mono text-xs leading-6">{ENVELOPE_EXAMPLE}</pre>
        </Card>
      </section>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">Endpoints</h2>
        <div className="mt-3 flex flex-col gap-4">
          {spec.groups.map((group) => (
            <Card className="p-4" key={group.tag}>
              <h3 className="text-sm font-semibold">{group.tag}</h3>
              <ul className="mt-2">
                {group.operations.map((operation) => (
                  <li key={operation.id}>
                    <Link
                      className="hover:bg-accent focus-visible:ring-ring flex items-center gap-3 rounded-md px-2 py-1.5 focus-visible:ring-2 focus-visible:outline-none"
                      to={`/api/${operation.id}`}
                    >
                      <span className="flex w-16 shrink-0">
                        <MethodBadge method={operation.method} />
                      </span>
                      <span className="min-w-0 font-mono text-xs break-all">
                        {operation.path}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
};
