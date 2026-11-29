import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "./avatar.js";

const meta = {
  title: "Avatar",
  component: Avatar,
  parameters: {
    docs: {
      description: {
        component:
          "Member/agent identity glyph: channel member lists, message author, the sidebar profile menu. Falls back to initials when there's no image (and always for agents).",
      },
    },
  },
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithImage: Story = {
  render: () => (
    <Avatar>
      <AvatarImage alt="Dana Kim" src="https://i.pravatar.cc/80?img=12" />
      <AvatarFallback>{getInitials("Dana Kim")}</AvatarFallback>
    </Avatar>
  ),
};

/** The common case: no profile photo, initials derived from displayName. */
export const InitialsFallback: Story = {
  render: () => (
    <Avatar>
      <AvatarImage alt="Dana Kim" src="" />
      <AvatarFallback>{getInitials("Dana Kim")}</AvatarFallback>
    </Avatar>
  ),
};

export const AgentInitials: Story = {
  render: () => (
    <Avatar>
      <AvatarFallback>{getInitials("oncall-bot")}</AvatarFallback>
    </Avatar>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Avatar className="h-6 w-6">
        <AvatarFallback className="text-xs">DK</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>DK</AvatarFallback>
      </Avatar>
      <Avatar className="h-12 w-12">
        <AvatarFallback className="text-base">DK</AvatarFallback>
      </Avatar>
    </div>
  ),
};
