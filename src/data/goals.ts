import { Car, Home, Language, Run, Wallet } from "@appica/icons-react";
import type { LifeGoal } from "@/types";

export const lifeGoals: LifeGoal[] = [
  { id: "porsche", name: "Porsche 911 Turbo", progress: 35, icon: Car },
  { id: "vacation-home", name: "Buy Vacation Home", progress: 15, icon: Home },
  {
    id: "financial-freedom",
    name: "Financial Freedom",
    progress: 40,
    icon: Wallet,
  },
  { id: "learn-italian", name: "Learn Italian", progress: 20, icon: Language },
  { id: "marathon", name: "Run a Marathon", progress: 60, icon: Run },
];
