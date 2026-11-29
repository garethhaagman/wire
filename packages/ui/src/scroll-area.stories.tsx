import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollArea } from "./scroll-area.js";

const meta = {
  title: "ScrollArea",
  component: ScrollArea,
  parameters: {
    docs: {
      description: {
        component:
          "Themed scroll container replacing native overflow scrollbars: the channel list body, long settings panels.",
      },
    },
  },
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <ScrollArea className="h-48 w-56 rounded-md border">
      <div className="flex flex-col gap-2 p-3">
        {Array.from({ length: 20 }, (_, i) => (
          <span className="text-sm" key={i}>
            # channel-{i + 1}
          </span>
        ))}
      </div>
    </ScrollArea>
  ),
};
