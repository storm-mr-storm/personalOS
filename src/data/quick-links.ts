import {
  Bell,
  ChevronRight,
  ClipboardText,
  FileText,
  Notes,
  Search,
} from "@appica/icons-react";
import type { QuickLink } from "@/types";

export const quickLinks: QuickLink[] = [
  {
    id: "daily-brief",
    label: "Daily Brief",
    description: "AI generated summary",
    href: "/notes",
    icon: FileText,
  },
  {
    id: "notes-inbox",
    label: "Notes Inbox",
    description: "5 unprocessed notes",
    href: "/notes",
    icon: ClipboardText,
  },
  {
    id: "reminders",
    label: "Reminders",
    description: "3 upcoming",
    href: "/tasks",
    icon: Bell,
  },
  {
    id: "recent-notes",
    label: "Recent Notes",
    description: "Last 5 updated",
    href: "/notes",
    icon: Notes,
  },
  {
    id: "search",
    label: "Search",
    description: "Find anything",
    href: "/notes",
    icon: Search,
  },
];

export const quickLinkChevron = ChevronRight;
