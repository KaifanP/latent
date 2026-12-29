import type { SVGProps } from "react";

interface Props extends SVGProps<SVGSVGElement> {
  filled?: boolean;
}

export function SfIcon({ className = "", filled, children, width = 16, height = 16, ...props }: Props) {
  return (
    <svg
      className={className}
      width={width}
      height={height}
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth={filled ? 0 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}
