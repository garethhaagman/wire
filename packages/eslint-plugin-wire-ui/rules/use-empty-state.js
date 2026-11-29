// @ts-check

/**
 * "No messages yet", "No results.", "Nothing here", "No runs yet",
 * "Select a channel to get started." - the copy shapes a centered
 * placeholder actually uses, whether phrased as an absence ("no ...") or a
 * prompt telling the user what to do next ("select a ...", "choose a ...",
 * "pick a ...").
 */
const EMPTY_COPY_PATTERN =
  /^no\s+\w+.*(?:\syet)?[.!]?$|^nothing\s|^(?:select|choose|pick)\s+an?\s+\w+/iu;

/** The centered-placeholder layout only a dedicated empty state (not a terse inline list row) uses. */
const CENTERING_CLASS_PATTERN = /\bitems-center\b/u;
const JUSTIFY_CENTER_PATTERN = /\bjustify-center\b/u;

const PACKAGES_UI_PATH = /[/\\]packages[/\\]ui[/\\]/u;

function classNameValue(node) {
  const attr = node.attributes.find(
    (a) =>
      a.type === "JSXAttribute" &&
      a.name.type === "JSXIdentifier" &&
      a.name.name === "className"
  );
  if (attr?.type !== "JSXAttribute" || !attr.value) {
    return "";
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
  return "";
}

function directTextContent(node) {
  return node.children
    .filter((child) => child.type === "JSXText")
    .map((child) => child.value.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * A hand-rolled "no data" placeholder - a centered div/p whose text reads
 * like "No messages yet" or "No results" - duplicates @wire/ui's EmptyState
 * (a Hairline figure + heading + description + action), which exists
 * specifically so every empty state in the product looks the same. Only
 * fires on the *centered full-pane* shape (items-center + justify-center):
 * a terse inline list row like `<li>No runs yet.</li>` inside a dense
 * settings table is a different, legitimate pattern and is deliberately not
 * flagged - see the design-system skill.
 *
 * @type {import("eslint").Rule.RuleModule}
 */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "A centered full-pane 'no data' placeholder must use @wire/ui's EmptyState, not a hand-rolled div/p.",
    },
    schema: [],
    messages: {
      useEmptyState:
        "'{{text}}' looks like a hand-rolled empty state. Use <EmptyState title=\"...\" /> from '@wire/ui' instead, so every empty state in the product looks the same - see the design-system skill.",
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (PACKAGES_UI_PATH.test(filename)) {
      return {};
    }

    return {
      JSXElement(node) {
        const { name } = node.openingElement;
        if (
          name.type !== "JSXIdentifier" ||
          (name.name !== "div" && name.name !== "p")
        ) {
          return;
        }
        const className = classNameValue(node.openingElement);
        if (
          !(
            CENTERING_CLASS_PATTERN.test(className) &&
            JUSTIFY_CENTER_PATTERN.test(className)
          )
        ) {
          return;
        }
        const text = directTextContent(node);
        if (text && EMPTY_COPY_PATTERN.test(text)) {
          context.report({
            node,
            messageId: "useEmptyState",
            data: { text },
          });
        }
      },
    };
  },
};
