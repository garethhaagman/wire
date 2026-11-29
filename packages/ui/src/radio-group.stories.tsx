import type { Meta, StoryObj } from "@storybook/react-vite";
import { RadioGroup, RadioGroupItem } from "./radio-group.js";

const meta = {
  title: "RadioGroup",
  component: RadioGroup,
  parameters: {
    docs: {
      description: {
        component:
          "Single choice from a small, always-visible set: theme mode (light/dark/system), notification frequency.",
      },
    },
  },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <RadioGroup defaultValue="system">
      <div className="flex items-center gap-2 text-sm">
        <RadioGroupItem id="theme-light" value="light" />
        <label htmlFor="theme-light">Light</label>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <RadioGroupItem id="theme-dark" value="dark" />
        <label htmlFor="theme-dark">Dark</label>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <RadioGroupItem id="theme-system" value="system" />
        <label htmlFor="theme-system">System</label>
      </div>
    </RadioGroup>
  ),
};
