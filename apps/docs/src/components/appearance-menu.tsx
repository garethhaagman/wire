import type { IconName } from "@wire/ui";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  useIcon,
} from "@wire/ui";
import type { AccentPresetId } from "@wire/ui-config";
import {
  ACCENT_PRESET_IDS,
  ACCENT_PRESETS,
  THEME_MODE_LABELS,
} from "@wire/ui-config";
import type { ThemeMode } from "@/lib/theme.js";
import { setAccent, setThemeMode, useAccent, useIsDark } from "@/lib/theme.js";

const MODES: ThemeMode[] = ["light", "dark"];

const MODE_ICONS: Record<ThemeMode, IconName> = { dark: "moon", light: "sun" };

/** Keeps the menu open, so the reader sees each choice take effect. */
const keepOpen = (event: Event): void => event.preventDefault();

const AccentSwatch = ({
  accent,
  mode,
}: {
  accent: AccentPresetId;
  mode: ThemeMode;
}): React.JSX.Element => {
  const { primary } = ACCENT_PRESETS[accent].colors;
  return (
    <span
      aria-hidden="true"
      className="border-border bg-foreground group-data-[state=checked]:ring-foreground group-data-[state=checked]:ring-offset-popover size-4 shrink-0 rounded-full border group-data-[state=checked]:ring-2 group-data-[state=checked]:ring-offset-2"
      style={
        primary
          ? { backgroundColor: primary[mode] ?? primary.light }
          : undefined
      }
    />
  );
};

/** Light or dark mode, and the accent color. */
export const AppearanceMenuItems = (): React.JSX.Element => {
  const Icon = useIcon();
  const mode: ThemeMode = useIsDark() ? "dark" : "light";
  const accent = useAccent();
  return (
    <>
      <DropdownMenuLabel>Appearance</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={mode}>
        {MODES.map((option) => (
          <DropdownMenuRadioItem
            className="data-[state=checked]:bg-accent pl-2 data-[state=checked]:font-medium [&>span:first-child]:hidden"
            key={option}
            onSelect={(event) => {
              keepOpen(event);
              setThemeMode(option);
            }}
            value={option}
          >
            <Icon name={MODE_ICONS[option]} />
            {THEME_MODE_LABELS[option]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Accent</DropdownMenuLabel>
      <DropdownMenuRadioGroup className="flex gap-1 px-1 pb-1" value={accent}>
        {ACCENT_PRESET_IDS.map((option) => (
          <DropdownMenuRadioItem
            aria-label={ACCENT_PRESETS[option].label}
            className="group size-8 justify-center rounded-full p-0 [&>span:first-child]:hidden"
            key={option}
            onSelect={(event) => {
              keepOpen(event);
              setAccent(option);
            }}
            title={ACCENT_PRESETS[option].label}
            value={option}
          >
            <AccentSwatch accent={option} mode={mode} />
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
};

/** For readers who are not signed in, who have no account menu to hold this. */
export const AppearanceMenu = (): React.JSX.Element => {
  const Icon = useIcon();
  const isDark = useIsDark();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Appearance"
          className="px-2"
          size="sm"
          variant="ghost"
        >
          <Icon name={isDark ? "moon" : "sun"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <AppearanceMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
