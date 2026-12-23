import { describe, expect, test } from "bun:test";
import type { OpenAPIObject } from "@nestjs/swagger";
import { describeBodies } from "./describe-bodies.js";
import { exampleForSchema, type SpecSchema } from "./schema-example.js";

const schemas: Record<string, SpecSchema> = {
  Channel: {
    type: "object",
    properties: {
      id: { type: "string", example: "ch_1" },
      type: { type: "string", enum: ["public", "private"] },
      parent: { $ref: "#/components/schemas/Channel" },
      tags: { type: "array", items: { type: "string", example: "launch" } },
    },
  },
};
const channelRef: SpecSchema = { $ref: "#/components/schemas/Channel" };
const CHANNEL_EXAMPLE = { id: "ch_1", type: "public", tags: ["launch"] };

const jsonBody = (schema: SpecSchema) => ({
  content: { "application/json": { schema } },
});

const documentWith = (
  operation: OpenAPIObject["paths"][string]["post"]
): OpenAPIObject => ({
  openapi: "3.0.0",
  info: { title: "Test", version: "1" },
  components: { schemas },
  paths: { "/channels": operation ? { post: operation } : {} },
});

describe("exampleForSchema", () => {
  test("builds an object from its fields and stops at itself", () => {
    expect(exampleForSchema(channelRef, schemas)).toEqual(CHANNEL_EXAMPLE);
  });

  test("keeps a falsy example", () => {
    expect(exampleForSchema({ type: "boolean", example: false }, schemas)).toBe(
      false
    );
    expect(
      exampleForSchema(
        { type: "string", nullable: true, example: null },
        schemas
      )
    ).toBeNull();
  });

  test("merges allOf with the schema's own fields", () => {
    expect(
      exampleForSchema(
        {
          allOf: [channelRef],
          properties: { pinned: { type: "boolean", example: true } },
        },
        schemas
      )
    ).toEqual({ ...CHANNEL_EXAMPLE, pinned: true });
  });

  test("uses the first variant of a union", () => {
    expect(
      exampleForSchema({ oneOf: [channelRef, { type: "string" }] }, schemas)
    ).toEqual(CHANNEL_EXAMPLE);
  });
});

describe("describeBodies", () => {
  test("adds the envelope to responses but not to requests", () => {
    const { paths } = describeBodies(
      documentWith({
        requestBody: jsonBody(channelRef),
        responses: { "201": { description: "", ...jsonBody(channelRef) } },
      })
    );
    const operation = paths["/channels"]?.post;
    expect(operation?.requestBody).toEqual({
      content: {
        "application/json": { schema: channelRef, example: CHANNEL_EXAMPLE },
      },
    });
    expect(operation?.responses["201"]).toMatchObject({
      content: {
        "application/json": {
          schema: { properties: { data: channelRef } },
          example: { success: true, data: CHANNEL_EXAMPLE, error: null },
        },
      },
    });
  });

  test.each([
    ["page", "pagination"],
    ["cursor", "cursor"],
  ])("documents paging metadata for a list that takes %s", (name, key) => {
    const { paths } = describeBodies(
      documentWith({
        parameters: [{ name, in: "query" }],
        responses: {
          "200": {
            description: "",
            ...jsonBody({ type: "array", items: channelRef }),
          },
        },
      })
    );
    expect(paths["/channels"]?.post?.responses["200"]).toMatchObject({
      content: {
        "application/json": {
          example: { data: [CHANNEL_EXAMPLE], meta: { [key]: {} } },
        },
      },
    });
  });
});
