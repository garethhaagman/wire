import type { Meta, StoryObj } from "@storybook/react-vite";
import { Textarea } from "./textarea.js";

const meta = {
  title: "Textarea",
  component: Textarea,
  parameters: {
    docs: {
      description: {
        component:
          "Multi-line text input: webhook descriptions, agent system prompts, longer composer drafts.",
      },
    },
  },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { placeholder: "Describe what this webhook is for…" },
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: "Can't edit this right now." },
};

export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "" },
};
