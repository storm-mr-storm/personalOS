import { Progress } from "@appica/ui-react/progress";
import type { WorkArea } from "@/types";

export function WorkFocusCard({ area }: { area: WorkArea }) {
  return (
    <article className="flex min-h-[222px] flex-col rounded-md border border-border bg-background px-4 py-3.5 shadow-xs">
      <h3 className="text-sm font-semibold leading-5 text-foreground-intense">
        {area.title}
      </h3>

      <ul className="mt-3 space-y-1.5 text-xs text-foreground-strong">
        {area.tasks.map((task) => (
          <li key={task} className="flex gap-2">
            <span aria-hidden="true">•</span>
            <span>{task}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto border-t border-border pt-3">
        <p className="text-xs font-semibold text-foreground-intense">
          Next up:
        </p>
        <p className="mt-1 text-xs text-foreground-strong">{area.nextUp}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-foreground-muted">Progress</span>
          <span className="text-xs text-foreground-muted">
            {area.progress}%
          </span>
        </div>
        <Progress
          value={area.progress}
          aria-label={`${area.title} progress ${area.progress}%`}
          thickness={6}
          indicatorColor="var(--accent)"
          className="mt-1.5"
        />
      </div>
    </article>
  );
}
