import type { TextareaHTMLAttributes } from "react";
import { forwardRef } from "react";
import { cn } from "./cn.js";

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      "border-border bg-card text-foreground placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:border-foreground focus-visible:ring-ring/10 aria-[invalid=true]:border-destructive flex min-h-20 w-full rounded-md border px-3 py-2 text-sm transition-[border-color,box-shadow] focus-visible:ring-4 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = "Textarea";
