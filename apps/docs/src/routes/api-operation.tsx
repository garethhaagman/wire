import { Badge, useIcon } from "@wire/ui";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { CodeBlock } from "@/components/code-block.js";
import { CopyButton } from "@/components/copy-button.js";
import { MethodBadge } from "@/components/method-badge.js";
import { PageLayout } from "@/components/page-layout.js";
import {
  PageError,
  PageLoading,
  PageNotFound,
} from "@/components/page-states.js";
import { RequestDialog } from "@/components/request-dialog.js";
import { SchemaField, SchemaView } from "@/components/schema-view.js";
import { operationMarkdown, operationMarkdownUrl } from "@/lib/api-markdown.js";
import { exampleRequest, toCurl } from "@/lib/api-request.js";
import { API_URL } from "@/lib/auth-client.js";
import { useApiSpec } from "@/lib/content-queries.js";
import { adjacentPages } from "@/lib/nav.js";
import type { ApiError, ApiOperation, ApiSpec } from "@/lib/openapi.js";
import { apiPages, findOperation, operationPath } from "@/lib/openapi.js";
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
  <section className="border-border border-t pt-8">
    <div className="mb-3 flex items-center gap-3">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {badge}
    </div>
    {children}
  </section>
);

/** Used in the cURL example when the site was built without an API address. */
const API_URL_PLACEHOLDER = "$WIRE_API_URL";

const OperationExamples = ({
  operation,
  spec: { schemas, sessionCookie },
}: {
  operation: ApiOperation;
  spec: ApiSpec;
}): React.JSX.Element => (
  <section aria-label="Examples" className="flex min-w-0 flex-col gap-4">
    <CodeBlock
      className="[overflow-wrap:anywhere] whitespace-pre-wrap"
      code={toCurl(
        exampleRequest(operation, schemas),
        API_URL ?? API_URL_PLACEHOLDER,
        operation.requiresAuth ? sessionCookie?.name : undefined
      )}
      language="bash"
      title="Request"
    />
    {operation.responses.map((response) =>
      response.example === undefined ? null : (
        <CodeBlock
          code={JSON.stringify(response.example, null, 2)}
          hasLineNumbers
          key={response.status}
          language="json"
          title={
            <>
              <Badge className="rounded-md" variant="secondary">
                {response.status}
              </Badge>
              Response
            </>
          }
        />
      )
    )}
  </section>
);

const ErrorsSection = ({
  errors,
}: {
  errors: ApiError[];
}): React.JSX.Element => (
  <OperationSection title="Errors">
    <ul className="border-border divide-border divide-y rounded-lg border">
      {errors.map(({ code, description, status }) => (
        <li
          className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 py-3"
          key={status}
        >
          <Badge className="w-10 rounded-md" variant="destructive">
            {status}
          </Badge>
          <code className="font-mono text-sm font-medium break-words">
            {code}
          </code>
          <p className="text-muted-foreground col-start-2 text-sm">
            {description}
          </p>
        </li>
      ))}
    </ul>
  </OperationSection>
);

const OperationReference = ({
  operation,
  spec: { schemas },
}: {
  operation: ApiOperation;
  spec: ApiSpec;
}): React.JSX.Element => {
  const { errors, parameters, requestBody, responses } = operation;
  return (
    <div className="flex min-w-0 flex-col gap-10">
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
        <OperationSection title="Request body">
          <SchemaView schema={requestBody.schema} schemas={schemas} />
        </OperationSection>
      ) : null}

      {responses.map((response) => (
        <OperationSection
          badge={
            <Badge className="rounded-md" variant="secondary">
              {response.status}
            </Badge>
          }
          key={response.status}
          title="Response"
        >
          {response.schema ? (
            <SchemaView
              openField="data"
              schema={response.schema}
              schemas={schemas}
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              {response.description || "This response has no JSON body."}
            </p>
          )}
        </OperationSection>
      ))}

      {errors.length > 0 ? <ErrorsSection errors={errors} /> : null}
    </div>
  );
};

const ARTICLES = /\b(?:an?|the) /giu;

/** "Create a channel" under the title "Create channel" adds nothing. */
const repeatsTitle = (summary: string, title: string): boolean =>
  summary.replace(ARTICLES, "").toLowerCase() === title.toLowerCase();

const EndpointBar = ({
  operation,
  spec,
}: {
  operation: ApiOperation;
  spec: ApiSpec;
}): React.JSX.Element => {
  const Icon = useIcon();
  const { method, path, requiresAuth, responses } = operation;
  // Streams and file downloads have no JSON response to show in the form.
  const isSendable = responses.some((response) => response.schema);
  return (
    <>
      {requiresAuth ? (
        <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium [&_svg]:size-3.5">
          <Icon name="lock" />
          Requires authentication
        </p>
      ) : null}
      <div className="border-border bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border p-2 pl-3">
        <MethodBadge method={method} />
        <code className="min-w-0 flex-1 basis-48 font-mono text-sm break-all">
          <span className="text-muted-foreground">{API_URL}</span>
          {path}
        </code>
        <CopyButton text={`${API_URL ?? ""}${path}`} />
        {API_URL && isSendable ? (
          <RequestDialog apiUrl={API_URL} operation={operation} spec={spec} />
        ) : null}
      </div>
    </>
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
    <PageLayout
      {...adjacentPages(operationPath(operation.id), apiPages(spec))}
      description={
        repeatsTitle(operation.summary, operation.title)
          ? undefined
          : operation.summary
      }
      headerExtra={<EndpointBar operation={operation} spec={spec} />}
      key={operation.id}
      markdown={operationMarkdown(operation, spec)}
      markdownUrl={operationMarkdownUrl(operation.id)}
      side={<OperationExamples operation={operation} spec={spec} />}
      title={operation.title}
      trail={[
        { label: "API reference", path: "/api" },
        { label: operation.tag },
      ]}
    >
      <OperationReference operation={operation} spec={spec} />
    </PageLayout>
  );
};
