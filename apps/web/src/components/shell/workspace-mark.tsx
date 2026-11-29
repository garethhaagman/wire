import { Avatar, AvatarFallback, AvatarImage, cn, getInitials } from "@wire/ui";

const SIZE_CLASS = {
  sm: "h-5 w-5 text-xs",
  md: "h-8 w-8 text-sm",
  lg: "h-9 w-9 text-sm",
} as const;

/**
 * Shared workspace / product mark: image when available, otherwise initials
 * via Avatar. Used by the switcher, workspace picker, and any future list.
 */
export function WorkspaceMark({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  src?: string | undefined;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}): React.JSX.Element {
  return (
    <Avatar className={cn("rounded-md", SIZE_CLASS[size], className)}>
      {src ? <AvatarImage alt={name} src={src} /> : null}
      <AvatarFallback className="bg-primary text-primary-foreground rounded-md font-semibold">
        {getInitials(name).slice(0, 1) || name.slice(0, 1).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
