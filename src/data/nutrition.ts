import { Bottle, Pill, Utensils, Walk } from "@appica/icons-react";
import type { NutritionHabit } from "@/types";

export const nutritionHabits: NutritionHabit[] = [
  {
    id: "water",
    label: "Drink 1 gallon of water",
    valueLabel: "64%",
    progress: 64,
    icon: Bottle,
  },
  {
    id: "multivitamin",
    label: "Take multivitamin",
    valueLabel: "0%",
    progress: 0,
    icon: Pill,
  },
  {
    id: "protein",
    label: "Eat 100g of protein",
    valueLabel: "78g / 100g",
    progress: 78,
    icon: Utensils,
  },
  {
    id: "steps",
    label: "Walk 20,000 steps",
    valueLabel: "8,432 / 20k",
    progress: 42,
    icon: Walk,
  },
];
