import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import type { ApiResult } from "./api-request.js";
import { buildRequest, isValidJson, sendRequest } from "./api-request.js";
import type { ApiOperation, ApiSpec } from "./openapi.js";
import { queryKeys } from "./query-keys.js";
import type {
  FormField,
  RecordOption,
  RecordOptions,
} from "./record-options.js";
import {
  clearDependents,
  formFields,
  resolveRecords,
  toRecordOption,
} from "./record-options.js";
import type { RequestValues } from "./request-fields.js";

const LIST_STALE_MS = 30_000;

/** Empty when the account can't read the list, and the field is then typed in. */
const fetchRecords = async (url: string): Promise<RecordOption[]> => {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    return [];
  }
  const { data } = (await response.json()) as {
    data: Record<string, unknown>[];
  };
  return data.map(toRecordOption);
};

/** Says what stops the request from being sent, if anything does. */
const problemWith = (
  fields: FormField[],
  values: RequestValues
): string | undefined => {
  for (const { isRequired, key, kind, name } of fields) {
    const value = values[key] ?? "";
    if (isRequired && value === "") {
      return `${name} is required.`;
    }
    if (kind === "json" && value !== "" && !isValidJson(value)) {
      return `${name} is not valid JSON.`;
    }
  }
};

export interface RequestForm {
  fields: FormField[];
  hasNoResponse: boolean;
  isLoading: boolean;
  /** The choices are being replaced, so the values on screen may not belong together. */
  isRefreshing: boolean;
  isSending: boolean;
  options: RecordOptions;
  problem: string | undefined;
  result: ApiResult | undefined;
  setValue: (field: FormField, value: string) => void;
  submit: () => void;
  values: RequestValues;
}

/** The state of one endpoint's form, filled in from the spec and the reader's own records. */
export const useRequestForm = (
  spec: ApiSpec,
  operation: ApiOperation,
  apiUrl: string
): RequestForm => {
  const queryClient = useQueryClient();
  const [fields] = useState(() => formFields(spec, operation));
  const [edits, setEdits] = useState<RequestValues>({});
  const [problem, setProblem] = useState<string>();

  const recordEdits = Object.fromEntries(
    fields.flatMap(({ key, listPath }) => {
      const value = edits[key];
      return listPath && value !== undefined ? [[key, value]] : [];
    })
  );
  const {
    data: records,
    isLoading,
    isPlaceholderData,
  } = useQuery({
    placeholderData: keepPreviousData,
    staleTime: LIST_STALE_MS,
    queryFn: () =>
      resolveRecords(operation, fields, recordEdits, (path) => {
        const url = `${apiUrl}${path}?per_page=100`;
        return queryClient.fetchQuery({
          queryFn: () => fetchRecords(url),
          queryKey: queryKeys.records.list(url),
          staleTime: LIST_STALE_MS,
        });
      }),
    queryKey: queryKeys.records.resolved(
      apiUrl,
      operation,
      fields,
      recordEdits
    ),
  });

  const values = {
    ...Object.fromEntries(fields.map(({ key, prefill }) => [key, prefill])),
    ...records?.values,
    ...edits,
  };

  const mutation = useMutation({
    mutationFn: () =>
      sendRequest(buildRequest(operation, fields, values), apiUrl),
    onSuccess: async () => {
      if (operation.method !== "get") {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.records.all(),
        });
      }
    },
  });

  return {
    fields,
    hasNoResponse: mutation.isError,
    isLoading,
    isRefreshing: isPlaceholderData,
    isSending: mutation.isPending,
    options: records?.options ?? {},
    problem,
    result: mutation.data,
    setValue: (field, value) => {
      setProblem(undefined);
      setEdits((current) => ({
        ...clearDependents(fields, field, current),
        [field.key]: value,
      }));
    },
    submit: () => {
      const found = problemWith(fields, values);
      setProblem(found);
      if (found) {
        mutation.reset();
        return;
      }
      mutation.mutate();
    },
    values,
  };
};
