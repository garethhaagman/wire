import type { Meta, StoryObj } from "@storybook/react-vite";
import { BrandMark } from "./brand-mark.js";

const meta = {
  title: "BrandMark",
  component: BrandMark,
  parameters: {
    docs: {
      description: {
        component:
          "The Wire product mark, for surfaces with no workspace theme loaded: sign in, the workspace picker, and the docs site header.",
      },
    },
  },
} satisfies Meta<typeof BrandMark>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The compact size used in the docs site header. */
export const Small: Story = { args: { size: "sm" } };
