import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button.js";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./collapsible.js";

const meta = {
  title: "Collapsible",
  component: Collapsible,
  parameters: {
    docs: {
      description: {
        component:
          "Expand/collapse a section of content: sidebar sections like Channels or Developer (audit log, webhooks).",
      },
    },
  },
} satisfies Meta<typeof Collapsible>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Collapsible className="w-56" defaultOpen>
      <CollapsibleTrigger asChild>
        <Button className="w-full justify-start" variant="ghost">
          Channels
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1 pt-1 pl-2">
        <span className="text-muted-foreground text-sm"># general</span>
        <span className="text-muted-foreground text-sm"># engineering</span>
      </CollapsibleContent>
    </Collapsible>
  ),
};

/** The Developer section use case: collapsed by default, holds the audit log link. */
export const DeveloperSection: Story = {
  render: () => (
    <Collapsible className="w-56">
      <CollapsibleTrigger asChild>
        <Button className="w-full justify-start" variant="ghost">
          Developer
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1 pt-1 pl-2">
        <span className="text-muted-foreground text-sm">Audit log</span>
      </CollapsibleContent>
    </Collapsible>
  ),
};
