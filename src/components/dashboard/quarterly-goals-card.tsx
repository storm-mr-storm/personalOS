import { Progress } from "@appica/ui-react/progress";
import { Trophy } from "@appica/icons-react";
import { CardShell } from "@/components/dashboard/card-shell";
import type { QuarterlyGoalData } from "@/lib/dashboard-repository";

interface QuarterlyGoalsCardProps {
  goals: QuarterlyGoalData[];
}

export function QuarterlyGoalsCard({ goals }: QuarterlyGoalsCardProps) {
  return (
    <CardShell title="Quarterly Goals" icon={Trophy}>
      <ul className="space-y-5">
        {goals.map((goal) => (
          <li key={goal.id}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground-intense">
                  {goal.title}
                </p>
                <p className="mt-1 text-xs text-foreground-muted">
                  {goal.description}
                </p>
                <p className="mt-1 text-xs text-foreground-muted">
                  {goal.statusLabel} · {goal.nextMilestone}
                </p>
              </div>
              <span className="shrink-0 text-sm text-foreground-muted">
                {goal.progress}%
              </span>
            </div>
            <Progress
              value={goal.progress}
              aria-label={`${goal.title}: ${goal.progress}%`}
              thickness={6}
              indicatorColor="var(--accent)"
              className="mt-3"
            />
          </li>
        ))}
      </ul>
    </CardShell>
  );
}
