import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type WidgetTone = "solid" | "tint" | "accent" | "glass";
type WidgetSize = "sm" | "md" | "lg";

export function widgetClass({
  size = "md",
  tone = "solid",
  interactive = false,
  photo = false,
  className,
}: {
  size?: WidgetSize;
  tone?: WidgetTone;
  interactive?: boolean;
  photo?: boolean;
  className?: string;
} = {}) {
  return cn(
    "widget",
    size === "sm" && "widget-sm",
    size === "md" && "widget-md",
    size === "lg" && "widget-lg",
    tone === "tint" && "widget-tint",
    tone === "accent" && "widget-accent",
    tone === "glass" && "widget-glass",
    photo && "widget-photo",
    interactive && "widget-interactive",
    className,
  );
}

export function Widget({
  size = "md",
  tone = "solid",
  interactive = false,
  photo = false,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  size?: WidgetSize;
  tone?: WidgetTone;
  interactive?: boolean;
  photo?: boolean;
}) {
  return (
    <div className={widgetClass({ size, tone, interactive, photo, className })} {...props}>
      {children}
    </div>
  );
}

export function GlanceWidget({
  kicker,
  value,
  caption,
  delay = 0,
  className,
}: {
  kicker: string;
  value: ReactNode;
  caption: string;
  delay?: number;
  className?: string;
}) {
  return (
    <Widget size="sm" className={cn("widget-enter", className)} style={{ animationDelay: `${delay}ms` }}>
      <p className="widget-kicker">{kicker}</p>
      <p className="widget-value">{value}</p>
      <p className="widget-caption">{caption}</p>
    </Widget>
  );
}
