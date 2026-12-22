import { Badge, Card } from "@wire/ui";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { MethodBadge } from "@/components/method-badge.js";
import {
  PageError,
  PageLoading,
  PageNotFound,
} from "@/components/page-states.js";
import { SchemaField, SchemaView } from "@/components/schema-view.js";
import { useApiSpec } from "@/lib/content-queries.js";
import type { ApiOperation, SchemaObject } from "@/lib/openapi.js";
import { findOperation } from "@/lib/openapi.js";
import { usePage } from "@/lib/use-page.js";

const PARAMETER_GROUPS = [
  { location: "path", title: "Path parameters" },
  { location: "query", title: "Query parameters" },
  { location: "header", title: "Headers" },
] as const;

const OperationSection = ({
  badge,
  children,
  title,
}: {
  badge?: ReactNode;
  children: ReactNode;
  title: string;
}): React.JSX.Element => (
  <section>
    <div className="flex items-center gap-2">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {badge}
    </div>
    <Card className="mt-3 px-4 py-3">{children}</Card>
  </section>
);

const OperationDetail = ({
  operation,
  schemas,
}: {
  operation: ApiOperation;
  schemas: Record<string, SchemaObject>;
}): React.JSX.Element => {
  const { method, parameters, path, requestBody, responses } = operation;
  return (
    <article className="flex flex-col gap-8">
      <header>
        <p className="text-muted-foreground text-xs">{operation.tag}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {operation.title}
        </h1>
        {operation.summary ? (
          <p className="text-muted-foreground mt-2 text-sm">
            {operation.summary}
          </p>
        ) : null}
        <Card className="mt-4 flex items-center gap-3 px-4 py-3">
          <MethodBadge method={method} />
          <code className="min-w-0 font-mono text-sm break-all">{path}</code>
        </Card>
        <Badge className="mt-3" variant="outline">
          {operation.requiresAuth ? "Requires sign-in" : "Public"}
        </Badge>
      </header>

      {PARAMETER_GROUPS.map(({ location, title }) => {
        const matching = parameters.filter(
          (parameter) => parameter.in === location
        );
        return matching.length > 0 ? (
          <OperationSection key={location} title={title}>
            <ul>
              {matching.map((parameter) => (
                <SchemaField
                  description={parameter.description}
                  isRequired={parameter.required ?? false}
                  key={parameter.name}
                  name={parameter.name}
                  schema={parameter.schema ?? {}}
                  schemas={schemas}
                />
              ))}
            </ul>
          </OperationSection>
        ) : null;
      })}

      {requestBody ? (
        <OperationSection
          badge={
            requestBody.required ? (
              <Badge variant="outline">Required</Badge>
            ) : null
          }
          title="Request body"
        >
          <SchemaView schema={requestBody.schema} schemas={schemas} />
        </OperationSection>
      ) : null}

      {responses.map((response) => (
        <OperationSection
          badge={<Badge variant="secondary">{response.status}</Badge>}
          key={response.status}
          title="Response"
        >
          {response.schema ? (
            <SchemaView schema={response.schema} schemas={schemas} />
          ) : (
            <p className="text-muted-foreground text-sm">
              No schema documented for this response.
            </p>
          )}
        </OperationSection>
      ))}
    </article>
  );
};

export const ApiOperationPage = (): React.JSX.Element => {
  const { operationId } = useParams();
  const { data: spec, isError, refetch } = useApiSpec();
  const operation = spec ? findOperation(spec, operationId) : undefined;
  usePage(operation?.title ?? "API reference", spec !== undefined);

  if (isError) {
    return <PageError onRetry={refetch} />;
  }
  if (!spec) {
    return <PageLoading />;
  }
  if (!operation) {
    return <PageNotFound homeLabel="Go to the API overview" homePath="/api" />;
  }
  return (
    <OperationDetail
      key={operation.id}
      operation={operation}
      schemas={spec.schemas}
    />
  );
};
