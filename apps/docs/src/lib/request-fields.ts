import type {
  ApiOperation,
  ApiSpec,
  ParameterObject,
  SchemaObject,
} from "./openapi.js";
import { resolveSchema } from "./openapi.js";

/** How a value is entered: from a list, several from a list, or typed. */
type FieldKind = "choice" | "choices" | "json" | "number" | "text";

/** One value of a request. Values are text until the request is built. */
export interface RequestField {
  /** The values the spec allows, for `choice` and `choices`. */
  choices: string[];
  /** Empty when the spec has none. */
  example: string;
  isRequired: boolean;
  /** A path and a query parameter can share a name, so the location is part of the key. */
  key: string;
  kind: FieldKind;
  /** `path`, `query`, `header` or `body`. */
  location: string;
  name: string;
  /** What the form starts with. */
  prefill: string;
  schema: SchemaObject;
}

/** Keyed by a field's `key`. */
export type RequestValues = Record<string, string>;

/** Ids in the spec's examples look real but point at nothing. */
const EXAMPLE_ID = /[a-z]+_[0-9a-z]{20,}/u;

const toText = (value: unknown): string => {
  if (value === undefined || value === null) {
    return "";
  }
  return typeof value === "object"
    ? JSON.stringify(value, null, 2)
    : String(value);
};

const choicesOf = ({ enum: values, items, type }: SchemaObject): string[] =>
  type === "boolean"
    ? ["true", "false"]
    : (values ?? items?.enum ?? []).map(String);

const kindOf = (schema: SchemaObject, location: string): FieldKind => {
  if (schema.enum || schema.type === "boolean") {
    return "choice";
  }
  if (schema.type === "number" || schema.type === "integer") {
    return "number";
  }
  if (schema.type === "string" || location !== "body") {
    return "text";
  }
  return schema.items?.enum ? "choices" : "json";
};

/**
 * Required fields and defaults are filled in. So is optional text in a body,
 * which is what a create or an update is about. Other optional fields start
 * empty: a filter or a revision number copied from an example would make a real
 * request return nothing or fail.
 */
const prefillFor = (
  field: Omit<RequestField, "prefill">,
  { default: defaultValue }: SchemaObject
): string => {
  if (EXAMPLE_ID.test(field.example)) {
    return "";
  }
  const isBodyText = field.location === "body" && field.kind === "text";
  return field.isRequired || isBodyText ? field.example : toText(defaultValue);
};

const toField = (
  name: string,
  location: string,
  isRequired: boolean,
  schema: SchemaObject,
  example: unknown
): RequestField => {
  const field = {
    choices: choicesOf(schema),
    example: toText(example),
    isRequired,
    key: `${location}:${name}`,
    kind: kindOf(schema, location),
    location,
    name,
    schema,
  };
  return { ...field, prefill: prefillFor(field, schema) };
};

const parameterField = ({
  in: location,
  name,
  required = false,
  schema = {},
}: ParameterObject): RequestField =>
  toField(
    name,
    location,
    required,
    schema,
    schema.example ?? schema.default ?? schema.enum?.[0]
  );

/** Every value an operation takes: its parameters, then the fields of its body. */
export const requestFields = (
  { parameters, requestBody }: ApiOperation,
  schemas: ApiSpec["schemas"]
): RequestField[] => {
  const fields = parameters.map(parameterField);
  if (!requestBody) {
    return fields;
  }
  const { properties = {}, required = [] } = resolveSchema(
    requestBody.schema,
    schemas
  );
  const examples = (requestBody.example ?? {}) as Record<string, unknown>;
  for (const [name, property] of Object.entries(properties)) {
    fields.push(
      toField(
        name,
        "body",
        required.includes(name),
        resolveSchema(property, schemas),
        examples[name]
      )
    );
  }
  return fields;
};
