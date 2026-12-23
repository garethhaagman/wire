import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "./button.js";
import { useIcon } from "./icon-pack.js";
import {
  SpotlightDialog,
  SpotlightGroup,
  SpotlightMessage,
  SpotlightResult,
} from "./spotlight.js";

const CHANNELS = [
  { name: "general", topic: "Company-wide announcements" },
  { name: "launch-week", topic: "Dates, owners and blockers" },
  { name: "support-triage", topic: "Tickets the support agent escalates" },
];

const SpotlightDemo = ({
  initialQuery,
}: {
  initialQuery: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  const [isOpen, setIsOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const matches = CHANNELS.filter(({ name }) => name.includes(query));
  const close = (): void => setIsOpen(false);
  const open = (): void => setIsOpen(true);

  return (
    <>
      <Button onClick={open} variant="outline">
        Search
      </Button>
      <SpotlightDialog
        hint="Jump to a channel"
        onOpenChange={setIsOpen}
        onQueryChange={setQuery}
        open={isOpen}
        placeholder="Search channels"
        query={query}
      >
        {query === "" ? (
          <SpotlightMessage>Start typing to search.</SpotlightMessage>
        ) : null}
        {query !== "" && matches.length === 0 ? (
          <SpotlightMessage>No channels match your search.</SpotlightMessage>
        ) : null}
        {query !== "" && matches.length > 0 ? (
          <SpotlightGroup title="Channels">
            {matches.map(({ name, topic }) => (
              <SpotlightResult
                description={topic}
                icon={
                  <Icon className="text-muted-foreground h-4 w-4" name="hash" />
                }
                key={name}
                label={name}
                onSelect={close}
              />
            ))}
          </SpotlightGroup>
        ) : null}
      </SpotlightDialog>
    </>
  );
};

const meta = {
  title: "Spotlight",
  component: SpotlightDemo,
  parameters: {
    docs: {
      description: {
        component:
          "Search dialog used by workspace search in the web app and by the docs site. Up and down move between results, and Enter opens the first one.",
      },
    },
  },
} satisfies Meta<typeof SpotlightDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Results: Story = { args: { initialQuery: "l" } };

export const Empty: Story = { args: { initialQuery: "" } };

export const NoMatches: Story = { args: { initialQuery: "payroll" } };
