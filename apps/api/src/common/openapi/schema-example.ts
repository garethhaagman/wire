import type { OpenAPIObject } from "@nestjs/swagger";

type Schemas = NonNullable<NonNullable<OpenAPIObject["components"]>["schemas"]>;
export type SpecSchema = Schemas[string];
type InlineSchema = Exclude<SpecSchema, { $ref: string }>;

const SCHEMA_REF_PREFIX = "#/components/schemas/";

const PRIMITIVE_EXAMPLES: Record<string, unknown> = {
  boolean: true,
  integer: 1,
  null: null,
  number: 1,
  string: "string",
};

/** What the schema itself says a value looks like, before looking inside it. */
const statedExample = (schema: InlineSchema): unknown =>
  schema.example ?? schema.default ?? schema.enum?.[0];

const objectExample = (
  schema: InlineSchema,
  exampleFor: (child: SpecSchema) => unknown
): unknown => {
  const inherited = (schema.allOf ?? []).map(exampleFor);
  if (inherited.length > 0 && inherited.every((value) => value === undefined)) {
    return schema.nullable ? null : undefined;
  }
  const own = Object.entries(schema.properties ?? {}).flatMap(
    ([name, property]) => {
      const value = exampleFor(property);
      return value === undefined ? [] : [[name, value] as const];
    }
  );
  // A lone parent can be an enum or a primitive rather than an object.
  return inherited.length === 1 && own.length === 0
    ? inherited[0]
    : Object.assign({}, ...inherited, Object.fromEntries(own));
};

/**
 * Builds an example value for a schema from the `example` on each of its
 * fields, so DTO decorators stay the only place examples are written.
 * `openRefs` holds the schemas being expanded, which stops one that contains
 * itself. Returns undefined when there is nothing to show.
 */
export const exampleForSchema = (
  schema: SpecSchema,
  schemas: Schemas,
  openRefs: readonly string[] = []
): unknown => {
  if ("$ref" in schema) {
    const name = schema.$ref.replace(SCHEMA_REF_PREFIX, "");
    const target = schemas[name];
    return target && !openRefs.includes(name)
      ? exampleForSchema(target, schemas, [...openRefs, name])
      : undefined;
  }
  if (schema.example === null) {
    return null;
  }
  const stated = statedExample(schema);
  if (stated !== undefined) {
    return stated;
  }

  const exampleFor = (child: SpecSchema): unknown =>
    exampleForSchema(child, schemas, openRefs);
  const [firstVariant] = schema.oneOf ?? schema.anyOf ?? [];
  if (firstVariant) {
    return exampleFor(firstVariant);
  }
  if (schema.type === "array") {
    const item = schema.items ? exampleFor(schema.items) : undefined;
    return item === undefined ? [] : [item];
  }
  if (schema.allOf || schema.properties || schema.type === "object") {
    return objectExample(schema, exampleFor);
  }
  return PRIMITIVE_EXAMPLES[schema.type ?? ""];
};
