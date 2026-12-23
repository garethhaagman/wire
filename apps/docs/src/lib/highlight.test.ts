import { expect, test } from "bun:test";
import { highlight } from "./highlight.js";

test.each([
  ["json", '{\n  "id": 1,\n\n  "ok": true\n}'],
  ["bash", "curl -X POST \\\n  --cookie 'a=b'"],
  ["http", "GET /v1/workspaces HTTP/1.1\nAccept: application/json"],
  ["not-a-language", "plain\ntext"],
])("tokens for %s join back into the source", async (language, code) => {
  const tokens = await highlight(code, language);
  expect(tokens.map((token) => token.content).join("")).toBe(code);
  expect(new Set(tokens.map((token) => token.offset)).size).toBe(tokens.length);
});
