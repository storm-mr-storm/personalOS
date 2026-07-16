"use client";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@appica/ui-react/drawer";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import type { AppSection } from "@/types";

interface MobileNavigationProps {
  activeSection: AppSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileNavigation({
  activeSection,
  open,
  onOpenChange,
}: MobileNavigationProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} side="left">
      <DrawerContent
        aria-label="Navigation"
        className="w-[min(86vw,232px)] p-0"
        closeButton
        backdrop
      >
        <DrawerTitle className="sr-only">Navigation</DrawerTitle>
        <DrawerDescription className="sr-only">
          Command Center navigation
        </DrawerDescription>
        <AppSidebar
          activeSection={activeSection}
          className="flex h-dvh w-full border-r-0"
          onNavigate={() => onOpenChange(false)}
        />
      </DrawerContent>
    </Drawer>
  );
}
