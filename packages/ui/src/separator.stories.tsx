import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "./separator.js";

const meta = {
  title: "Separator",
  component: Separator,
  parameters: {
    docs: {
      description: {
        component:
          "Visual divider between grouped content: sidebar sections, dropdown menu groups.",
      },
    },
  },
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="w-56">
      <p className="text-sm">Channels</p>
      <Separator className="my-2" />
      <p className="text-sm">Developer</p>
    </div>
  ),
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-8 items-center gap-2">
      <span className="text-sm">Settings</span>
      <Separator orientation="vertical" />
      <span className="text-sm">Audit log</span>
    </div>
  ),
};
