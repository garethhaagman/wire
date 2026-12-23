import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label.js";
import { PasswordInput } from "./password-input.js";

const meta = {
  title: "PasswordInput",
  component: PasswordInput,
  parameters: {
    docs: {
      description: {
        component:
          "Password field with a show and hide button, used by the sign-in and sign-up forms and the docs site.",
      },
    },
  },
  args: {
    "aria-label": "Password",
    placeholder: "Enter your password",
  },
} satisfies Meta<typeof PasswordInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Filled: Story = {
  args: { defaultValue: "correct-horse-battery" },
};

export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "wrong-password" },
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: "correct-horse-battery" },
};

export const WithLabel: Story = {
  render: () => (
    <div className="flex w-72 flex-col gap-2">
      <Label htmlFor="workspace-password">Password</Label>
      <PasswordInput
        autoComplete="current-password"
        id="workspace-password"
        placeholder="Enter your password"
      />
    </div>
  ),
};
