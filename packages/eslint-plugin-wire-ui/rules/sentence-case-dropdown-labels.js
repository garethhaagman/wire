// @ts-check

/**
 * Elements whose text content is a user-facing option/label in a dropdown,
 * select, or menu. Matching is by JSX tag name, so it fires on both
 * @wire/ui's own components and anything a story/app file names the same way
 * (same exact-name convention as wire-ui/use-design-system-primitives).
 */
const LABEL_ELEMENTS = new Set([
  "SelectItem",
  "SelectLabel",
  "DropdownMenuItem",
  "DropdownMenuLabel",
  "DropdownMenuSubTrigger",
]);

/** A word that's allowed to stay capitalized mid-string: proper nouns, acronyms, brand terms. Extend as real cases come up. */
const ALLOWED_CAPITALIZED_WORDS = new Set([
  "I",
  "Wire",
  "OK",
  "API",
  "URL",
  "ID",
]);

const WORD = /[A-Za-z][A-Za-z'’]*/gu;

function capitalize(word) {
  return word.length === 0
    ? word
    : word[0].toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * True if `text` looks like Title Case (multiple words, more than one
 * capitalized beyond the first) or SHOUTING CASE. Single-word strings and
 * strings where only the first word is capitalized are fine either way.
 */
function isSentenceCase(text) {
  const words = text.match(WORD);
  if (!words || words.length < 2) {
    return true;
  }

  if (words.every((word) => word === word.toUpperCase() && word.length > 1)) {
    return false;
  }

  return words.slice(1).every((word) => {
    if (ALLOWED_CAPITALIZED_WORDS.has(word)) {
      return true;
    }
    const firstLetter = word.charAt(0);
    return firstLetter === firstLetter.toLowerCase();
  });
}

const PACKAGES_UI_PATH = /[/\\]packages[/\\]ui[/\\]/u;

/**
 * Static option/menu-item labels must read as a sentence fragment ("All
 * workspaces", "Remove agent"), not Title Case ("All Workspaces") or
 * SHOUTING ("REMOVE AGENT") -- this is a copy-consistency rule across every
 * dropdown/select/menu in the product, not a token rule, so it lives beside
 * use-design-system-primitives rather than in the generic @wire/eslint-config
 * (which only carries repo-wide mechanical style like no-em-dash).
 *
 * Only checks JSX text children that are string literals -- dynamic content
 * (`{member.role}`, `{channel.name}`) is real data, not UI copy, and is left
 * alone entirely.
 *
 * @type {import("eslint").Rule.RuleModule}
 */
export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "Dropdown/select/menu item labels must be sentence case, not Title Case or SHOUTING CASE.",
    },
    schema: [],
    messages: {
      notSentenceCase:
        "'{{text}}' should be sentence case (e.g. '{{suggestion}}'), not Title Case or ALL CAPS -- see the design-system skill.",
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (PACKAGES_UI_PATH.test(filename)) {
      return {};
    }

    return {
      JSXElement(node) {
        if (
          node.openingElement.name.type !== "JSXIdentifier" ||
          !LABEL_ELEMENTS.has(node.openingElement.name.name)
        ) {
          return;
        }

        for (const child of node.children) {
          if (child.type !== "JSXText") {
            continue;
          }
          const text = child.value.trim();
          if (!text || isSentenceCase(text)) {
            continue;
          }
          const words = text.match(WORD) ?? [];
          const firstWord = words[0] ?? "";
          const suggestedFirstWord = ALLOWED_CAPITALIZED_WORDS.has(firstWord)
            ? firstWord
            : capitalize(firstWord);
          const suggestion = [
            suggestedFirstWord,
            ...words
              .slice(1)
              .map((word) =>
                ALLOWED_CAPITALIZED_WORDS.has(word) ? word : word.toLowerCase()
              ),
          ].join(" ");
          context.report({
            node: child,
            messageId: "notSentenceCase",
            data: { text, suggestion },
          });
        }
      },
    };
  },
};
