import type { ReactNode } from "react";
import { AuthShader } from "./auth-shader.js";
import { BrandMark } from "./brand-mark.js";

/**
 * Full-bleed auth screen: a fixed-dark form column on the left (`.auth-panel`,
 * see globals.css - deliberately independent of the user/org theme, like the
 * shader itself), shader panel flush on the right (hidden below lg).
 * Renders against the base config - no org is known until after sign-in.
 */
export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}): React.JSX.Element {
  return (
    <main className="auth-panel grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="flex flex-col items-center px-6 py-12 sm:px-12">
        <div className="flex w-full max-w-sm flex-1 flex-col">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <BrandMark />

            <h1 className="mt-6 text-3xl font-semibold tracking-tight">
              {title}
            </h1>
            {description ? (
              <div className="auth-panel-muted mt-2 text-sm">{description}</div>
            ) : null}

            <div className="mt-8 w-full text-left">{children}</div>
          </div>

          {footer ? (
            <div className="auth-panel-faint pt-8 text-center text-xs">
              {footer}
            </div>
          ) : null}
        </div>
      </section>

      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh">
        <AuthShader className="h-full" />
      </div>
    </main>
  );
}
