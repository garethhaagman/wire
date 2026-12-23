/**
 * Builds the Nest app without listening, generates the OpenAPI document from
 * @nestjs/swagger decorators, writes it to documentation/api/openapi.yaml, then exits.
 * It needs a valid API env (apps/api/.env) but no running Postgres or Redis. The
 * committed file is a generated artifact - never hand-edit it; change the
 * controllers/DTOs and re-run this script instead. CI's openapi job fails if it's stale.
 *
 * Usage: bun run openapi:export
 */
import "reflect-metadata";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stringify } from "yaml";
import { buildOpenApiDocument } from "../src/common/openapi/build-openapi-document.js";
import { createApp } from "../src/create-app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "documentation",
  "api",
  "openapi.yaml"
);

async function main(): Promise<void> {
  const app = await createApp();

  const yaml = stringify(buildOpenApiDocument(app), { lineWidth: 100 });

  await writeFile(OUTPUT_PATH, yaml, "utf8");
  console.warn(`wrote ${OUTPUT_PATH}`);

  await app.close();
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
