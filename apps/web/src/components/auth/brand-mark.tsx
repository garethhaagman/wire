import { baseUiConfig } from "@wire/ui-config";

/**
 * Product mark from the base config, full logo+wordmark lockup if an org has
 * uploaded one. Used on pre-org surfaces (login, signup, workspace picker)
 * where no workspace theme is loaded yet.
 */
export function BrandMark(): React.JSX.Element {
  const { productName, logo } = baseUiConfig.branding;

  if (logo.full) {
    return (
      // biome-ignore lint/correctness/useImageSize: org-provided logo of unknown aspect ratio; h-6 w-auto preserves it, a fixed width would distort it
      <img alt={productName} className="h-6 w-auto" src={logo.full} />
    );
  }

  return (
    <span
      aria-label={productName}
      className="border-border bg-card text-foreground flex h-14 w-14 items-center justify-center rounded-xl border shadow-sm"
      role="img"
    >
      <svg
        aria-hidden="true"
        className="h-8 w-8"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.4"
        viewBox="0 0 24 24"
      >
        <path d="M3 8h5c4 0 4 8 8 8h5" />
        <path d="M3 16h5c1.6 0 2.5-1.3 3.3-2.8M12.7 10.8C13.5 9.3 14.4 8 16 8h5" />
      </svg>
    </span>
  );
}
