import base from "@wire/eslint-config";
import wireApi from "@wire/eslint-plugin-wire-api";

export default [
  ...base,
  {
    files: ["src/**/*.controller.ts"],
    plugins: { "wire-api": wireApi },
    rules: {
      "wire-api/require-api-operation": "error",
      "wire-api/require-api-response": "error",
      "wire-api/controller-verb-naming": "warn",
      "wire-api/require-permission": "error",
    },
  },
  {
    files: ["src/**/*.ts"],
    ignores: [
      "src/common/interceptors/**",
      "src/common/filters/**",
      "src/common/middleware/**",
    ],
    plugins: { "wire-api": wireApi },
    rules: {
      "wire-api/no-bare-error-throw": "error",
      "wire-api/no-console-logging": "error",
      "wire-api/no-manual-envelope": "error",
      "wire-api/no-manual-observability": "error",
      "wire-api/no-numeric-id": "error",
    },
  },
  {
    // Documents the envelope for the OpenAPI spec, and never sends one.
    files: ["src/common/openapi/**/*.ts"],
    rules: { "wire-api/no-manual-envelope": "off" },
  },
  {
    files: ["src/**/dto/*.dto.ts"],
    plugins: { "wire-api": wireApi },
    rules: {
      "wire-api/require-api-property-example": "error",
    },
  },
];
