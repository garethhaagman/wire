import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SchemaObject } from "./openapi.js";
import {
  describeType,
  filterApiGroups,
  findOperation,
  nestedObjectSchemas,
  parseApiSpec,
  resolveSchema,
} from "./openapi.js";

const SPEC_PATH = resolve(
  import.meta.dir,
  "../../../../documentation/api/openapi.yaml"
);

const schemas: Record<string, SchemaObject> = {
  Message: {
    type: "object",
    properties: {
      id: { type: "string" },
      replies: {
        type: "array",
        items: { $ref: "#/components/schemas/Message" },
      },
    },
    required: ["id"],
  },
};
const messageRef: SchemaObject = { $ref: "#/components/schemas/Message" };

describe("the committed spec", () => {
  test("parses, and every operation can be found by its id", async () => {
    const spec = await parseApiSpec(readFileSync(SPEC_PATH, "utf8"));
    const operations = spec.groups.flatMap((group) => group.operations);
    expect(operations.length).toBeGreaterThan(0);
    for (const operation of operations) {
      expect(findOperation(spec, operation.id)).toBe(operation);
    }
  });

  test("resolves every schema reference used by an operation", async () => {
    const spec = await parseApiSpec(readFileSync(SPEC_PATH, "utf8"));
    for (const { operations } of spec.groups) {
      for (const { requestBody, responses } of operations) {
        const bodies = [requestBody?.schema, ...responses.map((r) => r.schema)];
        for (const schema of bodies) {
          if (schema?.$ref) {
            expect(resolveSchema(schema, spec.schemas)).not.toEqual({});
          }
        }
      }
    }
  });

  test("rejects a file that is not an OpenAPI document", async () => {
    await expect(parseApiSpec("hello: world")).rejects.toThrow(
      "not a valid OpenAPI document"
    );
  });

  test("searches by path, method, and tag", async () => {
    const { groups } = await parseApiSpec(readFileSync(SPEC_PATH, "utf8"));
    const ids = filterApiGroups(
      groups,
      "post /v1/workspaces/{workspaceId}/channels"
    )
      .flatMap(({ operations }) => operations)
      .map(({ id }) => id);
    expect(ids).toContain("create_channel");
    expect(ids).not.toContain("list_channels");
    expect(filterApiGroups(groups, "no such endpoint")).toEqual([]);
  });
});

describe("schemas", () => {
  test("describes types the way a reader would write them", () => {
    expect(describeType({ type: "array", items: messageRef })).toBe(
      "Message[]"
    );
    expect(
      describeType({ $ref: "#/components/schemas/ChannelDto", nullable: true })
    ).toBe("Channel | null");
    expect(describeType({ type: "string", nullable: true })).toBe(
      "string | null"
    );
    expect(
      describeType({
        type: "array",
        items: { type: "string", enum: ["a", "b"] },
      })
    ).toBe('("a" | "b")[]');
    expect(describeType({ allOf: [messageRef], nullable: true })).toBe(
      "Message | null"
    );
  });

  test("keeps the referencing schema's own description", () => {
    const resolved = resolveSchema(
      { allOf: [messageRef], description: "The first message" },
      schemas
    );
    expect(resolved.description).toBe("The first message");
    expect(Object.keys(resolved.properties ?? {})).toEqual(["id", "replies"]);
    expect(resolved.required).toEqual(["id"]);
  });

  test("handles a schema that contains itself", () => {
    const [nested] = nestedObjectSchemas(
      { type: "array", items: messageRef },
      schemas
    );
    expect(nested?.name).toBe("Message");
    expect(nested?.schema.properties?.replies?.items).toEqual(messageRef);
  });
});
