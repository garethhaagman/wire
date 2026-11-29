import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./badge.js";

const meta = {
  title: "Badge",
  component: Badge,
  parameters: {
    docs: {
      description: {
        component:
          "Small status/count pill: unread channel counts, member role labels, webhook status.",
      },
    },
  },
  args: { children: "3" },
  argTypes: {
    variant: {
      control: "select",
      options: ["default", "secondary", "outline", "destructive"],
    },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: {} };

/** The unread-count pill this promotes out of channel-list.tsx's inline markup. */
export const UnreadCount: Story = { args: { children: "12" } };

export const Role: Story = {
  args: { children: "Admin", variant: "secondary" },
};

export const Outline: Story = {
  args: { children: "Pending", variant: "outline" },
};

export const Destructive: Story = {
  args: { children: "Failing", variant: "destructive" },
};
