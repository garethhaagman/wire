// @ts-check

const EXCEPTION_CONSTRUCTOR_PATTERN = /Exception$/u;

/**
 * Constructor arguments that reach the client. ApiException takes (code, message,
 * status, details); every other HttpException takes its response first. Later
 * arguments are skipped on purpose: Nest's `{ cause: err }` option is server-side only.
 */
const API_EXCEPTION_CLIENT_ARGS = [1, 3];
const HTTP_EXCEPTION_CLIENT_ARGS = [0];

/**
 * For each expression type, the sub-expressions whose text can end up in its value.
 * A ternary's test is left out: `isUniqueViolation(err) ? "a" : "b"` is authored text.
 *
 * @type {Record<string, (node: any) => any[]>}
 */
const TEXT_SOURCES = {
  ArrayExpression: (node) => node.elements,
  AwaitExpression: (node) => [node.argument],
  BinaryExpression: (node) =>
    node.operator === "+" ? [node.left, node.right] : [],
  CallExpression: (node) => callTextSources(node),
  ChainExpression: (node) => [node.expression],
  ConditionalExpression: (node) => [node.consequent, node.alternate],
  LogicalExpression: (node) => [node.left, node.right],
  MemberExpression: (node) => [node.object],
  ObjectExpression: (node) => node.properties,
  Property: (node) => [node.value],
  SpreadElement: (node) => [node.argument],
  TemplateLiteral: (node) => node.expressions,
  TSAsExpression: (node) => [node.expression],
  TSNonNullExpression: (node) => [node.expression],
  TSSatisfiesExpression: (node) => [node.expression],
  TSTypeAssertion: (node) => [node.expression],
};

/**
 * `String(err)` and `JSON.stringify(err)` pass their argument's text through, and
 * `err.toString()` / `err.message.trim()` pass their receiver's. Any other helper may
 * well return authored text, so its arguments aren't followed.
 *
 * @param {any} node
 * @returns {any[]}
 */
function callTextSources(node) {
  const { callee } = node;
  if (callee.type === "Identifier") {
    return callee.name === "String" ? node.arguments : [];
  }
  if (callee.type !== "MemberExpression") {
    return [];
  }
  const isJsonStringify =
    callee.object.type === "Identifier" &&
    callee.object.name === "JSON" &&
    callee.property.name === "stringify";
  return isJsonStringify ? node.arguments.slice(0, 1) : [callee.object];
}

/**
 * True for the function in `promise.catch(fn)` or `promise.then(onOk, fn)`.
 *
 * @param {any} fn
 * @returns {boolean}
 */
function isRejectionHandler(fn) {
  const call = fn.parent;
  if (
    call?.type !== "CallExpression" ||
    call.callee.type !== "MemberExpression"
  ) {
    return false;
  }
  const method = call.callee.property.name;
  return (
    (method === "catch" && call.arguments[0] === fn) ||
    (method === "then" && call.arguments[1] === fn)
  );
}

/**
 * True when a variable is bound directly to a caught error (or destructured from one).
 *
 * @param {import("eslint").Scope.Variable} variable
 * @returns {boolean}
 */
function isCaughtError(variable) {
  return variable.defs.some(
    (def) =>
      def.type === "CatchClause" ||
      (def.type === "Parameter" && isRejectionHandler(def.node))
  );
}

/**
 * Catches the gap `no-bare-error-throw` leaves open: a *typed* HttpException/ApiException
 * built from a caught error's text. apps/api/src/common/filters/api-exception.filter.ts
 * only forces a generic message for 5xx; a 4xx HttpException's message/response passes
 * straight through to the client (see internal-docs/api/errors.md "Never return raw error
 * messages"). `new BadRequestException(err.message)` is a 400, so nothing else in the
 * pipeline rewrites it, and the caught error can carry SQL, connection strings, file paths,
 * or other internal detail. Catch the expected failure and write a fixed message instead.
 *
 * Follows casts, templates, objects/arrays and local variables, from both `catch (err)`
 * and `.catch((err) => ...)`. It doesn't follow values through other functions.
 *
 * @type {import("eslint").Rule.RuleModule}
 */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Don't build an HttpException/ApiException message from a caught error's text.",
    },
    schema: [],
    messages: {
      caughtErrorInException:
        "This exception's client-facing text derives from a caught error ({{source}}). Internal error text must never reach the client (internal-docs/api/errors.md). Write a fixed, human-authored message and let the filter/your own logger carry the real error server-side.",
    },
  },
  create(context) {
    /**
     * @param {any} identifier
     * @returns {import("eslint").Scope.Variable | null}
     */
    function resolveVariable(identifier) {
      /** @type {import("eslint").Scope.Scope | null} */
      let scope = context.sourceCode.getScope(identifier);
      while (scope) {
        const variable = scope.set.get(identifier.name);
        if (variable) {
          return variable;
        }
        scope = scope.upper;
      }
      return null;
    }

    /**
     * Name of the caught error an expression's text comes from, or null.
     *
     * @param {any} root
     * @returns {string | null}
     */
    function findCaughtSource(root) {
      const pending = [root];
      const seen = new Set();
      while (pending.length > 0) {
        const node = pending.pop();
        if (!node || seen.has(node)) {
          continue;
        }
        seen.add(node);
        if (node.type !== "Identifier") {
          pending.push(...(TEXT_SOURCES[node.type]?.(node) ?? []));
          continue;
        }
        const variable = resolveVariable(node);
        if (variable && isCaughtError(variable)) {
          return node.name;
        }
        pending.push(
          ...(variable?.references.map((ref) => ref.writeExpr) ?? [])
        );
      }
      return null;
    }

    return {
      NewExpression(node) {
        if (
          node.callee.type !== "Identifier" ||
          !EXCEPTION_CONSTRUCTOR_PATTERN.test(node.callee.name)
        ) {
          return;
        }
        const clientArgs =
          node.callee.name === "ApiException"
            ? API_EXCEPTION_CLIENT_ARGS
            : HTTP_EXCEPTION_CLIENT_ARGS;
        for (const index of clientArgs) {
          const arg = node.arguments[index];
          const source = findCaughtSource(arg);
          if (source) {
            context.report({
              node: arg,
              messageId: "caughtErrorInException",
              data: { source },
            });
          }
        }
      },
    };
  },
};
