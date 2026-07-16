import { CardShell } from "@/components/dashboard/card-shell";
import { sectionCopy } from "@/lib/placeholders";
import {
  primaryNavigation,
  secondaryNavigation,
} from "@/lib/navigation";
import type { AppSection } from "@/types";

interface PageContainerProps {
  section: Exclude<AppSection, "overview">;
}

export function PageContainer({ section }: PageContainerProps) {
  const copy = sectionCopy[section];
  const navItem = [...primaryNavigation, ...secondaryNavigation].find(
    (item) => item.section === section,
  );
  const Icon = navItem?.icon ?? primaryNavigation[0].icon;

  return (
    <div className="mx-auto w-full max-w-[1480px] py-3">
      <CardShell title={copy.title} icon={Icon} className="min-h-[calc(100dvh-104px)]">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.78fr)_minmax(280px,0.22fr)]">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-normal text-foreground-muted">
              {copy.kicker}
            </p>
            <h1 className="max-w-3xl text-3xl font-semibold tracking-normal text-foreground-intense">
              {copy.title}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-foreground-strong">
              {copy.description}
            </p>
          </div>
          <div className="rounded-md border border-border bg-accent-faint p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-normal text-foreground-muted">
              Status
            </p>
            <p className="mt-2 text-sm font-medium text-foreground-intense">
              Prototype surface
            </p>
            <p className="mt-1 text-sm text-foreground-muted">
              Local placeholder data only
            </p>
          </div>
        </div>
      </CardShell>
    </div>
  );
}
