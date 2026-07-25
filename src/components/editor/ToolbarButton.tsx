import type { ButtonHTMLAttributes, ReactNode } from "react";

type ToolbarButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label"
> & {
  label: string;
  active?: boolean;
  children: ReactNode;
};

export function ToolbarButton({
  label,
  active,
  className = "",
  children,
  ...buttonProps
}: ToolbarButtonProps) {
  return (
    <button
      {...buttonProps}
      className={`ribbon-button ${active ? "active" : ""} ${className}`.trim()}
      type="button"
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={buttonProps.title ?? label}
    >
      {children}
    </button>
  );
}
