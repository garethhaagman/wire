import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  useIcon,
} from "@wire/ui";
import { useState } from "react";
import type { SchemaObject } from "@/lib/openapi.js";
import {
  describeType,
  nestedObjectSchemas,
  resolveSchema,
} from "@/lib/openapi.js";

type Schemas = Record<string, SchemaObject>;

const constraintsOf = (schema: SchemaObject): string[] => {
  const constraints: string[] = [];
  if (schema.minimum !== undefined) {
    constraints.push(`Min: ${schema.minimum}`);
  }
  if (schema.maximum !== undefined) {
    constraints.push(`Max: ${schema.maximum}`);
  }
  if (schema.default !== undefined) {
    constraints.push(`Default: ${JSON.stringify(schema.default)}`);
  }
  return constraints;
};

const NestedFields = ({
  isInitiallyOpen,
  label,
  schema,
  schemas,
}: {
  isInitiallyOpen: boolean;
  label: string;
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => {
  const Icon = useIcon();
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  return (
    <Collapsible className="mt-3" onOpenChange={setIsOpen} open={isOpen}>
      <CollapsibleTrigger asChild>
        <Button className="h-7 px-2 text-xs" size="sm" variant="outline">
          <Icon name={isOpen ? "x" : "plus"} />
          {isOpen ? "Hide" : "Show"} {label}
        </Button>
      </CollapsibleTrigger>
      {/* Unmounted while closed, which is what stops a self-referencing schema from recursing. */}
      <CollapsibleContent className="border-border mt-2 border-l pl-4">
        <SchemaFields schema={schema} schemas={schemas} />
      </CollapsibleContent>
    </Collapsible>
  );
};

/** "2 properties", with the type's name when a value can be one of several. */
const propertiesLabel = (
  { name, schema }: { name: string; schema: SchemaObject },
  hasAlternatives: boolean
): string => {
  const count = Object.keys(schema.properties ?? {}).length;
  const label = count === 1 ? "1 property" : `${count} properties`;
  return hasAlternatives ? `${label} of ${name}` : label;
};

/** One documented value: a request parameter or an object property. */
export const SchemaField = ({
  description,
  isInitiallyOpen = false,
  isRequired,
  name,
  schema,
  schemas,
}: {
  description?: string | undefined;
  isInitiallyOpen?: boolean;
  isRequired: boolean;
  name: string;
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => {
  const constraints = constraintsOf(schema);
  const nestedSchemas = nestedObjectSchemas(schema, schemas);
  return (
    <li className="border-border border-b py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <code className="font-mono text-sm font-medium">{name}</code>
        <code className="text-muted-foreground min-w-0 font-mono text-xs break-words">
          {describeType(schema)}
        </code>
        <span
          className={
            isRequired ? "text-xs font-medium" : "text-muted-foreground text-xs"
          }
        >
          {isRequired ? "Required" : "Optional"}
        </span>
      </div>
      {description ? (
        <p className="text-muted-foreground mt-1.5 text-sm leading-6">
          {description}
        </p>
      ) : null}
      {constraints.length > 0 ? (
        <p className="text-muted-foreground mt-1 font-mono text-xs break-all">
          {constraints.join(" · ")}
        </p>
      ) : null}
      {nestedSchemas.map((nested) => (
        <NestedFields
          isInitiallyOpen={isInitiallyOpen}
          key={nested.name}
          label={propertiesLabel(nested, nestedSchemas.length > 1)}
          schema={nested.schema}
          schemas={schemas}
        />
      ))}
    </li>
  );
};

const SchemaFields = ({
  openField,
  schema,
  schemas,
}: {
  openField?: string | undefined;
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => {
  const { properties = {}, required = [] } = resolveSchema(schema, schemas);
  return (
    <ul>
      {Object.entries(properties).map(([name, property]) => (
        <SchemaField
          description={property.description}
          isInitiallyOpen={name === openField}
          isRequired={required.includes(name)}
          key={name}
          name={name}
          schema={property}
          schemas={schemas}
        />
      ))}
    </ul>
  );
};

/**
 * A request or response body: its type, then the fields of every object in it.
 * `openField` names a top-level field whose own fields start expanded.
 */
export const SchemaView = ({
  openField,
  schema,
  schemas,
}: {
  openField?: string;
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => (
  <>
    <code className="text-muted-foreground font-mono text-xs break-words">
      {describeType(schema)}
    </code>
    {nestedObjectSchemas(schema, schemas).map((nested) => (
      <SchemaFields
        key={nested.name}
        openField={openField}
        schema={nested.schema}
        schemas={schemas}
      />
    ))}
  </>
);
