import React, { useState } from "react";
import { Sparkles, ChevronRight, ChevronDown } from "lucide-react";
import { MealLog } from "../types";

interface HistoryDailyInsightProps {
  meals: MealLog[];
  protein: number;
  carbs: number;
  fat: number;
  calories: number;
  targets: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  isDark: boolean;
}

export default function HistoryDailyInsight({
  meals,
  protein,
  calories,
  targets,
  isDark,
}: HistoryDailyInsightProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (meals.length === 0) {
    return null;
  }

  // Generate a strictly data-grounded, concise insight
  const generateDataInsight = (): { summary: string; detail?: string } => {
    const proteinDiff = Math.round(protein - targets.protein);
    const calDiff = Math.round(calories - targets.calories);

    if (proteinDiff < -20) {
      return {
        summary: `Protein was ${Math.abs(proteinDiff)}g below your ideal range.`,
        detail: `You logged ${Math.round(protein)}g out of your ${targets.protein}g protein goal across ${meals.length} meal${meals.length > 1 ? "s" : ""}.`,
      };
    }

    if (proteinDiff >= 0 && Math.abs(calDiff) <= 150) {
      return {
        summary: "You reached your protein and calorie ideal range.",
        detail: `Protein reached ${Math.round(protein)}g (${targets.protein}g ideal) with daily energy at ${Math.round(calories)} kcal.`,
      };
    }

    if (calDiff > 250) {
      return {
        summary: `Calorie intake was ${calDiff} kcal above your ideal range.`,
        detail: `Total daily calories reached ${Math.round(calories)} kcal compared to the ${targets.calories} kcal baseline range.`,
      };
    }

    if (calDiff < -350) {
      return {
        summary: `Calorie intake was ${Math.abs(calDiff)} kcal below your ideal range.`,
        detail: `Total daily calories reached ${Math.round(calories)} kcal against your ${targets.calories} kcal daily range.`,
      };
    }

    // Default balanced distribution insight
    return {
      summary: `Balanced macronutrient distribution across ${meals.length} logged meal${meals.length > 1 ? "s" : ""}.`,
      detail: `Your logged meals for this date met ${Math.round((calories / targets.calories) * 100)}% of your estimated daily energy goal.`,
    };
  };

  const insight = generateDataInsight();

  return (
    <div
      className={`w-full rounded-[18px] border overflow-hidden transition-all duration-300 shadow-sm ${
        isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
      }`}
    >
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full h-[64px] px-3.5 py-2.5 grid grid-cols-[36px_minmax(0,1fr)_18px] gap-2.5 items-center cursor-pointer select-none"
      >
        {/* Insight Icon */}
        <div className="flex items-center justify-center">
          <div className="w-[34px] h-[34px] rounded-full bg-[#1CA35A]/10 dark:bg-[#3ECF8E]/10 flex items-center justify-center text-[#1CA35A] dark:text-[#3ECF8E]">
            <Sparkles className="w-[18px] h-[18px]" />
          </div>
        </div>

        {/* Title and Short Insight */}
        <div className="text-left min-w-0 pr-0.5">
          <h4
            className={`text-[14px] font-semibold leading-[18px] truncate ${
              isDark ? "text-[#F5F2EC]" : "text-[#15241B]"
            }`}
          >
            View day insights
          </h4>
          <p
            className={`text-[12px] leading-[16px] truncate mt-0.5 ${
              isDark ? "text-[#A8A49C]" : "text-[#5D6B60]"
            }`}
          >
            {insight.summary}
          </p>
        </div>

        {/* Chevron */}
        <div className="flex items-center justify-end text-[#1CA35A] dark:text-[#3ECF8E]">
          {isExpanded ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </div>
      </div>

      {/* Expanded detailed observation */}
      {isExpanded && insight.detail && (
        <div
          className={`px-3.5 pb-3 pt-1 text-left text-[12px] leading-[18px] border-t border-dashed ${
            isDark
              ? "text-[#A8A49C] border-[#2C2A27]"
              : "text-[#5D6B60] border-[#E4EAE2]"
          }`}
        >
          <p className="mt-0.5">{insight.detail}</p>
        </div>
      )}
    </div>
  );
}
