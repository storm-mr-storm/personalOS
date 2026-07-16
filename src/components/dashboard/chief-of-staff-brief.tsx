import {
  Barbell,
  Briefcase,
  Clock,
  Sparkles,
  User,
  Wallet,
} from "@appica/icons-react";
import type { IconComponent } from "@appica/icons-react";
import { briefPriorities } from "@/data/command-center";
import { CardShell } from "@/components/dashboard/card-shell";
import type { BriefPriority } from "@/types";
import type { TodayBriefData } from "@/lib/dashboard-repository/types";

const categoryIcons: Record<BriefPriority["category"], IconComponent> = {
  work: Briefcase,
  fitness: Barbell,
  finance: Wallet,
  personal: User,
};

const defaultBrief: TodayBriefData = {
  headline: "Keep the morning focused and leave the evening light.",
  detail:
    "The roadmap decision is today's highest-leverage work. Training and the monthly cash review both fit after the core work block.",
  priorities: briefPriorities,
};

export function ChiefOfStaffBrief({
  brief = defaultBrief,
}: {
  brief?: TodayBriefData;
}) {
  return (
    <CardShell
      title="Chief of Staff Brief"
      icon={Sparkles}
      action={
        <span className="flex items-center gap-2 text-xs text-foreground-muted">
          <Clock size={15} aria-hidden="true" />
          Updated 7:15 AM
        </span>
      }
      className="overflow-hidden"
    >
      <div className="grid gap-5 xl:grid-cols-[0.72fr_1.28fr] xl:items-start">
        <div>
          <p className="text-base font-semibold leading-6 text-foreground-intense">
            {brief.headline}
          </p>
          {brief.detail ? (
            <p className="mt-2 max-w-xl text-sm leading-6 text-foreground-strong">
              {brief.detail}
            </p>
          ) : null}
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4">
            <div>
              <dt className="text-xs text-foreground-muted">Focus time</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground-intense">
                2h 30m
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Meetings</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground-intense">
                2 today
              </dd>
            </div>
            <div>
              <dt className="text-xs text-foreground-muted">Open tasks</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground-intense">
                4 items
              </dd>
            </div>
          </dl>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase text-foreground-intense">
            Priority sequence
          </h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {brief.priorities.map((priority) => {
              const Icon = categoryIcons[priority.category];

              return (
                <li
                  key={priority.id}
                  className="flex min-h-20 gap-3 rounded-md bg-background-muted p-3"
                >
                  <span className="rose-ink-icon-squircle grid size-8 shrink-0 place-items-center rounded-md">
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-5 text-foreground-intense">
                      {priority.label}
                    </span>
                    <span className="mt-1 block text-xs leading-4 text-foreground-muted">
                      {priority.detail}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </CardShell>
  );
}
