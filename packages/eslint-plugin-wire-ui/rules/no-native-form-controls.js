// @ts-check

/**
 * Native tags banned outright in JSX, and the @wire/ui component that
 * replaces each. `option` has no standalone @wire/ui equivalent — it's only
 * ever wrong as a bare tag because it means someone reached for `<select>`
 * first; the message still points at `Select`.
 */
const BANNED_TAGS = {
  select: "Select",
  option: "Select",
  textarea: "Textarea",
};

/** `<input type="checkbox">` / `<input type="radio">` need their own primitive, unlike every other input type which `Input` already covers. */
const BANNED_INPUT_TYPES = {
  checkbox: "Checkbox",
  radio: "RadioGroup",
};

/**
 * Headless/third-party overlay or form-control libraries must be wrapped by
 * @wire/ui, never imported directly into app code — otherwise every call
 * site re-themes the library by hand instead of riding the token system.
 */
const BANNED_IMPORT_SOURCES = [
  /^@radix-ui\//u,
  /^@headlessui\//u,
  /^react-select$/u,
  /^react-dropdown-select$/u,
];

const PACKAGES_UI_PATH = /[/\\]packages[/\\]ui[/\\]/u;

/**
 * Backstop for wire-ui/use-design-system-primitives: that rule catches a
 * locally *redeclared* component named e.g. "Select", but not a bare native
 * `<select>` or a direct `@radix-ui/react-select` import used inline. Both
 * silently drop the themed primitive the same way a hardcoded color drops
 * the org/user theme — see the design-system and ui-component-creator
 * skills, and internal-docs/ui/theming-and-layout.md.
 *
 * @type {import("eslint").Rule.RuleModule}
 */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Native form-control elements and raw headless-UI imports must go through @wire/ui, not be used directly.",
    },
    schema: [],
    messages: {
      bannedTag:
        "'<{{tag}}>' bypasses the design system. Use '{{canonical}}' from '@wire/ui' instead — see the design-system and ui-component-creator skills.",
      bannedInputType:
        "'<input type=\"{{type}}\">' bypasses the design system. Use '{{canonical}}' from '@wire/ui' instead — see the design-system and ui-component-creator skills.",
      bannedImport:
        "'{{source}}' must be wrapped by a themed @wire/ui component, not imported directly — see the design-system and ui-component-creator skills.",
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (PACKAGES_UI_PATH.test(filename)) {
      return {};
    }

    return {
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier") {
          return;
        }
        const tag = node.name.name;

        const canonical = BANNED_TAGS[tag];
        if (canonical) {
          context.report({
            node,
            messageId: "bannedTag",
            data: { tag, canonical },
          });
          return;
        }

        if (tag !== "input") {
          return;
        }
        const typeAttr = node.attributes.find(
          (attr) =>
            attr.type === "JSXAttribute" &&
            attr.name.type === "JSXIdentifier" &&
            attr.name.name === "type"
        );
        if (
          typeAttr?.type === "JSXAttribute" &&
          typeAttr.value?.type === "Literal" &&
          typeof typeAttr.value.value === "string"
        ) {
          const inputCanonical = BANNED_INPUT_TYPES[typeAttr.value.value];
          if (inputCanonical) {
            context.report({
              node,
              messageId: "bannedInputType",
              data: { type: typeAttr.value.value, canonical: inputCanonical },
            });
          }
        }
      },
      ImportDeclaration(node) {
        const source = node.source.value;
        if (
          typeof source === "string" &&
          BANNED_IMPORT_SOURCES.some((pattern) => pattern.test(source))
        ) {
          context.report({
            node: node.source,
            messageId: "bannedImport",
            data: { source },
          });
        }
      },
    };
  },
};
