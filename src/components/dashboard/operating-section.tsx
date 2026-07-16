import type { IconComponent } from "@appica/icons-react";

interface OperatingSectionProps {
  id: string;
  title: string;
  summary: React.ReactNode;
  icon: IconComponent;
  children: React.ReactNode;
}

export function OperatingSection({
  id,
  title,
  summary,
  icon: Icon,
  children,
}: OperatingSectionProps) {
  return (
    <section id={id} className="scroll-mt-24" aria-labelledby={`${id}-title`}>
      <div className="mb-3 flex items-center justify-between gap-4 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rose-ink-icon-squircle grid size-9 shrink-0 place-items-center rounded-md">
            <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h2
            id={`${id}-title`}
            className="truncate text-xl font-semibold text-foreground-intense"
          >
            {title}
          </h2>
        </div>
        <p className="shrink-0 text-sm text-foreground-muted">{summary}</p>
      </div>
      <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] [&>section]:h-full">
        {children}
      </div>
    </section>
  );
}
