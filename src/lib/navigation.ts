import {
  Archive,
  Bell,
  Briefcase,
  Calendar,
  Checklist,
  FileText,
  Home,
  News,
  Settings,
  Target,
  Utensils,
} from "@appica/icons-react";
import type { AppSection, NavItem } from "@/types";

export const primaryNavigation: NavItem[] = [
  { label: "Overview", href: "/", section: "overview", icon: Home },
  { label: "News", href: "/news", section: "news", icon: News },
  { label: "Work", href: "/work", section: "work", icon: Briefcase },
  {
    label: "Daily Tasks",
    href: "/tasks",
    section: "tasks",
    icon: Checklist,
  },
  {
    label: "Nutrition",
    href: "/nutrition",
    section: "nutrition",
    icon: Utensils,
  },
  {
    label: "Calendar",
    href: "/calendar",
    section: "calendar",
    icon: Calendar,
  },
  { label: "Life Goals", href: "/goals", section: "goals", icon: Target },
];

export const secondaryNavigation: NavItem[] = [
  { label: "Notes", href: "/notes", section: "notes", icon: FileText },
  { label: "Archive", href: "/archive", section: "archive", icon: Archive },
  {
    label: "Settings",
    href: "/settings",
    section: "settings",
    icon: Settings,
  },
];

export const notificationIcon = Bell;

export function getSectionFromPath(pathname: string): AppSection {
  if (pathname === "/") return "overview";

  const segment = pathname.split("/").filter(Boolean)[0];

  switch (segment) {
    case "news":
    case "work":
    case "tasks":
    case "nutrition":
    case "calendar":
    case "goals":
    case "notes":
    case "archive":
    case "settings":
      return segment;
    default:
      return "overview";
  }
}
