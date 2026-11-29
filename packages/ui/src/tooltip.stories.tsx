import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button.js";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip.js";

const meta = {
  title: "Tooltip",
  component: Tooltip,
  parameters: {
    docs: {
      description: {
        component:
          "Label for icon-only controls: collapsed sidebar nav items, compact toolbar buttons.",
      },
    },
  },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button size="icon" variant="ghost">
            #
          </Button>
        </TooltipTrigger>
        <TooltipContent>general</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ),
};

/** Collapsed sidebar nav item: icon-only button, label only on hover. */
export const CollapsedNavItem: Story = {
  render: () => (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button aria-label="Audit log" size="icon" variant="ghost">
            🛡
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Audit log</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ),
};
