import { Badge } from "@wire/ui";
import { Link } from "react-router-dom";
import { Markdown } from "@/components/markdown.js";
import { MethodBadge } from "@/components/method-badge.js";
import { PageLayout } from "@/components/page-layout.js";
import { PageError, PageLoading } from "@/components/page-states.js";
import { API_MARKDOWN_URL, apiOverviewMarkdown } from "@/lib/api-markdown.js";
import { useApiSpec } from "@/lib/content-queries.js";
import { adjacentPages } from "@/lib/nav.js";
import { apiPages, operationPath } from "@/lib/openapi.js";
import { usePage } from "@/lib/use-page.js";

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
    <PageLayout
      {...adjacentPages("/api", apiPages(spec))}
      badge={
        <Badge className="rounded-md" variant="outline">
          v{spec.version}
        </Badge>
      }
      markdown={apiOverviewMarkdown(spec)}
      markdownUrl={API_MARKDOWN_URL}
      title={spec.title}
      trail={[{ label: "API reference" }]}
    >
      <Markdown pagePath="/api" source={spec.description} />
      <section className="mt-12">
        <h2
          className="scroll-mt-28 text-xl font-semibold tracking-tight"
          id="endpoints"
        >
          Endpoints
        </h2>
        {spec.groups.map(({ operations, tag }) => (
          <section className="border-border border-b py-6" key={tag}>
            <h3 className="text-base font-semibold">{tag}</h3>
            <ul className="mt-2 -ml-2">
              {operations.map(({ id, method, path, title }) => (
                <li key={id}>
                  <Link
                    className="hover:bg-accent focus-visible:ring-ring flex items-center gap-3 rounded-md px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
                    to={operationPath(id)}
                  >
                    <MethodBadge method={method} />
                    <span className="min-w-0 flex-1">{title}</span>
                    <span className="text-muted-foreground hidden min-w-0 truncate font-mono text-xs md:block">
                      {path}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </PageLayout>
  );
};
