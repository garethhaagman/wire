import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildRequest, exampleRequest, toCurl } from "./api-request.js";
import type { ApiOperation, ApiSpec } from "./openapi.js";
import { findOperation, parseApiSpec } from "./openapi.js";
import type { FormField, RecordOption } from "./record-options.js";
import {
  clearDependents,
  formFields,
  LIST_OPERATIONS,
  resolveRecords,
} from "./record-options.js";
import { requestFields } from "./request-fields.js";

const SPEC_PATH = resolve(
  import.meta.dir,
  "../../../../documentation/api/openapi.yaml"
);

const loadSpec = async (): Promise<ApiSpec> =>
  parseApiSpec(readFileSync(SPEC_PATH, "utf8"));

const operationFrom = (spec: ApiSpec, id: string): ApiOperation => {
  const operation = findOperation(spec, id);
  if (!operation) {
    throw new Error(`${id} is not in the spec`);
  }
  return operation;
};

const loadForm = async (
  id: string
): Promise<{ fields: FormField[]; operation: ApiOperation }> => {
  const spec = await loadSpec();
  const operation = operationFrom(spec, id);
  return { fields: formFields(spec, operation), operation };
};

const prefillOf = (fields: FormField[]): Record<string, string> =>
  Object.fromEntries(fields.map(({ key, prefill }) => [key, prefill]));

/** Answers every list with two records named after the path. */
const fakeList = async (path: string): Promise<RecordOption[]> =>
  Promise.resolve(
    ["1", "2"].map((n) => ({
      label: n,
      value: `${path.split("/").at(-1)}${n}`,
    }))
  );

describe("the committed spec", () => {
  test("has an example for every request body and JSON response", async () => {
    const { groups } = await loadSpec();
    for (const { id, requestBody, responses } of groups.flatMap(
      (group) => group.operations
    )) {
      const missing = [requestBody, ...responses].filter(
        (body) => body?.schema && body.example === undefined
      );
      expect({ id, missing }).toEqual({ id, missing: [] });
    }
  });

  test("has a form field for every request body", async () => {
    const { groups, schemas } = await loadSpec();
    for (const operation of groups.flatMap((group) => group.operations)) {
      const hasBodyField = requestFields(operation, schemas).some(
        ({ location }) => location === "body"
      );
      expect({ hasBodyField, id: operation.id }).toEqual({
        hasBodyField: operation.requestBody !== undefined,
        id: operation.id,
      });
    }
  });

  test("still has every endpoint the id dropdowns read from", async () => {
    const spec = await loadSpec();
    for (const id of Object.values(LIST_OPERATIONS)) {
      expect(operationFrom(spec, id).method).toBe("get");
    }
  });
});

describe("buildRequest", () => {
  test("fills the path, skips empty parameters, and encodes values", async () => {
    const { fields, operation } = await loadForm("list_channels");
    const request = buildRequest(operation, fields, {
      "path:workspaceId": "ws/1",
      "query:filter[type]": "public",
      "query:page": "2",
      "query:search": "",
    });
    expect(request.path).toBe("/v1/workspaces/ws%2F1/channels");
    expect(Object.fromEntries(request.query)).toEqual({
      "filter[type]": "public",
      page: "2",
    });
    expect(request.body).toBeUndefined();
    expect(request.headers).toEqual({});
  });

  test("gives body values the types the spec asks for", async () => {
    const webhook = await loadForm("create_webhook_endpoint");
    const { body } = buildRequest(webhook.operation, webhook.fields, {
      "body:enabledEvents": '["message.created"]',
      "body:url": "https://example.com",
    });
    expect(JSON.parse(body ?? "")).toEqual({
      enabledEvents: ["message.created"],
      url: "https://example.com",
    });

    const reply = await loadForm("reply_in_thread");
    const replyRequest = buildRequest(reply.operation, reply.fields, {
      "body:body": "true",
      "body:broadcastToChannel": "true",
    });
    expect(JSON.parse(replyRequest.body ?? "")).toEqual({
      body: "true",
      broadcastToChannel: true,
    });
  });
});

describe("the form", () => {
  test("offers choices for enums, booleans and lists of enums", async () => {
    const { fields } = await loadForm("list_channels");
    const choices = Object.fromEntries(
      fields.map((field) => [field.name, field.choices])
    );
    expect(choices["filter[type]"]).toEqual([
      "public",
      "private",
      "dm",
      "group_dm",
    ]);
    expect(choices["filter[joined]"]).toEqual(["true", "false"]);

    const webhook = await loadForm("create_webhook_endpoint");
    const events = webhook.fields.find(({ name }) => name === "enabledEvents");
    expect(events?.kind).toBe("choices");
    expect(events?.choices).toContain("message.created");
  });

  test("starts with defaults and examples, but no filters or made-up ids", async () => {
    const list = await loadForm("list_channels");
    expect(prefillOf(list.fields)).toMatchObject({
      "query:filter[type]": "",
      "query:page": "1",
      "query:per_page": "20",
      "query:search": "",
    });
    const post = await loadForm("post_message");
    const prefill = prefillOf(post.fields);
    expect(prefill["body:body"]).not.toBe("");
    expect(prefill["body:threadRootId"]).toBe("");
  });

  test("asks for the workspace when a channel path leaves it out", async () => {
    const { fields, operation } = await loadForm("post_message");
    expect(fields[0]?.key).toBe("scope:workspaceId");
    const { options, values } = await resolveRecords(
      operation,
      fields,
      { "scope:workspaceId": "ws_mine" },
      fakeList
    );
    expect(values["path:channelId"]).toBe("channels1");
    expect(options["path:channelId"]).toHaveLength(2);
    // Optional, so it is offered but not chosen.
    expect(options["body:threadRootId"]).toHaveLength(2);
    expect(values["body:threadRootId"]).toBe("");
  });

  test("never chooses what a DELETE removes", async () => {
    const { fields, operation } = await loadForm("remove_channel_member");
    const { options, values } = await resolveRecords(
      operation,
      fields,
      {},
      fakeList
    );
    expect(values["path:channelId"]).toBe("channels1");
    expect(options["path:memberId"]).toHaveLength(2);
    expect(values["path:memberId"]).toBe("");
  });

  test("drops the chosen channel and message when the workspace changes", async () => {
    const { fields } = await loadForm("add_reaction");
    const workspace = fields.find(({ name }) => name === "workspaceId");
    if (!workspace) {
      throw new Error("add_reaction has no workspace field");
    }
    expect(
      clearDependents(fields, workspace, {
        "body:emoji": "👍",
        "path:messageId": "msg_1",
        "scope:channelId": "ch_1",
      })
    ).toEqual({ "body:emoji": "👍" });
  });
});

describe("toCurl", () => {
  test("puts each query parameter on its own line", async () => {
    const { schemas, ...spec } = await loadSpec();
    const operation = operationFrom({ ...spec, schemas }, "list_channels");
    const curl = toCurl(
      exampleRequest(operation, schemas),
      "https://api.example.com",
      undefined
    );
    expect(curl.split(" \\\n  ")).toEqual(
      expect.arrayContaining([
        "curl",
        '--url "https://api.example.com/v1/workspaces/{workspaceId}/channels"',
        "--get",
        "--data-urlencode 'per_page=20'",
        "--data-urlencode 'filter[type]=public'",
      ])
    );
  });

  test("escapes quotes in the body and names the session cookie", async () => {
    const { fields, operation } = await loadForm("create_channel");
    const curl = toCurl(
      buildRequest(operation, fields, { "body:name": "let's go" }),
      "https://api.example.com",
      "session"
    );
    expect(curl).toStartWith("curl --request POST \\\n");
    expect(curl).toContain('--cookie "session=$WIRE_SESSION"');
    expect(curl).toContain(String.raw`"name": "let'\''s go"`);
  });
});
