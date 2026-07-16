"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@appica/ui-react/checkbox";
import { Progress } from "@appica/ui-react/progress";
import { Barbell } from "@appica/icons-react";
import { todaysWorkout } from "@/data/command-center";
import { CardShell } from "@/components/dashboard/card-shell";
import type { FitnessDashboardData } from "@/lib/dashboard-repository/types";

interface WorkoutCardProps {
  workout?: FitnessDashboardData["workout"];
}

const defaultWorkout = createDefaultWorkout();

export function WorkoutCard({ workout = defaultWorkout }: WorkoutCardProps = {}) {
  const initialSteps = useMemo(
    () => workout.steps.map((step) => ({ ...step })),
    [workout.steps],
  );
  const [steps, setSteps] = useState(() => initialSteps);
  const completedCount = steps.filter((step) => step.completed).length;
  const totalSteps = steps.length;
  const progress = calculateProgress(completedCount, totalSteps);

  return (
    <CardShell
      title="Today’s Workout"
      icon={Barbell}
      action={<span className="text-sm text-foreground-muted">{workout.actionLabel}</span>}
    >
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-foreground-intense">
            {workout.title}
          </p>
          <p className="mt-1 text-xs text-foreground-muted">
            {workout.metadataLabel}
          </p>
        </div>
        <span className="shrink-0 text-sm text-foreground-muted">
          {completedCount}/{totalSteps} · {progress}%
        </span>
      </div>
      <Progress
        value={progress}
        aria-label={`Workout progress ${progress}%`}
        thickness={6}
        indicatorColor="var(--accent)"
      />
      <ul className="mt-4 divide-y divide-border">
        {steps.map((step) => (
          <li key={step.id} className="flex min-h-12 items-center gap-3">
            <Checkbox
              checked={step.completed}
              onCheckedChange={(checked) =>
                setSteps((currentSteps) =>
                  currentSteps.map((currentStep) =>
                    currentStep.id === step.id
                      ? { ...currentStep, completed: checked === true }
                      : currentStep,
                  ),
                )
              }
              aria-label={step.label}
              className="text-base"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground-intense">
                {step.label}
              </span>
              {step.detail ? (
                <span className="block text-xs text-foreground-muted">
                  {step.detail}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </CardShell>
  );
}

function createDefaultWorkout(): FitnessDashboardData["workout"] {
  const completedSteps = todaysWorkout.filter((step) => step.completed).length;

  return {
    id: "mock-workout",
    title: "Strength A",
    date: "2026-07-10",
    durationMinutes: 45,
    durationLabel: "45 min",
    equipment: ["Gym"],
    equipmentLabel: "Gym",
    intensity: "moderate",
    intensityLabel: "Moderate intensity",
    metadataLabel: "Moderate intensity · Gym",
    actionLabel: "Upper body · 45 min",
    steps: todaysWorkout.map((exercise) => ({
      id: exercise.id,
      label: exercise.name,
      detail: exercise.prescription,
      completed: exercise.completed,
    })),
    completedSteps,
    totalSteps: todaysWorkout.length,
    progress: calculateProgress(completedSteps, todaysWorkout.length),
    notes: "",
    modifications: "",
    completionSummary: "",
  };
}

function calculateProgress(completed: number, total: number) {
  if (total === 0) return 0;

  return Math.min(100, Math.round((completed / total) * 100));
}
