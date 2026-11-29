// @ts-check

/**
 * The only components that may legitimately own a route's top-level
 * `min-h-dvh` / `min-h-screen` page scaffold. Everything else composes one of
 * these rather than hand-rolling its own full-page wrapper — see the
 * design-system skill's "two standard layouts": CenteredCardLayout (a single
 * centered card, for routes with no workspace/org context yet) and the
 * workspace shell (AppShell/WorkspaceLayout, the three-pane layout driven by
 * UiConfig.layouts). AuthLayout is the one sanctioned exception to those two:
 * the auth screens' own fixed-dark layout, same precedent as the shader.
 */
const SANCTIONED_LAYOUT_IMPORTS = new Set([
  "CenteredCardLayout",
  "AuthLayout",
  "AppShell",
  "WorkspaceLayout",
]);

const ROUTES_PATH = /[/\\]routes[/\\]/u;
const LAYOUTS_PATH = /[/\\]components[/\\]layouts[/\\]/u;
const FULL_PAGE_CLASS = /\bmin-h-(?:dvh|screen)\b/u;

function classNameValue(node) {
  const attr = node.attributes.find(
    (a) =>
      a.type === "JSXAttribute" &&
      a.name.type === "JSXIdentifier" &&
      a.name.name === "className"
  );
  if (attr?.type !== "JSXAttribute" || !attr.value) {
    return null;
  }
  if (attr.value.type === "Literal" && typeof attr.value.value === "string") {
    return attr.value.value;
  }
  if (
    attr.value.type === "JSXExpressionContainer" &&
    attr.value.expression.type === "TemplateLiteral"
  ) {
    return attr.value.expression.quasis.map((q) => q.value.raw).join(" ");
  }
  return null;
}

/**
 * Every route must compose one of the two standard page layouts instead of
 * hand-rolling its own top-level full-page scaffold — see the design-system
 * skill. Catches a route file whose own JSX builds a `min-h-dvh`/`min-h-screen`
 * wrapper without importing one of the sanctioned layout components.
 *
 * @type {import("eslint").Rule.RuleModule}
 */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Routes must compose a standard layout (CenteredCardLayout or the workspace shell) instead of a custom top-level page scaffold.",
    },
    schema: [],
    messages: {
      customScaffold:
        "This route builds its own full-page scaffold ('{{className}}') instead of composing a standard layout. Use CenteredCardLayout or render inside the workspace shell (AppShell/WorkspaceLayout) — see the design-system skill.",
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (!ROUTES_PATH.test(filename) || LAYOUTS_PATH.test(filename)) {
      return {};
    }

    let usesSanctionedLayout = false;

    return {
      ImportDeclaration(node) {
        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            SANCTIONED_LAYOUT_IMPORTS.has(specifier.imported.name)
          ) {
            usesSanctionedLayout = true;
          }
        }
      },
      JSXOpeningElement(node) {
        if (usesSanctionedLayout) {
          return;
        }
        const className = classNameValue(node);
        if (className && FULL_PAGE_CLASS.test(className)) {
          context.report({
            node,
            messageId: "customScaffold",
            data: { className },
          });
        }
      },
    };
  },
};
