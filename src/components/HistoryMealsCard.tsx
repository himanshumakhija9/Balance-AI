import React from "react";
import { ChevronRight, Sun, Sunrise, Moon, Apple } from "lucide-react";
import { MealLog } from "../types";

interface HistoryMealsCardProps {
  meals: MealLog[];
  onSelectMeal: (meal: MealLog) => void;
  isDark: boolean;
}

// Map various meal names/periods to standard buckets: Breakfast, Lunch, Dinner, Snacks
const getPeriodBucket = (meal: MealLog): "Breakfast" | "Lunch" | "Dinner" | "Snacks" => {
  const period = (meal.mealPeriod || "").toLowerCase();
  const name = (meal.name || "").toLowerCase();

  if (
    period.includes("breakfast") ||
    name.includes("breakfast") ||
    name.includes("morning") ||
    name.includes("oat") ||
    name.includes("pancake") ||
    name.includes("waffle") ||
    name.includes("toast") ||
    name.includes("egg")
  ) {
    return "Breakfast";
  }
  if (
    period.includes("lunch") ||
    name.includes("lunch") ||
    name.includes("midday") ||
    name.includes("sandwich") ||
    name.includes("wrap") ||
    name.includes("salad")
  ) {
    return "Lunch";
  }
  if (
    period.includes("dinner") ||
    period.includes("supper") ||
    name.includes("dinner") ||
    name.includes("steak") ||
    name.includes("curry") ||
    name.includes("bowl")
  ) {
    return "Dinner";
  }
  if (
    period.includes("snack") ||
    name.includes("snack") ||
    name.includes("yogurt") ||
    name.includes("shake") ||
    name.includes("smoothie") ||
    name.includes("fruit") ||
    name.includes("coffee") ||
    name.includes("tea")
  ) {
    return "Snacks";
  }

  // Fallback based on epochTime/timestamp hour if present
  if (meal.epochTime) {
    const hour = new Date(meal.epochTime).getHours();
    if (hour >= 5 && hour < 11) return "Breakfast";
    if (hour >= 11 && hour < 15) return "Lunch";
    if (hour >= 15 && hour < 18) return "Snacks";
    if (hour >= 18 && hour < 22) return "Dinner";
    return "Snacks";
  }

  return "Lunch";
};

// Extract time formatted string like "08:10 AM" from log
const extractMealTime = (meal: MealLog): string => {
  if (meal.timestamp) {
    if (meal.timestamp.includes(",")) {
      const parts = meal.timestamp.split(",");
      if (parts[1]) return parts[1].trim();
    }
    const ampmMatch = meal.timestamp.match(/\d{1,2}:\d{2}\s*(AM|PM|am|pm)/);
    if (ampmMatch) return ampmMatch[0];
  }
  if (meal.epochTime) {
    return new Date(meal.epochTime).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return "";
};

export default function HistoryMealsCard({
  meals,
  onSelectMeal,
  isDark,
}: HistoryMealsCardProps) {
  if (meals.length === 0) {
    return (
      <div
        className={`w-full min-h-[88px] rounded-[18px] border p-4 flex flex-col items-center justify-center text-center shadow-sm transition-colors duration-300 ${
          isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
        }`}
      >
        <p
          className={`text-[13px] font-medium ${
            isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
          }`}
        >
          No meals logged for this date.
        </p>
      </div>
    );
  }

  // Group meals by standard periods: Breakfast, Lunch, Dinner, Snacks
  const periodOrder: Array<"Breakfast" | "Lunch" | "Dinner" | "Snacks"> = [
    "Breakfast",
    "Lunch",
    "Dinner",
    "Snacks",
  ];

  const grouped = periodOrder
    .map((period) => ({
      period,
      items: meals.filter((m) => getPeriodBucket(m) === period),
    }))
    .filter((g) => g.items.length > 0);

  // Flatten ordered list of meals
  const orderedMeals: Array<{ meal: MealLog; periodLabel: string }> = [];
  grouped.forEach((group) => {
    group.items.forEach((meal) => {
      orderedMeals.push({
        meal,
        periodLabel: group.period,
      });
    });
  });

  const getPeriodIcon = (period: string) => {
    switch (period) {
      case "Breakfast":
        return {
          icon: Sunrise,
          bg: "bg-[#FF7A1A]/10 text-[#FF7A1A] dark:text-[#FF9440] dark:bg-[#FF9440]/10",
        };
      case "Lunch":
        return {
          icon: Sun,
          bg: "bg-[#1CA35A]/10 text-[#1CA35A] dark:text-[#3ECF8E] dark:bg-[#3ECF8E]/10",
        };
      case "Dinner":
        return {
          icon: Moon,
          bg: "bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 dark:bg-indigo-400/10",
        };
      case "Snacks":
      default:
        return {
          icon: Apple,
          bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 dark:bg-emerald-400/10",
        };
    }
  };

  return (
    <div
      className={`w-full rounded-[18px] border px-3 overflow-hidden shadow-sm transition-colors duration-300 divide-y ${
        isDark
          ? "bg-[#1E1C1A] border-[#2C2A27] divide-[#2C2A27]/60"
          : "bg-white border-[#E4EAE2] divide-[#E4EAE2]"
      }`}
    >
      {orderedMeals.map(({ meal, periodLabel }, idx) => {
        const iconConfig = getPeriodIcon(periodLabel);
        const IconComponent = iconConfig.icon;
        const timeStr = extractMealTime(meal);
        const hasPhoto = Boolean(meal.image || meal.photoUrl);

        return (
          <div
            key={meal.id || idx}
            onClick={() => onSelectMeal(meal)}
            className="w-full min-h-[78px] py-2.5 grid grid-cols-[44px_minmax(0,1fr)_auto_18px] gap-2.5 items-center cursor-pointer group hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
          >
            {/* Meal-period icon container (44px x 44px) */}
            <div className="w-[44px] h-[44px] shrink-0 flex items-center justify-center">
              {hasPhoto ? (
                <img
                  src={meal.image || meal.photoUrl}
                  alt={meal.name}
                  className="w-[44px] h-[44px] rounded-[11px] object-cover border border-black/5 dark:border-white/5"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
              ) : (
                <div
                  className={`w-[44px] h-[44px] rounded-full flex items-center justify-center shrink-0 ${iconConfig.bg}`}
                >
                  <IconComponent className="w-[20px] h-[20px]" />
                </div>
              )}
            </div>

            {/* Meal text area */}
            <div className="min-w-0 pr-0.5 text-left">
              {/* Meal name */}
              <h4
                className={`text-[14px] font-semibold leading-[18px] truncate max-w-full capitalize ${
                  isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                }`}
              >
                {meal.name}
              </h4>

              {/* Meal Period & Time */}
              <p
                className={`text-[11px] leading-[15px] mt-0.5 truncate ${
                  isDark ? "text-[#8B867E]" : "text-[#7D8A80]"
                }`}
              >
                {periodLabel}
                {timeStr ? ` · ${timeStr}` : ""}
              </p>

              {/* Nutrition metadata: P 18g · C 62g · F 11g */}
              <div className="text-[11px] leading-[15px] mt-0.5 flex items-center flex-wrap gap-1 opacity-90 truncate">
                <span className="text-[#1CA35A] dark:text-[#3ECF8E] font-medium">
                  P {meal.protein || 0}g
                </span>
                <span className="opacity-40">·</span>
                <span className="text-[#EAB308] dark:text-[#FACC15] font-medium">
                  C {meal.carbs || 0}g
                </span>
                <span className="opacity-40">·</span>
                <span className="text-[#0EA5E9] dark:text-[#38BDF8] font-medium">
                  F {meal.fat || 0}g
                </span>
              </div>
            </div>

            {/* Right-side calories */}
            <div className="text-right whitespace-nowrap pl-0.5">
              <span
                className={`text-[13px] font-semibold ${
                  isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
                }`}
              >
                {meal.calories.toLocaleString()} kcal
              </span>
            </div>

            {/* Navigation Chevron */}
            <div className="flex items-center justify-end">
              <ChevronRight className="w-4 h-4 text-[#8B867E] group-hover:text-[#1CA35A] dark:group-hover:text-[#3ECF8E] transition-colors" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
