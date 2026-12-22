import { Badge, useIcon } from "@wire/ui";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { CodeBlock } from "@/components/code-block.js";
import { CopyButton } from "@/components/copy-button.js";
import { MethodBadge } from "@/components/method-badge.js";
import { PageFooter, PageTopBar } from "@/components/page-chrome.js";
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
  <aside
    aria-label="Examples"
    className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-32 xl:max-h-[calc(100dvh-10rem)] xl:self-start xl:overflow-y-auto"
  >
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
              <Badge variant="secondary">{response.status}</Badge>
              Response
            </>
          }
        />
      )
    )}
  </aside>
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
          <Badge className="w-10" variant="destructive">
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
          badge={<Badge variant="secondary">{response.status}</Badge>}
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

const OperationHeader = ({
  operation,
  spec,
}: {
  operation: ApiOperation;
  spec: ApiSpec;
}): React.JSX.Element => {
  const Icon = useIcon();
  const { method, path, requiresAuth, responses, summary, title } = operation;
  // Streams and file downloads have no JSON response to show in the form.
  const isSendable = responses.some((response) => response.schema);
  return (
    <header className="mb-10">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {summary && !repeatsTitle(summary, title) ? (
        <p className="text-muted-foreground mt-3 text-[0.9375rem]">{summary}</p>
      ) : null}
      <div className="border-border bg-card mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border p-2 pl-3">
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
      <p className="text-muted-foreground mt-2 flex items-center gap-1.5 text-xs [&_svg]:size-3">
        {requiresAuth ? <Icon name="lock" /> : null}
        {requiresAuth ? "Requires sign-in" : "No sign-in needed"}
      </p>
    </header>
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
    <article key={operation.id}>
      <PageTopBar
        markdown={operationMarkdown(operation, spec)}
        markdownUrl={operationMarkdownUrl(operation.id)}
        trail={[
          { label: "API reference", path: "/api" },
          { label: operation.tag },
        ]}
      />
      <OperationHeader operation={operation} spec={spec} />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <OperationReference operation={operation} spec={spec} />
        <OperationExamples operation={operation} spec={spec} />
      </div>
      <PageFooter
        {...adjacentPages(operationPath(operation.id), apiPages(spec))}
      />
    </article>
  );
};
