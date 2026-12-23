import { baseUiConfig } from "@wire/ui-config";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";

const brandMarkVariants = cva(
  "border-border bg-card text-foreground flex shrink-0 items-center justify-center border shadow-sm",
  {
    variants: {
      size: {
        default: "h-14 w-14 rounded-xl [&_svg]:size-8",
        sm: "h-8 w-8 rounded-md [&_svg]:size-5",
      },
    },
    defaultVariants: { size: "default" },
  }
);

export type BrandMarkProps = VariantProps<typeof brandMarkVariants>;

/**
 * Product mark from the base config, full logo+wordmark lockup if an org has
 * uploaded one. Used on surfaces with no workspace theme loaded (login,
 * signup, workspace picker, docs site).
 */
export function BrandMark({ size }: BrandMarkProps): React.JSX.Element {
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
      className={brandMarkVariants({ size })}
      role="img"
    >
      <svg
        aria-hidden="true"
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
