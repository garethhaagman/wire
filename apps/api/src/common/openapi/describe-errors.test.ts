import { expect, test } from "bun:test";
import type { OpenAPIObject } from "@nestjs/swagger";
import { describeErrors } from "./describe-errors.js";

type Operation = NonNullable<OpenAPIObject["paths"][string]["get"]>;

const statusesFor = (operation: Omit<Operation, "responses">): string[] => {
  const { paths } = describeErrors({
    openapi: "3.0.0",
    info: { title: "Test", version: "1" },
    paths: { "/": { get: { ...operation, responses: {} } } },
  });
  return Object.keys(paths["/"]?.get?.responses ?? {});
};

test("a public endpoint without input documents only what any request can get", () => {
  expect(statusesFor({})).toEqual(["429", "500"]);
});

test("a session, a path parameter and a query each add their own errors", () => {
  expect(statusesFor({ security: [{ cookie: [] }] })).toEqual([
    "401",
    "403",
    "429",
    "500",
  ]);
  expect(statusesFor({ parameters: [{ name: "id", in: "path" }] })).toContain(
    "404"
  );
  expect(
    statusesFor({ parameters: [{ name: "page", in: "query" }] })
  ).toContain("422");
});
