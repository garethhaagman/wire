import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog.js";

const meta = {
  title: "Dialog",
  component: Dialog,
  parameters: {
    docs: {
      description: {
        component:
          "Modal surface for focused tasks: confirming destructive actions, the user profile/settings menu.",
      },
    },
  },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Remove agent</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove @oncall-bot?</DialogTitle>
          <DialogDescription>
            This agent will stop responding in every channel it's a member of.
            This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline">Cancel</Button>
          <Button variant="destructive">Remove agent</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

/** The user-profile menu use case: settings link + preference controls, no destructive action. */
export const ProfileMenu: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost">Open profile menu</Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Dana Kim</DialogTitle>
          <DialogDescription>dana@wire.chat</DialogDescription>
        </DialogHeader>
        <Button className="justify-start" variant="ghost">
          Settings
        </Button>
      </DialogContent>
    </Dialog>
  ),
};
