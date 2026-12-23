import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button.js";
import { ICON_NAMES, useIcon } from "./icon-pack.js";

const IconGallery = (): React.JSX.Element => {
  const Icon = useIcon();
  return (
    <ul className="grid grid-cols-4 gap-4 text-xs">
      {ICON_NAMES.map((name) => (
        <li className="flex items-center gap-2" key={name}>
          <Icon className="size-4 shrink-0" name={name} />
          {name}
        </li>
      ))}
    </ul>
  );
};

const SendButton = (): React.JSX.Element => {
  const Icon = useIcon();
  return (
    <Button>
      <Icon name="send" />
      Send message
    </Button>
  );
};

const meta = {
  title: "Icons",
  component: IconGallery,
  parameters: {
    docs: {
      description: {
        component:
          "Every icon name the configured icon pack resolves. Render icons through useIcon() so an org can swap the pack.",
      },
    },
  },
} satisfies Meta<typeof IconGallery>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllIcons: Story = {};

/** Button sizes its own icon, so the call site passes no class. */
export const InsideButton: Story = { render: () => <SendButton /> };
