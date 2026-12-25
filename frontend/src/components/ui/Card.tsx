import clsx from "clsx";
import type { HTMLAttributes } from "react";

export function Card({
  className,
  interactive,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={clsx(
        "rounded-card border border-border-default bg-surface p-6 shadow-card",
        interactive && "card-hover",
        className
      )}
      {...rest}
    />
  );
}