"use client";

import { Button } from "@appica/ui-react/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@appica/ui-react/tooltip";
import { useTheme } from "@appica/ui-react/hooks/use-theme";
import { Bell, Menu2, Moon, Plus, Sun } from "@appica/icons-react";
import { QuickCaptureDialog } from "@/components/dashboard/quick-capture-dialog";

interface TopHeaderProps {
  onOpenNavigation: () => void;
}

export function TopHeader({ onOpenNavigation }: TopHeaderProps) {
  const { mounted, resolvedTheme, setTheme } = useTheme();
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <header className="rose-ink-glass sticky top-0 z-20 border-b border-border px-3 py-3 sm:px-4 lg:px-5">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <div className="flex items-center gap-3 lg:hidden">
          <Button
            type="button"
            variant="outline"
            size="icon-md"
            aria-label="Open navigation"
            onClick={onOpenNavigation}
          >
            <Menu2 size={20} aria-hidden="true" />
          </Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground-intense">
              Command Center
            </p>
            <p className="truncate text-xs text-foreground-muted">Overview</p>
          </div>
        </div>

        <div className="hidden min-w-0 flex-1 justify-center lg:flex">
          <div className="text-center">
            <p className="text-base font-semibold text-foreground-intense">
              Good morning, Matthew
            </p>
            <p className="text-sm text-foreground-muted">
              Saturday, July 11, 2026
            </p>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-md"
                    aria-label={
                      isDark ? "Switch to light theme" : "Switch to dark theme"
                    }
                    onClick={() => setTheme(isDark ? "light" : "dark")}
                  />
                }
              >
                {isDark ? (
                  <Moon size={19} aria-hidden="true" />
                ) : (
                  <Sun size={19} aria-hidden="true" />
                )}
              </TooltipTrigger>
              <TooltipContent>Toggle theme</TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <QuickCaptureDialog>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="hidden min-w-40 justify-between sm:inline-flex"
            >
              <span>Quick Capture</span>
              <Plus size={18} aria-hidden="true" />
            </Button>
          </QuickCaptureDialog>

          <QuickCaptureDialog>
            <Button
              type="button"
              variant="outline"
              size="icon-md"
              className="sm:hidden"
              aria-label="Quick capture"
            >
              <Plus size={18} aria-hidden="true" />
            </Button>
          </QuickCaptureDialog>

          <button
            type="button"
            className="relative grid size-10 place-items-center rounded-md text-foreground-strong outline-none transition-colors hover:bg-background-muted hover:text-foreground-intense focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Notifications, 3 unread"
          >
            <Bell size={21} aria-hidden="true" />
            <span className="absolute right-1.5 top-1 grid size-5 place-items-center rounded-full bg-primary text-[10px] font-semibold leading-none text-primary-foreground">
              3
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
