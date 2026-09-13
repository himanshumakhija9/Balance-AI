import React from "react";
import { Dumbbell, Leaf, Wheat, Droplet, Flame } from "lucide-react";

interface DailyTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

interface HistoryDailySummaryProps {
  protein: number;
  fiber?: number;
  carbs: number;
  fat: number;
  calories: number;
  targets: DailyTargets;
  isDark: boolean;
}

export default function HistoryDailySummary({
  protein,
  fiber = 0,
  carbs,
  fat,
  calories,
  targets,
  isDark,
}: HistoryDailySummaryProps) {
  const targetProtein = Math.max(1, targets.protein || 120);
  const targetFiber = Math.max(1, targets.fiber || 28);
  const targetCarbs = Math.max(1, targets.carbs || 250);
  const targetFat = Math.max(1, targets.fat || 70);
  const targetCalories = Math.max(1, targets.calories || 2000);

  const pPercent = Math.round((protein / targetProtein) * 100);
  const fibPercent = Math.round((fiber / targetFiber) * 100);
  const cPercent = Math.round((carbs / targetCarbs) * 100);
  const fPercent = Math.round((fat / targetFat) * 100);
  const calPercent = Math.round((calories / targetCalories) * 100);

  const macros = [
    {
      id: "protein",
      label: "Protein",
      actual: Math.round(protein),
      ideal: targetProtein,
      unit: "g",
      percent: pPercent,
      icon: Dumbbell,
      colorText: "text-[#1CA35A] dark:text-[#3ECF8E]",
      colorFill: "bg-[#1CA35A] dark:bg-[#3ECF8E]",
    },
    {
      id: "fiber",
      label: "Fibre",
      actual: Math.round(fiber),
      ideal: targetFiber,
      unit: "g",
      percent: fibPercent,
      icon: Leaf,
      colorText: "text-[#10B981] dark:text-[#34D399]",
      colorFill: "bg-[#10B981] dark:bg-[#34D399]",
    },
    {
      id: "carbs",
      label: "Carbs",
      actual: Math.round(carbs),
      ideal: targetCarbs,
      unit: "g",
      percent: cPercent,
      icon: Wheat,
      colorText: "text-[#EAB308] dark:text-[#FACC15]",
      colorFill: "bg-[#EAB308] dark:bg-[#FACC15]",
    },
    {
      id: "fat",
      label: "Fat",
      actual: Math.round(fat),
      ideal: targetFat,
      unit: "g",
      percent: fPercent,
      icon: Droplet,
      colorText: "text-[#0EA5E9] dark:text-[#38BDF8]",
      colorFill: "bg-[#0EA5E9] dark:bg-[#38BDF8]",
    },
  ];

  const clampedCalProgress = Math.min(100, Math.max(0, calPercent));

  return (
    <div
      className={`w-full rounded-[18px] border p-2.5 shadow-sm box-border transition-colors duration-300 ${
        isDark ? "bg-[#1E1C1A] border-[#2C2A27]" : "bg-white border-[#E4EAE2]"
      }`}
    >
      {/* 2x2 Macro Grid: Protein, Fibre, Carbs, Fat */}
      <div className="grid grid-cols-2 gap-2">
        {macros.map((item) => {
          const IconComp = item.icon;
          const clampedProgress = Math.min(100, Math.max(0, item.percent));

          return (
            <div
              key={item.id}
              className={`min-h-[58px] p-[8px_10px] rounded-[10px] flex flex-col justify-between text-left min-w-0 ${
                isDark ? "bg-[#141312] border border-[#2C2A27]" : "bg-[#F8FAF7] border border-[#E4EAE2]"
              }`}
            >
              {/* Header: Icon + Label + % */}
              <div className="flex items-center justify-between gap-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0 truncate">
                  <IconComp className={`w-4 h-4 shrink-0 ${item.colorText}`} />
                  <span className="text-[10px] font-semibold tracking-[0.5px] uppercase truncate opacity-80">
                    {item.label}
                  </span>
                </div>
                <span className="text-[10px] font-medium opacity-60 shrink-0">
                  {item.percent}%
                </span>
              </div>

              {/* Metric Value */}
              <div className="flex items-baseline gap-1 mt-1 truncate">
                <span className={`font-sans text-[16px] font-bold leading-none ${item.colorText}`}>
                  {item.actual.toLocaleString()}
                </span>
                <span className="text-[10px] font-normal opacity-60 leading-none truncate">
                  / {item.ideal.toLocaleString()} {item.unit}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-[4px] rounded-[2px] bg-black/10 dark:bg-white/10 mt-1.5 overflow-hidden">
                <div
                  style={{ width: `${clampedProgress}%` }}
                  className={`h-full rounded-[2px] transition-all duration-500 ease-out ${item.colorFill}`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Slim Calories horizontal row below macro grid */}
      <div
        className={`mt-2 p-[7px_10px] rounded-[10px] flex items-center justify-between gap-2.5 text-left transition-colors min-w-0 ${
          isDark ? "bg-[#141312] border border-[#2C2A27]" : "bg-[#F8FAF7] border border-[#E4EAE2]"
        }`}
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <Flame className="w-3.5 h-3.5 text-[#FF7A1A] dark:text-[#FF9440] shrink-0" />
          <span className="text-[10px] font-semibold tracking-[0.5px] uppercase opacity-80">
            Calories
          </span>
        </div>

        {/* Thin progress indicator */}
        <div className="flex-1 max-w-[130px] sm:max-w-[180px] h-[4px] rounded-[2px] bg-black/10 dark:bg-white/10 overflow-hidden mx-1">
          <div
            style={{ width: `${clampedCalProgress}%` }}
            className="h-full rounded-[2px] bg-[#FF7A1A] dark:bg-[#FF9440] transition-all duration-500 ease-out"
          />
        </div>

        {/* Values: "1,185 / 3,038 kcal (39%)" */}
        <div className="flex items-baseline gap-1 shrink-0 whitespace-nowrap">
          <span className="font-sans text-[13px] font-bold text-[#FF7A1A] dark:text-[#FF9440] leading-none">
            {Math.round(calories).toLocaleString()}
          </span>
          <span className="text-[10px] font-normal opacity-60 leading-none">
            / {targetCalories.toLocaleString()} kcal
          </span>
          <span className="text-[9.5px] font-medium opacity-50 ml-0.5">
            ({calPercent}%)
          </span>
        </div>
      </div>
    </div>
  );
}
