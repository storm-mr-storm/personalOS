import Link from "next/link";
import { Bolt, ChevronRight, User } from "@appica/icons-react";
import {
  primaryNavigation,
  secondaryNavigation,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";
import type { AppSection, NavItem } from "@/types";

interface AppSidebarProps {
  activeSection: AppSection;
  className?: string;
  onNavigate?: () => void;
}

export function AppSidebar({
  activeSection,
  className,
  onNavigate,
}: AppSidebarProps) {
  return (
    <aside
      className={cn(
        "rose-ink-sidebar flex h-dvh w-[220px] flex-col border-r border-border px-4 py-4",
        className,
      )}
      aria-label="Primary"
    >
      <div className="flex items-center gap-2 px-0.5">
        <div className="rose-ink-mark grid size-12 shrink-0 place-items-center rounded-md border shadow-xs">
          <Bolt size={24} strokeWidth={2.2} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold tracking-normal text-foreground-intense">
            Command Center
          </p>
          <p className="truncate text-xs text-foreground-muted">
            Focus. Execute. Grow.
          </p>
        </div>
      </div>

      <nav className="mt-9 flex flex-1 flex-col" aria-label="Main navigation">
        <NavigationList
          items={primaryNavigation}
          activeSection={activeSection}
          onNavigate={onNavigate}
        />

        <div className="mt-auto border-t border-border pt-5">
          <NavigationList
            items={secondaryNavigation}
            activeSection={activeSection}
            onNavigate={onNavigate}
          />
        </div>
      </nav>

      <Link
        href="/settings"
        onClick={onNavigate}
        className="mt-6 flex min-h-14 items-center gap-3 rounded-md border border-border bg-surface-raised px-3 py-2 text-left shadow-xs outline-none transition-[background-color,border-color,transform] hover:-translate-y-px hover:border-border-strong hover:bg-background-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-background-strong text-foreground-muted">
          <User size={20} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground-intense">
            Matthew Storm
          </span>
          <span className="block truncate text-xs text-foreground-muted">
            View profile
          </span>
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </aside>
  );
}

function NavigationList({
  items,
  activeSection,
  onNavigate,
}: {
  items: NavItem[];
  activeSection: AppSection;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.section === activeSection;

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-accent-soft font-semibold text-foreground-intense shadow-xs [&_svg]:text-accent"
                  : "text-foreground-strong hover:bg-background-muted hover:text-foreground-intense",
              )}
            >
              <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
