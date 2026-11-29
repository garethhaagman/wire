import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select.js";

const meta = {
  title: "Select",
  component: Select,
  parameters: {
    docs: {
      description: {
        component:
          "Themed listbox for choosing one value from a set: member roles, agent harnesses, webhook event filters.",
      },
    },
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Select defaultValue="member">
      <SelectTrigger className="w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="owner">Owner</SelectItem>
        <SelectItem value="admin">Admin</SelectItem>
        <SelectItem value="member">Member</SelectItem>
        <SelectItem value="guest">Guest</SelectItem>
      </SelectContent>
    </Select>
  ),
};

/** The member-role picker use case this replaces the native `<select>` for. */
export const MemberRole: Story = {
  render: () => (
    <Select defaultValue="admin">
      <SelectTrigger aria-label="Role for Dana Kim" className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="owner">Owner</SelectItem>
        <SelectItem value="admin">Admin</SelectItem>
        <SelectItem value="member">Member</SelectItem>
      </SelectContent>
    </Select>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Select defaultValue="member" disabled>
      <SelectTrigger className="w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="member">Member</SelectItem>
      </SelectContent>
    </Select>
  ),
};

export const Placeholder: Story = {
  render: () => (
    <Select>
      <SelectTrigger className="w-48">
        <SelectValue placeholder="Select a harness…" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="claude-code">harness_claude-code</SelectItem>
        <SelectItem value="codex">harness_codex</SelectItem>
      </SelectContent>
    </Select>
  ),
};
