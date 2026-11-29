import noHardcodedColors from "./rules/no-hardcoded-colors.js";
import noNativeFormControls from "./rules/no-native-form-controls.js";
import noRawQueryKeys from "./rules/no-raw-query-keys.js";
import requireStandardLayout from "./rules/require-standard-layout.js";
import requireStorybookStory from "./rules/require-storybook-story.js";
import sentenceCaseDropdownLabels from "./rules/sentence-case-dropdown-labels.js";
import useDesignSystemPrimitives from "./rules/use-design-system-primitives.js";
import useEmptyState from "./rules/use-empty-state.js";

export default {
  rules: {
    "no-hardcoded-colors": noHardcodedColors,
    "no-native-form-controls": noNativeFormControls,
    "no-raw-query-keys": noRawQueryKeys,
    "require-standard-layout": requireStandardLayout,
    "require-storybook-story": requireStorybookStory,
    "sentence-case-dropdown-labels": sentenceCaseDropdownLabels,
    "use-design-system-primitives": useDesignSystemPrimitives,
    "use-empty-state": useEmptyState,
  },
};
