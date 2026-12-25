import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  loading?: boolean;
};

export function Button({ variant = "primary", loading, className, children, disabled, ...rest }: Props) {
  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold",
        "transition-all duration-150 active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none",
        variant === "primary" &&
        "bg-forest-800 text-white shadow-card hover:bg-forest-700 hover:shadow-elevated",
        variant === "secondary" &&
        "bg-surface text-ink-950 border border-border-default hover:border-border-strong hover:bg-surface-subtle",
        variant === "ghost" && "text-ink-700 hover:bg-surface-subtle",
        className
      )}
      {...rest}
    >
      {loading && (
        <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      )}
      {children}
    </button>
  );
}