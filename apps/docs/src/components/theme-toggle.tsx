import { Button, useIcon } from "@wire/ui";
import { setThemeMode, useIsDark } from "@/lib/theme.js";

export const ThemeToggle = (): React.JSX.Element => {
  const Icon = useIcon();
  const isDark = useIsDark();
  return (
    <Button
      aria-label={isDark ? "Use light theme" : "Use dark theme"}
      className="px-2"
      onClick={() => setThemeMode(isDark ? "light" : "dark")}
      size="sm"
      variant="ghost"
    >
      <Icon name={isDark ? "sun" : "moon"} />
    </Button>
  );
};
