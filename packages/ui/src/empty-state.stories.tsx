import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button.js";
import { EmptyState } from "./empty-state.js";

const meta = {
  title: "EmptyState",
  component: EmptyState,
  parameters: {
    docs: {
      description: {
        component:
          "The one sanctioned 'nothing here yet' state: a Hairline figure (github.com/lucasmarkes/hairline) centered above a heading, optional description, and optional action. Use this instead of a hand-rolled empty-list message.",
      },
    },
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    title: "No messages yet",
    description: "Say hello to get the conversation started.",
  },
};

export const WithAction: Story = {
  args: {
    figure: "drawer",
    title: "No members yet",
    description: "Invite teammates to this workspace.",
    action: <Button size="sm">Invite member</Button>,
  },
};

export const SearchNoResults: Story = {
  args: {
    figure: "query",
    title: "No results",
    description: "Try a different search term.",
  },
};

export const NoAuditEvents: Story = {
  args: {
    figure: "plot",
    title: "No audit events yet",
  },
};

export const NoWebhooks: Story = {
  args: {
    figure: "patch",
    title: "No webhooks configured",
    description: "Add an endpoint to start receiving events.",
    action: <Button size="sm">Add webhook</Button>,
  },
};

export const NoChannelSelected: Story = {
  args: {
    figure: "terminal",
    title: "No channel selected",
    description: "Select a channel to get started.",
  },
};
