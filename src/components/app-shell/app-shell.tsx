"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { MobileNavigation } from "@/components/app-shell/mobile-navigation";
import { TopHeader } from "@/components/app-shell/top-header";
import { getSectionFromPath } from "@/lib/navigation";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const activeSection = getSectionFromPath(pathname);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  return (
    <div className="rose-ink-shell min-h-dvh text-foreground-intense">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-raised focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground-intense focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <AppSidebar
          activeSection={activeSection}
          className="sticky top-0 hidden shrink-0 self-start lg:flex"
        />
        <MobileNavigation
          activeSection={activeSection}
          open={isMobileNavOpen}
          onOpenChange={setIsMobileNavOpen}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopHeader onOpenNavigation={() => setIsMobileNavOpen(true)} />
          <main
            id="main-content"
            className="flex-1 px-3 pb-4 sm:px-4 lg:px-5"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
