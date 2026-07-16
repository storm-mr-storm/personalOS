import Link from "next/link";
import { Link as LinkIcon } from "@appica/icons-react";
import { quickLinkChevron, quickLinks } from "@/data/quick-links";
import { CardShell } from "@/components/dashboard/card-shell";

export function QuickLinksCard() {
  const Chevron = quickLinkChevron;

  return (
    <CardShell title="Quick Links" icon={LinkIcon}>
      <div className="grid gap-3 sm:grid-cols-2 min-[1400px]:grid-cols-5">
        {quickLinks.map((link) => {
          const Icon = link.icon;

          return (
            <Link
              key={link.id}
              href={link.href}
              className="group flex min-h-16 items-center gap-3 rounded-md bg-background-muted px-4 py-3 outline-none transition-colors hover:bg-background-strong focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon
                size={22}
                strokeWidth={1.7}
                className="shrink-0 text-foreground-intense"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground-intense">
                  {link.label}
                </span>
                <span className="block truncate text-xs text-foreground-muted">
                  {link.description}
                </span>
              </span>
              <Chevron
                size={16}
                className="shrink-0 text-foreground-muted transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </CardShell>
  );
}
