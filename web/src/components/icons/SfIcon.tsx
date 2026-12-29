import { cn } from "@/lib/utils";
import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { filled?: boolean };

export function SfIcon({ className, filled, ...props }: Props) {
  return (
    <svg
      className={cn(
        filled ? "fill-current stroke-none" : "fill-none stroke-current [stroke-width:1.5] [stroke-linecap:round] [stroke-linejoin:round]",
        className,
      )}
      viewBox="0 0 24 24"
      aria-hidden
      {...props}
    />
  );
}
