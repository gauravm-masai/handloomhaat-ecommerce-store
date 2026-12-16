import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "accent";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-6 py-2 " +
  "text-base font-semibold transition-colors duration-150 " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "border border-peacock bg-peacock text-ivory hover:bg-tobacco hover:border-tobacco",
  secondary: "border border-peacock bg-transparent text-peacock hover:bg-sage",
  // The staff workspace's primary action, as approved in the access management wireframe.
  accent: "border border-madder bg-madder text-ivory hover:bg-tobacco hover:border-tobacco",
};

export function buttonClasses(variant: Variant = "primary", className?: string) {
  return cn(base, variants[variant], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  /** While true the button is disabled, so it cannot be submitted twice. Width is unchanged. */
  pending?: boolean;
  pendingLabel?: string;
};

/** One solid primary action per decision; secondary actions are outlined. */
export function Button({
  variant = "primary",
  pending = false,
  pendingLabel,
  className,
  children,
  type = "button",
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...rest}
    >
      {/* Both labels share one grid cell, so the width never changes while pending. */}
      <span className="grid">
        <span className={cn("col-start-1 row-start-1", pending && pendingLabel && "invisible")}>
          {children}
        </span>
        {pending && pendingLabel ? (
          <span className="col-start-1 row-start-1">{pendingLabel}</span>
        ) : null}
      </span>
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant };

/** A link that looks like a button, for navigation actions such as "Shop by weave". */
export function ButtonLink({ variant = "primary", className, ...rest }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, cn("no-underline", className))} {...rest} />;
}
