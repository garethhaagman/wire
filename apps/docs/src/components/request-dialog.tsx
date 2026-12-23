import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  useIcon,
} from "@wire/ui";
import type { FormEvent } from "react";
import type { ApiResult } from "@/lib/api-request.js";
import { fillPath } from "@/lib/api-request.js";
import { useSession } from "@/lib/auth-client.js";
import type { ApiOperation, ApiSpec } from "@/lib/openapi.js";
import { useRequestForm } from "@/lib/use-request-form.js";
import { CodeBlock } from "./code-block.js";
import { MethodBadge } from "./method-badge.js";
import { PageLoading } from "./page-states.js";
import { RequestFieldControl } from "./request-field-control.js";
import { SignInDialog } from "./sign-in-dialog.js";

const ResultView = ({ result }: { result: ApiResult }): React.JSX.Element => (
  <CodeBlock
    code={result.body || "(empty body)"}
    hasLineNumbers={result.isJson}
    language={result.isJson ? "json" : "text"}
    title={
      <>
        <Badge
          className="rounded-md"
          variant={result.isOk ? "secondary" : "destructive"}
        >
          {result.status}
        </Badge>
        <span className="text-muted-foreground">{result.durationMs} ms</span>
      </>
    }
  />
);

const RequestForm = ({
  apiUrl,
  operation,
  spec,
}: {
  apiUrl: string;
  operation: ApiOperation;
  spec: ApiSpec;
}): React.JSX.Element => {
  const form = useRequestForm(spec, operation, apiUrl);
  if (form.isLoading) {
    return <PageLoading />;
  }
  const { fields, options, problem, result, setValue, values } = form;
  const pathValues = Object.fromEntries(
    fields.flatMap(({ key, location, name }) =>
      location === "path" ? [[name, values[key] ?? ""]] : []
    )
  );
  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    form.submit();
  };

  return (
    <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-2 lg:overflow-hidden">
      <form
        className="flex min-w-0 flex-col gap-4 p-6 lg:overflow-y-auto"
        onSubmit={handleSubmit}
      >
        <p className="flex items-center gap-2">
          <MethodBadge method={operation.method} />
          <code className="min-w-0 font-mono text-xs break-all">
            {fillPath(operation.path, pathValues)}
          </code>
        </p>
        {fields.map((field) => (
          <RequestFieldControl
            field={field}
            key={field.key}
            onChange={(value) => setValue(field, value)}
            options={options[field.key] ?? []}
            value={values[field.key] ?? ""}
          />
        ))}
        {problem ? (
          <p className="text-destructive text-sm" role="alert">
            {problem}
          </p>
        ) : null}
        <Button
          className="self-start"
          disabled={form.isSending || form.isRefreshing}
          type="submit"
          variant={operation.method === "delete" ? "destructive" : "default"}
        >
          {form.isSending
            ? "Sending"
            : `Send ${operation.method.toUpperCase()}`}
        </Button>
      </form>
      <section
        aria-label="Response"
        aria-live="polite"
        className="border-border bg-background flex min-w-0 flex-col gap-3 border-t p-6 lg:overflow-y-auto lg:border-t-0 lg:border-l"
      >
        <h3 className="text-sm font-medium">Response</h3>
        {form.hasNoResponse ? (
          <p className="text-destructive text-sm">
            No response from {apiUrl}. Check that the API is running and that
            its DOCS_ORIGIN setting is this site’s address.
          </p>
        ) : null}
        {result ? <ResultView result={result} /> : null}
        {result || form.hasNoResponse ? null : (
          <p className="text-muted-foreground text-sm">
            Send the request to see the response here.
          </p>
        )}
      </section>
    </div>
  );
};

/** Opens a form that sends this operation to the API as the signed-in user. */
export const RequestDialog = ({
  apiUrl,
  operation,
  spec,
}: {
  apiUrl: string;
  operation: ApiOperation;
  spec: ApiSpec;
}): React.JSX.Element => {
  const Icon = useIcon();
  const { data: session, isPending } = useSession();

  if (operation.requiresAuth && !session) {
    return (
      <SignInDialog>
        <Button disabled={isPending} size="sm" variant="outline">
          Sign in to try it
        </Button>
      </SignInDialog>
    );
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm">
          <Icon name="send" />
          Try it
        </Button>
      </DialogTrigger>
      <DialogContent className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0">
        <DialogHeader className="border-border border-b px-6 py-4 pr-14">
          <DialogTitle>{operation.title}</DialogTitle>
          <DialogDescription>
            Runs on {apiUrl} with your account and its real data.
          </DialogDescription>
        </DialogHeader>
        <RequestForm apiUrl={apiUrl} operation={operation} spec={spec} />
      </DialogContent>
    </Dialog>
  );
};
