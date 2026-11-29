import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "./checkbox.js";

const meta = {
  title: "Checkbox",
  component: Checkbox,
  parameters: {
    docs: {
      description: {
        component:
          "Boolean selection in a list: bulk-selecting members, multi-select webhook event filters.",
      },
    },
  },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: {} };

export const Checked: Story = { args: { defaultChecked: true } };

export const Disabled: Story = { args: { disabled: true } };

export const Labeled: Story = {
  render: () => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox /> Notify me on new messages
    </label>
  ),
};
