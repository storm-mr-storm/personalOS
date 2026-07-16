import type { IconComponent } from "@appica/icons-react";
import { cn } from "@/lib/utils";

interface CardShellProps {
  title: string;
  icon: IconComponent;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export function CardShell({
  title,
  icon: Icon,
  action,
  children,
  className,
  contentClassName,
}: CardShellProps) {
  return (
    <section
      className={cn(
        "rose-ink-card rounded-md border",
        className,
      )}
      aria-labelledby={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
    >
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border-muted bg-surface-raised/55 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <Icon
            className="text-accent"
            size={21}
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <h2
            id={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
            className="truncate text-lg font-semibold tracking-normal text-foreground-intense"
          >
            {title}
          </h2>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={cn("px-5 pb-5", contentClassName)}>{children}</div>
    </section>
  );
}
