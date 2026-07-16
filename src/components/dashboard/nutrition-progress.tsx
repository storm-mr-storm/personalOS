import { Bottle, Utensils, Walk } from "@appica/icons-react";
import { Progress } from "@appica/ui-react/progress";
import { nutritionHabits } from "@/data/nutrition";
import type { FitnessDashboardData } from "@/lib/dashboard-repository/types";

interface NutritionProgressProps {
  metrics?: FitnessDashboardData["nutrition"]["metrics"];
}

export function NutritionProgress({ metrics }: NutritionProgressProps = {}) {
  const items = metrics ?? nutritionHabits;

  return (
    <ul className="space-y-4">
      {items.map((item) => {
        const Icon = "icon" in item ? item.icon : getMetricIcon(item.id);

        return (
          <li key={item.id} className="grid grid-cols-[22px_1fr] gap-x-3">
            <Icon
              size={19}
              strokeWidth={1.7}
              className="mt-0.5 text-foreground-muted"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-medium text-foreground-strong">
                  {item.label}
                </p>
                <span className="shrink-0 text-sm text-foreground-muted">
                  {"valueLabel" in item ? item.valueLabel : item.displayValue}
                </span>
              </div>
              <Progress
                value={Math.min(100, item.progress)}
                aria-label={`${item.label}: ${
                  "valueLabel" in item ? item.valueLabel : item.displayValue
                }`}
                thickness={6}
                indicatorColor="var(--accent)"
                className="mt-2"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function getMetricIcon(metricId: FitnessDashboardData["nutrition"]["metrics"][number]["id"]) {
  switch (metricId) {
    case "water":
      return Bottle;
    case "steps":
      return Walk;
    case "protein":
    case "calories":
      return Utensils;
  }
}
