"use client";

import Link from "next/link";
import { Button } from "@appica/ui-react/button";
import { Progress } from "@appica/ui-react/progress";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@appica/ui-react/tabs";
import { Briefcase } from "@appica/icons-react";
import { workProfiles } from "@/data/work";
import { CardShell } from "@/components/dashboard/card-shell";
import type { WorkDashboardData, WorkProfileData } from "@/lib/dashboard-repository/types";

interface WorkCardProps {
  profiles?: WorkDashboardData["profiles"];
  displayMode?: "compact" | "detailed";
}

const defaultProfiles = workProfiles.map((profile) => ({
  id: getDefaultWorkType(profile.id),
  label: profile.label,
  title: profile.label,
  heading: profile.heading,
  workType: getDefaultWorkType(profile.id),
  currentFocus: "",
  nextMilestone: "",
  activePriorities: [],
  risk: "",
  areas: profile.areas.map((area) => ({ ...area })),
})) as WorkDashboardData["profiles"];

export function WorkCard({
  profiles = defaultProfiles,
  displayMode = "compact",
}: WorkCardProps = {}) {
  return (
    <CardShell
      title="Job Overview"
      icon={Briefcase}
      contentClassName="px-0 pb-0"
      className="h-full overflow-hidden"
    >
      <Tabs
        defaultValue="full-time"
        variant="line"
        size="sm"
        className="w-full flex-col gap-0"
      >
        <div className="border-b border-border px-5">
          <TabsList
            aria-label="Work profile"
            className="self-start justify-start gap-6"
          >
            {profiles.map((profile) => (
              <TabsTrigger key={profile.id} value={profile.id}>
                {profile.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {profiles.map((profile) => (
          <TabsContent
            key={profile.id}
            value={profile.id}
            className="w-full px-5 py-4"
          >
            {displayMode === "compact" ? (
              <CompactProfile profile={profile} />
            ) : (
              <DetailedProfile profile={profile} />
            )}
            <div className="mt-5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-48"
                nativeButton={false}
                render={<Link href="/work" />}
              >
                View all work details
              </Button>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </CardShell>
  );
}

function CompactProfile({ profile }: { profile: WorkProfileData }) {
  return (
    <>
      <p className="mb-3 text-xs font-semibold uppercase tracking-normal text-foreground-intense">
        {profile.heading}
      </p>
      <ul className="divide-y divide-border">
        {profile.areas.map((area) => (
          <li key={area.id} className="py-3 first:pt-0">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium text-foreground-intense">
                {area.title}
              </p>
              <span className="shrink-0 text-sm text-foreground-muted">
                {area.progress}%
              </span>
            </div>
            {area.nextUp ? (
              <p className="mt-1 text-xs text-foreground-muted">
                Next: {area.nextUp}
              </p>
            ) : null}
            <Progress
              value={area.progress}
              aria-label={`${area.title} progress ${area.progress}%`}
              thickness={6}
              indicatorColor="var(--accent)"
              className="mt-2.5"
            />
          </li>
        ))}
      </ul>
    </>
  );
}

function DetailedProfile({ profile }: { profile: WorkProfileData }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-normal text-foreground-muted">
          {profile.heading}
        </p>
        <h3 className="mt-1 text-base font-semibold leading-6 text-foreground-intense">
          {profile.title}
        </h3>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <ProfileDetail label="Current Focus" value={profile.currentFocus} />
        <ProfileDetail label="Next Milestone" value={profile.nextMilestone} />
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-normal text-foreground-intense">
          Active Priorities
        </p>
        <ul className="mt-2 space-y-1.5 text-sm text-foreground-strong">
          {profile.activePriorities.map((priority) => (
            <li key={priority} className="flex gap-2">
              <span aria-hidden="true">•</span>
              <span>{priority}</span>
            </li>
          ))}
        </ul>
      </div>

      <ProfileDetail label="Risk" value={profile.risk} />

      <ul className="divide-y divide-border">
        {profile.areas.map((area) => (
          <li key={area.id} className="py-3 first:pt-0">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium text-foreground-intense">
                {area.title}
              </p>
              <span className="shrink-0 text-sm text-foreground-muted">
                {area.progress}%
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-foreground-strong">
              {area.tasks.map((task) => (
                <li key={task} className="flex gap-2">
                  <span aria-hidden="true">•</span>
                  <span>{task}</span>
                </li>
              ))}
            </ul>
            <Progress
              value={area.progress}
              aria-label={`${area.title} progress ${area.progress}%`}
              thickness={6}
              indicatorColor="var(--accent)"
              className="mt-2.5"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProfileDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-background-muted px-3 py-2.5">
      <p className="text-xs font-semibold uppercase tracking-normal text-foreground-muted">
        {label}
      </p>
      <p className="mt-1 text-sm leading-5 text-foreground-strong">{value}</p>
    </div>
  );
}

function getDefaultWorkType(value: string): WorkProfileData["workType"] {
  if (value === "full-time" || value === "side-hustle") return value;

  throw new Error(`Unsupported Work profile id: ${value}`);
}
