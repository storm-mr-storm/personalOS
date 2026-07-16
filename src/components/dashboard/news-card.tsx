"use client";

import Link from "next/link";
import { News, Photo } from "@appica/icons-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@appica/ui-react/tabs";
import { newsStories } from "@/data/news";
import { CardShell } from "@/components/dashboard/card-shell";
import type { FinanceDashboardData } from "@/lib/dashboard-repository";

interface NewsCardProps {
  news?: FinanceDashboardData["news"];
}

export function NewsCard({ news = defaultNewsData }: NewsCardProps) {
  return (
    <CardShell
      title="News"
      icon={News}
      action={
        <Link
          href="/news"
          className="rounded-sm text-sm text-foreground-strong outline-none transition-colors hover:text-foreground-intense focus-visible:ring-2 focus-visible:ring-ring"
        >
          View all
        </Link>
      }
      className="h-full min-h-[286px]"
      contentClassName="px-0 pb-0"
    >
      <Tabs
        defaultValue="finance"
        variant="line"
        size="sm"
        className="w-full flex-col gap-0"
      >
        <div className="border-b border-border px-5">
          <TabsList
            aria-label="News category"
            className="self-start justify-start gap-6"
          >
            {news.categories.map((category) => (
              <TabsTrigger key={category.id} value={category.id}>
                {category.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {news.categories.map((category) => {
          const stories = news.storiesByCategory[category.id];

          return (
            <TabsContent
              key={category.id}
              value={category.id}
              className="w-full px-5 py-4"
            >
              <div className="space-y-4">
                {stories.length > 0 ? (
                  stories.map((story) => (
                    <Link
                      key={story.id}
                      href="/news"
                      className="group grid grid-cols-[minmax(76px,112px)_1fr] gap-4 rounded-md outline-none transition-colors hover:bg-background-subtle focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[120px_1fr]"
                    >
                      <span className="grid aspect-[1.55] min-h-16 place-items-center rounded-md bg-background-strong text-foreground-subtle transition-colors group-hover:bg-background-muted">
                        <Photo size={34} strokeWidth={1.5} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 py-0.5">
                        <span className="line-clamp-2 text-sm font-semibold leading-5 text-foreground-intense">
                          {story.headline}
                        </span>
                        <span className="mt-2 block truncate text-xs text-foreground-muted">
                          {story.publisher} · {story.timestamp}
                        </span>
                      </span>
                    </Link>
                  ))
                ) : (
                  <p className="rounded-md border border-border bg-background p-4 text-sm text-foreground-muted">
                    No demo stories for this category.
                  </p>
                )}
              </div>
              <p className="mt-4 border-t border-border pt-4 text-xs font-medium uppercase tracking-normal text-foreground-muted">
                {news.demoLabel}
              </p>
            </TabsContent>
          );
        })}
      </Tabs>
    </CardShell>
  );
}

const defaultNewsData = {
  categories: [
    { id: "finance", label: "Finance" },
    { id: "tech", label: "Tech" },
    { id: "politics", label: "Politics" },
  ],
  storiesByCategory: {
    finance: newsStories.map((story) => ({
      id: story.id,
      headline: story.headline,
      publisher: story.publisher,
      timestamp: story.timestamp,
      summary: "",
      category: "finance",
      order: story.rank,
    })),
    tech: [],
    politics: [],
  },
  storyCountByCategory: {
    finance: newsStories.length,
    tech: 0,
    politics: 0,
  },
  storyLimitPerCategory: newsStories.length,
  demoLabel: "Demo news",
} satisfies FinanceDashboardData["news"];
