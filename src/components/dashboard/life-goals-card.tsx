import Link from "next/link";
import { Button } from "@appica/ui-react/button";
import {
  Car,
  Home,
  Language,
  Run,
  Target,
  Wallet,
  type IconComponent,
} from "@appica/icons-react";
import { CardShell } from "@/components/dashboard/card-shell";
import type { LifeGoalData } from "@/lib/dashboard-repository";

interface LifeGoalsCardProps {
  goals: LifeGoalData[];
}

const categoryIcons: Record<string, IconComponent> = {
  lifestyle: Car,
  home: Home,
  education: Language,
  fitness: Run,
  financial: Wallet,
  creative: Target,
};

export function LifeGoalsCard({ goals }: LifeGoalsCardProps) {
  return (
    <CardShell
      title="Life Goals"
      icon={Target}
      className="flex h-full min-h-[318px] flex-col"
      contentClassName="flex flex-1 flex-col"
    >
      <ul className="space-y-4">
        {goals.map((goal) => {
          const Icon = categoryIcons[goal.category] ?? Target;

          return (
            <li key={goal.id} className="grid grid-cols-[32px_1fr] gap-3">
              <span className="rose-ink-icon-squircle grid size-8 place-items-center rounded-md">
                <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <div className="min-w-0 self-center">
                <p className="truncate text-sm font-medium text-foreground-strong">
                  {goal.title}
                </p>
                <p className="mt-1 truncate text-xs text-foreground-muted">
                  {goal.categoryLabel}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-36"
          nativeButton={false}
          render={<Link href="/goals" />}
        >
          View all goals
        </Button>
      </div>
    </CardShell>
  );
}
