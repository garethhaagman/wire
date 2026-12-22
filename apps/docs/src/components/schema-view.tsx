import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  useIcon,
} from "@wire/ui";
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
  if (schema.example !== undefined) {
    constraints.push(`Example: ${JSON.stringify(schema.example)}`);
  }
  return constraints;
};

const NestedFields = ({
  name,
  schema,
  schemas,
}: {
  name: string;
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => {
  const Icon = useIcon();
  return (
    <Collapsible className="mt-2">
      <CollapsibleTrigger asChild>
        <Button className="group" size="sm" variant="outline">
          <Icon
            className="transition-transform group-data-[state=open]:rotate-90"
            name="chevron-right"
          />
          {name === "object" ? "Fields" : `${name} fields`}
        </Button>
      </CollapsibleTrigger>
      {/* Unmounted while closed, which is what stops a self-referencing schema from recursing. */}
      <CollapsibleContent className="border-border mt-2 border-l pl-4">
        <SchemaFields schema={schema} schemas={schemas} />
      </CollapsibleContent>
    </Collapsible>
  );
};

/** One documented value: a request parameter or an object property. */
export const SchemaField = ({
  description,
  isRequired,
  name,
  schema,
  schemas,
}: {
  description?: string | undefined;
  isRequired: boolean;
  name: string;
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => {
  const constraints = constraintsOf(schema);
  return (
    <li className="border-border border-b py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <code className="font-mono text-sm font-medium">{name}</code>
        <code className="text-muted-foreground min-w-0 font-mono text-xs break-words">
          {describeType(schema)}
        </code>
        {isRequired ? <Badge variant="outline">Required</Badge> : null}
      </div>
      {description ? <p className="mt-1 text-sm">{description}</p> : null}
      {constraints.length > 0 ? (
        <p className="text-muted-foreground mt-1 font-mono text-xs break-all">
          {constraints.join(" · ")}
        </p>
      ) : null}
      {nestedObjectSchemas(schema, schemas).map((nested) => (
        <NestedFields
          key={nested.name}
          name={nested.name}
          schema={nested.schema}
          schemas={schemas}
        />
      ))}
    </li>
  );
};

const SchemaFields = ({
  schema,
  schemas,
}: {
  schema: SchemaObject;
  schemas: Schemas;
}): React.JSX.Element => {
  const { properties = {}, required = [] } = resolveSchema(schema, schemas);
  return (
    <ul>
      {Object.entries(properties).map(([name, property]) => (
        <SchemaField
          description={property.description}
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

/** A request or response body: its type, then the fields of every object in it. */
export const SchemaView = ({
  schema,
  schemas,
}: {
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
        schema={nested.schema}
        schemas={schemas}
      />
    ))}
  </>
);
