import type { Meta, StoryObj } from "@storybook/react-vite";
import { Switch } from "./switch.js";

const meta = {
  title: "Switch",
  component: Switch,
  parameters: {
    docs: {
      description: {
        component:
          "Boolean preference toggle: dark/light mode in the profile menu, motion/notification settings.",
      },
    },
  },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: {} };

export const Checked: Story = { args: { defaultChecked: true } };

/** The dark-mode toggle use case in the sidebar profile menu. */
export const DarkModeToggle: Story = {
  render: () => (
    <div className="flex items-center gap-3 text-sm">
      <Switch id="dark-mode-toggle" />
      <label htmlFor="dark-mode-toggle">Dark mode</label>
    </div>
  ),
};

export const Disabled: Story = { args: { disabled: true } };
