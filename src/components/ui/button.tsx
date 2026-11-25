import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "sm";

const variantClass: Record<ButtonVariant, string> = {
  primary: "btn btn--primary",
  secondary: "btn btn--secondary",
  ghost: "btn btn--ghost",
  danger: "btn btn--danger",
};

/** Class string for <a>/<Link> elements that must look like a Button. Keep in sync with Button. */
export function buttonClassName(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  extra?: string,
): string {
  return [variantClass[variant], size === "sm" ? "btn--sm" : "", extra ?? ""]
    .filter(Boolean)
    .join(" ");
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Renders the button disabled with aria-busy; callers keep their own "Saving…" label. */
  loading?: boolean;
  children: ReactNode;
};

/**
 * Shared action hierarchy (Track 3 design unification).
 * - primary: the single main action per view/dialog (filled green, white text).
 * - secondary: supporting actions (surface, line border, ink text).
 * - ghost: tertiary / cancel-adjacent actions (transparent until hover).
 * - danger: destructive confirmations only (filled red, white text).
 * Sizes: md = 14px / 44px min-height (default); sm = 13px / 38px, dense
 * toolbars only. Never use the legacy *-primary-action / pos-complete-button
 * classes in new code; see the CSS alias rules in controls.css for migration.
 */
export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  className,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={buttonClassName(
        variant,
        size,
        [fullWidth ? "btn--block" : "", className ?? ""].filter(Boolean).join(" "),
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {children}
    </button>
  );
}
