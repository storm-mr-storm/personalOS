"use client";

import Link from "next/link";
import { ChevronRight, FileDescription } from "@appica/icons-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@appica/ui-react/tabs";
import { notesDocumentGroups } from "@/data/command-center";
import { CardShell } from "@/components/dashboard/card-shell";
import type { WorkDashboardData } from "@/lib/dashboard-repository/types";

interface NotesDocumentsCardProps {
  recentFiles?: WorkDashboardData["recentFiles"];
}

export function NotesDocumentsCard({ recentFiles }: NotesDocumentsCardProps = {}) {
  return (
    <CardShell
      title="Notes and Documents"
      icon={FileDescription}
      action={
        <Link
          href="/notes"
          className="rounded-sm text-sm text-foreground-strong outline-none hover:text-foreground-intense focus-visible:ring-2 focus-visible:ring-ring"
        >
          View notes
        </Link>
      }
      contentClassName="px-0 pb-0"
    >
      {recentFiles ? <RecentFilesList files={recentFiles} /> : <MockFileTabs />}
    </CardShell>
  );
}

function MockFileTabs() {
  return (
    <Tabs
      defaultValue="notes"
      variant="line"
      size="sm"
      className="w-full flex-col gap-0"
    >
      <div className="border-b border-border px-5">
        <TabsList
          aria-label="Notes and documents"
          className="self-start justify-start gap-6"
        >
          {notesDocumentGroups.map((group) => (
            <TabsTrigger key={group.id} value={group.id}>
              {group.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {notesDocumentGroups.map((group) => (
        <TabsContent
          key={group.id}
          value={group.id}
          className="w-full px-5 py-4"
        >
          <ul className="divide-y divide-border">
            {group.items.map((item) => (
              <li key={item.id}>
                <Link
                  href="/notes"
                  className="group flex min-h-14 items-center gap-3 rounded-sm outline-none transition-colors hover:bg-background-subtle focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="rose-ink-icon-squircle grid size-9 shrink-0 place-items-center rounded-md">
                    <FileDescription size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground-intense">
                      {item.title}
                    </span>
                    <span className="mt-1 block truncate text-xs text-foreground-muted">
                      {item.type} · {item.updated}
                    </span>
                  </span>
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-foreground-muted transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </TabsContent>
      ))}
    </Tabs>
  );
}

function RecentFilesList({
  files,
}: {
  files: WorkDashboardData["recentFiles"];
}) {
  return (
    <div className="px-5 py-4">
      {files.length > 0 ? (
        <ul className="divide-y divide-border">
          {files.map((file) => (
            <li key={file.id}>
              <Link
                href="/notes"
                className="group flex min-h-14 items-center gap-3 rounded-sm outline-none transition-colors hover:bg-background-subtle focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="rose-ink-icon-squircle grid size-9 shrink-0 place-items-center rounded-md">
                  <FileDescription size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground-intense">
                    {file.fileName}
                  </span>
                  <span className="mt-1 block truncate text-xs text-foreground-muted">
                    {getFileTypeLabel(file.fileType)}
                    {file.updatedLabel ? ` · ${file.updatedLabel}` : ""}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  className="shrink-0 text-foreground-muted transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-md border border-border bg-background-muted px-3 py-4 text-sm text-foreground-muted">
          No recent Work files available.
        </p>
      )}
    </div>
  );
}

function getFileTypeLabel(
  fileType: WorkDashboardData["recentFiles"][number]["fileType"],
) {
  return fileType === "meeting-note" ? "Meeting note" : "Document";
}
