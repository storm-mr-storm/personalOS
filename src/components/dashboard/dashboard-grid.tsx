import { FitnessDashboardSection } from "@/components/dashboard/fitness-dashboard-section";
import { FinanceDashboardSection } from "@/components/dashboard/finance-dashboard-section";
import { GoalsDashboardSection } from "@/components/dashboard/goals-dashboard-section";
import { TodayDashboardSection } from "@/components/dashboard/today-dashboard-section";
import { WorkDashboardSection } from "@/components/dashboard/work-dashboard-section";

export async function DashboardGrid() {
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-8 py-4 pb-10">
      <TodayDashboardSection />

      <WorkDashboardSection />

      <FitnessDashboardSection />

      <FinanceDashboardSection />

      <GoalsDashboardSection />
    </div>
  );
}
