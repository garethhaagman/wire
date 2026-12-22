import { Button, useIcon } from "@wire/ui";
import { useEffect, useState } from "react";

const COPIED_MESSAGE_MS = 2000;

export const CopyButton = ({
  label = "Copy",
  text,
  variant = "ghost",
}: {
  label?: string;
  text: string;
  variant?: "ghost" | "outline";
}): React.JSX.Element => {
  const Icon = useIcon();
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) {
      return;
    }
    const timer = setTimeout(() => setIsCopied(false), COPIED_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const message = isCopied ? "Copied" : label;

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(text);
    setIsCopied(true);
  };

  return (
    <Button
      className="text-muted-foreground h-7 shrink-0 px-2"
      onClick={() => {
        // Without clipboard permission the text can still be selected by hand.
        copy().catch(() => setIsCopied(false));
      }}
      size="sm"
      variant={variant}
    >
      <Icon name={isCopied ? "check" : "copy"} />
      <span aria-live="polite">{message}</span>
    </Button>
  );
};
