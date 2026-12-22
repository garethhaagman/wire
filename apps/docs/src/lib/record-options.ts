import { fillPath } from "./api-request.js";
import type { ApiOperation, ApiSpec } from "./openapi.js";
import type { RequestField, RequestValues } from "./request-fields.js";
import { requestFields } from "./request-fields.js";

/** A request field, plus where its choices come from when it holds a record's id. */
export interface FormField extends RequestField {
  /** The list endpoint's path. Its `{placeholders}` are other fields of the form. */
  listPath?: string;
}

export interface RecordOption {
  label: string;
  value: string;
}

/** Keyed by a field's `key`. */
export type RecordOptions = Record<string, RecordOption[]>;

/** A field that only narrows the choices of another and is not sent. */
export const SCOPE_LOCATION = "scope";

/** The endpoint that lists each kind of record, by what its id is called: `channelId`, `/channels/{id}`. */
export const LIST_OPERATIONS: Record<string, string> = {
  agent: "list_agents",
  channel: "list_channels",
  file: "list_channel_files",
  member: "list_members",
  message: "get_channel_history",
  org: "list_organizations",
  threadRoot: "get_channel_history",
  workspace: "list_workspaces",
};

const ID_SUFFIX = /Id$/u;
const LAST_SEGMENT = /(?<record>[^/]+)s$/u;
const PLACEHOLDER = /\{(?<name>\w+)\}/gu;
const SNAKE_CASE_BREAK = /_(?<letter>\w)/gu;

/** Query parameters are `channel_id` where paths and bodies say `channelId`. */
const camelCase = (name: string): string =>
  name.replace(SNAKE_CASE_BREAK, (_, letter: string) => letter.toUpperCase());

const placeholdersOf = (path: string): string[] =>
  [...path.matchAll(PLACEHOLDER)].map(({ groups }) => groups?.name ?? "");

const listPathFor = (
  { groups }: ApiSpec,
  { path }: ApiOperation,
  { location, name }: Pick<RequestField, "location" | "name">
): string | undefined => {
  const operations = groups.flatMap((group) => group.operations);
  const parentPath =
    location === "path" ? path.slice(0, path.indexOf(`/{${name}}`)) : "";
  const parent = operations.find(
    (operation) => operation.method === "get" && operation.path === parentPath
  );
  if (parent) {
    return parent.path;
  }
  const record =
    name === "id"
      ? LAST_SEGMENT.exec(parentPath)?.groups?.record
      : camelCase(name).replace(ID_SUFFIX, "");
  const listId = record ? LIST_OPERATIONS[record] : undefined;
  return operations.find(({ id }) => id === listId)?.path;
};

/**
 * The fields of an operation's form. `/v1/channels/{channelId}` doesn't say
 * which workspace, but listing channels needs one, so a scope field asks first.
 */
export const formFields = (
  spec: ApiSpec,
  operation: ApiOperation
): FormField[] => {
  const fields = requestFields(operation, spec.schemas);
  const names = new Set(fields.map(({ name }) => camelCase(name)));
  const scopeFields: FormField[] = [];

  const withListPath = (field: RequestField): FormField => {
    const listPath = listPathFor(spec, operation, field);
    if (!listPath) {
      return field;
    }
    for (const name of placeholdersOf(listPath)) {
      if (!names.has(name)) {
        names.add(name);
        scopeFields.push(
          withListPath({
            choices: [],
            example: "",
            isRequired: false,
            key: `${SCOPE_LOCATION}:${name}`,
            kind: "text",
            location: SCOPE_LOCATION,
            name,
            prefill: "",
            schema: { type: "string" },
          })
        );
      }
    }
    return { ...field, listPath };
  };

  const ownFields = fields.map(withListPath);
  return [...scopeFields, ...ownFields];
};

/** Ids chosen for one record mean nothing under another, so changing a field clears what depends on it. */
export const clearDependents = (
  fields: FormField[],
  changed: FormField,
  edits: RequestValues
): RequestValues => {
  const cleared = new Set([camelCase(changed.name)]);
  const kept = { ...edits };
  for (const { key, listPath = "", name } of fields) {
    if (placeholdersOf(listPath).some((parent) => cleared.has(parent))) {
      cleared.add(camelCase(name));
      delete kept[key];
    }
  }
  return kept;
};

const LABEL_FIELDS = ["name", "displayName", "handle", "body", "url"];
const MAX_LABEL_LENGTH = 60;

export const toRecordOption = (
  record: Record<string, unknown>
): RecordOption => {
  const value = String(record.id);
  const label = LABEL_FIELDS.map((field) => record[field]).find(
    (text): text is string => typeof text === "string" && text !== ""
  );
  return { label: label?.slice(0, MAX_LABEL_LENGTH) ?? value, value };
};

/** The record a DELETE removes. It is left for the reader to choose. */
const isDeleteTarget = (
  { method, path }: ApiOperation,
  { location, name }: FormField
): boolean =>
  method === "delete" &&
  location === "path" &&
  placeholdersOf(path).at(-1) === name;

/**
 * Loads the choices for every field that holds an id, in order, because the
 * channels to offer depend on the workspace. Returns the choices and the values
 * they lead to: what the reader picked, or the first record.
 */
export const resolveRecords = async (
  operation: ApiOperation,
  fields: FormField[],
  edits: RequestValues,
  fetchList: (path: string) => Promise<RecordOption[]>
): Promise<{ options: RecordOptions; values: RequestValues }> => {
  const options: RecordOptions = {};
  const values: RequestValues = {};
  const byName: Record<string, string> = {};
  for (const field of fields) {
    if (!field.listPath) {
      continue;
    }
    const path = fillPath(field.listPath, byName);
    // Each list needs the value chosen from the one before it.
    // biome-ignore lint/performance/noAwaitInLoops: the requests depend on each other
    const records = path.includes("{") ? [] : await fetchList(path);
    const isPicked =
      (field.isRequired || field.location === SCOPE_LOCATION) &&
      !isDeleteTarget(operation, field);
    const value = edits[field.key] ?? (isPicked ? records[0]?.value : "") ?? "";
    options[field.key] = records;
    values[field.key] = value;
    byName[camelCase(field.name)] = value;
  }
  return { options, values };
};
