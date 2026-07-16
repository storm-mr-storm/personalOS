interface TodaySourceIndicatorProps {
  source: "mock" | "obsidian";
}

export function TodaySourceIndicator({ source }: TodaySourceIndicatorProps) {
  if (process.env.NODE_ENV === "production") return null;

  return (
    <span className="ml-2 rounded-sm border border-border px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-normal text-foreground-muted">
      {source === "obsidian" ? "Obsidian" : "Mock"}
    </span>
  );
}
