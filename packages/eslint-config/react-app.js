// @ts-check
import tanstackQuery from "@tanstack/eslint-plugin-query";
import wireUi from "@wire/eslint-plugin-wire-ui";
import react from "./react.js";

/**
 * The rule set for every React app that consumes @wire/ui (apps/web,
 * apps/docs). Add a UI rule here, not in one app, so no app can drift.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  ...react,
  ...tanstackQuery.configs["flat/recommended"],
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "wire-ui": wireUi },
    rules: {
      "wire-ui/no-hardcoded-colors": "error",
      "wire-ui/no-native-form-controls": "error",
      "wire-ui/no-raw-query-keys": "error",
      "wire-ui/require-standard-layout": "error",
      "wire-ui/sentence-case-dropdown-labels": "error",
      "wire-ui/use-design-system-primitives": "error",
      "wire-ui/use-empty-state": "error",
    },
  },
];
